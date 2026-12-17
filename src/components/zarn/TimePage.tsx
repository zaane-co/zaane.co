'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {Clock as ClockIcon,Download,MapPin,Pencil,Settings2,Users} from 'lucide-react';
import {useZarn} from './ZarnProvider';
import {Avatar} from './format';
import {Modal} from './Dialogs';
import {ClockPanel,clockApi,todaySeconds,useClock,useTick} from './Clock';
import {addDays,arrival,clockTime,dayKey,dayLabel,fmtHM,leftEarlyLabel,mapLink,sumByDay,weekStart,workedSeconds,type Entry} from '@/lib/zarn-clock';

function useNow(){const [n,set]=useState(()=>Date.now());useEffect(()=>{const t=setInterval(()=>set(Date.now()),30000);return()=>clearInterval(t);},[]);return n;}

// Time: your own hours (clock, today, this week, a list of days you can correct), and for admins and the roles that oversee the team,
// who is in right now, everyone's hours, a CSV for payroll and the settings.
type Tab='mine'|'team'|'settings';
type Person={user_id:string;name:string;title:string;state:'in'|'break'|'out';since:string|null;stale:boolean;lastOut:string|null;todaySeconds:number;weekSeconds:number;inLoc:Entry['in_loc'];hours:number;custom:boolean};

// Entries are shown and edited in Lagos time whatever the phone's clock says.
const lagosLocal=(iso:string)=>new Date(iso).toLocaleString('sv-SE',{timeZone:'Africa/Lagos'}).slice(0,16).replace(' ','T');
const fromLagosLocal=(v:string)=>new Date(`${v}:00+01:00`).toISOString();

function EditEntry({entry,onClose,onSaved}:{entry:Entry;onClose:()=>void;onSaved:()=>void}){
 const [cin,setCin]=useState(lagosLocal(entry.clock_in)),[cout,setCout]=useState(entry.clock_out?lagosLocal(entry.clock_out):''),[reason,setReason]=useState(''),[err,setErr]=useState(''),[busy,setBusy]=useState(false);
 async function save(e:React.FormEvent){
  e.preventDefault();setErr('');
  if(reason.trim().length<3){setErr('Say why you are changing it, so the record makes sense later.');return;}
  setBusy(true);
  const r=await clockApi({action:'edit',id:entry.id,clock_in:fromLagosLocal(cin),clock_out:cout?fromLagosLocal(cout):null,reason:reason.trim()});
  setBusy(false);
  if(!r.ok||r.data.error){setErr(r.data.error??'Could not save that.');return;}
  onSaved();onClose();
 }
 return <Modal title="Correct this entry" onClose={onClose}><form className="zn-modal-body" onSubmit={e=>void save(e)}>
  <label className="zn-label">Clocked in<input type="datetime-local" className="zn-input" value={cin} onChange={e=>setCin(e.target.value)} required/></label>
  <label className="zn-label">{entry.clock_out?'Clocked out':'Clocked out (leave empty if still working)'}<input type="datetime-local" className="zn-input" value={cout} onChange={e=>setCout(e.target.value)} required={!!entry.clock_out}/></label>
  <label className="zn-label">Reason<input className="zn-input" value={reason} maxLength={300} onChange={e=>setReason(e.target.value)} placeholder="e.g. I forgot to clock out" required/></label>
  <p className="zck-muted">Times are in Lagos time. The entry will show as edited, with your reason.</p>
  {err&&<p className="zn-error" role="alert">{err}</p>}
  <div className="zn-modal-foot"><button type="button" className="zn-btn" onClick={onClose}>Cancel</button><button className="zn-btn is-primary" disabled={busy}>{busy?'Saving…':'Save'}</button></div>
 </form></Modal>;
}

