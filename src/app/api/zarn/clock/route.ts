import {z} from 'zod';
import {serviceClient} from '@/lib/supabase/server';
import {zarnMember} from '@/lib/zarn-server';
import {ENTRY_COLUMNS,MAX_ENTRY_HOURS,addDays,checkEntry,cleanLoc,clockTime,dayKey,dayStartIso,mapLink,weekStart,workedSeconds,isStale,type ClockSettings,type Entry} from '@/lib/zarn-clock';
// Clock in. Every time comes from this server's clock, never the phone's. A person reads their own entries; admins and roles that oversee
// (the ones switched to "add to every task", like HR and Operations) can also see everyone's. Only admins change the settings.
export const runtime='nodejs';
const fail=(error:string,status=400)=>Response.json({error},{status});
type Svc=ReturnType<typeof serviceClient>;
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const loc=z.object({lat:z.number().optional(),lng:z.number().optional(),acc:z.number().optional(),status:z.string().optional()}).optional();
const actions=z.discriminatedUnion('action',[
 z.object({action:z.literal('status')}),
 z.object({action:z.literal('in'),loc,note:z.string().max(300).optional()}),
 z.object({action:z.literal('out'),loc,note:z.string().max(300).optional()}),
 z.object({action:z.literal('break'),on:z.boolean()}),
 z.object({action:z.literal('team')}),
 z.object({action:z.literal('entries'),user_id:z.string().uuid(),from:day,to:day}),
 z.object({action:z.literal('edit'),id:z.string().uuid(),clock_in:z.string().max(40),clock_out:z.string().max(40).nullable(),reason:z.string().trim().min(3).max(300)}),
 z.object({action:z.literal('member_hours'),user_id:z.string().uuid(),day_hours:z.number().min(1).max(24).nullable()}),
 z.object({action:z.literal('settings'),location_mode:z.enum(['off','record']),day_hours:z.number().min(1).max(24)}),
]);
type Me=NonNullable<Awaited<ReturnType<typeof zarnMember>>>;
const sees=async(db:Svc,me:Me)=>{
 if(me.zarnAdmin)return true;
 const {data}=await db.from('zarn_member_roles').select('role:zarn_roles(auto_assign)').eq('user_id',me.user_id);
 return (data??[]).some(r=>(r.role as unknown as {auto_assign:boolean}|null)?.auto_assign);
};
const settingsOf=async(db:Svc,userId?:string):Promise<ClockSettings>=>{
 const {data}=await db.from('zarn_time_settings').select('location_mode,day_hours').eq('id',true).maybeSingle();
 const def=Number(data?.day_hours??8);
 // a personal figure, if an admin set one (ignored if that table isn't there yet)
 const own=userId?(await db.from('zarn_time_member_hours').select('day_hours').eq('user_id',userId).maybeSingle()).data:null;
 return {location_mode:(data?.location_mode as 'off'|'record')??'off',day_hours:own?Number(own.day_hours):def,default_hours:def};
};
const openOf=async(db:Svc,userId:string)=>((await db.from('zarn_time_entries').select(ENTRY_COLUMNS).eq('user_id',userId).is('clock_out',null).maybeSingle()).data as Entry|null)??null;
// What the clock button and the Time page need: the open entry, this week's entries, and the settings.
async function status(db:Svc,me:Me){
 const now=Date.now(),from=dayStartIso(weekStart(dayKey(now)));
 const [open,{data:week},settings,canSeeAll]=await Promise.all([
  openOf(db,me.user_id),
  db.from('zarn_time_entries').select(ENTRY_COLUMNS).eq('user_id',me.user_id).gte('clock_in',from).order('clock_in',{ascending:false}).limit(300),
  settingsOf(db,me.user_id),sees(db,me),
 ]);
 return Response.json({now,open,week:(week??[]) as Entry[],settings,canSeeAll,admin:me.zarnAdmin});
}
const iso=(v:string)=>{const t=Date.parse(v);return Number.isFinite(t)?new Date(t).toISOString():null;};

