'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {useRouter,useSearchParams} from 'next/navigation';
import Link from 'next/link';
import {CalendarDays,Plus,Video,Repeat,RotateCw,Search,Check} from 'lucide-react';
import {useZarn} from './ZarnProvider';
import {Avatar} from './format';
import {Modal,PeoplePicker} from './Dialogs';
import {useConfirm} from './ConfirmProvider';

type M={id:string;title:string;agenda:string;organizer_id:string;starts_at:string;duration_min:number;repeat:string;repeat_until:string|null;cancelled_at:string|null;people:string[]};
type Room={id:string;title:string;created_by:string|null;created_at:string;live:string[]};
type Hist={id:string;title:string;created_by:string|null;kind:'scheduled'|'quick';started:string;ended:string;live:boolean;invited:number;created_at:string;attendees:{user_id:string;joined_at:string;left_at:string}[]};
type Item={meeting_id:string;run_id:string|null;at:string;join:string|null;start:string|null;error:string|null;cancelled:boolean};
const repeatLabel:Record<string,string>={none:'Does not repeat',daily:'Every day',weekdays:'Every weekday (Mon to Fri)',weekly:'Every week',biweekly:'Every 2 weeks',monthly:'Every month'};
const TZ='Africa/Lagos';
const day=(t:string)=>new Intl.DateTimeFormat('en-GB',{timeZone:TZ,weekday:'long',day:'numeric',month:'long'}).format(new Date(t));
const time=(t:string)=>new Intl.DateTimeFormat('en-GB',{timeZone:TZ,hour:'numeric',minute:'2-digit',hour12:true}).format(new Date(t));
const lagosDate=(t=Date.now())=>new Intl.DateTimeFormat('en-CA',{timeZone:TZ}).format(new Date(t));
async function api<T>(body:object){const r=await fetch('/api/zarn/meetings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const j=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(j.error??'Something went wrong.'),{code:j.code});return j as T;}

export default function Meetings(){
 const {me,people}=useZarn(),confirm=useConfirm(),params=useSearchParams();
 const [data,setData]=useState<{meetings:M[];items:Item[]}|null>(null),[err,setErr]=useState(params.get('error')?'Zoho didn’t connect. Try again.':''),[code,setCode]=useState('');
 const [creating,setCreating]=useState(false),[showPast,setShowPast]=useState(false),[tab,setTab]=useState<'schedule'|'history'>('schedule');
 const load=useCallback(async()=>{try{setData(await api({action:'list'}));}catch(e){setErr((e as Error).message);setData({meetings:[],items:[]});}},[]);
 useEffect(()=>{void (async()=>{await load();})();},[load]);
 // Meet now: a room straight away, its link ready to share.
 const router=useRouter(),[starting,setStarting]=useState(false),[picking,setPicking]=useState(false);
 async function startNow(ids:string[]=[]){setStarting(true);setErr('');setPicking(false);
  try{const r=await fetch('/api/zarn/meet',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'room_new',title:`${me.display_name.split(' ')[0]}’s meeting`})});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Could not start the meeting.');
   // add the chosen people straight away (a failure here must not stop the meeting itself)
   if(ids.length)await fetch('/api/zarn/meet',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'invite',id:d.id,user_ids:ids})}).catch(()=>{});
   router.push(`/zarn/meet/${d.id}`);}
  catch(e){setErr((e as Error).message);setStarting(false);}}
 // Quick meetings (Meet now) with who is in them right now, refreshed every 20 seconds; scheduled ones get the same live count.
 const [rooms,setRooms]=useState<Room[]>([]),[liveIn,setLive]=useState<Record<string,string[]>>({});
 const runIds=useMemo(()=>(data?.items??[]).map(i=>i.run_id).filter((x):x is string=>!!x).slice(0,100),[data]);
 useEffect(()=>{let on=true;const pull=async()=>{if(document.hidden)return;try{const r=await fetch('/api/zarn/meet',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'rooms',ids:runIds})});if(!r.ok)return;const d=await r.json() as {rooms:Room[];live:Record<string,string[]>};if(on){setRooms(d.rooms);setLive(d.live);}}catch{}};
  void pull();const t=setInterval(()=>void pull(),20_000);document.addEventListener('visibilitychange',pull);return()=>{on=false;clearInterval(t);document.removeEventListener('visibilitychange',pull);};},[runIds]);
 // Like Google Meet: a quick meeting only shows while people are in it. Once it is empty it is over and drops off the list.
 const liveRooms=rooms.filter(r=>r.live.length);
 const byId=useMemo(()=>new Map((data?.meetings??[]).map(m=>[m.id,m])),[data]);
 const [now,setNow]=useState(()=>Date.now());
 useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),60_000);return()=>clearInterval(t);},[]);
 const sorted=(data?.items??[]).filter(i=>byId.has(i.meeting_id)).sort((a,b)=>a.at.localeCompare(b.at));
 const end=(i:Item)=>new Date(i.at).getTime()+(byId.get(i.meeting_id)!.duration_min)*60_000;
 const upcoming=sorted.filter(i=>end(i)>=now),past=sorted.filter(i=>end(i)<now).reverse();
 const groups=(list:Item[])=>{const g=new Map<string,Item[]>();for(const i of list){const k=day(i.at);g.set(k,[...(g.get(k)??[]),i]);}return [...g.entries()];};
 const fail=(e:unknown)=>{setErr((e as Error).message);setCode((e as {code?:string}).code??'');};

 async function cancel(i:Item,all:boolean){
  const m=byId.get(i.meeting_id)!;
  if(!await confirm({title:all?`Cancel every ${m.title}?`:`Cancel ${m.title} on ${day(i.at)}?`,message:'Everyone invited gets a DM and an email.',confirm:'Cancel meeting',danger:true}))return;
  try{await api({action:'cancel',meeting_id:m.id,...(all?{}:{starts_at:i.at})});void load();}catch(e){fail(e);}
 }
 async function retry(i:Item){try{setErr('');await api({action:'retry',run_id:i.run_id});void load();}catch(e){fail(e);}}

 const row=(i:Item,old=false)=>{const m=byId.get(i.meeting_id)!,host=m.organizer_id===me.user_id,live=!old&&new Date(i.at).getTime()-now<15*60_000;
  return <li key={`${i.meeting_id}-${i.at}`} className={`zmt-row${i.cancelled?' is-cancelled':''}`}>
   <div className="zmt-time"><b>{time(i.at)}</b><small>{m.duration_min} min</small></div>
   <div className="zmt-main"><b>{m.title}{i.run_id&&liveIn[i.run_id]?.length?<span className="zmt-live"><i/>Live · {liveIn[i.run_id].length} in it</span>:null}</b>
    <small>{m.repeat!=='none'&&<><Repeat size={12}/>{repeatLabel[m.repeat]} · </>}{host?'You’re hosting':`Hosted by ${people[m.organizer_id]?.display_name??'a teammate'}`}{i.cancelled?' · Cancelled':''}</small>
    {i.error&&host&&!i.cancelled&&<small className="zmt-err">{i.error}</small>}
   </div>
   <div className="zmt-people">{m.people.slice(0,5).map(u=><Avatar key={u} m={people[u]} size={24}/>)}{m.people.length>5&&<em>+{m.people.length-5}</em>}</div>
   <div className="zmt-acts">
    {!i.cancelled&&!old&&(i.join?(/\/zarn\/(meet|m)\//.test(i.join)&&i.run_id?<Link className={`zn-btn${live?' is-primary':''}`} href={`/zarn/meet/${i.run_id}`}><Video size={15}/>Join</Link>
     :<a className={`zn-btn${live?' is-primary':''}`} href={host&&i.start?i.start:i.join} target="_blank" rel="noopener"><Video size={15}/>{host?'Start':'Join'}</a>)
     :i.error&&host?<button type="button" className="zn-btn" onClick={()=>void retry(i)}><RotateCw size={15}/>Try again</button>:<span className="zmt-note">Room opens 2 days before</span>)}
    {!i.cancelled&&!old&&(host||me.zarnAdmin)&&<details className="zmt-more"><summary className="zn-btn">Cancel</summary>
     <div><button type="button" onClick={()=>void cancel(i,false)}>Cancel this one</button>{m.repeat!=='none'&&<button type="button" onClick={()=>void cancel(i,true)}>Cancel all</button>}</div></details>}
   </div>
  </li>;};

 return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent>
  <header className="zn-page-head"><div><h1><CalendarDays size={20}/>Meetings</h1><p>Video meetings inside ZARN for up to 20 people. Everyone invited gets the link by DM, push and email. Times are Lagos time.</p></div>
   <div className="zb-acts"><button type="button" className="zn-btn" disabled={starting} onClick={()=>setPicking(true)}><Video size={15}/>{starting?'Starting…':'Meet now'}</button>
   {picking&&<PeoplePicker title="Start a meeting with…" confirm="Start and invite" extra={<button type="button" className="zn-btn" onClick={()=>void startNow()}>Start without inviting</button>} onClose={()=>setPicking(false)} onPick={ids=>startNow(ids)}/>}
   <button type="button" className="zn-btn is-primary" onClick={()=>{setErr('');setCreating(true);}}><Plus size={15}/>New meeting</button></div></header>
  <div className="zmt-tabs" role="tablist"><button type="button" role="tab" aria-selected={tab==='schedule'} className={tab==='schedule'?'is-on':''} onClick={()=>setTab('schedule')}>Schedule</button><button type="button" role="tab" aria-selected={tab==='history'} className={tab==='history'?'is-on':''} onClick={()=>setTab('history')}>History</button></div>
  {err&&<div className="zb-err zmt-errbar" role="alert">{err}{(code==='scope'||code==='connect')&&<a className="zn-btn" href={code==='scope'?'/api/zarn/zoho/connect?back=meetings':'/zarn/mail'}>{code==='scope'?'Reconnect Zoho':'Connect Zoho'}</a>}</div>}
  {tab==='history'&&<History/>}
  {tab==='schedule'&&liveRooms.length>0&&<section className="zmt-day"><h3>Happening now</h3><ul>{liveRooms.map(r=>{const n=r.live.length,mineHost=r.created_by===me.user_id;
   return <li key={r.id} className={`zmt-row${n?' is-live':''}`}>
    <div className="zmt-time"><b>{time(r.created_at)}</b><small>{day(r.created_at).split(' ').slice(0,3).join(' ')}</small></div>
    <div className="zmt-main"><b>{r.title}{n>0&&<span className="zmt-live"><i/>Live · {n} in it</span>}</b><small>{mineHost?'You started it':`Started by ${people[r.created_by??'']?.display_name??'a teammate'}`}{n===0?' · Not running':''}</small></div>
    <div className="zmt-people">{r.live.slice(0,5).map(u=><Avatar key={u} m={people[u]} size={24}/>)}</div>
    <div className="zmt-acts"><Link className="zn-btn is-primary" href={`/zarn/meet/${r.id}`}><Video size={15}/>Join</Link></div></li>;})}</ul></section>}
  {tab==='schedule'&&(data===null?<p className="zn-note zmt-pad">Loading…</p>:!upcoming.length&&!past.length&&!liveRooms.length?<div className="zn-empty-state"><h2>No meetings yet</h2><p>Set one up and everyone you invite gets the link in their DMs, a push and email. Or press Meet now to start one straight away.</p>
   <button type="button" className="zn-btn is-primary" onClick={()=>setCreating(true)}><Plus size={15}/>New meeting</button></div>:<>
   {upcoming.length?groups(upcoming).map(([d,list])=><section key={d} className="zmt-day"><h3>{d===day(new Date(now).toISOString())?`Today · ${d}`:d}</h3><ul>{list.map(i=>row(i))}</ul></section>)
    :<p className="zn-note zmt-pad">Nothing coming up.</p>}
   {past.length>0&&<section className="zmt-day"><button type="button" className="zmt-pasttoggle" onClick={()=>setShowPast(v=>!v)}>{showPast?'Hide':'Show'} past meetings ({past.length})</button>
    {showPast&&groups(past).map(([d,list])=><div key={d}><h3>{d}</h3><ul>{list.map(i=>row(i,true))}</ul></div>)}</section>}
  </>)}
  {creating&&<NewMeeting onClose={()=>setCreating(false)} onDone={r=>{setCreating(false);if(r)fail(r);void load();if(!r)window.dispatchEvent(new CustomEvent('zarn-toast',{detail:'Meeting set up'}));}}/>}
 </div></div>;
}