// A list of days, newest first, each with its entries.
function Days({entries,now,target,canEdit,onEdit,onApprove,onQuery}:{entries:Entry[];now:number;target:number;canEdit:boolean;onEdit:(e:Entry)=>void;onApprove?:(e:Entry)=>void;onQuery?:(e:Entry)=>void}){
 const {people,me}=useZarn(),grace=useClock()?.data?.settings.grace_min??10;
 const totals=useMemo(()=>sumByDay(entries,now),[entries,now]);
 const days=[...new Set(entries.map(e=>dayKey(e.clock_in)))].sort().reverse();
 if(!days.length)return <p className="zck-muted zck-empty">No time recorded in this period.</p>;
 return <div className="zck-days">{days.map(d=><section key={d} className="zck-dayrow">
  <header><b>{dayLabel(d)}</b><span>{fmtHM(totals.get(d)??0)}<small> / {target}h</small></span></header>
  <div className="zck-bar is-thin"><i style={{width:`${Math.min(100,(totals.get(d)??0)/(target*3600)*100)}%`}}/></div>
  <ul>{entries.filter(e=>dayKey(e.clock_in)===d).sort((a,b)=>a.clock_in.localeCompare(b.clock_in)).map(e=><li key={e.id}>
   <span className="zck-range">{clockTime(e.clock_in)} – {e.clock_out?clockTime(e.clock_out):<em>now</em>}</span>
   {(()=>{const a=arrival(e.start_diff_min,grace);return a&&<span className={`zck-tag is-${a.kind}`}>{a.label}</span>;})()}
   {e.clock_out&&leftEarlyLabel(e.end_diff_min)&&<span className="zck-tag is-left">{leftEarlyLabel(e.end_diff_min)}</span>}
   <span className="zck-meta">{e.break_seconds>0&&`break ${fmtHM(e.break_seconds)} · `}{(e.away_seconds??0)>=60&&`away ${fmtHM(e.away_seconds??0)} · `}{fmtHM(workedSeconds(e,now))}{e.note&&` · ${e.note}`}</span>
   {e.edited_at&&<span className="zck-edited" title={`${e.edit_reason??''}${e.edited_by?` (by ${people[e.edited_by]?.display_name??'someone'})`:''}`}>edited</span>}
   {mapLink(e.in_loc)&&<a className="zck-pin" href={mapLink(e.in_loc)!} target="_blank" rel="noreferrer" aria-label="Where they clocked in"><MapPin size={13}/></a>}
   {e.review_status==='approved'&&<span className="zck-chip is-ok">Approved</span>}
   {e.review_status==='queried'&&<span className="zck-chip is-q">Queried{e.review_note?`: ${e.review_note}`:''}</span>}
   {onApprove&&onQuery&&e.clock_out&&e.user_id!==me.user_id&&<span className="zck-rev">{e.review_status!=='approved'&&<button type="button" onClick={()=>onApprove(e)}>Approve</button>}<button type="button" onClick={()=>onQuery(e)}>Query</button></span>}
   {/* Correction button switched off for now. Put it back by removing this comment (the edit form and the server side are still in place).
   {canEdit&&<button type="button" className="zck-edit" aria-label="Correct this entry" onClick={()=>onEdit(e)}><Pencil size={13}/></button>} */}
   {e.wrapup_skipped&&<p className="zck-wrap">Clocked out without a wrap-up.</p>}
   {(e.plan?.length??0)>0&&<p className="zck-wrap">Planned: {e.plan!.map(p=>{const w=(e.wrapup??[]).find(x=>x.task_id===p.task_id);return `${p.title}${w?` (${w.action==='done'?'done':w.action==='moved'?'moved':'not done'})`:''}`;}).join(' · ')}</p>}
   {(e.wrapup??[]).some(w=>w.action!=='done')&&<p className="zck-wrap">{(e.wrapup??[]).filter(w=>w.action!=='done').map(w=>w.action==='moved'?`Moved to ${w.date}: ${w.title}`:`Not done: ${w.title}${w.note?` (${w.note})`:''}`).join(' · ')}</p>}
  </li>)}</ul>
 </section>)}</div>;
}

