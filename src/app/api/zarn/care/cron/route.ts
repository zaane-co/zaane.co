import {purgeTrash} from '@/lib/zarn-drive-server';
import {fireDue} from '@/lib/zarn-care-server';
import {fireBills} from '@/lib/biz-server';
import {fireCrm} from '@/lib/biz-crm-server';
import {ensureRuns} from '@/lib/zarn-meetings-server';
// Daily job (vercel.json, 07:00 UTC = 08:00 Lagos): sends the day's client reminders, due deliverables and bill reminders,
// and makes Zoho Meeting links for meetings in the next two days.
// Vercel signs the call with CRON_SECRET; without that setting the job stays off and reminders still fire when someone opens ZARN.
export const dynamic='force-dynamic';
export async function GET(request:Request){
 const secret=process.env.CRON_SECRET;
 if(!secret||request.headers.get('authorization')!==`Bearer ${secret}`)return new Response('Unauthorized',{status:401});
 return Response.json({fired:await fireDue(),trash:await purgeTrash().catch(()=>null),bills:await fireBills().catch(()=>null),meetings:await ensureRuns().catch(()=>null),crm:await fireCrm().catch(()=>null)});
}
