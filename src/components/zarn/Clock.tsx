'use client';
import {createContext,useCallback,useContext,useEffect,useMemo,useRef,useState} from 'react';
import Link from 'next/link';
import {Check,Clock as ClockIcon,Coffee,LogOut,MapPin,Play,Plus,TriangleAlert,X} from 'lucide-react';
import {Modal} from './Dialogs';
import {addDays,clockTime,fmtHM,fmtTimer,isStale,sumByDay,dayKey,workedSeconds,type ClockSettings,type DueTask,type Entry,type Loc} from '@/lib/zarn-clock';

// Clock in. One shared state for the clock button, the Home card and the Time page, kept fresh from the server
// (every minute, and whenever the app comes back to the front). The timer ticks on this device but is anchored to the server's clock.
export type ClockData={open:Entry|null;week:Entry[];settings:ClockSettings;canSeeAll:boolean;canApprove?:boolean;admin:boolean};
type Ctx={data:ClockData|null;busy:boolean;err:string;version:number;now:()=>number;call:(body:object)=>Promise<ClockData|null>;clockIn:(note?:string)=>Promise<void>;clockOut:(note?:string)=>Promise<void>;setBreak:(on:boolean)=>Promise<void>;refresh:()=>Promise<void>;wrapUi:React.ReactNode};
const C=createContext<Ctx|null>(null);
export const useClock=()=>useContext(C);