function Mine(){
 const c=useClock(),{me}=useZarn();useTick(!!c?.data?.open);
 const [rows,setRows]=useState<Entry[]|null>(null),[editing,setEditing]=useState<Entry|null>(null);
 const nowMs=useNow(),today=dayKey(nowMs),version=c?.version??0;
 // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the last two weeks after the page opens and whenever the clock changes
 useEffect(()=>{let live=true;void clockApi<{entries:Entry[]}>({action:'entries',user_id:me.user_id,from:addDays(today,-13),to:today}).then(r=>{if(live&&r.ok)setRows(r.data.entries);});return()=>{live=false;};},[me.user_id,today,version]);
 if(!c?.data)return <p className="zn-loading">Loading…</p>;
 const now=c.now(),target=c.data.settings.day_hours,week=sumByDay(c.data.week,now),wk=[...week.entries()].filter(([d])=>d>=weekStart(today)).reduce((s,[,v])=>s+v,0);
 return <>
  <div className="zck-top"><div className="zck-card"><ClockPanel/></div>
   <div className="zck-stats"><div><b>{fmtHM(todaySeconds(c))}</b><small>Today</small></div><div><b>{fmtHM(wk)}</b><small>This week</small></div></div></div>
  <h2 className="zck-h">Your last two weeks</h2>
  {rows===null?<p className="zn-loading">Loading…</p>:<Days entries={rows} now={now} target={target} canEdit onEdit={setEditing}/>}
  {editing&&<EditEntry entry={editing} onClose={()=>setEditing(null)} onSaved={()=>void c.refresh()}/>}
 </>;
}

function HoursEdit({p,onDone}:{p:Person;onDone:()=>void}){
 const [v,setV]=useState(String(p.hours)),[busy,setBusy]=useState(false),[msg,setMsg]=useState('');
 async function save(reset:boolean){
  const h=Number(v);if(!reset&&!(h>=1&&h<=24)){setMsg('Between 1 and 24.');return;}
  setBusy(true);setMsg('');const r=await clockApi({action:'member_hours',user_id:p.user_id,day_hours:reset?null:h});setBusy(false);
  if(!r.ok||r.data.error){setMsg(r.data.error??'Could not save.');return;}
  setMsg(reset?'Back to the default.':'Saved.');onDone();
 }
 return <div className="zck-hours"><label>Hours in a day for {p.name.split(' ')[0]}<input className="zn-input" inputMode="decimal" value={v} onChange={e=>setV(e.target.value)}/></label><button type="button" className="zn-btn is-primary" disabled={busy} onClick={()=>void save(false)}>Save</button>{p.custom&&<button type="button" className="zn-btn" disabled={busy} onClick={()=>void save(true)}>Use the default</button>}{msg&&<span className="zck-muted">{msg}</span>}</div>;
}

function QueryEntry({entry,onClose,onSaved}:{entry:Entry;onClose:()=>void;onSaved:()=>void}){
 const [note,setNote]=useState(''),[err,setErr]=useState(''),[busy,setBusy]=useState(false);
 async function save(e:React.FormEvent){
  e.preventDefault();setErr('');if(note.trim().length<3){setErr('Say what the question is.');return;}
  setBusy(true);const r=await clockApi({action:'review',id:entry.id,status:'queried',note:note.trim()});setBusy(false);
  if(!r.ok||r.data.error){setErr(r.data.error??'Could not save that.');return;}
  onSaved();onClose();
 }
 return <Modal title="Query this entry" onClose={onClose}><form className="zn-modal-body" onSubmit={e=>void save(e)}>
  <label className="zn-label">What needs explaining?<input className="zn-input" value={note} maxLength={300} onChange={e=>setNote(e.target.value)} placeholder="e.g. Why were two tasks left undone?" required autoFocus/></label>
  <p className="zck-muted">They will see this on their entry. If it is sorted out, approve it afterwards.</p>
  {err&&<p className="zn-error" role="alert">{err}</p>}
  <div className="zn-modal-foot"><button type="button" className="zn-btn" onClick={onClose}>Cancel</button><button className="zn-btn is-primary" disabled={busy}>{busy?'Saving…':'Send query'}</button></div>
 </form></Modal>;
}

