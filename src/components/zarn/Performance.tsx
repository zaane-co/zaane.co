'use client';
import {useEffect,useMemo,useState} from 'react';
import {Gauge,CheckCircle2,AlertTriangle,MessageSquare,Phone,FileText,Search,ArrowDown,ArrowUp} from 'lucide-react';
import {useZarn} from './ZarnProvider';
import {Avatar} from './format';
import {Modal} from './Dialogs';
import {fmtDay} from '@/lib/zarn-care';

type Person={user_id:string;name:string;title:string;last_seen_at:string|null;
 tasks:{open:number;inProgress:number;review:number;done:number;overdue:number;onTime:number;late:number;created:number};
 projects:{id:string;name:string;color:string;done:number;open:number}[];
 work:{docs:number;sheets:number;forms:number;edits:number;files:number};
 activity:{messages:number;calls:number;callMinutes:number};
 doneList:{id:string;title:string;project:string;at:string;late:boolean}[];overdueList:{id:string;title:string;project:string;due:string}[]};
const periods=[['7','7 days'],['30','30 days'],['90','90 days'],['month','This month']] as const;
type Col={key:string;label:string;val:(p:Person)=>number;tip:string};
const onTime=(p:Person)=>p.tasks.onTime+p.tasks.late?Math.round(p.tasks.onTime/(p.tasks.onTime+p.tasks.late)*100):-1;
const output=(p:Person)=>p.work.docs+p.work.sheets+p.work.forms+p.work.files;
const cols:Col[]=[
 {key:'done',label:'Completed',val:p=>p.tasks.done,tip:'Tasks finished in this period'},
 {key:'open',label:'Open',val:p=>p.tasks.open,tip:'Tasks assigned and not done'},
 {key:'overdue',label:'Overdue',val:p=>p.tasks.overdue,tip:'Open tasks past their due date'},
 {key:'ontime',label:'On time',val:onTime,tip:'Share of finished tasks done by their due date'},
 {key:'projects',label:'Projects',val:p=>p.projects.length,tip:'Active projects they’re on'},
 {key:'output',label:'Work',val:output,tip:'Docs, sheets, forms and files they made'},
 {key:'messages',label:'Messages',val:p=>p.activity.messages,tip:'Messages sent'},
 {key:'calls',label:'Call time',val:p=>p.activity.callMinutes,tip:'Minutes in calls'},
];
const mins=(m:number)=>m<60?`${m}m`:`${Math.floor(m/60)}h ${m%60}m`;
const ago=(t:string|null)=>{if(!t)return 'Never';const d=(Date.now()-new Date(t).getTime())/60000;return d<5?'Active now':d<60?`${Math.round(d)}m ago`:d<1440?`${Math.round(d/60)}h ago`:`${Math.round(d/1440)}d ago`;};
const cell=(c:Col,p:Person)=>c.key==='ontime'?(onTime(p)<0?'–':`${onTime(p)}%`):c.key==='calls'?mins(p.activity.callMinutes):String(c.val(p));