export async function clockApi<T=unknown>(body:object):Promise<{ok:boolean;data:T&{error?:string;now?:number}}>{
 try{const r=await fetch('/api/zarn/clock',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {ok:r.ok,data:await r.json().catch(()=>({}))};}
 catch{return {ok:false,data:{error:'No connection. Check your internet and try again.'} as T&{error?:string}};}
}
// Where the phone is, only asked when an admin has turned location on. A refusal or a weak signal never blocks clocking in; it is saved as such.
function place():Promise<Loc>{
 return new Promise(ok=>{
  if(!navigator.geolocation){ok({status:'unavailable'});return;}
  navigator.geolocation.getCurrentPosition(p=>ok({lat:p.coords.latitude,lng:p.coords.longitude,acc:p.coords.accuracy}),e=>ok({status:e.code===1?'denied':'unavailable'}),{timeout:8000,maximumAge:60000});
 });
}

export function ClockProvider({children}:{children:React.ReactNode}){
 const [data,setData]=useState<ClockData|null>(null),[busy,setBusy]=useState(false),[err,setErr]=useState(''),[version,setVersion]=useState(0);
 const offset=useRef(0);
 const apply=useCallback((d:ClockData&{now?:number})=>{if(typeof d.now==='number')offset.current=d.now-Date.now();setData({open:d.open,week:d.week,settings:d.settings,canSeeAll:d.canSeeAll,canApprove:d.canApprove,admin:d.admin});setVersion(v=>v+1);},[]);
 const call=useCallback(async(body:object)=>{
  const r=await clockApi<ClockData>(body);
  if(!r.ok||r.data.error){setErr(r.data.error??'Something went wrong. Try again.');return null;}
  setErr('');apply(r.data);return r.data;
 },[apply]);
 // every refresh here is the app being open, so it doubles as the check-in that keeps the clock counting
 const refresh=useCallback(async()=>{await call({action:'ping'});},[call]);
 // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the clock state from the server after the page opens
 useEffect(()=>{void refresh();const t=setInterval(()=>{if(document.visibilityState==='visible')void refresh();},60000);const v=()=>{if(document.visibilityState==='visible')void refresh();};document.addEventListener('visibilitychange',v);return()=>{clearInterval(t);document.removeEventListener('visibilitychange',v);};},[refresh]);
 const [wrap,setWrap]=useState<{tasks:DueTask[];doneAlready:DueTask[];note?:string}|null>(null);
 const [plan,setPlan]=useState<{tasks:DueTask[];carried?:string[];min:number;today:string;note?:string}|null>(null);
 const start=useCallback(async(note?:string,p?:{ids:string[];add:string[]})=>{setBusy(true);const loc=data?.settings.location_mode==='record'?await place():undefined;const d=await call({action:'in',note,loc,plan:p});setBusy(false);return !!d;},[call,data]);
 const finish=useCallback(async(note?:string,wrapup?:object[],skipped?:boolean)=>{setBusy(true);const loc=data?.settings.location_mode==='record'?await place():undefined;await call({action:'out',note,loc,wrapup,skipped});setBusy(false);},[call,data]);
 const run=useCallback(async(body:object)=>{setBusy(true);await call(body);setBusy(false);},[call]);
 const required=data?.settings.plan_mode==='required';
 const planUi=plan?<PlanDay tasks={plan.tasks} carried={plan.carried??[]} min={plan.min} today={plan.today} busy={busy} err={err} onClose={()=>setPlan(null)} onStart={async p=>{if(await start(plan.note,p))setPlan(null);}}/>:null;
 const wrapUi=planUi??(wrap?<WrapUp tasks={wrap.tasks} doneAlready={wrap.doneAlready} required={required} busy={busy} onClose={()=>setWrap(null)} onSkip={()=>{const n=wrap.note;setWrap(null);void finish(n,undefined,true);}} onDone={a=>{const n=wrap.note;setWrap(null);void finish(n,a);}}/>:null);
 const value=useMemo<Ctx>(()=>({data,busy,err,version,now:()=>Date.now()+offset.current,call,refresh,wrapUi,
  // the day's first clock-in asks for a plan when an admin has made it required
  clockIn:async note=>{setBusy(true);const r=await clockApi<{needed:boolean;min:number;tasks:DueTask[];carried?:string[];today:string}>({action:'plan_tasks'});setBusy(false);
   if(!r.ok||r.data.error){setErr(r.data.error??'Something went wrong. Try again.');return;}
   if(r.data.needed){setErr('');setPlan({tasks:r.data.tasks,carried:r.data.carried,min:r.data.min,today:r.data.today,note});return;}
   await start(note);},
  // before clocking out, ask about the planned tasks and anything due (with a required plan they can't skip)
  clockOut:async note=>{setBusy(true);const r=await clockApi<{tasks:DueTask[];doneAlready:DueTask[]}>({action:'wrapup_tasks'});setBusy(false);const tasks=r.ok?r.data.tasks??[]:[];if(!tasks.length){await finish(note);return;}setWrap({tasks,doneAlready:r.data.doneAlready??[],note});},
  setBreak:on=>run({action:'break',on})}),[data,busy,err,version,call,refresh,run,finish,start,wrapUi]);
 return <C.Provider value={value}>{children}</C.Provider>;
}

// The clock's pop-up (the wrap-up before clocking out). It has to sit inside the ZARN screen so it gets the app's colours.
export function ClockModals(){return <>{useClock()?.wrapUi}</>;}

// A clock that re-renders every second only while something is running.
export function useTick(active:boolean){const [,set]=useState(0);useEffect(()=>{if(!active)return;const t=setInterval(()=>set(n=>n+1),1000);return()=>clearInterval(t);},[active]);}

export function todaySeconds(c:Ctx){const now=c.now();return sumByDay(c.data?.week??[],now).get(dayKey(now))??0;}

// The main control: clock in, or the running timer with Break and Clock out. Used in the pop-up, on Home and on the Time page.
export function ClockPanel({compact}:{compact?:boolean}){
 const c=useClock();const open=c?.data?.open??null;useTick(!!open);
 const [note,setNote]=useState(''),[showNote,setShowNote]=useState(false);
 if(!c)return null;
 if(!c.data)return <p className="zck-muted">{c.err||'Loading…'}</p>;
 const now=c.now(),target=c.data.settings.day_hours*3600,today=todaySeconds(c),onBreak=!!open?.break_started_at,stale=open?isStale(open,now):false;
 const done=async()=>{await c.clockOut(note.trim()||undefined);setNote('');};
 const pct=Math.min(100,today/target*100);
 if(compact)return <div className="zck-mini">
  <div className="zck-mini-row">
   <div className="zck-mini-main">
    <div className="zck-state"><i className={open?(onBreak?'is-break':'is-in'):''}/>{open?(onBreak?'On break':'Working'):'Not clocked in'}{open&&<span className="zck-mini-since">since {clockTime(open.clock_in)}</span>}</div>
    {open?<div className="zck-mini-timer" aria-live="off">{fmtTimer(workedSeconds(open,now))}</div>:<div className="zck-mini-sub">Ready when you are</div>}
   </div>
   <div className="zck-mini-acts">
    {open?<>
     <button type="button" className="zn-btn" disabled={c.busy} onClick={()=>void c.setBreak(!onBreak)}>{onBreak?<><Play size={15}/>Back</>:<><Coffee size={15}/>Break</>}</button>
     <button type="button" className="zn-btn is-primary" disabled={c.busy} onClick={()=>void done()}><LogOut size={15}/>{c.busy?'…':'Clock out'}</button>
    </>:<button type="button" className="zck-go is-sm" disabled={c.busy} onClick={()=>void c.clockIn(note.trim()||undefined).then(()=>setNote(''))}><ClockIcon size={18}/>{c.busy?'Clocking in…':'Clock in'}</button>}
   </div>
  </div>
  {stale&&<p className="zck-warn" role="alert"><TriangleAlert size={15}/>Running for over 12 hours. If you forgot to clock out, clock out now and fix the time on the Time page.</p>}
  {showNote&&<input className="zn-input zck-note" autoFocus value={note} maxLength={300} onChange={e=>setNote(e.target.value)} placeholder={open?'Note for this session (optional)':'What are you working on? (optional)'} aria-label="Note"/>}
  <div className="zck-bar is-thin" role="progressbar" aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.min(today,target)}><i style={{width:`${pct}%`}}/></div>
  <div className="zck-mini-foot">
   <span>Today {fmtHM(today)} of {c.data.settings.day_hours}h</span>
   <span className="zck-mini-links"><button type="button" className="zck-textbtn" onClick={()=>setShowNote(v=>!v)}>{showNote?'Hide note':'Add note'}</button><Link href="/zarn/time" className="zck-link">Open Time</Link></span>
  </div>
  {c.data.settings.location_mode==='record'&&<p className="zck-muted zck-loc"><MapPin size={13}/>Your location is saved when you clock in or out.</p>}
  {c.err&&<p className="zn-error" role="alert">{c.err}</p>}
 </div>;
 return <div className={`zck-panel${compact?' is-compact':''}`}>
  {open?<>
   <div className="zck-state"><i className={onBreak?'is-break':'is-in'}/>{onBreak?'On break':'Working'}</div>
   <div className="zck-timer" aria-live="off">{fmtTimer(workedSeconds(open,now))}</div>
   <p className="zck-muted">Since {clockTime(open.clock_in)}{open.break_seconds>0?` · breaks ${fmtHM(open.break_seconds)}`:''}</p>
   {stale&&<p className="zck-warn" role="alert"><TriangleAlert size={15}/>This has been running for over 12 hours. If you forgot to clock out, clock out now and fix the time on the Time page.</p>}
   <input className="zn-input zck-note" value={note} maxLength={300} onChange={e=>setNote(e.target.value)} placeholder="Add a note (optional)" aria-label="Note"/>
   <div className="zck-acts">
    <button type="button" className="zn-btn" disabled={c.busy} onClick={()=>void c.setBreak(!onBreak)}>{onBreak?<><Play size={15}/>Back from break</>:<><Coffee size={15}/>Take a break</>}</button>
    <button type="button" className="zn-btn is-primary" disabled={c.busy} onClick={()=>void done()}><LogOut size={15}/>{c.busy?'Clocking out…':'Clock out'}</button>
   </div>
  </>:<>
   <div className="zck-state"><i/>Not clocked in</div>
   <button type="button" className="zck-go" disabled={c.busy} onClick={()=>void c.clockIn(note.trim()||undefined).then(()=>setNote(''))}><ClockIcon size={20}/>{c.busy?'Clocking in…':'Clock in'}</button>
   <input className="zn-input zck-note" value={note} maxLength={300} onChange={e=>setNote(e.target.value)} placeholder="Add a note (optional)" aria-label="Note"/>
  </>}
  <div className="zck-day"><span>Today {fmtHM(today)}</span><span>of {c.data.settings.day_hours}h</span></div>
  <div className="zck-bar" role="progressbar" aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.min(today,target)}><i style={{width:`${Math.min(100,today/target*100)}%`}}/></div>
  {c.data.settings.location_mode==='record'&&<p className="zck-muted zck-loc"><MapPin size={13}/>Your location is saved when you clock in or out. It is not tracked in between.</p>}
  {c.err&&<p className="zn-error" role="alert">{c.err}</p>}
  {compact&&<Link href="/zarn/time" className="zck-link">Open Time</Link>}
 </div>;
}

