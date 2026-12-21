import {serviceClient} from '@/lib/supabase/server';
import {zarnMember} from '@/lib/zarn-server';
import {lagosToday} from '@/lib/zarn-care';
import {dayKey,type PlanItem,type Wrap} from '@/lib/zarn-clock';
// Performance: what each team member did in a period. Admins only. Read with the service key and summed here,
// so the page gets one small result per person instead of raw rows.
const fail=(error:string,status=400)=>Response.json({error},{status});
type Svc=ReturnType<typeof serviceClient>;
// Supabase returns at most 1000 rows per request, so read in pages.
async function all<T>(make:(svc:Svc)=>{range:(a:number,b:number)=>PromiseLike<{data:unknown[]|null;error:{message:string}|null}>},svc:Svc){
 const out:T[]=[];
 for(let from=0;from<50000;from+=1000){const {data,error}=await make(svc).range(from,from+999);if(error)throw new Error(error.message);out.push(...((data??[]) as T[]));if(!data||data.length<1000)break;}
 return out;
}
type Task={id:string;title:string;status:string;due_at:string|null;updated_at:string;created_at:string;project_id:string|null;created_by:string|null;completed_at:string|null};
// Every list is read in a fixed order: without one, reading in pages of 1000 can skip or repeat rows.
const lagosDay=(iso:string)=>new Date(iso).toLocaleDateString('en-CA',{timeZone:'Africa/Lagos'});
const doneAt=(t:Task)=>t.completed_at??t.updated_at;

