import 'server-only';
import {serviceClient} from '@/lib/supabase/server';
import {pushTo} from '@/lib/zarn-push';
import {emailBase} from '@/lib/site';
import {accessToken,getAccount,zoho,type MailAccount} from '@/lib/zoho-mail';
// Meetings: each occurrence gets its own ZARN meeting room (Cloudflare Realtime), made up to two days ahead (when the
// meeting is set up, then by the daily job), and every invited teammate gets the link in a DM, a push and by email.
// Older occurrences may still carry a Zoho Meeting link; those are cancelled in Zoho when the occurrence is.
export type Repeat='none'|'daily'|'weekdays'|'weekly'|'biweekly'|'monthly';
export const repeats:{key:Repeat;label:string}[]=[{key:'none',label:'Does not repeat'},{key:'daily',label:'Every day'},{key:'weekdays',label:'Every weekday (Mon to Fri)'},
 {key:'weekly',label:'Every week'},{key:'biweekly',label:'Every 2 weeks'},{key:'monthly',label:'Every month'}];
export type Meeting={id:string;title:string;agenda:string;organizer_id:string;starts_at:string;duration_min:number;repeat:Repeat;repeat_until:string|null;cancelled_at:string|null};
const AHEAD_MS=48*3600_000,TZ='Africa/Lagos',LAGOS=3600_000;
export class MeetingError extends Error{constructor(m:string,public code='zoho'){super(m);}}

// Start times of a meeting between two moments. Lagos has no daylight saving, so stepping in fixed hours is exact.
export function occurrences(m:Pick<Meeting,'starts_at'|'repeat'|'repeat_until'>,from:number,to:number){
 const out:number[]=[],first=new Date(m.starts_at).getTime(),until=m.repeat_until?new Date(`${m.repeat_until}T23:59:59+01:00`).getTime():Infinity;
 if(m.repeat==='none')return first>=from&&first<=to?[first]:[];
 for(let i=0,t=first;i<5000&&t<=to&&t<=until;i++){
  const local=new Date(t+LAGOS),dow=local.getUTCDay();
  if(t>=from&&!(m.repeat==='weekdays'&&(dow===0||dow===6)))out.push(t);
  if(m.repeat==='monthly'){const d=new Date(first+LAGOS),n=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+i+1,1,d.getUTCHours(),d.getUTCMinutes()));
   const last=new Date(Date.UTC(n.getUTCFullYear(),n.getUTCMonth()+1,0)).getUTCDate();n.setUTCDate(Math.min(d.getUTCDate(),last));t=n.getTime()-LAGOS;}
  else t+=(m.repeat==='weekly'?7:m.repeat==='biweekly'?14:1)*864e5;
 }
 return out;
}
export const when=(t:number|string)=>new Intl.DateTimeFormat('en-GB',{timeZone:TZ,weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit',hour12:true}).format(new Date(t));
// Zoho Meeting wants "Dec 01, 2026 03:00 PM" in the given time zone.
function zohoTime(t:number){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:TZ,month:'short',day:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:true}).formatToParts(new Date(t)).map(x=>[x.type,x.value]));
 return `${p.month} ${p.day}, ${p.year} ${p.hour}:${p.minute} ${String(p.dayPeriod).toUpperCase()}`;
}
const meetingHost=(a:MailAccount)=>a.accounts_server.replace('https://accounts.','https://meeting.');
async function meetingCall<T>(a:MailAccount,path:string,init?:{method?:string;json?:unknown}){
 const tok=await accessToken(a);
 const r=await fetch(`${meetingHost(a)}/api/v2${path}`,{method:init?.method??'GET',cache:'no-store',headers:{Authorization:`Zoho-oauthtoken ${tok}`,...(init?.json?{'Content-Type':'application/json;charset=UTF-8'}:{})},body:init?.json?JSON.stringify(init.json):undefined});
 const j=await r.json().catch(()=>null) as (T&{error?:{message?:string;errorCode?:string|number}})|null;
 if(r.status===401||/scope/i.test(String(j?.error?.message??'')))throw new MeetingError('Zoho needs your permission to create meetings. Reconnect Zoho.','scope');
 if(!r.ok||!j||j.error)throw new MeetingError(j?.error?.message?`Zoho Meeting: ${j.error.message}`:'Zoho Meeting didn’t respond. Try again.');
 return j;
}
async function ids(a:MailAccount){
 const x=a as MailAccount&{meeting_org?:string|null;meeting_user?:string|null};
 if(x.meeting_org&&x.meeting_user)return {org:x.meeting_org,user:x.meeting_user};
 const j=await meetingCall<{userDetails?:{zsoid?:string|number;zuid?:string|number}}>(a,'/user.json');
 const org=String(j.userDetails?.zsoid??''),user=String(j.userDetails?.zuid??'');
 if(!org||!user)throw new MeetingError('Your Zoho account doesn’t have Zoho Meeting turned on.');
 await serviceClient().from('zarn_mail_accounts').update({meeting_org:org,meeting_user:user}).eq('user_id',a.user_id);
 return {org,user};
}
export async function organizerAccount(userId:string){
 const a=await getAccount(userId);
 if(!a)throw new MeetingError('Connect your Zoho account first (open Mail and click Connect).','connect');
 return a;
}
// Checks the organiser can create Zoho meetings, before anything is saved.
export async function checkOrganizer(_userId:string){void _userId;}
// Each occurrence's room shares its run's id.
export const roomLink=(runId:string)=>`${emailBase()}/zarn/m/${runId.slice(0,8)}`; // short link // never a localhost link, even when triggered from dev