// The round button in the side rail (computers): a green ring while clocked in, and a pop-up with the panel.
export function ClockRail(){
 const c=useClock();const [open,setOpen]=useState(false);const run=!!c?.data?.open;useTick(run);
 if(!c)return null;
 const e=c.data?.open,onBreak=!!e?.break_started_at;
 return <div className="zck-rail">
  <button type="button" className={`zn-rail-round zck-rail-btn${run?(onBreak?' is-break':' is-in'):''}`} aria-label={run?'Clock: running':'Clock in'} aria-expanded={open} aria-haspopup="dialog" data-tip={run&&e?`Working ${fmtHM(workedSeconds(e,c.now()))}`:'Clock in'} onClick={()=>setOpen(v=>!v)}><ClockIcon size={18}/></button>
  {open&&<><button type="button" className="zn-scrim" aria-label="Close" onClick={()=>setOpen(false)}/><div className="zck-pop" role="dialog" aria-label="Clock"><ClockPanel compact/></div></>}
 </div>;
}

type Pick1={action:'done'|'moved'|'not_done';note:string;date:string};
// Shown when someone clocks out with tasks due today (or overdue) that are not done: say what happened to each one.
function WrapUp({tasks,doneAlready,required,busy,onClose,onSkip,onDone}:{tasks:DueTask[];doneAlready:DueTask[];required:boolean;busy:boolean;onClose:()=>void;onSkip:()=>void;onDone:(a:{task_id:string;action:string;note?:string;date?:string}[])=>void}){
 const [p,setP]=useState<Record<string,Pick1>>({});
 const [todayKey]=useState(()=>dayKey(Date.now())),tomorrow=addDays(todayKey,1);
 const set=(id:string,v:Partial<Pick1>)=>setP(o=>{const base:Pick1={action:'done',note:'',date:tomorrow};return {...o,[id]:{...base,...(o[id]??{}),...v}};});
 const ok=tasks.every(t=>{const x=p[t.id];return !!x&&(x.action==='done'||(x.action==='moved'&&x.date>todayKey)||(x.action==='not_done'&&x.note.trim().length>=3));});
 return <Modal title="Before you clock out" onClose={onClose}><div className="zn-modal-body">
  <p className="zck-muted">Say what happened to each task you planned for today, and anything else that was due.{required?' You can clock out once every task has an answer.':''}</p>
  {doneAlready.length>0&&<p className="zck-muted zck-wrap-done"><Check size={14}/>Already done today: {doneAlready.map(t=>t.title).join(', ')}</p>}
  <ul className="zck-wrapup">{tasks.map(t=>{const x=p[t.id];return <li key={t.id}>
   <b>{t.title}</b><small>{t.planned?'Planned for today':''}{t.planned&&t.due_at?' · ':''}{t.due_at?`Due ${t.due_at}`:''}</small>
   <div className="zck-seg" role="group" aria-label={t.title}>
    <button type="button" className={x?.action==='done'?'is-on':''} onClick={()=>set(t.id,{action:'done'})}>Done</button>
    <button type="button" className={x?.action==='moved'?'is-on':''} onClick={()=>set(t.id,{action:'moved'})}>Move to another day</button>
    <button type="button" className={x?.action==='not_done'?'is-on':''} onClick={()=>set(t.id,{action:'not_done'})}>Not done</button>
   </div>
   {x?.action==='moved'&&<input type="date" className="zn-input" min={tomorrow} value={x.date} onChange={e=>set(t.id,{date:e.target.value})} aria-label="New due date"/>}
   {x?.action==='not_done'&&<input className="zn-input" maxLength={300} value={x.note} onChange={e=>set(t.id,{note:e.target.value})} placeholder="Why? For example: waiting on the client" aria-label="Reason"/>}
  </li>;})}</ul>
  <div className="zn-modal-foot">{!required&&<button type="button" className="zn-btn" onClick={onSkip} disabled={busy}>Clock out without answering</button>}<button type="button" className="zn-btn is-primary" disabled={!ok||busy} onClick={()=>onDone(tasks.map(t=>({task_id:t.id,action:p[t.id]!.action,...(p[t.id]!.action==='not_done'?{note:p[t.id]!.note.trim()}:{}),...(p[t.id]!.action==='moved'?{date:p[t.id]!.date}:{})})))}>{busy?'Clocking out…':'Save and clock out'}</button></div>
 </div></Modal>;
}