function Team({admin}:{admin:boolean}){
 const {people}=useZarn(),clk=useClock(),canApprove=!!clk?.data?.canApprove,[querying,setQuerying]=useState<Entry|null>(null);
 const [list,setList]=useState<Person[]|null>(null),[err,setErr]=useState(''),[open,setOpen]=useState<string|null>(null),[rows,setRows]=useState<Entry[]|null>(null),[editing,setEditing]=useState<Entry|null>(null),[tick,setTick]=useState(0);
 const nowMs=useNow(),today=dayKey(nowMs);
 const [from,setFrom]=useState(weekStart(today)),[to,setTo]=useState(today);
 const load=useCallback(async()=>{const r=await clockApi<{people:Person[]}>({action:'team'});if(!r.ok||r.data.error){setErr(r.data.error??'Could not load the team.');return;}setErr('');setList(r.data.people);},[]);
 // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the team after the page opens and refreshes it every minute
 useEffect(()=>{void load();const t=setInterval(()=>{if(document.visibilityState==='visible'){void load();setTick(n=>n+1);}},60000);return()=>clearInterval(t);},[load]);
 // eslint-disable-next-line react-hooks/set-state-in-effect -- loads one person's last two weeks when their row is opened
 useEffect(()=>{if(!open){setRows(null);return;}let live=true;void clockApi<{entries:Entry[]}>({action:'entries',user_id:open,from:addDays(today,-13),to:today}).then(r=>{if(live&&r.ok)setRows(r.data.entries);});return()=>{live=false;};},[open,today,tick]);
 const sorted=useMemo(()=>[...(list??[])].sort((a,b)=>{const o={in:0,break:1,out:2};return o[a.state]-o[b.state]||a.name.localeCompare(b.name);}),[list]);
 const nIn=sorted.filter(p=>p.state!=='out').length;
 return <>
  {err&&<p className="zn-error" role="alert">{err}</p>}
  <div className="zck-roll"><b>{nIn}</b><span>of {sorted.length} clocked in right now</span></div>
  {list===null?<p className="zn-loading">Loading…</p>:<ul className="zck-people">{sorted.map(p=><li key={p.user_id}>
   <button type="button" className="zck-person" aria-expanded={open===p.user_id} onClick={()=>setOpen(open===p.user_id?null:p.user_id)}>
    <Avatar m={people[p.user_id]} size={34}/>
    <span className="zck-pname"><b>{p.name}</b><small>{p.state==='out'?(p.lastOut?`Out · last clocked out ${clockTime(p.lastOut)}`:'Not clocked in'):p.state==='break'?`On break · in since ${clockTime(p.since!)}`:`In since ${clockTime(p.since!)}`}{p.stale&&' · open for over 12h'}</small></span>
    <i className={`zck-dot is-${p.state}`} aria-hidden/>
    <span className="zck-nums"><b>{fmtHM(p.todaySeconds)}</b><small>today</small></span>
    <span className="zck-nums"><b>{fmtHM(p.weekSeconds)}</b><small>this week</small></span>
    {mapLink(p.inLoc)&&<a className="zck-pin" href={mapLink(p.inLoc)!} target="_blank" rel="noreferrer" aria-label="Where they clocked in" onClick={e=>e.stopPropagation()}><MapPin size={14}/></a>}
   </button>
   {open===p.user_id&&<div className="zck-more">{rows===null?<p className="zn-loading">Loading…</p>:<Days entries={rows} now={nowMs} target={p.hours} canEdit={admin} onEdit={setEditing} onApprove={canApprove?e=>{void clockApi({action:'review',id:e.id,status:'approved'}).then(()=>setTick(n=>n+1));}:undefined} onQuery={canApprove?setQuerying:undefined}/>}{admin&&<HoursEdit p={p} onDone={load}/>}</div>}
  </li>)}</ul>}
  <div className="zck-export"><b>Export for payroll</b>
   <label>From<input type="date" className="zn-input" value={from} max={to} onChange={e=>setFrom(e.target.value)}/></label>
   <label>To<input type="date" className="zn-input" value={to} min={from} onChange={e=>setTo(e.target.value)}/></label>
   <a className="zn-btn" href={`/api/zarn/clock?from=${from}&to=${to}`}><Download size={15}/>Download CSV</a></div>
  {querying&&<QueryEntry entry={querying} onClose={()=>setQuerying(null)} onSaved={()=>setTick(n=>n+1)}/>}
  {editing&&<EditEntry entry={editing} onClose={()=>setEditing(null)} onSaved={()=>{setTick(n=>n+1);void load();}}/>}
 </>;
}

