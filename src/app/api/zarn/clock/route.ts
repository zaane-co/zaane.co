import {z} from 'zod';
import {serviceClient} from '@/lib/supabase/server';
import {zarnMember} from '@/lib/zarn-server';
import {ENTRY_COLUMNS,MAX_ENTRY_HOURS,awaySince,addDays,type DueTask,type Wrap,checkEntry,cleanLoc,clockTime,dayKey,dayStartIso,mapLink,weekStart,workedSeconds,isStale,localMinutes,hmMinutes,type PlanItem,type ClockSettings,type Entry} from '@/lib/zarn-clock';
// Clock in. Every time comes from this server's clock, never the phone's. A person reads their own entries; admins and roles that oversee
// (the ones switched to "add to every task", like HR and Operations) can also see everyone's. Only admins change the settings.
export const runtime='nodejs';
const fail=(error:string,status=400)=>Response.json({error},{status});
type Svc=ReturnType<typeof serviceClient>;
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const loc=z.object({lat:z.number().optional(),lng:z.number().optional(),acc:z.number().optional(),status:z.string().optional()}).optional();
const actions=z.discriminatedUnion('action',[
 z.object({action:z.literal('status')}),
 z.object({action:z.literal('ping')}),
 z.object({action:z.literal('in'),loc,note:z.string().max(300).optional(),plan:z.object({ids:z.array(z.string().uuid()).max(30),add:z.array(z.string().trim().min(2).max(200)).max(20)}).optional()}),
 z.object({action:z.literal('plan_tasks')}),
 z.object({action:z.literal('out'),loc,note:z.string().max(300).optional(),skipped:z.boolean().optional(),wrapup:z.array(z.object({task_id:z.string().uuid(),action:z.enum(['done','moved','not_done']),note:z.string().trim().max(300).optional(),date:day.optional()})).max(50).optional()}),
 z.object({action:z.literal('wrapup_tasks')}),
 z.object({action:z.literal('review'),id:z.string().uuid(),status:z.enum(['approved','queried']),note:z.string().trim().max(300).optional()}),
 z.object({action:z.literal('approvers'),role_ids:z.array(z.string().uuid()).max(50)}),
 z.object({action:z.literal('break'),on:z.boolean()}),
 z.object({action:z.literal('team')}),
 z.object({action:z.literal('entries'),user_id:z.string().uuid(),from:day,to:day}),
 z.object({action:z.literal('edit'),id:z.string().uuid(),clock_in:z.string().max(40),clock_out:z.string().max(40).nullable(),reason:z.string().trim().min(3).max(300)}),
 z.object({action:z.literal('member_hours'),user_id:z.string().uuid(),day_hours:z.number().min(1).max(24).nullable()}),
 z.object({action:z.literal('settings'),location_mode:z.enum(['off','record']),away_mode:z.enum(['off','pause']),day_hours:z.number().min(1).max(24),plan_mode:z.enum(['off','required']).optional(),plan_min:z.number().int().min(1).max(20).optional(),work_start:z.string().regex(/^\d{2}:\d{2}$/).optional(),work_end:z.string().regex(/^\d{2}:\d{2}$/).optional(),grace_min:z.number().int().min(0).max(180).optional()}),
]);
type Me=NonNullable<Awaited<ReturnType<typeof zarnMember>>>;
// Who can see everyone's time (admins, the roles that oversee, and the approver roles) and who can approve it (admins and the approver roles an admin picked).
const access=async(db:Svc,me:Me)=>{
 if(me.zarnAdmin)return {sees:true,approve:true};
 const [{data},{data:ap}]=await Promise.all([db.from('zarn_member_roles').select('role_id,role:zarn_roles(auto_assign)').eq('user_id',me.user_id),db.from('zarn_time_approver_roles').select('role_id')]);
 const ids=new Set((ap??[]).map(a=>a.role_id as string)),approve=(data??[]).some(r=>ids.has(r.role_id as string));
 return {sees:approve||(data??[]).some(r=>(r.role as unknown as {auto_assign:boolean}|null)?.auto_assign),approve};
};
const sees=async(db:Svc,me:Me)=>(await access(db,me)).sees;
// Tasks assigned to this person (not the ones added to everybody's list automatically) that are due today or earlier and not done.
async function dueTasks(db:Svc,userId:string,today:string):Promise<DueTask[]>{
 let a=await db.from('zarn_task_assignees').select('task_id').eq('user_id',userId).eq('auto',false).limit(2000);
 if(a.error)a=await db.from('zarn_task_assignees').select('task_id').eq('user_id',userId).limit(2000);
 const ids=(a.data??[]).map(r=>r.task_id as string),out:DueTask[]=[];
 for(let i=0;i<ids.length;i+=100){
  const {data}=await db.from('zarn_tasks').select('id,title,due_at,status').in('id',ids.slice(i,i+100)).neq('status','done').not('due_at','is',null).lte('due_at',today);
  out.push(...((data??[]) as DueTask[]));
 }
 return out.sort((x,y)=>(x.due_at??'').localeCompare(y.due_at??'')).slice(0,30);
}
const settingsOf=async(db:Svc,userId?:string):Promise<ClockSettings>=>{
 // '*' so the clock keeps working before newer columns exist
 const {data}=await db.from('zarn_time_settings').select('*').eq('id',true).maybeSingle();
 const def=Number(data?.day_hours??8);
 const approver_roles=((await db.from('zarn_time_approver_roles').select('role_id')).data??[]).map(r=>r.role_id as string);
 // a personal figure, if an admin set one (ignored if that table isn't there yet)
 const own=userId?(await db.from('zarn_time_member_hours').select('day_hours').eq('user_id',userId).maybeSingle()).data:null;
 return {location_mode:(data?.location_mode as 'off'|'record')??'off',day_hours:own?Number(own.day_hours):def,default_hours:def,away_mode:(data?.away_mode as 'off'|'pause')??'pause',approver_roles,
  plan_mode:data?.plan_mode==='required'?'required':'off',plan_min:Number(data?.plan_min??1),work_start:String(data?.work_start??'09:00').slice(0,5),work_end:String(data?.work_end??'17:00').slice(0,5),grace_min:Number(data?.grace_min??10)};
};
const openOf=async(db:Svc,userId:string)=>((await db.from('zarn_time_entries').select(ENTRY_COLUMNS).eq('user_id',userId).is('clock_out',null).maybeSingle()).data as Entry|null)??null;
// Every open task assigned to this person (not the "add to every task" ones), for picking the day's plan. Due today or earlier first.
async function openTasks(db:Svc,userId:string):Promise<DueTask[]>{
 const ids=((await db.from('zarn_task_assignees').select('task_id').eq('user_id',userId).eq('auto',false).limit(2000)).data??[]).map(r=>r.task_id as string),out:DueTask[]=[];
 for(let i=0;i<ids.length;i+=100){const {data}=await db.from('zarn_tasks').select('id,title,due_at,status').in('id',ids.slice(i,i+100)).neq('status','done');out.push(...((data??[]) as DueTask[]));}
 return out.sort((x,y)=>(x.due_at??'9999').localeCompare(y.due_at??'9999')).slice(0,80);
}
// Today's entries for this person: the day's plan lives on the first one, and earlier wrap-ups say which planned tasks are already answered.
const todayEntries=async(db:Svc,userId:string)=>((await db.from('zarn_time_entries').select(ENTRY_COLUMNS).eq('user_id',userId).gte('clock_in',dayStartIso(dayKey(Date.now()))).order('clock_in')).data??[]) as Entry[];
// The planned tasks still to account for today, plus anything due today or earlier, each once.
async function wrapList(db:Svc,userId:string){
 const today=dayKey(Date.now()),entries=await todayEntries(db,userId);
 const plan:PlanItem[]=entries.flatMap(e=>e.plan??[]),answered=new Set(entries.flatMap(e=>(e.wrapup??[]).map(w=>w.task_id).filter(Boolean) as string[]));
 const pids=[...new Set(plan.map(p=>p.task_id))].filter(id=>!answered.has(id));
 const rows=pids.length?((await db.from('zarn_tasks').select('id,title,due_at,status').in('id',pids)).data??[]) as DueTask[]:[];
 const doneAlready=rows.filter(t=>t.status==='done'),ask=new Map<string,DueTask>(rows.filter(t=>t.status!=='done').map(t=>[t.id,{...t,planned:true}]));
 for(const t of await dueTasks(db,userId,today))if(!ask.has(t.id)&&!answered.has(t.id))ask.set(t.id,t);
 return {tasks:[...ask.values()],doneAlready};
}
// What the clock button and the Time page need: the open entry, this week's entries, and the settings.
async function status(db:Svc,me:Me){
 const now=Date.now(),from=dayStartIso(weekStart(dayKey(now)));
 const [open,{data:week},settings,acc]=await Promise.all([
  openOf(db,me.user_id),
  db.from('zarn_time_entries').select(ENTRY_COLUMNS).eq('user_id',me.user_id).gte('clock_in',from).order('clock_in',{ascending:false}).limit(300),
  settingsOf(db,me.user_id),access(db,me),
 ]);
 return Response.json({now,open,week:(week??[]) as Entry[],settings,canSeeAll:acc.sees,canApprove:acc.approve,admin:me.zarnAdmin});
}
// Check-in from the open app: any quiet stretch since the last one is kept as away time (unless they were on a break, which is already left out).
async function settle(db:Svc,open:Entry|null,nowIso:string){
 if(!open)return;
 if((await settingsOf(db)).away_mode!=='pause')return;
 const ref=open.last_seen_at??open.clock_in,away=open.break_started_at?0:awaySince(Date.parse(ref),Date.parse(nowIso));
 const q=db.from('zarn_time_entries').update({last_seen_at:nowIso,away_seconds:(open.away_seconds??0)+away}).eq('id',open.id).is('clock_out',null);
 await (open.last_seen_at?q.eq('last_seen_at',open.last_seen_at):q.is('last_seen_at',null));
}
const iso=(v:string)=>{const t=Date.parse(v);return Number.isFinite(t)?new Date(t).toISOString():null;};

