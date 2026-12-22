import {z} from 'zod';
import {serviceClient} from '@/lib/supabase/server';
import {zarnMember} from '@/lib/zarn-server';
import {checkOrganizer,ensureRuns,retryRun,cancelRun,occurrences,MeetingError,type Meeting} from '@/lib/zarn-meetings-server';
// Meetings for the team: set up, list, cancel, and retry a link. Links come from Zoho Meeting (see zarn-meetings-server).
const fail=(error:string,status=400,code?:string)=>Response.json({error,code},{status});
const id=z.uuid();
const actions=z.discriminatedUnion('action',[
 z.object({action:z.literal('list')}),
 z.object({action:z.literal('create'),title:z.string().trim().min(1,'Name the meeting.').max(200),agenda:z.string().trim().max(4000).default(''),
  starts_at:z.iso.datetime({offset:true}),duration_min:z.number().int().min(5).max(600),repeat:z.enum(['none','daily','weekdays','weekly','biweekly','monthly']),
  repeat_until:z.iso.date().nullable().default(null),people:z.array(id).min(1,'Invite at least one person.').max(100)}),
 z.object({action:z.literal('cancel'),meeting_id:id,starts_at:z.iso.datetime({offset:true}).optional()}),
 z.object({action:z.literal('retry'),run_id:id}),
 z.object({action:z.literal('check')}),
 z.object({action:z.literal('soon')}),
]);