// Every meeting that took place, newest first: when, how long, who started it and who came. Admins can switch to everyone's.
const dur=(a:string,b:string)=>{const m=Math.max(1,Math.round((Date.parse(b)-Date.parse(a))/60_000));return m<60?`${m} min`:`${Math.floor(m/60)}h ${m%60?`${m%60}m`:''}`.trim();};
function History(){
 const {me,people}=useZarn();
 const [list,setList]=useState<Hist[]>([]),[more,setMore]=useState(false),[cursor,setCursor]=useState<string|null>(null),[all,setAll]=useState(false),[busy,setBusy]=useState(true),[err,setErr]=useState(''),[open,setOpen]=useState<string|null>(null);
 const load=useCallback(async(reset:boolean,before?:string|null)=>{setBusy(true);setErr('');
  try{const r=await fetch('/api/zarn/meet',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'history',everyone:all,...(before?{before}:{})})});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Could not load the history.');
   setList(v=>reset?d.meetings:[...v,...d.meetings]);setMore(!!d.more);setCursor(d.cursor??null);}
  catch(e){setErr((e as Error).message);}finally{setBusy(false);}},[all]);
 useEffect(()=>{void (async()=>{await load(true);})();},[load]);
 const groups=new Map<string,Hist[]>();for(const m of list){const k=day(m.started);groups.set(k,[...(groups.get(k)??[]),m]);}
 return <div className="zmt-hist">
  {me.zarnAdmin&&<label className="zmr-policy zmt-hist-scope"><input type="checkbox" checked={all} onChange={e=>setAll(e.target.checked)}/>Show everyone’s meetings</label>}
  {err&&<div className="zb-err zmt-errbar" role="alert">{err}</div>}
  {!busy&&!list.length&&!err?<div className="zn-empty-state"><h2>No meeting history yet</h2><p>Meetings you start, are invited to or join will be listed here once they’ve happened.</p></div>
   :[...groups.entries()].map(([d,items])=><section key={d} className="zmt-day"><h3>{d}</h3><ul>{items.map(m=>{const who=people[m.created_by??'']?.display_name??'a teammate',isOpen=open===m.id;
    return <li key={m.id} className={`zmt-row zmt-hrow${m.live?' is-live':''}`}>
     <button type="button" className="zmt-hbtn" aria-expanded={isOpen} onClick={()=>setOpen(isOpen?null:m.id)}>
      <div className="zmt-time"><b>{time(m.started)}</b><small>{dur(m.started,m.ended)}</small></div>
      <div className="zmt-main"><b>{m.title}{m.live&&<span className="zmt-live"><i/>Live</span>}<span className="zmt-kind">{m.kind==='scheduled'?'Scheduled':'Quick'}</span></b><small>{m.created_by===me.user_id?'You started it':`Started by ${who}`} · {m.attendees.length} attended{m.invited?` · ${m.invited} invited`:''}</small></div>
      <div className="zmt-people">{m.attendees.slice(0,5).map(a=><Avatar key={a.user_id} m={people[a.user_id]} size={24}/>)}{m.attendees.length>5&&<em>+{m.attendees.length-5}</em>}</div></button>
     {isOpen&&<ul className="zmt-attend">{m.attendees.map(a=><li key={a.user_id}><Avatar m={people[a.user_id]} size={22}/><span>{people[a.user_id]?.display_name??'Former member'}</span><small>{time(a.joined_at)} · {dur(a.joined_at,a.left_at)}</small></li>)}</ul>}
     {isOpen&&m.live&&<Link className="zn-btn is-primary zmt-hjoin" href={`/zarn/meet/${m.id}`}><Video size={15}/>Join</Link>}
    </li>;})}</ul></section>)}
  {busy&&<p className="zn-note zmt-pad">Loading…</p>}
  {more&&!busy&&<button type="button" className="zn-btn zmt-more-btn" onClick={()=>void load(false,cursor)}>Load more</button>}
 </div>;
}

