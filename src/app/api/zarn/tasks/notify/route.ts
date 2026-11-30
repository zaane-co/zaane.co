import {z} from 'zod';
import {zarnMember} from '@/lib/zarn-server';
import {notifyAssigned,MAX_PAIRS} from '@/lib/zarn-task-notify';
export const maxDuration=30;
const id=z.uuid();
const body=z.object({pairs:z.array(z.object({task_id:id,user_id:id})).min(1).max(MAX_PAIRS)});
// Called by the browser right after it assigns people to tasks. The browser batches what it assigned in a few seconds into one call.
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return Response.json({error:'Invalid origin'},{status:403});
 const me=await zarnMember();if(!me)return Response.json({error:'Sign in first.'},{status:401});
 const parsed=body.safeParse(await request.json().catch(()=>null));
 if(!parsed.success)return Response.json({error:'Invalid request'},{status:400});
 const sent=await notifyAssigned(me,parsed.data.pairs).catch(()=>0);
 return Response.json({ok:true,sent});
}