// Shown at the day's first clock-in when a plan is required: tick tasks already on your list, or add new ones (they become your to-dos for today).
function PlanDay({tasks,carried,min,today,busy,err,onClose,onStart}:{tasks:DueTask[];carried:string[];min:number;today:string;busy:boolean;err:string;onClose:()=>void;onStart:(p:{ids:string[];add:string[]})=>void}){
 const back=new Set(carried),moved=tasks.filter(t=>back.has(t.id)),rest=tasks.filter(t=>!back.has(t.id));
 const [picked,setPicked]=useState<Set<string>>(()=>new Set([...carried,...tasks.filter(t=>t.due_at&&t.due_at<=today).map(t=>t.id)]));
 const [added,setAdded]=useState<string[]>([]),[draft,setDraft]=useState('');
 const count=picked.size+added.length,left=Math.max(0,min-count);
 const add=()=>{const t=draft.trim();if(t.length<2)return;setAdded(a=>[...a,t].slice(0,20));setDraft('');};
 const toggle=(id:string)=>setPicked(s=>{const n=new Set(s);if(n.has(id))n.delete(id);else n.add(id);return n;});
 return <Modal title="Plan your day" onClose={onClose}><div className="zn-modal-body">
  <p className="zck-muted">Pick what you will work on today before you clock in. When you clock out you will say which ones you finished.</p>
  {[{h:'Carried over from your last day',l:moved},{h:moved.length?'Your other open tasks':'Your open tasks',l:rest}].map(g=>g.l.length>0&&<div key={g.h}><h4 className="zck-plan-h">{g.h}</h4><ul className="zck-plan">{g.l.map(t=><li key={t.id}><label className="zck-opt">
   <input type="checkbox" checked={picked.has(t.id)} onChange={()=>toggle(t.id)}/>
   <span><b>{t.title}</b>{t.due_at&&<small className={t.due_at<today?'zck-overdue':''}>{t.due_at<today?'Overdue · ':''}Due {t.due_at}</small>}</span>
  </label></li>)}</ul></div>)}
  <h4 className="zck-plan-h">Add a task for today</h4>
  <div className="zck-plan-add"><input className="zn-input" value={draft} maxLength={200} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();add();}}} placeholder="For example: Send the Acme invoice" aria-label="New task"/>
   <button type="button" className="zn-btn" onClick={add} disabled={draft.trim().length<2}><Plus size={15}/>Add</button></div>
  {added.length>0&&<ul className="zck-plan-new">{added.map((t,i)=><li key={i}><span>{t}</span><button type="button" className="zck-plan-x" aria-label={`Remove ${t}`} onClick={()=>setAdded(a=>a.filter((_,j)=>j!==i))}><X size={14}/></button></li>)}</ul>}
  {err&&<p className="zn-error" role="alert">{err}</p>}
  <div className="zn-modal-foot"><span className="zck-muted">{left?`Pick or add ${left} more to clock in (at least ${min} a day)`:`${count} task${count===1?'':'s'} planned`}</span>
   <button type="button" className="zn-btn is-primary" disabled={!!left||busy} onClick={()=>onStart({ids:[...picked],add:added})}><ClockIcon size={15}/>{busy?'Clocking in…':'Clock in'}</button></div>
 </div></Modal>;
}
