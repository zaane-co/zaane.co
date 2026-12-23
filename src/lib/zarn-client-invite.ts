import 'server-only';
import {emailBase} from '@/lib/site';
import type {serviceClient} from '@/lib/supabase/server';

// Inviting a client's people into their client space. They join ZARN as guests: guests only see channels
// they are in, only the people who share one of those channels with them, and are kept out of Drive's team
// areas, Business, Finance, CRM, Mail and the Assistant. In a client space they only get the chat
// (clientAccess() refuses guests, so the brief, Vault, reminders, receipts, files, tasks and notes stay internal).
type Db=ReturnType<typeof serviceClient>;
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));

async function mail(to:string,replyTo:string,subject:string,heading:string,lines:string[],cta:string,url:string){
 if(!process.env.RESEND_API_KEY||!process.env.RESEND_FROM)return false;
 const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({from:process.env.RESEND_FROM,to:[to],reply_to:replyTo,subject,
  text:`${lines.join('\n\n')}\n\n${cta}: ${url}`,
  html:`<div style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;color:#111"><p style="font-size:22px;font-weight:800;margin:0 0 4px;letter-spacing:-.02em">ZARN</p><p style="font-size:18px;font-weight:600;margin:16px 0">${esc(heading)}</p>${lines.map(l=>`<p style="margin:0 0 12px;line-height:1.5">${esc(l)}</p>`).join('')}<a href="${url}" style="display:inline-block;margin-top:12px;background:#f10c45;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:600">${esc(cta)}</a></div>`})}).catch(()=>null);
 return !!r?.ok;
}

async function pickUsername(db:Db,email:string){
 let base=email.split('@')[0]!.toLowerCase().replace(/[^a-z0-9._]/g,'').slice(0,26);if(!/^[a-z0-9]/.test(base)||base.length<2)base='member';
 const {data}=await db.from('zarn_members').select('username').like('username',`${base}%`);
 const taken=new Set((data??[]).map(r=>r.username));let u=base,n=1;while(taken.has(u))u=`${base}${++n}`;return u;
}

export type InviteResult={ok:true;userId:string;emailed:boolean;existing:boolean}|{ok:false;error:string};

export async function inviteClientGuest(db:Db,o:{name:string;email:string;clientName:string;channelId:string;by:{id:string;name:string;email:string}}):Promise<InviteResult>{
 const email=o.email.toLowerCase(),first=o.name.split(' ')[0]!;
 const who=o.by.name||'The Zaane team';
 const {data:member}=await db.from('zarn_members').select('user_id,account_type,deactivated_at').eq('email',email).maybeSingle();
 let userId:string,emailed=false,existing=false;
 if(member){
  // Team members are added with the Team button; only guests can be brought in as client contacts.
  if(member.account_type!=='guest')return {ok:false,error:'That email belongs to someone on your team. Add them with the Team button instead.'};
  if(member.deactivated_at)return {ok:false,error:'That guest was deactivated. Reactivate them in ZARN admin first.'};
  userId=member.user_id;existing=true;
  await db.from('zarn_members').update({expires_at:null}).eq('user_id',userId);
  emailed=await mail(email,o.by.email,`You’ve been added to ${o.clientName} on ZARN`,`Your ${o.clientName} space`,[`Hi ${first}, ${who} added you to the ${o.clientName} space on ZARN.`,'Sign in with the same email and password as before.'],'Open ZARN',`${emailBase()}/zarn/login`);
 }else{
  const {data:user}=await db.from('users').select('id').eq('email',email).maybeSingle();
  if(user)return {ok:false,error:'That email already has a Zaane account. Ask an admin to add them in ZARN admin.'};
  const {data:link,error}=await db.auth.admin.generateLink({type:'invite',email,options:{data:{name:o.name}}});
  if(error||!link.user||!link.properties?.hashed_token)return {ok:false,error:'Could not create the invite.'};
  userId=link.user.id;
  const {error:addErr}=await db.from('zarn_members').insert({user_id:userId,email,display_name:o.name,title:o.clientName,invited_by:o.by.id,username:await pickUsername(db,email),work_email:email,account_type:'guest',can_view_crm:false,can_create_channels:false,expires_at:null});
  if(addErr){await db.auth.admin.deleteUser(userId);return {ok:false,error:'Could not add them.'};}
  const url=`${emailBase()}/admin/auth/callback?token_hash=${encodeURIComponent(link.properties.hashed_token)}&type=invite&next=/zarn/welcome`;
  emailed=await mail(email,o.by.email,`You’re invited to ${o.clientName} on ZARN`,`Your ${o.clientName} space with Zaane`,[`Hi ${first}, ${who} invited you to the ${o.clientName} space on ZARN. It’s where you and the Zaane team talk and share files.`,'Set your password to get started. The link expires in 24 hours.'],'Accept invite',url);
 }
 await db.from('zarn_channel_members').upsert({channel_id:o.channelId,user_id:userId},{onConflict:'channel_id,user_id',ignoreDuplicates:true});
 await db.from('zarn_messages').insert({channel_id:o.channelId,kind:'system',meta:{event:'members_added',by:o.by.id,users:userId}});
 return {ok:true,userId,emailed,existing};
}

// Guests whose only way into ZARN was this client space. Closing (or leaving) the space ends their access.
export async function clientOnlyGuests(db:Db,channelId:string,among?:string[]){
 const {data:rows}=await db.from('zarn_channel_members').select('user_id').eq('channel_id',channelId);
 let ids=(rows??[]).map(r=>r.user_id);if(among)ids=ids.filter(i=>among.includes(i));
 if(!ids.length)return [];
 const {data:guests}=await db.from('zarn_members').select('user_id').in('user_id',ids).eq('account_type','guest');
 const g=(guests??[]).map(r=>r.user_id);if(!g.length)return [];
 const {data:other}=await db.from('zarn_channel_members').select('user_id,zarn_channels!inner(archived_at)').in('user_id',g).neq('channel_id',channelId).is('zarn_channels.archived_at',null);
 const busy=new Set(((other??[]) as {user_id:string}[]).map(r=>r.user_id));
 return g.filter(i=>!busy.has(i));
}