export default function Performance(){
 const {people:dir}=useZarn();
 const [period,setPeriod]=useState<string>('30'),[data,setData]=useState<Person[]|null>(null),[err,setErr]=useState('');
 const [sort,setSort]=useState<{key:string;desc:boolean}>({key:'done',desc:true}),[q,setQ]=useState(''),[open,setOpen]=useState<Person|null>(null);
 useEffect(()=>{let live=true;void (async()=>{setData(null);setErr('');
  try{const r=await fetch('/api/zarn/performance',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({period})});const j=await r.json();
   if(!r.ok)throw new Error(j.error??'Could not load Performance.');if(live)setData(j.people);}catch(e){if(live){setErr((e as Error).message);setData([]);}}})();return()=>{live=false;};},[period]);
 const rows=useMemo(()=>{const c=cols.find(x=>x.key===sort.key);const t=q.trim().toLowerCase();
  return (data??[]).filter(p=>!t||`${p.name} ${p.title}`.toLowerCase().includes(t)).sort((a,b)=>{const d=c?c.val(a)-c.val(b):a.name.localeCompare(b.name);return sort.desc?-d:d;});},[data,sort,q]);
 const sum=(f:(p:Person)=>number)=>(data??[]).reduce((s,p)=>s+f(p),0);
 const all=sum(p=>p.tasks.onTime+p.tasks.late),teamOnTime=all?Math.round(sum(p=>p.tasks.onTime)/all*100):null;
 const label=periods.find(p=>p[0]===period)![1].toLowerCase();

 return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent>
  <header className="zn-page-head zpf-head"><div><h1><Gauge size={20}/>Performance</h1><p>What each person got done: tasks, projects, work and activity. Only admins see this.</p></div>
   <div className="zpf-acts"><label className="zb-search"><Search size={14}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search people"/></label>
    <div className="zm-filter zpf-period" role="tablist">{periods.map(([v,l])=><button key={v} type="button" role="tab" aria-selected={period===v} className={period===v?'is-on':''} onClick={()=>setPeriod(v)}>{l}</button>)}</div></div></header>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  <div className="zpf-stats">
   <div><small><CheckCircle2 size={14}/>Tasks completed</small><b>{data?sum(p=>p.tasks.done):'…'}</b><span>in the last {label==='this month'?'month so far':label}</span></div>
   <div><small><AlertTriangle size={14}/>Overdue now</small><b className={data&&sum(p=>p.tasks.overdue)?'zpf-bad':''}>{data?sum(p=>p.tasks.overdue):'…'}</b><span>{data?sum(p=>p.tasks.open):'…'} tasks open</span></div>
   <div><small><Gauge size={14}/>On time</small><b>{teamOnTime==null?'–':`${teamOnTime}%`}</b><span>of finished tasks with a due date</span></div>
   <div><small><FileText size={14}/>Work made</small><b>{data?sum(output):'…'}</b><span>docs, sheets, forms and files</span></div>
   <div><small><MessageSquare size={14}/>Messages</small><b>{data?sum(p=>p.activity.messages).toLocaleString():'…'}</b><span>sent across ZARN</span></div>
   <div><small><Phone size={14}/>Call time</small><b>{data?mins(sum(p=>p.activity.callMinutes)):'…'}</b><span>{data?sum(p=>p.activity.calls):'…'} calls joined</span></div>
  </div>
  {data===null?<p className="zn-note zpf-pad">Loading…</p>:rows.length===0?<p className="zn-note zpf-pad">{q?'Nobody matches.':'No team members yet.'}</p>:
  <div className="zpf-tablewrap"><table className="zpf-table">
   <thead><tr><th className="zpf-who">Person</th>{cols.map(c=><th key={c.key} title={c.tip}><button type="button" onClick={()=>setSort(s=>({key:c.key,desc:s.key===c.key?!s.desc:true}))} className={sort.key===c.key?'is-on':''}>
    {c.label}{sort.key===c.key&&(sort.desc?<ArrowDown size={12}/>:<ArrowUp size={12}/>)}</button></th>)}<th>Last active</th></tr></thead>
   <tbody>{rows.map(p=><tr key={p.user_id} tabIndex={0} onClick={()=>setOpen(p)} onKeyDown={e=>{if(e.key==='Enter')setOpen(p);}}>
    <td className="zpf-who"><Avatar m={dir[p.user_id]} size={30} name={p.name}/><span><b>{p.name}</b><small>{p.title||'Team member'}</small></span></td>
    {cols.map(c=><td key={c.key} className={c.key==='overdue'&&p.tasks.overdue?'zpf-bad':c.key==='done'&&p.tasks.done?'zpf-good':''}>{cell(c,p)}</td>)}
    <td className="zpf-muted">{ago(p.last_seen_at)}</td></tr>)}</tbody>
  </table></div>}
  <p className="zn-note zpf-pad zpf-foot">A task counts as completed when it’s marked done; its finish date is when it was last changed. Meetings from Zoho will show here once connected.</p>
  {open&&<Modal title={open.name} onClose={()=>setOpen(null)} wide><div className="zn-modal-body zpf-detail">
   <div className="zpf-mini">
    <div><b>{open.tasks.done}</b><small>Completed</small></div><div><b>{open.tasks.inProgress}</b><small>In progress</small></div><div><b>{open.tasks.review}</b><small>In review</small></div>
    <div><b className={open.tasks.overdue?'zpf-bad':''}>{open.tasks.overdue}</b><small>Overdue</small></div><div><b>{onTime(open)<0?'–':`${onTime(open)}%`}</b><small>On time</small></div><div><b>{open.tasks.created}</b><small>Tasks created</small></div>
   </div>
   <h3>Projects</h3>
   {open.projects.length?<ul className="zpf-list">{open.projects.map(p=><li key={p.id}><i className="zp-dot" style={{background:p.color}}>{p.name.slice(0,1).toUpperCase()}</i><span>{p.name}</span><small>{p.done} done · {p.open} open</small></li>)}</ul>:<p className="zn-note">Not on any active project.</p>}
   <h3>Work</h3>
   <div className="zpf-mini is-five"><div><b>{open.work.docs}</b><small>Docs</small></div><div><b>{open.work.sheets}</b><small>Sheets</small></div><div><b>{open.work.forms}</b><small>Forms</small></div><div><b>{open.work.edits}</b><small>Saved versions</small></div><div><b>{open.work.files}</b><small>Files</small></div></div>
   <h3>Activity</h3>
   <div className="zpf-mini is-four"><div><b>{open.activity.messages.toLocaleString()}</b><small>Messages</small></div><div><b>{open.activity.calls}</b><small>Calls joined</small></div><div><b>{mins(open.activity.callMinutes)}</b><small>Call time</small></div><div><b>{ago(open.last_seen_at)}</b><small>Last active</small></div></div>
   {open.overdueList.length>0&&<><h3>Overdue</h3><ul className="zpf-list">{open.overdueList.map(t=><li key={t.id}><AlertTriangle size={14} className="zpf-bad"/><span>{t.title}</span><small>{t.project?`${t.project} · `:''}due {fmtDay(t.due)}</small></li>)}</ul></>}
   <h3>Recently completed</h3>
   {open.doneList.length?<ul className="zpf-list">{open.doneList.map(t=><li key={t.id}><CheckCircle2 size={14} className={t.late?'zpf-bad':'zpf-good'}/><span>{t.title}</span><small>{t.project?`${t.project} · `:''}{fmtDay(t.at.slice(0,10))}{t.late?' · late':''}</small></li>)}</ul>:<p className="zn-note">Nothing completed in this period.</p>}
  </div></Modal>}
 </div></div>;
}