export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return fail('Invalid origin',403);
 const me=await zarnMember();if(!me||me.account_type==='guest')return fail('Sign in first.',401);
 const parsed=actions.safeParse(await request.json().catch(()=>null));if(!parsed.success)return fail('Invalid request');
 const b=parsed.data,db=serviceClient(),nowIso=new Date().toISOString();

 if(b.action==='status')return status(db,me);

 if(b.action==='in'){
  const settings=await settingsOf(db);
  const row={user_id:me.user_id,clock_in:nowIso,note:(b.note??'').trim(),in_loc:settings.location_mode==='record'?cleanLoc(b.loc):null};
  const {error}=await db.from('zarn_time_entries').insert(row);
  // Already clocked in (a second tap, or another device): keep the first entry.
  if(error&&error.code!=='23505')return fail('Could not clock you in. Try again.');
  return status(db,me);
 }
 if(b.action==='out'){
  const open=await openOf(db,me.user_id);
  if(open){
   if(Date.now()-Date.parse(open.clock_in)>MAX_ENTRY_HOURS*36e5)return fail('This session has been open for over 24 hours, so the time may be wrong. Tap the pencil on it, set the time you really finished, and it will close.');
   const settings=await settingsOf(db);
   const brk=open.break_started_at?Math.max(0,Math.round((Date.now()-Date.parse(open.break_started_at))/1000)):0;
   const note=(b.note??'').trim()||open.note;
   const {error}=await db.from('zarn_time_entries').update({clock_out:nowIso,break_seconds:open.break_seconds+brk,break_started_at:null,note,out_loc:settings.location_mode==='record'?cleanLoc(b.loc):null}).eq('id',open.id).is('clock_out',null);
   if(error)return fail('Could not clock you out. Try again.');
  }
  return status(db,me);
 }
 if(b.action==='break'){
  const open=await openOf(db,me.user_id);if(!open)return fail('Clock in first.');
  // the extra conditions make a double tap (or two devices) count the break once
  if(b.on&&!open.break_started_at)await db.from('zarn_time_entries').update({break_started_at:nowIso}).eq('id',open.id).is('break_started_at',null).is('clock_out',null);
  if(!b.on&&open.break_started_at)await db.from('zarn_time_entries').update({break_started_at:null,break_seconds:open.break_seconds+Math.max(0,Math.round((Date.now()-Date.parse(open.break_started_at))/1000))}).eq('id',open.id).eq('break_started_at',open.break_started_at).is('clock_out',null);
  return status(db,me);
 }

 if(b.action==='member_hours'){
  if(!me.zarnAdmin)return fail('Only a ZARN admin can set a person\'s hours.',403);
  const {error}=b.day_hours===null?await db.from('zarn_time_member_hours').delete().eq('user_id',b.user_id):await db.from('zarn_time_member_hours').upsert({user_id:b.user_id,day_hours:b.day_hours,updated_by:me.user_id,updated_at:nowIso});
  return error?fail('Could not save that person\'s hours.'):Response.json({ok:true});
 }
 if(b.action==='settings'){
  if(!me.zarnAdmin)return fail('Only a ZARN admin can change the clock settings.',403);
  const {error}=await db.from('zarn_time_settings').update({location_mode:b.location_mode,day_hours:b.day_hours,updated_by:me.user_id,updated_at:nowIso}).eq('id',true);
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
 const {error}=await db.from('zarn_time_entries').update({clock_in:cin,clock_out:cout,...(cout?{break_started_at:null}:{}),...(span!==null&&brk>span?{break_seconds:span}:{break_seconds:brk}),edited_by:me.user_id,edited_at:nowIso,edit_reason:b.reason}).eq('id',entry.id);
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
 const lines=[['Name','Date','Clock in','Clock out','Break (min)','Hours worked','Note','Edited','Edit reason','Location at clock in'].join(',')];
 for(const e of (rows??[]) as Entry[]){
  lines.push([names.get(e.user_id)??'',dayKey(e.clock_in),clockTime(e.clock_in),e.clock_out?clockTime(e.clock_out):'still in',Math.round(e.break_seconds/60),(workedSeconds(e,now)/3600).toFixed(2),e.note,e.edited_at?'yes':'',e.edit_reason??'',mapLink(e.in_loc)??''].map(cell).join(','));
 }
 return new Response(lines.join('\r\n'),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="time-${from}-to-${to}.csv"`,'Cache-Control':'private, no-store'}});
}
