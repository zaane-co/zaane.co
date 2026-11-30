import 'server-only';
import {pushTo} from '@/lib/zarn-push';
import type {zarnMember} from '@/lib/zarn-server';
type Me=NonNullable<Awaited<ReturnType<typeof zarnMember>>>;
export type AssignPair={task_id:string;user_id:string};
export const MAX_PAIRS=300;
const chunks=<T,>(a:T[],n:number)=>Array.from({length:Math.ceil(a.length/n)},(_,i)=>a.slice(i*n,i*n+n));
type TaskRow={id:string;title:string;project_id:string|null;lead_id:string|null};
const where=(t:TaskRow)=>t.lead_id?`/zarn/clients/${t.lead_id}`:t.project_id?`/zarn/projects/${t.project_id}`:'/zarn/todos';

// One push per person, however many tasks they were just given. Only (task, person) pairs that really exist and that the sender
// can see are used, so this can't be used to message someone about a task they aren't on. Self-assignment is skipped.
export async function notifyAssigned(me:Me,pairs:AssignPair[]){
 const seen=new Set<string>();
 const wanted=pairs.filter(p=>{const k=`${p.task_id}:${p.user_id}`;if(p.user_id===me.user_id||seen.has(k))return false;seen.add(k);return true;}).slice(0,MAX_PAIRS);
 if(!wanted.length)return 0;
 const taskIds=[...new Set(wanted.map(p=>p.task_id))],userIds=[...new Set(wanted.map(p=>p.user_id))];
 const real=new Set<string>(),tasks=new Map<string,TaskRow>();
 for(const ids of chunks(taskIds,100)){
  const [{data:a},{data:t}]=await Promise.all([
   me.db.from('zarn_task_assignees').select('task_id,user_id').in('task_id',ids).in('user_id',userIds),
   me.db.from('zarn_tasks').select('id,title,project_id,lead_id').in('id',ids),
  ]);
  for(const r of (a??[]) as AssignPair[])real.add(`${r.task_id}:${r.user_id}`);
  for(const r of (t??[]) as TaskRow[])tasks.set(r.id,r);
 }
 const byUser=new Map<string,TaskRow[]>();
 for(const p of wanted){const t=tasks.get(p.task_id);if(!t||!real.has(`${p.task_id}:${p.user_id}`))continue;byUser.set(p.user_id,[...(byUser.get(p.user_id)??[]),t]);}
 let sent=0;
 await Promise.all([...byUser].map(async([user,list])=>{
  const first=list[0],spots=new Set(list.map(where));
  const title=list.length===1?`${me.display_name} assigned you a task`:`${me.display_name} assigned you ${list.length} tasks`;
  const body=list.length===1?(first.title||'Untitled task').slice(0,140):`${list.slice(0,2).map(t=>t.title||'Untitled').join(' · ')}${list.length>2?` and ${list.length-2} more`:''}`.slice(0,140);
  // Several tasks from one place open that place; a mix opens the to-do list. The tag lets a newer batch replace an older one on the device.
  sent+=await pushTo([user],{title,body,tag:`assign-${me.user_id}`,url:spots.size===1?where(first):'/zarn/todos'}).catch(()=>0);
 }));
 return sent;
}
