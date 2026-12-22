import {serviceClient} from '@/lib/supabase/server';
import {pushTo} from '@/lib/zarn-push';
// Called every minute by the database (pg_cron + pg_net): tells everyone invited that a meeting starts in about
// five minutes, once per occurrence, with a tap that opens the room.
export const runtime='nodejs';
export async function POST(request:Request){
 const secret=process.env.MEETINGS_CRON_SECRET;
 if(!secret||request.headers.get('x-cron-secret')!==secret)return Response.json({error:'Not allowed'},{status:401});
 const db=serviceClient(),now=Date.now();
 const {data:runs}=await db.from('zarn_meeting_runs').select('id,meeting_id,starts_at,join_link,meeting:zarn_meetings(title,cancelled_at)').is('cancelled_at',null).is('reminded_at',null)
  .gte('starts_at',new Date(now-2*60_000).toISOString()).lte('starts_at',new Date(now+6*60_000).toISOString()).limit(50);
 let sent=0;
 for(const r of runs??[]){
  const m=r.meeting as unknown as {title:string;cancelled_at:string|null}|null;if(!m||m.cancelled_at)continue;
  // Claim it first so two runs of the job never both send.
  const {data:claimed}=await db.from('zarn_meeting_runs').update({reminded_at:new Date().toISOString()}).eq('id',r.id).is('reminded_at',null).select('id').maybeSingle();
  if(!claimed)continue;
  const {data:ppl}=await db.from('zarn_meeting_people').select('user_id').eq('meeting_id',r.meeting_id);
  const mins=Math.max(0,Math.round((Date.parse(r.starts_at)-now)/60_000));
  const inApp=/\/zarn\/(meet|m)\//.test(String(r.join_link??''));
  await pushTo((ppl??[]).map(p=>p.user_id),{title:mins?`${m.title} starts in ${mins} min`:`${m.title} is starting`,body:'Tap to join',tag:`meeting-${r.id}`,url:inApp?`/zarn/meet/${r.id}`:'/zarn/meetings'}).catch(()=>0);
  sent++;
 }
 return Response.json({ok:true,sent});
}