function Settings(){
 const c=useClock();
 const [mode,setMode]=useState<'off'|'record'>(c?.data?.settings.location_mode??'off'),[hours,setHours]=useState(String(c?.data?.settings.default_hours??8)),[away,setAway]=useState<'off'|'pause'>(c?.data?.settings.away_mode??'pause'),[appr,setAppr]=useState<string[]>(c?.data?.settings.approver_roles??[]),[planMode,setPlanMode]=useState<'off'|'required'>(c?.data?.settings.plan_mode??'required'),[planMin,setPlanMin]=useState(String(c?.data?.settings.plan_min??1)),[ws,setWs]=useState(c?.data?.settings.work_start??'09:00'),[we,setWe]=useState(c?.data?.settings.work_end??'17:00'),[grace,setGrace]=useState(String(c?.data?.settings.grace_min??10)),{roles}=useZarn(),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false);
 async function save(){
  const h=Number(hours);if(!(h>=1&&h<=24)){setMsg('Hours per day must be between 1 and 24.');return;}
  const pm=Number(planMin),g=Number(grace);
  if(!(Number.isInteger(pm)&&pm>=1&&pm<=20)){setMsg('Tasks to plan must be a whole number from 1 to 20.');return;}
  if(!(Number.isInteger(g)&&g>=0&&g<=180)){setMsg('Grace must be a whole number of minutes from 0 to 180.');return;}
  if(!ws||!we||we<=ws){setMsg('The work end time has to be after the start time.');return;}
  setBusy(true);setMsg('');const d=await c?.call({action:'settings',location_mode:mode,away_mode:away,day_hours:h,plan_mode:planMode,plan_min:pm,work_start:ws,work_end:we,grace_min:g});if(d)await c?.call({action:'approvers',role_ids:appr});setBusy(false);setMsg(d?'Saved.':c?.err||'Could not save.');
 }
 return <div className="zck-settings">
  <fieldset><legend>Plan the day</legend>
   <label className="zck-opt"><input type="radio" name="plan" checked={planMode==='required'} onChange={()=>setPlanMode('required')}/><span><b>Required</b><small>Before the day’s first clock-in, people pick or add the tasks they will work on. At clock-out they must say which were done, moved or not done (with a reason). This feeds Performance.</small></span></label>
   <label className="zck-opt"><input type="radio" name="plan" checked={planMode==='off'} onChange={()=>setPlanMode('off')}/><span><b>Off</b><small>Clock in straight away. The wrap-up at clock-out can be skipped.</small></span></label>
   {planMode==='required'&&<label className="zn-label">Fewest tasks to plan<input className="zn-input" inputMode="numeric" value={planMin} onChange={e=>setPlanMin(e.target.value)}/></label>}
  </fieldset>
  <fieldset><legend>Work time</legend>
   <small className="zck-muted">The day’s first clock-in is marked early, on time or late against the start time. Clocking out before the end time shows as left early.</small>
   <div className="zck-worktime">
    <label className="zn-label">Start<input type="time" className="zn-input" value={ws} onChange={e=>setWs(e.target.value)}/></label>
    <label className="zn-label">End<input type="time" className="zn-input" value={we} onChange={e=>setWe(e.target.value)}/></label>
    <label className="zn-label">Grace (minutes)<input className="zn-input" inputMode="numeric" value={grace} onChange={e=>setGrace(e.target.value)}/></label>
   </div>
  </fieldset>
  <fieldset><legend>Location</legend>
   <label className="zck-opt"><input type="radio" name="loc" checked={mode==='off'} onChange={()=>setMode('off')}/><span><b>Off</b><small>No location is asked for or saved.</small></span></label>
   <label className="zck-opt"><input type="radio" name="loc" checked={mode==='record'} onChange={()=>setMode('record')}/><span><b>Record where people clock in and out</b><small>The phone asks for permission at the moment of clocking in or out, and the place is saved with that entry. Nothing is tracked in between. If someone says no, they can still clock in and it shows as “location not shared”. Tell staff in writing that this is collected.</small></span></label>
  </fieldset>
  <fieldset><legend>Who approves time</legend>
   <small className="zck-muted">Admins can always approve. Pick any roles that can approve and query other people’s days too. They also get to see everyone’s time.</small>
   {roles.length?roles.map(r=><label key={r.id} className="zck-opt"><input type="checkbox" checked={appr.includes(r.id)} onChange={e=>setAppr(a=>e.target.checked?[...a,r.id]:a.filter(x=>x!==r.id))}/><span><b>{r.name}</b></span></label>):<small className="zck-muted">No roles yet. Create them in Admin → ZARN → Roles.</small>}
  </fieldset>
  <fieldset><legend>When someone is away from the app</legend>
   <label className="zck-opt"><input type="radio" name="away" checked={away==='pause'} onChange={()=>setAway('pause')}/><span><b>Count time only while ZARN is open</b><small>The clock pauses while the app is closed or the phone is locked, and carries on when the person is back. The gap shows as “away” on their entry. Someone working on a locked phone or in another app will see their time run short.</small></span></label>
   <label className="zck-opt"><input type="radio" name="away" checked={away==='off'} onChange={()=>setAway('off')}/><span><b>Count everything between clock in and clock out</b><small>The usual way: the clock keeps running whether or not the app is open.</small></span></label>
  </fieldset>
  <label className="zn-label">Hours in a normal day (everyone, unless set for a person on the Team tab)<input className="zn-input" inputMode="decimal" value={hours} onChange={e=>setHours(e.target.value)}/><small className="zck-muted">Only used for the “of 8h” progress bar. Lateness comes from the work time above.</small></label>
  <div><button type="button" className="zn-btn is-primary" disabled={busy} onClick={()=>void save()}>{busy?'Saving…':'Save settings'}</button>{msg&&<span className="zck-muted"> {msg}</span>}</div>
 </div>;
}

