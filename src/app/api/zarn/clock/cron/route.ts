import {serviceClient} from '@/lib/supabase/server';
import {pushTo} from '@/lib/zarn-push';
import {clockTime} from '@/lib/zarn-clock';
// Daily nudge (vercel.json, 17:00 UTC = 18:00 Lagos): anyone still clocked in gets one notification asking if they forgot to clock out.
// It only reminds. Nothing is clocked out for anyone. Sessions started in the last 2 hours are left alone.
// Vercel signs the call with CRON_SECRET; without that setting the job stays off.
export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function GET(request:Request){
 const secret=process.env.CRON_SECRET;
 if(!secret||request.headers.get('authorization')!==`Bearer ${secret}`)return new Response('Unauthorized',{status:401});
 const db=serviceClient(),cutoff=new Date(Date.now()-2*36e5).toISOString();
 const {data}=await db.from('zarn_time_entries').select('user_id,clock_in').is('clock_out',null).lte('clock_in',cutoff);
 let sent=0;
 for(const e of data??[]){
  sent+=await pushTo([e.user_id as string],{title:'Still clocked in?',body:`You clocked in at ${clockTime(e.clock_in as string)}. Tap to clock out if you are done for the day.`,tag:'clock-nudge',url:'/zarn/time'}).catch(()=>0);
 }
 return Response.json({open:data?.length??0,sent});
}