export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return fail('Invalid origin',403);
 const me=await zarnMember();if(!me||me.account_type==='guest')return fail('Sign in first.',401);
 const p=actions.safeParse(await request.json().catch(()=>null));
 if(!p.success)return fail(p.error.issues[0]?.message??'Invalid request');
 const b=p.data,svc=serviceClient();
 try{
  // Can this person create Zoho meetings? Checked when the page opens, so a missing permission shows up front.
  if(b.action==='check'){await checkOrganizer(me.user_id);return Response.json({ok:true});}
  // Meetings this person is in that start within five minutes or began less than half their length ago: the app shows a Join banner.
  if(b.action==='soon'){
   const {data:mine}=await svc.from('zarn_meeting_people').select('meeting_id').eq('user_id',me.user_id);
   const ids=(mine??[]).map(x=>x.meeting_id);if(!ids.length)return Response.json({soon:[]});
   const {data:runs}=await svc.from('zarn_meeting_runs').select('id,starts_at,join_link,meeting:zarn_meetings(title,duration_min,cancelled_at)').in('meeting_id',ids).is('cancelled_at',null)
    .gte('starts_at',new Date(Date.now()-90*60_000).toISOString()).lte('starts_at',new Date(Date.now()+5*60_000).toISOString());
   const soon=(runs??[]).flatMap(r=>{const m=r.meeting as unknown as {title:string;duration_min:number;cancelled_at:string|null}|null;
    if(!m||m.cancelled_at||Date.now()>Date.parse(r.starts_at)+m.duration_min*60_000/2)return [];
    return [{id:r.id,title:m.title,at:r.starts_at,href:/\/zarn\/(meet|m)\//.test(String(r.join_link??''))?`/zarn/meet/${r.id}`:r.join_link}];});
   return Response.json({soon});
  }
  if(b.action==='list'){
   const {data:mine}=await svc.from('zarn_meeting_people').select('meeting_id').eq('user_id',me.user_id);
   const ids=[...new Set((mine??[]).map(x=>x.meeting_id))];
   if(!ids.length)return Response.json({meetings:[],items:[]});
   const [{data:ms},{data:ppl},{data:runs}]=await Promise.all([
    svc.from('zarn_meetings').select('*').in('id',ids),
    svc.from('zarn_meeting_people').select('meeting_id,user_id').in('meeting_id',ids),
    svc.from('zarn_meeting_runs').select('id,meeting_id,starts_at,join_link,start_link,error,cancelled_at').in('meeting_id',ids).gte('starts_at',new Date(Date.now()-31*864e5).toISOString()),
   ]);
   const now=Date.now(),items:object[]=[];
   for(const m of (ms??[]) as Meeting[]){
    const mine=m.organizer_id===me.user_id;
    const times=new Set(occurrences(m,now-30*864e5,now+60*864e5));
    for(const r of (runs??[]).filter(r=>r.meeting_id===m.id))times.add(new Date(r.starts_at).getTime());
    for(const t of times){
     const r=(runs??[]).find(x=>x.meeting_id===m.id&&new Date(x.starts_at).getTime()===t);
     if(m.cancelled_at&&!r)continue;
     items.push({meeting_id:m.id,run_id:r?.id??null,at:new Date(t).toISOString(),join:r?.join_link??null,start:mine?r?.start_link??null:null,error:mine?r?.error??null:null,cancelled:!!(r?.cancelled_at||m.cancelled_at&&t>new Date(m.cancelled_at).getTime())});
    }
   }
   return Response.json({meetings:(ms??[]).map(m=>({...m,people:(ppl??[]).filter(x=>x.meeting_id===m.id).map(x=>x.user_id)})),items});
  }
  if(b.action==='create'){
   if(new Date(b.starts_at).getTime()<Date.now()-5*60_000)return fail('Pick a time that hasn’t passed.');
   const {data:ok}=await svc.from('zarn_members').select('user_id').in('user_id',b.people).eq('account_type','member').is('deactivated_at',null);
   const people=[...new Set([me.user_id,...(ok??[]).map(x=>x.user_id)])];
   if(people.length<2)return fail('Invite at least one teammate.');
   await checkOrganizer(me.user_id);
   const {data:m,error}=await svc.from('zarn_meetings').insert({title:b.title,agenda:b.agenda,organizer_id:me.user_id,starts_at:b.starts_at,duration_min:b.duration_min,repeat:b.repeat,repeat_until:b.repeat==='none'?null:b.repeat_until}).select('id').single();
   if(error||!m)return fail('Could not save the meeting.',500);
   await svc.from('zarn_meeting_people').insert(people.map(u=>({meeting_id:m.id,user_id:u})));
   const made=await ensureRuns(m.id);
   const {data:failed}=await svc.from('zarn_meeting_runs').select('error').eq('meeting_id',m.id).not('error','is',null).limit(1);
   return Response.json({ok:true,id:m.id,sent:made>0,error:failed?.[0]?.error??null});
  }
  if(b.action==='cancel'){
   const {data:m}=await svc.from('zarn_meetings').select('*').eq('id',b.meeting_id).maybeSingle() as {data:Meeting|null};
   if(!m)return fail('Meeting not found.',404);
   if(m.organizer_id!==me.user_id&&!me.zarnAdmin)return fail('Only the organiser can cancel this.',403);
   const now=new Date().toISOString();
   if(b.starts_at){
    // One occurrence: keep a cancelled row so no link is made for it later.
    const at=new Date(b.starts_at).toISOString();
    const {data:run}=await svc.from('zarn_meeting_runs').select('id,starts_at,zoho_key,join_link').eq('meeting_id',m.id).eq('starts_at',at).maybeSingle();
    if(run)await cancelRun(m,run);else await svc.from('zarn_meeting_runs').insert({meeting_id:m.id,starts_at:at,cancelled_at:now});
   }else{
    await svc.from('zarn_meetings').update({cancelled_at:now}).eq('id',m.id);
    const {data:runs}=await svc.from('zarn_meeting_runs').select('id,starts_at,zoho_key,join_link').eq('meeting_id',m.id).is('cancelled_at',null).gte('starts_at',now);
    for(const r of runs??[])await cancelRun(m,r);
   }
   return Response.json({ok:true});
  }
  const {data:run}=await svc.from('zarn_meeting_runs').select('meeting:zarn_meetings(organizer_id)').eq('id',b.run_id).maybeSingle();
  if((run?.meeting as {organizer_id?:string}|null)?.organizer_id!==me.user_id)return fail('Only the organiser can do this.',403);
  await retryRun(b.run_id);
  return Response.json({ok:true});
 }catch(e){
  if(e instanceof MeetingError)return fail(e.message,e.code==='zoho'?502:409,e.code);
  return fail('Something went wrong. Try again.',500);
 }
}