export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return fail('Invalid origin',403);
 const me=await zarnMember();if(!me||me.account_type==='guest')return fail('Sign in first.',401);
 const parsed=actions.safeParse(await request.json().catch(()=>null));if(!parsed.success)return fail('Invalid request');
 const b=parsed.data,db=serviceClient(),nowIso=new Date().toISOString();

 if(b.action==='status')return status(db,me);
 if(b.action==='ping'){await settle(db,await openOf(db,me.user_id),nowIso);return status(db,me);}

 if(b.action==='in'){
  const settings=await settingsOf(db),now=Date.now(),today=dayKey(now),earlier=await todayEntries(db,me.user_id);
  const first=!earlier.length,hasPlan=earlier.some(e=>e.plan?.length);
  let plan:PlanItem[]|null=null;
  // The day's first clock-in needs a plan when an admin has made it required; later sessions that day carry on with it.
  if(settings.plan_mode==='required'&&!hasPlan){
   const ids=[...new Set(b.plan?.ids??[])],add=(b.plan?.add??[]).filter(Boolean);
   if(ids.length+add.length<settings.plan_min)return fail(`Plan at least ${settings.plan_min} task${settings.plan_min===1?'':'s'} for today before clocking in.`);
   const mine=new Map((await openTasks(db,me.user_id)).map(t=>[t.id,t]));
   if(ids.some(id=>!mine.has(id)))return fail('One of those tasks is no longer on your list. Reload and try again.');
   plan=ids.map(id=>({task_id:id,title:mine.get(id)!.title.slice(0,120)}));
   for(const title of add){
    const {data,error}=await db.from('zarn_tasks').insert({title,status:'todo',due_at:today,project_id:null,created_by:me.user_id,position:now/1000}).select('id').single();
    if(error||!data)return fail('Could not add your new tasks. Try again.');
    await db.from('zarn_task_assignees').insert({task_id:data.id,user_id:me.user_id,project_id:null});
    plan.push({task_id:data.id as string,title:title.slice(0,120)});
   }
  }
  const row={user_id:me.user_id,clock_in:nowIso,note:(b.note??'').trim(),in_loc:settings.location_mode==='record'?cleanLoc(b.loc):null,last_seen_at:nowIso,
   plan,start_diff_min:first?localMinutes(now)-hmMinutes(settings.work_start):null};
  const {error}=await db.from('zarn_time_entries').insert(row);
  // Already clocked in (a second tap, or another device): keep the first entry.
  if(error&&error.code!=='23505')return fail('Could not clock you in. Try again.');
  return status(db,me);
 }
 if(b.action==='out'){
  const open=await openOf(db,me.user_id);
  if(open){
   // Left running for days: with "count time only while ZARN is open" the hours spent away are already left out, so it can simply be closed.
   // Without that setting nothing says how long they really worked, so an admin has to correct it first.
   if(Date.now()-Date.parse(open.clock_in)>MAX_ENTRY_HOURS*36e5&&(await settingsOf(db)).away_mode!=='pause')return fail('This session has been open for over 24 hours, so the time may be wrong. Ask an admin to correct it.');
   await settle(db,open,nowIso);
   const settings=await settingsOf(db);
   const today=dayKey(Date.now()),{tasks:due,doneAlready}=await wrapList(db,me.user_id),byId=new Map(due.map(t=>[t.id,t]));
   // With a required plan every task on the list must be answered; otherwise people may skip, as before.
   if(settings.plan_mode==='required'&&due.some(t=>!(b.wrapup??[]).some(w=>w.task_id===t.id)))return fail('Say what happened to every task before clocking out.');
   const wrap:Wrap[]=doneAlready.map(t=>({task_id:t.id,title:t.title.slice(0,120),action:'done' as const,planned:true}));
   for(const w of b.wrapup??[]){
    const t=byId.get(w.task_id);if(!t)return fail('One of those tasks is no longer on your list. Reload and try again.');
    if(w.action==='moved'&&(!w.date||w.date<=today))return fail('Pick a day after today for a task you are moving.');
    if(w.action==='not_done'&&(w.note??'').length<3)return fail('Say why a task was not done.');
    wrap.push({task_id:t.id,title:t.title.slice(0,120),action:w.action,...(t.planned?{planned:true}:{}),...(w.note?{note:w.note}:{}),...(w.date?{date:w.date}:{})});
   }
   const brk=open.break_started_at?Math.max(0,Math.round((Date.now()-Date.parse(open.break_started_at))/1000)):0;
   const note=(b.note??'').trim()||open.note;
   const {error}=await db.from('zarn_time_entries').update({clock_out:nowIso,break_seconds:open.break_seconds+brk,break_started_at:null,note,out_loc:settings.location_mode==='record'?cleanLoc(b.loc):null,wrapup:wrap.length?wrap:null,wrapup_skipped:settings.plan_mode!=='required'&&!!b.skipped&&!wrap.length&&due.length>0,end_diff_min:hmMinutes(settings.work_end)-localMinutes(Date.now())}).eq('id',open.id).is('clock_out',null);
   if(error)return fail('Could not clock you out. Try again.');
   // the answers take effect on the tasks (best effort: the clock-out itself is already saved)
   for(const w of b.wrapup??[]){
    if(w.action==='done')await db.from('zarn_tasks').update({status:'done'}).eq('id',w.task_id);
    else if(w.action==='moved'&&w.date)await db.from('zarn_tasks').update({due_at:w.date}).eq('id',w.task_id);
   }
  }
  return status(db,me);
 }
 if(b.action==='break'){
  const open=await openOf(db,me.user_id);if(!open)return fail('Clock in first.');
  await settle(db,open,nowIso);
  // the extra conditions make a double tap (or two devices) count the break once
  if(b.on&&!open.break_started_at)await db.from('zarn_time_entries').update({break_started_at:nowIso}).eq('id',open.id).is('break_started_at',null).is('clock_out',null);
  if(!b.on&&open.break_started_at)await db.from('zarn_time_entries').update({break_started_at:null,break_seconds:open.break_seconds+Math.max(0,Math.round((Date.now()-Date.parse(open.break_started_at))/1000))}).eq('id',open.id).eq('break_started_at',open.break_started_at).is('clock_out',null);
  return status(db,me);
 }

 if(b.action==='wrapup_tasks')return Response.json(await wrapList(db,me.user_id));
 if(b.action==='plan_tasks'){
  const settings=await settingsOf(db),needed=settings.plan_mode==='required'&&!(await todayEntries(db,me.user_id)).some(e=>e.plan?.length);
  if(!needed)return Response.json({needed,min:settings.plan_min,tasks:[],carried:[],today:dayKey(Date.now())});
  // What the person moved on or did not finish at their last clock-out, before today, comes back to the top.
  const tasks=await openTasks(db,me.user_id),open=new Set(tasks.map(t=>t.id));
  const {data:last}=await db.from('zarn_time_entries').select('wrapup').eq('user_id',me.user_id).lt('clock_in',dayStartIso(dayKey(Date.now()))).not('wrapup','is',null).order('clock_in',{ascending:false}).limit(1).maybeSingle();
  const carried=[...new Set(((last?.wrapup??[]) as {task_id:string;action:string}[]).filter(w=>w.action!=='done').map(w=>w.task_id))].filter(id=>open.has(id));
  return Response.json({needed,min:settings.plan_min,tasks,carried,today:dayKey(Date.now())});
 }
 if(b.action==='review'){
  if(!(await access(db,me)).approve)return fail('Only admins and the roles chosen to approve time can do this.',403);
  const {data:e}=await db.from('zarn_time_entries').select('id,user_id,clock_out').eq('id',b.id).maybeSingle();
  if(!e)return fail('That entry no longer exists.',404);
  if(e.user_id===me.user_id)return fail('Someone else has to review your own time.',403);
  if(!e.clock_out)return fail('Wait until they have clocked out.');
  if(b.status==='queried'&&(b.note??'').length<3)return fail('Say what the question is.');
  const {error}=await db.from('zarn_time_entries').update({review_status:b.status,review_note:b.status==='queried'?b.note:null,reviewed_by:me.user_id,reviewed_at:nowIso}).eq('id',b.id);
  return error?fail('Could not save that.'):Response.json({ok:true});
 }
 if(b.action==='approvers'){
  if(!me.zarnAdmin)return fail('Only a ZARN admin can choose who approves time.',403);
  const del=await db.from('zarn_time_approver_roles').delete().neq('role_id','00000000-0000-0000-0000-000000000000');
  if(del.error)return fail('Could not save that.');
  if(b.role_ids.length){const {error}=await db.from('zarn_time_approver_roles').insert(b.role_ids.map(role_id=>({role_id})));if(error)return fail('Could not save that.');}
  return status(db,me);
 }
 if(b.action==='member_hours'){
  if(!me.zarnAdmin)return fail('Only a ZARN admin can set a person\'s hours.',403);
  const {error}=b.day_hours===null?await db.from('zarn_time_member_hours').delete().eq('user_id',b.user_id):await db.from('zarn_time_member_hours').upsert({user_id:b.user_id,day_hours:b.day_hours,updated_by:me.user_id,updated_at:nowIso});
  return error?fail('Could not save that person\'s hours.'):Response.json({ok:true});
 }
 if(b.action==='settings'){
  if(!me.zarnAdmin)return fail('Only a ZARN admin can change the clock settings.',403);
  const {error}=await db.from('zarn_time_settings').update({location_mode:b.location_mode,away_mode:b.away_mode,day_hours:b.day_hours,...(b.plan_mode?{plan_mode:b.plan_mode}:{}),...(b.plan_min?{plan_min:b.plan_min}:{}),...(b.work_start?{work_start:b.work_start}:{}),...(b.work_end?{work_end:b.work_end}:{}),...(b.grace_min!=null?{grace_min:b.grace_min}:{}),updated_by:me.user_id,updated_at:nowIso}).eq('id',true);
  if(!error&&b.away_mode==='off')await db.from('zarn_time_entries').update({last_seen_at:null}).is('clock_out',null);
  return error?fail('Could not save the settings.'):status(db,me);
 }

 if(b.action==='team'){
  if(!await sees(db,me))return fail('This is for admins and the roles that oversee the team.',403);
  const now=Date.now(),today=dayKey(now),from=dayStartIso(weekStart(today));
  const [{data:members},{data:week},{data:open},{data:hrs}]=await Promise.all([
   db.from('zarn_members').select('user_id,display_name,title,account_type,deactivated_at').order('display_name'),
   db.from('zarn_time_entries').select(ENTRY_COLUMNS).gte('clock_in',from).order('clock_in',{ascending:false}).limit(5000),
   db.from('zarn_time_entries').select(ENTRY_COLUMNS).is('clock_out',null),
   db.from('zarn_time_member_hours').select('user_id,day_hours'),
  ]);
  const own=new Map((hrs??[]).map(h=>[h.user_id as string,Number(h.day_hours)]));
  const dflt=(await settingsOf(db)).default_hours;
  const entries=[...new Map([...(week??[]),...(open??[])].map(e=>[(e as Entry).id,e as Entry])).values()];
  const people=(members??[]).filter(m=>m.account_type==='member'&&!m.deactivated_at).map(m=>{
   const mine=entries.filter(e=>e.user_id===m.user_id),cur=mine.find(e=>!e.clock_out)??null,last=mine.filter(e=>e.clock_out).sort((a,c)=>c.clock_out!.localeCompare(a.clock_out!))[0]??null;
   return {user_id:m.user_id,hours:own.get(m.user_id)??dflt,custom:own.has(m.user_id),name:m.display_name,title:m.title,state:cur?(cur.break_started_at?'break':'in'):'out',since:cur?.clock_in??null,stale:cur?isStale(cur,now):false,lastOut:last?.clock_out??null,
    todaySeconds:mine.filter(e=>dayKey(e.clock_in)===today).reduce((s,e)=>s+workedSeconds(e,now),0),weekSeconds:mine.filter(e=>e.clock_in>=from).reduce((s,e)=>s+workedSeconds(e,now),0),inLoc:cur?.in_loc??null};
  });
  return Response.json({now,people,settings:await settingsOf(db)});
 }

 if(b.action==='entries'){
  if(b.user_id!==me.user_id&&!await sees(db,me))return fail('Not allowed.',403);
  const {data}=await db.from('zarn_time_entries').select(ENTRY_COLUMNS).eq('user_id',b.user_id).gte('clock_in',dayStartIso(b.from)).lt('clock_in',dayStartIso(addDays(b.to,1))).order('clock_in',{ascending:false}).limit(500);
  return Response.json({now:Date.now(),entries:(data??[]) as Entry[]});
 }

 // edit: fix a forgotten or wrong clock-in or clock-out. The reason is kept with the entry, and the entry shows as edited.
 const {data:cur}=await db.from('zarn_time_entries').select(ENTRY_COLUMNS).eq('id',b.id).maybeSingle();
 if(!cur)return fail('That entry no longer exists.',404);
 const entry=cur as Entry;
 const mine=entry.user_id===me.user_id;
 if(!me.zarnAdmin&&!(mine&&Date.now()-Date.parse(entry.clock_in)<=14*864e5))return fail(mine?'Entries older than 14 days can only be changed by an admin.':'Only an admin can change someone else’s time.',403);
 const cin=iso(b.clock_in),cout=b.clock_out===null?null:iso(b.clock_out);
 if(!cin||(b.clock_out!==null&&!cout))return fail('Those times are not valid.');
 if(cout===null&&entry.clock_out)return fail('A finished entry needs a clock-out time.');
 if(!me.zarnAdmin&&Date.now()-Date.parse(cin)>14*864e5)return fail('You can only move an entry within the last 14 days. An admin can change older ones.');
 const around=Date.parse(cin);
 const {data:others}=await db.from('zarn_time_entries').select('id,clock_in,clock_out').eq('user_id',entry.user_id).neq('id',entry.id).gte('clock_in',new Date(around-3*864e5).toISOString()).lte('clock_in',new Date(around+3*864e5).toISOString());
 const problem=checkEntry(Date.parse(cin),cout?Date.parse(cout):null,Date.now(),(others??[]) as {clock_in:string;clock_out:string|null}[]);
 if(problem)return fail(problem);
 const span=cout?Math.round((Date.parse(cout)-Date.parse(cin))/1000):null;
 // closing an entry that is on a break: the break ends when it ends
 const endBreak=cout&&!entry.clock_out&&entry.break_started_at?Math.max(0,Math.round((Date.parse(cout)-Date.parse(entry.break_started_at))/1000)):0;
 const brk=entry.break_seconds+endBreak;
 // keep the before and after of every correction; if that can't be kept, don't change the entry
 const {error:auditErr}=await db.from('zarn_time_edits').insert({entry_id:entry.id,user_id:entry.user_id,edited_by:me.user_id,old_in:entry.clock_in,old_out:entry.clock_out,new_in:cin,new_out:cout,reason:b.reason});
 if(auditErr)return fail('Could not record that change, so nothing was changed. Try again.');
 const {error}=await db.from('zarn_time_entries').update({clock_in:cin,clock_out:cout,away_seconds:0,last_seen_at:cout?null:nowIso,review_status:null,review_note:null,reviewed_by:null,reviewed_at:null,...(cout?{break_started_at:null}:{}),...(span!==null&&brk>span?{break_seconds:span}:{break_seconds:brk}),edited_by:me.user_id,edited_at:nowIso,edit_reason:b.reason}).eq('id',entry.id);
 return error?fail('Could not save that change.'):status(db,me);
}