async function run(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return fail('Invalid origin',403);
 const me=await zarnMember();if(!me||me.account_type==='guest'||!me.zarnAdmin)return fail('Only admins can see Performance.',403);
 const b=await request.json().catch(()=>({})) as {period?:string};
 const period=['7','30','90','month'].includes(String(b.period))?String(b.period):'30';
 const today=lagosToday();
 const since=period==='month'?new Date(`${today.slice(0,7)}-01T00:00:00+01:00`).toISOString():new Date(Date.now()-Number(period)*864e5).toISOString();
 const svc=serviceClient();

 const [entries,graceRow]=await Promise.all([
  all<{user_id:string;clock_in:string;clock_out:string|null;plan:PlanItem[]|null;wrapup:Wrap[]|null;start_diff_min:number|null;end_diff_min:number|null}>(s=>s.from('zarn_time_entries').select('id,user_id,clock_in,clock_out,plan,wrapup,start_diff_min,end_diff_min').gte('clock_in',since).order('id'),svc),
  svc.from('zarn_time_settings').select('*').eq('id',true).maybeSingle(),
 ]);
 const grace=Number(graceRow.data?.grace_min??10);
 const [members,assign,projects,projMembers,docs,versions,files,callRows,created,meetRuns,meetPeople]=await Promise.all([
  all<{user_id:string;display_name:string;title:string;last_seen_at:string|null;deactivated_at:string|null;account_type:string}>(s=>s.from('zarn_members').select('user_id,display_name,title,last_seen_at,deactivated_at,account_type').order('user_id'),svc),
  all<{user_id:string;auto:boolean;task:Task|null}>(s=>s.from('zarn_task_assignees').select('user_id,auto,task:zarn_tasks(id,title,status,due_at,updated_at,created_at,project_id,created_by,completed_at)').order('task_id').order('user_id'),svc),
  all<{id:string;name:string;color:string;archived_at:string|null}>(s=>s.from('zarn_projects').select('id,name,color,archived_at').order('id'),svc),
  all<{project_id:string;user_id:string}>(s=>s.from('zarn_project_members').select('project_id,user_id').order('project_id').order('user_id'),svc),
  all<{owner_id:string;kind:string}>(s=>s.from('zarn_docs').select('id,owner_id,kind').gte('created_at',since).order('id'),svc),
  all<{created_by:string|null}>(s=>s.from('zarn_doc_versions').select('id,created_by').gte('created_at',since).order('id'),svc),
  all<{owner_id:string}>(s=>s.from('zarn_files').select('id,owner_id').gte('created_at',since).order('id'),svc),
  all<{user_id:string;joined_at:string|null;left_at:string|null;seen_at:string|null}>(s=>s.from('zarn_call_people').select('user_id,joined_at,left_at,seen_at').gte('created_at',since).not('joined_at','is',null).order('call_id').order('user_id'),svc),
  // Copies made by a repeating task are not counted as created by the person who made the original.
  all<{created_by:string|null}>(s=>s.from('zarn_tasks').select('id,created_by').gte('created_at',since).is('repeat_of',null).order('id'),svc),
  // Meetings that took place in the period (not cancelled, already started).
  all<{meeting_id:string;meeting:{organizer_id:string;duration_min:number;cancelled_at:string|null}|null}>(s=>s.from('zarn_meeting_runs').select('meeting_id,meeting:zarn_meetings(organizer_id,duration_min,cancelled_at)').gte('starts_at',since).lte('starts_at',new Date().toISOString()).is('cancelled_at',null).not('join_link','is',null).order('id'),svc),
  all<{meeting_id:string;user_id:string}>(s=>s.from('zarn_meeting_people').select('meeting_id,user_id').order('meeting_id').order('user_id'),svc),
 ]);
 const team=members.filter(m=>m.account_type==='member'&&!m.deactivated_at);
 // Messages are counted in the database, one count per person.
 const msgCounts=await Promise.all(team.map(m=>svc.from('zarn_messages').select('id',{count:'exact',head:true}).eq('user_id',m.user_id).eq('kind','user').is('deleted_at',null).gte('created_at',since).then(r=>r.count??0)));
 const proj=new Map(projects.map(p=>[p.id,p]));
 const inPeriod=(t:string)=>t>=since;

 const people=team.map((m,i)=>{
  // People added only because of an "add to every task" role are overseeing, not doing the work: leave those out.
  const tasks=assign.filter(a=>a.user_id===m.user_id&&!a.auto&&a.task).map(a=>a.task!);
  const open=tasks.filter(t=>t.status!=='done');
  // A task's finish time is when it was moved to Done; its due date is a Lagos date, so compare Lagos dates.
  const done=tasks.filter(t=>t.status==='done'&&inPeriod(doneAt(t))).sort((a,b)=>doneAt(b).localeCompare(doneAt(a)));
  const withDue=done.filter(t=>t.due_at),late=withDue.filter(t=>lagosDay(doneAt(t))>t.due_at!);
  const overdue=open.filter(t=>t.due_at&&t.due_at<today).sort((a,b)=>a.due_at!.localeCompare(b.due_at!));
  const projIds=new Set([...projMembers.filter(p=>p.user_id===m.user_id).map(p=>p.project_id),...tasks.map(t=>t.project_id).filter(Boolean) as string[]]);
  const projList=[...projIds].map(id=>proj.get(id)).filter(p=>p&&!p.archived_at).map(p=>({id:p!.id,name:p!.name,color:p!.color,
   done:done.filter(t=>t.project_id===p!.id).length,open:open.filter(t=>t.project_id===p!.id).length})).sort((a,b)=>b.done-a.done||b.open-a.open);
  const calls=callRows.filter(c=>c.user_id===m.user_id);
  const callMin=Math.round(calls.reduce((s,c)=>{const end=c.left_at??c.seen_at;return s+(end&&c.joined_at?Math.max(0,new Date(end).getTime()-new Date(c.joined_at).getTime()):0);},0)/60000);
  const mine=docs.filter(d=>d.owner_id===m.user_id);
  const name=(id:string|null)=>id?proj.get(id)?.name??'':'';
  return {user_id:m.user_id,name:m.display_name,title:m.title,last_seen_at:m.last_seen_at,
   tasks:{open:open.length,inProgress:open.filter(t=>t.status==='in_progress').length,review:open.filter(t=>t.status==='in_review').length,done:done.length,overdue:overdue.length,
    onTime:withDue.length-late.length,late:late.length,created:created.filter(c=>c.created_by===m.user_id).length},
   projects:projList,
   work:{docs:mine.filter(d=>d.kind==='doc').length,sheets:mine.filter(d=>d.kind==='sheet').length,forms:mine.filter(d=>d.kind==='form').length,edits:versions.filter(v=>v.created_by===m.user_id).length,files:files.filter(f=>f.owner_id===m.user_id).length},
   activity:{messages:msgCounts[i],calls:calls.length,callMinutes:callMin},
   meetings:(()=>{const mine=new Set(meetPeople.filter(x=>x.user_id===m.user_id).map(x=>x.meeting_id)),runs=meetRuns.filter(r=>r.meeting&&(mine.has(r.meeting_id)||r.meeting.organizer_id===m.user_id));
    return {count:runs.length,hosted:runs.filter(r=>r.meeting!.organizer_id===m.user_id).length,minutes:runs.reduce((s,r)=>s+r.meeting!.duration_min,0)};})(),
   time:(()=>{const es=entries.filter(e=>e.user_id===m.user_id),arr=es.filter(e=>e.start_diff_min!=null).map(e=>e.start_diff_min!),late=arr.filter(d=>d>grace);
    // the day's last clock-out decides whether they left early
    const lastOut=new Map<string,{at:string;diff:number|null}>();for(const e of es)if(e.clock_out){const k=dayKey(e.clock_in),o=lastOut.get(k);if(!o||e.clock_out>o.at)lastOut.set(k,{at:e.clock_out,diff:e.end_diff_min});}
    const plannedIds=new Set(es.flatMap(e=>(e.plan??[]).map(p=>p.task_id))),wraps=es.flatMap(e=>e.wrapup??[]).filter(w=>w.planned&&w.task_id&&plannedIds.has(w.task_id));
    return {days:new Set(es.map(e=>dayKey(e.clock_in))).size,onTime:arr.filter(d=>d>=0&&d<=grace).length,early:arr.filter(d=>d<0).length,late:late.length,
     avgLate:late.length?Math.round(late.reduce((a,b)=>a+b,0)/late.length):0,leftEarly:[...lastOut.values()].filter(o=>(o.diff??0)>0).length,
     planned:plannedIds.size,done:wraps.filter(w=>w.action==='done').length,moved:wraps.filter(w=>w.action==='moved').length,notDone:wraps.filter(w=>w.action==='not_done').length};})(),
   doneList:done.slice(0,12).map(t=>({id:t.id,title:t.title,project:name(t.project_id),at:doneAt(t),late:!!t.due_at&&lagosDay(doneAt(t))>t.due_at})),
   overdueList:overdue.slice(0,12).map(t=>({id:t.id,title:t.title,project:name(t.project_id),due:t.due_at!})),
  };
 });
 // Team totals count each task once, however many people share it, and leave out people who only oversee.
 const teamIds=new Set(team.map(m=>m.user_id)),shared=new Map<string,Task>();
 for(const a of assign){if(a.auto||!a.task||!teamIds.has(a.user_id))continue;shared.set(a.task.id,a.task);}
 const all_=[...shared.values()],tOpen=all_.filter(t=>t.status!=='done'),tDone=all_.filter(t=>t.status==='done'&&inPeriod(doneAt(t))),tDue=tDone.filter(t=>t.due_at),tLate=tDue.filter(t=>lagosDay(doneAt(t))>t.due_at!);
 const teamTotals={done:tDone.length,open:tOpen.length,inProgress:tOpen.filter(t=>t.status==='in_progress').length,overdue:tOpen.filter(t=>t.due_at&&t.due_at<today).length,onTime:tDue.length-tLate.length,late:tLate.length};
 return Response.json({period,since,people,team:teamTotals});
}

// A failed read must show as an error, never as a page full of zeros.
export async function POST(request:Request){
 try{return await run(request);}catch(e){return fail(`Could not load Performance: ${(e as Error).message}`,500);}
}