export default function TimePage(){
 const c=useClock();const [tab,setTab]=useState<Tab>('mine');
 const see=!!c?.data?.canSeeAll,admin=!!c?.data?.admin;
 const tabs:[Tab,string,React.ReactNode][]=[['mine','My time',<ClockIcon key="m" size={15}/>],...(see?[['team','Team',<Users key="t" size={15}/>] as [Tab,string,React.ReactNode]]:[]),...(admin?[['settings','Settings',<Settings2 key="s" size={15}/>] as [Tab,string,React.ReactNode]]:[])];
 return <div className="zn-page zck-page">
  <header className="zn-page-head"><div><h1><ClockIcon size={20}/>Time</h1><p>Clock in and out, and see your hours.</p></div></header>
  <div className="zck-body" data-lenis-prevent>
  {tabs.length>1&&<div className="zn-pills zck-tabs" role="tablist" aria-label="Time">{tabs.map(([k,l,i])=><button key={k} type="button" role="tab" aria-selected={tab===k} className={tab===k?'is-on':''} onClick={()=>setTab(k)}>{i}{l}</button>)}</div>}
  {tab==='mine'&&<Mine/>}
  {tab==='team'&&see&&<Team admin={admin}/>}
  {tab==='settings'&&admin&&<Settings/>}
  </div>
 </div>;
}
