import {notFound,redirect} from 'next/navigation';
import {serviceClient} from '@/lib/supabase/server';
// Short meeting link: /zarn/m/ab12cd34 goes to the full room. The code is the first 8 characters of the room's id.
// It sits inside the signed-in area, so only people who can sign in to ZARN ever get as far as the room.
export default async function Page({params}:{params:Promise<{code:string}>}){
 const {code}=await params;if(!/^[0-9a-f]{8}$/i.test(code))notFound();
 const c=code.toLowerCase(),lo=`${c}-0000-0000-0000-000000000000`,hi=`${c}-ffff-ffff-ffff-ffffffffffff`,db=serviceClient();
 const {data:room}=await db.from('zarn_meet_rooms').select('id').gte('id',lo).lte('id',hi).order('created_at',{ascending:false}).limit(1).maybeSingle();
 // A scheduled meeting's room is only made the first time someone opens it, so look at its run too.
 const run=room?null:(await db.from('zarn_meeting_runs').select('id').gte('id',lo).lte('id',hi).is('cancelled_at',null).limit(1).maybeSingle()).data;
 const id=room?.id??run?.id;if(!id)notFound();
 redirect(`/zarn/meet/${id}`);
}
