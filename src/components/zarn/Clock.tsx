'use client';
import {createContext,useCallback,useContext,useEffect,useMemo,useRef,useState} from 'react';
import Link from 'next/link';
import {Clock as ClockIcon,Coffee,LogOut,MapPin,Play,TriangleAlert} from 'lucide-react';
import {clockTime,fmtHM,fmtTimer,isStale,sumByDay,dayKey,workedSeconds,type ClockSettings,type Entry,type Loc} from '@/lib/zarn-clock';

// Clock in. One shared state for the clock button, the Home card and the Time page, kept fresh from the server
// (every minute, and whenever the app comes back to the front). The timer ticks on this device but is anchored to the server's clock.
export type ClockData={open:Entry|null;week:Entry[];settings:ClockSettings;canSeeAll:boolean;admin:boolean};
type Ctx={data:ClockData|null;busy:boolean;err:string;version:number;now:()=>number;call:(body:object)=>Promise<ClockData|null>;clockIn:(note?:string)=>Promise<void>;clockOut:(note?:string)=>Promise<void>;setBreak:(on:boolean)=>Promise<void>;refresh:()=>Promise<void>};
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
 const apply=useCallback((d:ClockData&{now?:number})=>{if(typeof d.now==='number')offset.current=d.now-Date.now();setData({open:d.open,week:d.week,settings:d.settings,canSeeAll:d.canSeeAll,admin:d.admin});setVersion(v=>v+1);},[]);
 const call=useCallback(async(body:object)=>{
  const r=await clockApi<ClockData>(body);
  if(!r.ok||r.data.error){setErr(r.data.error??'Something went wrong. Try again.');return null;}
  setErr('');apply(r.data);return r.data;
 },[apply]);
 const refresh=useCallback(async()=>{await call({action:'status'});},[call]);
 // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the clock state from the server after the page opens
 useEffect(()=>{void refresh();const t=setInterval(()=>{if(document.visibilityState==='visible')void refresh();},60000);const v=()=>{if(document.visibilityState==='visible')void refresh();};document.addEventListener('visibilitychange',v);return()=>{clearInterval(t);document.removeEventListener('visibilitychange',v);};},[refresh]);
 const run=useCallback(async(body:object)=>{setBusy(true);await call(body);setBusy(false);},[call]);
 const value=useMemo<Ctx>(()=>({data,busy,err,version,now:()=>Date.now()+offset.current,call,refresh,
  clockIn:async note=>{setBusy(true);const loc=data?.settings.location_mode==='record'?await place():undefined;await call({action:'in',note,loc});setBusy(false);},
  clockOut:async note=>{setBusy(true);const loc=data?.settings.location_mode==='record'?await place():undefined;await call({action:'out',note,loc});setBusy(false);},
  setBreak:on=>run({action:'break',on})}),[data,busy,err,version,call,refresh,run]);
 return <C.Provider value={value}>{children}</C.Provider>;
}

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