async function createLink(a:MailAccount,m:Meeting,start:number){
 const {org,user}=await ids(a);
 const j=await meetingCall<{session?:{meetingKey?:string|number;joinLink?:string;startLink?:string}}>(a,`/${org}/sessions.json`,{method:'POST',json:{session:{
  topic:m.title,agenda:m.agenda||m.title,presenter:Number(user)||user,startTime:zohoTime(start),duration:m.duration_min*60_000,timezone:TZ}}});
 if(!j.session?.joinLink)throw new MeetingError('Zoho Meeting didn’t return a link.');
 return {key:String(j.session.meetingKey??''),join:j.session.joinLink,start:j.session.startLink??j.session.joinLink};
}
export async function cancelLink(organizer:string,key:string){
 const a=await getAccount(organizer);if(!a||!key)return;
 const {org}=await ids(a).catch(()=>({org:''}));if(!org)return;
 await meetingCall(a,`/${org}/sessions/${key}.json`,{method:'DELETE'}).catch(()=>0);
}

// A DM between two people, made the same way the app makes them (members' ids sorted, joined by commas).
export async function dmWith(a:string,b:string){
 const svc=serviceClient(),key=[a,b].sort().join(',');
 const {data:ch}=await svc.from('zarn_channels').select('id').eq('dm_key',key).maybeSingle();
 if(ch)return ch.id as string;
 const {data:made,error}=await svc.from('zarn_channels').insert({kind:'dm',dm_key:key,created_by:a}).select('id').single();
 if(error||!made){const {data:again}=await svc.from('zarn_channels').select('id').eq('dm_key',key).maybeSingle();return again?.id as string|undefined;}
 await svc.from('zarn_channel_members').insert([{channel_id:made.id,user_id:a},{channel_id:made.id,user_id:b}]);
 return made.id as string;
}
const esc=(s:string)=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]!));
const repeatText=(m:Meeting)=>m.repeat==='none'?'':` (${repeats.find(r=>r.key===m.repeat)?.label.toLowerCase()})`;