// CSV for payroll: one row per entry, for a date range. Admins and overseeing roles only.
const cell=(v:string|number)=>{const s=String(v);const safe=/^[=+\-@\t\r]/.test(s)?`'${s}`:s;return /[",\n]/.test(safe)?`"${safe.replace(/"/g,'""')}"`:safe;};
export async function GET(request:Request){
 const me=await zarnMember();if(!me||me.account_type==='guest')return fail('Sign in first.',401);
 const db=serviceClient();if(!await sees(db,me))return fail('Not allowed.',403);
 const q=new URL(request.url).searchParams,from=q.get('from')??'',to=q.get('to')??'';
 if(!day.safeParse(from).success||!day.safeParse(to).success||from>to)return fail('Choose a start and end date.');
 const [{data:members},{data:rows}]=await Promise.all([
  db.from('zarn_members').select('user_id,display_name'),
  db.from('zarn_time_entries').select(ENTRY_COLUMNS).gte('clock_in',dayStartIso(from)).lt('clock_in',dayStartIso(addDays(to,1))).order('clock_in').limit(20000),
 ]);
 const names=new Map((members??[]).map(m=>[m.user_id as string,m.display_name as string]));
 const now=Date.now();
 const lines=[['Name','Date','Clock in','Clock out','Break (min)','Away (min)','Hours worked','Note','Edited','Edit reason','Review','Review note','Tasks not done','Location at clock in'].join(',')];
 for(const e of (rows??[]) as Entry[]){
  lines.push([names.get(e.user_id)??'',dayKey(e.clock_in),clockTime(e.clock_in),e.clock_out?clockTime(e.clock_out):'still in',Math.round(e.break_seconds/60),Math.round((e.away_seconds??0)/60),(workedSeconds(e,now)/3600).toFixed(2),e.note,e.edited_at?'yes':'',e.edit_reason??'',e.review_status??'',e.review_note??'',e.wrapup_skipped?'No wrap-up':(e.wrapup??[]).filter(w=>w.action==='not_done').map(w=>`${w.title} (${w.note??''})`).join('; '),mapLink(e.in_loc)??''].map(cell).join(','));
 }
 return new Response(lines.join('\r\n'),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="time-${from}-to-${to}.csv"`,'Cache-Control':'private, no-store'}});
}