function NewMeeting({onClose,onDone}:{onClose:()=>void;onDone:(e?:Error&{code?:string})=>void}){
 const {me,people}=useZarn();
 const [v,setV]=useState(()=>{const in15=new Date(Math.ceil((Date.now()+15*60_000)/(15*60_000))*15*60_000);
  return {title:'',agenda:'',date:lagosDate(in15.getTime()),time:new Intl.DateTimeFormat('en-GB',{timeZone:TZ,hour:'2-digit',minute:'2-digit',hour12:false}).format(in15),duration:30,repeat:'none',until:''};});
 const [today]=useState(()=>lagosDate());
 const [pick,setPick]=useState<string[]>([]),[q,setQ]=useState(''),[busy,setBusy]=useState(false),[err,setErr]=useState('');
 const team=Object.values(people).filter(p=>p.account_type==='member'&&!p.deactivated_at&&p.user_id!==me.user_id).sort((a,b)=>a.display_name.localeCompare(b.display_name));
 const shown=team.filter(p=>!q.trim()||`${p.display_name} ${p.title}`.toLowerCase().includes(q.trim().toLowerCase()));
 async function save(e:React.FormEvent){
  e.preventDefault();setErr('');
  if(!v.title.trim())return setErr('Name the meeting.');
  if(!pick.length)return setErr('Invite at least one person.');
  setBusy(true);
  try{const r=await api<{error:string|null}>({action:'create',title:v.title,agenda:v.agenda,starts_at:`${v.date}T${v.time}:00+01:00`,duration_min:v.duration,repeat:v.repeat,repeat_until:v.repeat!=='none'&&v.until?v.until:null,people:pick});
   onDone(r.error?Object.assign(new Error(`Meeting saved, but the link failed: ${r.error}`),{code:/permission|Reconnect/i.test(r.error)?'scope':''}):undefined);}
  catch(x){const c=(x as {code?:string}).code;if(c==='scope'||c==='connect'){onDone(x as Error);return;}setErr((x as Error).message);setBusy(false);}
 }
 return <Modal title="New meeting" onClose={onClose} wide><form className="zn-modal-body" onSubmit={save}>
  <label className="zn-label">Title<input className="zn-input" value={v.title} maxLength={200} autoFocus onChange={e=>setV({...v,title:e.target.value})} placeholder="e.g. Weekly team check-in"/></label>
  <div className="zn-form-row"><label className="zn-label">Date<input className="zn-input" type="date" value={v.date} min={today} onChange={e=>setV({...v,date:e.target.value})}/></label>
   <label className="zn-label">Time (Lagos)<input className="zn-input" type="time" step={300} value={v.time} onChange={e=>setV({...v,time:e.target.value})}/></label>
   <label className="zn-label">Length<select className="zn-input" value={v.duration} onChange={e=>setV({...v,duration:Number(e.target.value)})}>{[15,30,45,60,90,120,180].map(n=><option key={n} value={n}>{n<60?`${n} min`:`${n/60} hour${n>60?'s':''}`}</option>)}</select></label></div>
  <div className="zn-form-row"><label className="zn-label">Repeats<select className="zn-input" value={v.repeat} onChange={e=>setV({...v,repeat:e.target.value})}>{Object.entries(repeatLabel).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
   {v.repeat!=='none'&&<label className="zn-label">Until <small>leave empty to keep going</small><input className="zn-input" type="date" value={v.until} min={v.date} onChange={e=>setV({...v,until:e.target.value})}/></label>}</div>
  <label className="zn-label">Agenda <small>optional</small><textarea className="zn-input" rows={3} maxLength={4000} value={v.agenda} onChange={e=>setV({...v,agenda:e.target.value})} placeholder="What will you cover?"/></label>
  <div className="zn-label">Invite {pick.length>0&&<small>{pick.length} picked</small>}
   <div className="zmt-pick"><label className="zb-search zmt-search"><Search size={14}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search the team"/></label>
    <button type="button" className="zn-link zb-linkbtn" onClick={()=>setPick(pick.length===team.length?[]:team.map(p=>p.user_id))}>{pick.length===team.length?'Clear':'Everyone'}</button></div>
   <div className="zmt-people-list">{shown.map(p=>{const on=pick.includes(p.user_id);return <button type="button" key={p.user_id} className={on?'is-on':''} aria-pressed={on} onClick={()=>setPick(on?pick.filter(x=>x!==p.user_id):[...pick,p.user_id])}>
    <Avatar m={p} size={26}/><span><b>{p.display_name}</b><small>{p.title||'Team member'}</small></span><i>{on&&<Check size={14}/>}</i></button>;})}</div></div>
  <p className="zn-note">Each person gets the meeting link in a DM from you and a push, plus an email if your Zoho mailbox is connected.{v.repeat!=='none'?' Repeating meetings open a fresh room two days before each one.':''}</p>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  <div className="zn-modal-foot"><button type="button" className="zn-btn" onClick={onClose}>Cancel</button><button type="submit" className="zn-btn is-primary" disabled={busy}>{busy?'Setting up…':'Set up meeting'}</button></div>
 </form></Modal>;
}