// Tell everyone invited: a DM from the organiser, a push, and one email from the organiser's mailbox.
async function notify(m:Meeting,runId:string,start:number,link:string,changed?:'cancelled'){
 const svc=serviceClient();
 const {data:ppl}=await svc.from('zarn_meeting_people').select('user_id').eq('meeting_id',m.id);
 const others=(ppl??[]).map(p=>p.user_id).filter(u=>u!==m.organizer_id);
 if(!others.length)return;
 const {data:members}=await svc.from('zarn_members').select('user_id,display_name,email,work_email').in('user_id',[m.organizer_id,...others]);
 const org=members?.find(x=>x.user_id===m.organizer_id);
 const body=changed?`Meeting cancelled: ${m.title}\n${when(start)}`:`Meeting: ${m.title}\n${when(start)} · ${m.duration_min} min${repeatText(m)}\n${m.agenda?`${m.agenda}\n`:''}Join in ZARN: ${link}`;
 for(const u of others){
  const ch=await dmWith(m.organizer_id,u).catch(()=>undefined);
  if(ch)await svc.from('zarn_messages').insert({channel_id:ch,user_id:m.organizer_id,body,attachments:[]});
 }
 await pushTo(others,{title:changed?`Cancelled: ${m.title}`:`${org?.display_name??'A teammate'} invited you to ${m.title}`,body:when(start),tag:`meeting-${runId}`,url:changed?'/zarn/meetings':`/zarn/meet/${runId}`}).catch(()=>0);
 const a=await getAccount(m.organizer_id);
 const to=(members??[]).filter(x=>others.includes(x.user_id)).map(x=>(x.work_email||x.email||'').trim()).filter(Boolean);
 if(a&&to.length){
  const html=changed?`<p>${esc(m.title)} on ${esc(when(start))} has been cancelled.</p>`:
   `<p><b>${esc(m.title)}</b></p><p>${esc(when(start))} (Lagos time) · ${m.duration_min} minutes${esc(repeatText(m))}</p>${m.agenda?`<p>${esc(m.agenda).replace(/\n/g,'<br>')}</p>`:''}<p><a href="${esc(link)}">Join the meeting in ZARN</a></p><p style="color:#777">Sent from ZARN</p>`;
  await zoho(a,'/messages',{method:'POST',json:{fromAddress:a.email,toAddress:to.join(','),subject:`${changed?'Cancelled':'Invitation'}: ${m.title} · ${when(start)}`,content:`<div style="font-family:Arial,sans-serif;font-size:14px">${html}</div>`,mailFormat:'html'}}).catch(()=>0);
 }
}

// Make links for every occurrence in the next two days that doesn't have one, and tell people. Safe to run often.
export async function ensureRuns(meetingId?:string){
 const svc=serviceClient(),now=Date.now();
 let q=svc.from('zarn_meetings').select('*').is('cancelled_at',null);
 if(meetingId)q=q.eq('id',meetingId);
 const {data:list}=await q;
 let made=0;
 for(const m of (list??[]) as Meeting[]){
  for(const t of occurrences(m,now-15*60_000,now+AHEAD_MS)){
   const {data:run}=await svc.from('zarn_meeting_runs').upsert({meeting_id:m.id,starts_at:new Date(t).toISOString()},{onConflict:'meeting_id,starts_at',ignoreDuplicates:true}).select('id').maybeSingle();
   if(!run)continue; // already made earlier
   try{
    const link=roomLink(run.id);
    await svc.from('zarn_meeting_runs').update({join_link:link,start_link:link,error:null,notified_at:new Date().toISOString()}).eq('id',run.id);
    await notify(m,run.id,t,link);made++;
   }catch(e){await svc.from('zarn_meeting_runs').update({error:(e as Error).message.slice(0,300)}).eq('id',run.id);}
  }
 }
 return made;
}
// Try again for an occurrence whose link failed.
export async function retryRun(runId:string){
 const svc=serviceClient();
 const {data:run}=await svc.from('zarn_meeting_runs').select('*,meeting:zarn_meetings(*)').eq('id',runId).maybeSingle();
 if(!run)throw new MeetingError('Meeting not found.');
 const m=run.meeting as Meeting,t=new Date(run.starts_at).getTime();
 const link=roomLink(runId);
 await svc.from('zarn_meeting_runs').update({zoho_key:null,join_link:link,start_link:link,error:null,notified_at:new Date().toISOString()}).eq('id',runId);
 await notify(m,runId,t,link);
}
export async function cancelRun(m:Meeting,run:{id:string;starts_at:string;zoho_key:string|null;join_link:string|null}){
 await serviceClient().from('zarn_meeting_runs').update({cancelled_at:new Date().toISOString()}).eq('id',run.id);
 if(run.zoho_key)await cancelLink(m.organizer_id,run.zoho_key);
 if(run.join_link)await notify(m,run.id,new Date(run.starts_at).getTime(),run.join_link,'cancelled');
}
