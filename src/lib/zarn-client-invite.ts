import 'server-only';
import {emailBase} from '@/lib/site';
import type {serviceClient} from '@/lib/supabase/server';

// Inviting a client's people into their client space. They join ZARN as guests: guests only see channels
// they are in, only the people who share one of those channels with them, and are kept out of Drive's team
// areas, Business, Finance, CRM, Mail and the Assistant. In a client space they only get the chat
// (clientAccess() refuses guests, so the brief, Vault, reminders, receipts, files, tasks and notes stay internal).
type Db=ReturnType<typeof serviceClient>;
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));


// The welcome email for a client's person: says who invited them, why we use a shared space, what they can
// do there and that it's private, then one clear button. Table layout + inline styles for email clients.
async function clientMail(o:{to:string;replyTo:string;subject:string;first:string;who:string;client:string;cta:string;url:string;existing:boolean}){
 if(!process.env.RESEND_API_KEY||!process.env.RESEND_FROM)return false;
 const why=['Messages, files and approvals for your project all in one place, instead of scattered across email and WhatsApp.','You see updates as they happen and can reply from your phone or computer.','Nothing gets lost when people on either side change.'];
 const can=['Chat with the Zaane team working on your project','Share files, pictures, voice notes and documents','Get notified when we post an update or need your input'];
 const step=o.existing?'Sign in with the same email and password you used before.':'Click the button below and choose a password. The link works for 24 hours; if it runs out, reply to this email and we’ll send a new one.';
 const li=(t:string)=>`<tr><td style="padding:0 0 8px;vertical-align:top;width:20px;color:#f10c45;font-weight:700">&#10003;</td><td style="padding:0 0 8px;color:#3f3f46;font-size:15px;line-height:1.5">${esc(t)}</td></tr>`;
 const html=`<div style="background:#f4f4f5;padding:32px 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e4e4e7">
<tr><td style="background:#f10c45;padding:28px 32px"><span style="display:inline-block;background:#ffffff;color:#f10c45;font-weight:800;font-size:15px;letter-spacing:.12em;padding:6px 10px;border-radius:6px">ZARN</span>
<p style="margin:18px 0 0;color:#ffffff;font-size:24px;line-height:1.25;font-weight:700">Your ${esc(o.client)} space with Zaane</p></td></tr>
<tr><td style="padding:28px 32px 8px">
<p style="margin:0 0 14px;font-size:16px;line-height:1.55;color:#18181b">Hi ${esc(o.first)},</p>
<p style="margin:0 0 22px;font-size:16px;line-height:1.55;color:#18181b">${esc(o.who)} has set up a private space for <b>${esc(o.client)}</b> on ZARN, the workspace the Zaane team uses to run projects. This is where we’ll work with you from now on.</p>
<p style="margin:0 0 10px;font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#71717a">Why we’re moving here</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 18px">${why.map(li).join('')}</table>
<p style="margin:0 0 10px;font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#71717a">What you can do</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 22px">${can.map(li).join('')}</table>
<p style="margin:0 0 20px;font-size:15px;line-height:1.55;color:#3f3f46">${esc(step)}</p>
<a href="${o.url}" style="display:inline-block;background:#f10c45;color:#ffffff;text-decoration:none;padding:14px 26px;border-radius:999px;font-weight:700;font-size:15px">${esc(o.cta)}</a>
</td></tr>
<tr><td style="padding:24px 32px 28px"><div style="border-top:1px solid #e4e4e7;padding-top:18px;font-size:13px;line-height:1.55;color:#71717a">Your space is private: only you, the people you work with at ${esc(o.client)} and the Zaane team on your project can see it. Questions? Just reply to this email.</div></td></tr>
</table>
<p style="max-width:560px;margin:16px auto 0;text-align:center;font-size:12px;color:#a1a1aa">Sent by Zaane · zaane.co</p></div>`;
 const text=[`Hi ${o.first},`,`${o.who} has set up a private space for ${o.client} on ZARN, the workspace the Zaane team uses to run projects. This is where we’ll work with you from now on.`,'Why we’re moving here:',...why.map(w=>`- ${w}`),'What you can do:',...can.map(c=>`- ${c}`),step,`${o.cta}: ${o.url}`,'Your space is private. Questions? Just reply to this email.'].join('\n\n');
 const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({from:process.env.RESEND_FROM,to:[o.to],reply_to:o.replyTo,subject:o.subject,text,html})}).catch(()=>null);
 return !!r?.ok;
}

async function pickUsername(db:Db,email:string){
 let base=email.split('@')[0]!.toLowerCase().replace(/[^a-z0-9._]/g,'').slice(0,26);if(!/^[a-z0-9]/.test(base)||base.length<2)base='member';
 const {data}=await db.from('zarn_members').select('username').like('username',`${base}%`);
 const taken=new Set((data??[]).map(r=>r.username));let u=base,n=1;while(taken.has(u))u=`${base}${++n}`;return u;
}

export type InviteResult={ok:true;userId:string;emailed:boolean;existing:boolean}|{ok:false;error:string};

export async function inviteClientGuest(db:Db,o:{name:string;email:string;clientName:string;channelId:string;by:{id:string;name:string;email:string}}):Promise<InviteResult>{
 const email=o.email.toLowerCase(),f=o.name.trim().split(' ')[0]!,first=f.charAt(0).toUpperCase()+f.slice(1);
 const who=o.by.name||'The Zaane team';
 const {data:member}=await db.from('zarn_members').select('user_id,account_type,deactivated_at').eq('email',email).maybeSingle();
 let userId:string,emailed=false,existing=false;
 if(member){
  // Team members are added with the Team button; only guests can be brought in as client contacts.
  if(member.account_type!=='guest')return {ok:false,error:'That email belongs to someone on your team. Add them with the Team button instead.'};
  if(member.deactivated_at)return {ok:false,error:'That guest was deactivated. Reactivate them in ZARN admin first.'};
  userId=member.user_id;existing=true;
  await db.from('zarn_members').update({expires_at:null}).eq('user_id',userId);
  emailed=await clientMail({to:email,replyTo:o.by.email,subject:`${o.clientName} now has a space with Zaane on ZARN`,first,who,client:o.clientName,cta:'Open your space',url:`${emailBase()}/zarn/login`,existing:true});
 }else{
  const {data:user}=await db.from('users').select('id').eq('email',email).maybeSingle();
  if(user)return {ok:false,error:'That email already has a Zaane account. Ask an admin to add them in ZARN admin.'};
  const {data:link,error}=await db.auth.admin.generateLink({type:'invite',email,options:{data:{name:o.name}}});
  if(error||!link.user||!link.properties?.hashed_token)return {ok:false,error:'Could not create the invite.'};
  userId=link.user.id;
  const {error:addErr}=await db.from('zarn_members').insert({user_id:userId,email,display_name:o.name,title:o.clientName,invited_by:o.by.id,username:await pickUsername(db,email),work_email:email,account_type:'guest',can_view_crm:false,can_create_channels:false,expires_at:null});
  if(addErr){await db.auth.admin.deleteUser(userId);return {ok:false,error:'Could not add them.'};}
  const url=`${emailBase()}/admin/auth/callback?token_hash=${encodeURIComponent(link.properties.hashed_token)}&type=invite&next=/zarn/welcome`;
  emailed=await clientMail({to:email,replyTo:o.by.email,subject:`${who} invited you to the ${o.clientName} space on ZARN`,first,who,client:o.clientName,cta:'Set your password',url,existing:false});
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
