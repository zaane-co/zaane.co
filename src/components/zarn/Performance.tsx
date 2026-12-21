'use client';
import {createContext,useContext,useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {Gauge,CheckCircle2,AlertTriangle,MessageSquare,Phone,FileText,Search,ArrowDown,ArrowUp,ListChecks,FolderKanban,Activity,CalendarDays,ArrowLeft,UserRound,Clock} from 'lucide-react';
import {useZarn} from './ZarnProvider';
import {Avatar} from './format';
import {fmtDay} from '@/lib/zarn-care';

export type Person={user_id:string;name:string;title:string;last_seen_at:string|null;
 tasks:{open:number;inProgress:number;review:number;done:number;overdue:number;onTime:number;late:number;created:number};
 projects:{id:string;name:string;color:string;done:number;open:number}[];
 work:{docs:number;sheets:number;forms:number;edits:number;files:number};
 activity:{messages:number;calls:number;callMinutes:number};
 meetings:{count:number;hosted:number;minutes:number};
 time:{days:number;onTime:number;early:number;late:number;avgLate:number;leftEarly:number;planned:number;done:number;moved:number;notDone:number};
 doneList:{id:string;title:string;project:string;at:string;late:boolean}[];overdueList:{id:string;title:string;project:string;due:string}[]};
// Team totals come from the server, which counts each task once however many people share it and leaves out people who only oversee.
export type Team={done:number;open:number;inProgress:number;overdue:number;onTime:number;late:number};
export type View='overview'|'tasks'|'projects'|'work'|'activity'|'meetings'|'attendance';
const periods=[['7','7 days'],['30','30 days'],['90','90 days'],['month','This month']] as const;
type Col={key:string;label:string;val:(p:Person)=>number;tip:string;show?:(p:Person)=>string;tone?:(p:Person)=>string};
const onTime=(p:Person)=>p.tasks.onTime+p.tasks.late?Math.round(p.tasks.onTime/(p.tasks.onTime+p.tasks.late)*100):-1;
const output=(p:Person)=>p.work.docs+p.work.sheets+p.work.forms+p.work.files;
const mins=(m:number)=>m<60?`${m}m`:`${Math.floor(m/60)}h ${m%60}m`;
const ago=(t:string|null)=>{if(!t)return 'Never';const d=(Date.now()-new Date(t).getTime())/60000;return d<5?'Active now':d<60?`${Math.round(d)}m ago`:d<1440?`${Math.round(d/60)}h ago`:`${Math.round(d/1440)}d ago`;};
const pct=(p:Person)=>onTime(p)<0?'–':`${onTime(p)}%`;
const C={
 done:{key:'done',label:'Completed',val:(p:Person)=>p.tasks.done,tip:'Tasks finished in this period',tone:(p:Person)=>p.tasks.done?'zpf-good':''},
 open:{key:'open',label:'Open',val:(p:Person)=>p.tasks.open,tip:'Tasks assigned and not done'},
 prog:{key:'prog',label:'In progress',val:(p:Person)=>p.tasks.inProgress,tip:'Open tasks marked in progress'},
 review:{key:'review',label:'In review',val:(p:Person)=>p.tasks.review,tip:'Open tasks waiting for review'},
 overdue:{key:'overdue',label:'Overdue',val:(p:Person)=>p.tasks.overdue,tip:'Open tasks past their due date',tone:(p:Person)=>p.tasks.overdue?'zpf-bad':''},
 ontime:{key:'ontime',label:'On time',val:onTime,tip:'Share of finished tasks done by their due date',show:pct},
 created:{key:'created',label:'Created',val:(p:Person)=>p.tasks.created,tip:'Tasks they created in this period'},
 projects:{key:'projects',label:'Projects',val:(p:Person)=>p.projects.length,tip:'Active projects they’re on'},
 output:{key:'output',label:'Work',val:output,tip:'Docs, sheets, forms and files they made'},
 docs:{key:'docs',label:'Docs',val:(p:Person)=>p.work.docs,tip:'Docs created'},
 sheets:{key:'sheets',label:'Sheets',val:(p:Person)=>p.work.sheets,tip:'Sheets created'},
 forms:{key:'forms',label:'Forms',val:(p:Person)=>p.work.forms,tip:'Forms created'},
 edits:{key:'edits',label:'Saved versions',val:(p:Person)=>p.work.edits,tip:'Versions saved on docs and sheets'},
 files:{key:'files',label:'Files',val:(p:Person)=>p.work.files,tip:'Files uploaded to Drive'},
 messages:{key:'messages',label:'Messages',val:(p:Person)=>p.activity.messages,tip:'Messages sent',show:(p:Person)=>p.activity.messages.toLocaleString()},
 calls:{key:'calls',label:'Calls',val:(p:Person)=>p.activity.calls,tip:'Calls joined'},
 meets:{key:'meets',label:'Meetings',val:(p:Person)=>p.meetings.count,tip:'Meetings they were invited to that took place'},
 hosted:{key:'hosted',label:'Hosted',val:(p:Person)=>p.meetings.hosted,tip:'Meetings they set up'},
 meettime:{key:'meettime',label:'Meeting time',val:(p:Person)=>p.meetings.minutes,tip:'Scheduled minutes of those meetings',show:(p:Person)=>mins(p.meetings.minutes)},
 days:{key:'days',label:'Days',val:(p:Person)=>p.time.days,tip:'Days they clocked in'},
 arrOn:{key:'arrOn',label:'On time',val:(p:Person)=>p.time.onTime+p.time.early,tip:'Days they clocked in by the start time (plus grace)',tone:(p:Person)=>p.time.onTime+p.time.early?'zpf-good':''},
 arrLate:{key:'arrLate',label:'Late',val:(p:Person)=>p.time.late,tip:'Days their first clock-in was after the start time plus grace',tone:(p:Person)=>p.time.late?'zpf-bad':''},
 avgLate:{key:'avgLate',label:'Avg. late',val:(p:Person)=>p.time.avgLate,tip:'Average minutes late, on the days they were late',show:(p:Person)=>p.time.late?mins(p.time.avgLate):'–'},
 leftEarly:{key:'leftEarly',label:'Left early',val:(p:Person)=>p.time.leftEarly,tip:'Days they clocked out before the end time',tone:(p:Person)=>p.time.leftEarly?'zpf-bad':''},
 planned:{key:'planned',label:'Planned',val:(p:Person)=>p.time.planned,tip:'Tasks they planned at clock-in'},
 kept:{key:'kept',label:'Plan kept',val:(p:Person)=>p.time.planned?Math.round(p.time.done/p.time.planned*100):-1,tip:'Share of planned tasks they marked done at clock-out',show:(p:Person)=>p.time.planned?`${Math.round(p.time.done/p.time.planned*100)}%`:'–'},
 notDone:{key:'notDone',label:'Not done',val:(p:Person)=>p.time.notDone+p.time.moved,tip:'Planned tasks moved or not done',tone:(p:Person)=>p.time.notDone+p.time.moved?'zpf-bad':''},
 calltime:{key:'calltime',label:'Call time',val:(p:Person)=>p.activity.callMinutes,tip:'Minutes in calls',show:(p:Person)=>mins(p.activity.callMinutes)},
} satisfies Record<string,Col>;
const viewCols:Record<Exclude<View,'projects'>,Col[]>={
 meetings:[C.meets,C.hosted,C.meettime],
 attendance:[C.days,C.arrOn,C.arrLate,C.avgLate,C.leftEarly,C.planned,C.kept,C.notDone],
 overview:[C.done,C.open,C.overdue,C.ontime,C.projects,C.output,C.messages,C.calltime],
 tasks:[C.done,C.open,C.prog,C.review,C.overdue,C.ontime,C.created],
 work:[C.output,C.docs,C.sheets,C.forms,C.edits,C.files],
 activity:[C.messages,C.calls,C.calltime],
};
const heads:Record<View,{icon:React.ReactNode;title:string;sub:string}>={
 overview:{icon:<Gauge size={20}/>,title:'Performance',sub:'What each person got done: tasks, projects, work and activity. Only admins see this.'},
 attendance:{icon:<Clock size={20}/>,title:'Attendance',sub:'Who clocked in on time, who was late, and how much of their day plan they finished.'},
 tasks:{icon:<ListChecks size={20}/>,title:'Tasks',sub:'Who finished what, what’s open, and what’s late.'},
 projects:{icon:<FolderKanban size={20}/>,title:'Projects',sub:'Progress on each active project and who is moving it.'},
 work:{icon:<FileText size={20}/>,title:'Work',sub:'Docs, sheets, forms and files each person made.'},
 activity:{icon:<Activity size={20}/>,title:'Activity',sub:'Messages, calls and when people were last around.'},
 meetings:{icon:<CalendarDays size={20}/>,title:'Meetings',sub:'Meetings each person was invited to and hosted.'},
};

// One load per period, shared by every Performance page while you move between them.
const Ctx=createContext<{period:string;setPeriod:(p:string)=>void;data:Person[]|null;team:Team|null;err:string}>({period:'30',setPeriod:()=>{},data:null,team:null,err:''});
export function PerformanceData({children}:{children:React.ReactNode}){
 const [period,setPeriod]=useState('30'),[data,setData]=useState<Person[]|null>(null),[team,setTeam]=useState<Team|null>(null),[err,setErr]=useState('');
 useEffect(()=>{let live=true;void (async()=>{setData(null);setErr('');
  try{const r=await fetch('/api/zarn/performance',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({period})});const j=await r.json();
   if(!r.ok)throw new Error(j.error??'Could not load Performance.');if(live)setData(j.people);setTeam((j.team as Team|undefined)??null);}catch(e){if(live){setErr((e as Error).message);setData([]);}}})();return()=>{live=false;};},[period]);
 return <Ctx.Provider value={{period,setPeriod,data,team,err}}>{children}</Ctx.Provider>;
}

function Head({view,extra}:{view:View;extra?:React.ReactNode}){
 const {period,setPeriod}=useContext(Ctx),h=heads[view];
 return <header className="zn-page-head zpf-head"><div><h1>{h.icon}{h.title}</h1><p>{h.sub}</p></div>
  <div className="zpf-acts">{extra}{view!=='meetings'&&<div className="zm-filter zpf-period" role="tablist">{periods.map(([v,l])=><button key={v} type="button" role="tab" aria-selected={period===v} className={period===v?'is-on':''} onClick={()=>setPeriod(v)}>{l}</button>)}</div>}</div></header>;
}

export default function Performance({view}:{view:View}){
 const {people:dir}=useZarn(),router=useRouter(),{period,data,team,err}=useContext(Ctx);
 const [sort,setSort]=useState<{key:string;desc:boolean}>({key:view==='activity'?'messages':view==='work'?'output':view==='meetings'?'meets':'done',desc:true}),[q,setQ]=useState('');
 const cols=view==='projects'?[]:viewCols[view];
 const rows=useMemo(()=>{const c=cols.find(x=>x.key===sort.key);const t=q.trim().toLowerCase();
  return (data??[]).filter(p=>!t||`${p.name} ${p.title}`.toLowerCase().includes(t)).sort((a,b)=>{const d=c?c.val(a)-c.val(b):a.name.localeCompare(b.name);return sort.desc?-d:d;});},[data,sort,q,cols]);
 const sum=(f:(p:Person)=>number)=>(data??[]).reduce((s,p)=>s+f(p),0);
 const tsum=(k:'done'|'open'|'inProgress'|'overdue')=>team?team[k]:sum(p=>p.tasks[k]);
 const tOn=team?team.onTime:sum(p=>p.tasks.onTime),tAll=tOn+(team?team.late:sum(p=>p.tasks.late)),teamOnTime=tAll?Math.round(tOn/tAll*100):null;
 const label=periods.find(p=>p[0]===period)![1].toLowerCase(),span=label==='this month'?'this month':`in the last ${label}`;
 const v=(n:number|string)=>data?n:'…';
 const search=<label className="zb-search"><Search size={14}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search people"/></label>;


 const stats:Record<string,React.ReactNode[]>={
  overview:[<S key="a" icon={<CheckCircle2 size={14}/>} label="Tasks completed" value={v(tsum('done'))} sub={span}/>,<S key="b" icon={<AlertTriangle size={14}/>} label="Overdue now" bad={!!tsum('overdue')} value={v(tsum('overdue'))} sub={`${v(tsum('open'))} tasks open`}/>,
   <S key="c" icon={<Gauge size={14}/>} label="On time" value={teamOnTime==null?'–':`${teamOnTime}%`} sub="of finished tasks with a due date"/>,<S key="d" icon={<FileText size={14}/>} label="Work made" value={v(sum(output))} sub="docs, sheets, forms and files"/>,
   <S key="e" icon={<MessageSquare size={14}/>} label="Messages" value={v(sum(p=>p.activity.messages).toLocaleString())} sub="sent across ZARN"/>,<S key="f" icon={<Phone size={14}/>} label="Call time" value={v(mins(sum(p=>p.activity.callMinutes)))} sub={`${v(sum(p=>p.activity.calls))} calls joined`}/>],
  tasks:[<S key="a" icon={<CheckCircle2 size={14}/>} label="Completed" value={v(tsum('done'))} sub={span}/>,<S key="b" icon={<ListChecks size={14}/>} label="Open" value={v(tsum('open'))} sub={`${v(tsum('inProgress'))} in progress`}/>,
   <S key="c" icon={<AlertTriangle size={14}/>} label="Overdue" bad={!!tsum('overdue')} value={v(tsum('overdue'))} sub="open and past due"/>,<S key="d" icon={<Gauge size={14}/>} label="On time" value={teamOnTime==null?'–':`${teamOnTime}%`} sub="of finished tasks with a due date"/>],
  work:[<S key="a" icon={<FileText size={14}/>} label="Docs" value={v(sum(p=>p.work.docs))} sub={span}/>,<S key="b" icon={<FileText size={14}/>} label="Sheets" value={v(sum(p=>p.work.sheets))} sub={span}/>,
   <S key="c" icon={<FileText size={14}/>} label="Forms" value={v(sum(p=>p.work.forms))} sub={span}/>,<S key="d" icon={<FileText size={14}/>} label="Files" value={v(sum(p=>p.work.files))} sub="uploaded to Drive"/>],
  meetings:[<S key="a" icon={<CalendarDays size={14}/>} label="Meetings held" value={v(sum(p=>p.meetings.hosted))} sub={span}/>,<S key="b" icon={<CalendarDays size={14}/>} label="Meeting time" value={v(mins(sum(p=>p.meetings.minutes)))} sub="scheduled, across everyone invited"/>,
   <S key="c" icon={<CalendarDays size={14}/>} label="Invites" value={v(sum(p=>p.meetings.count))} sub="people invited to meetings held"/>],
  attendance:(()=>{const on=sum(p=>p.time.onTime+p.time.early),lt=sum(p=>p.time.late),pl=sum(p=>p.time.planned),dn=sum(p=>p.time.done);return [<S key="a" icon={<Clock size={14}/>} label="On time" value={v(on+lt?`${Math.round(on/(on+lt)*100)}%`:'–')} sub={`${v(on)} of ${v(on+lt)} days`}/>,<S key="b" icon={<AlertTriangle size={14}/>} label="Late days" bad={!!lt} value={v(lt)} sub={span}/>,
   <S key="c" icon={<ListChecks size={14}/>} label="Plan kept" value={v(pl?`${Math.round(dn/pl*100)}%`:'–')} sub={`${v(dn)} of ${v(pl)} planned tasks done`}/>,<S key="d" icon={<AlertTriangle size={14}/>} label="Left early" bad={!!sum(p=>p.time.leftEarly)} value={v(sum(p=>p.time.leftEarly))} sub="days"/>];})(),
  activity:[<S key="a" icon={<MessageSquare size={14}/>} label="Messages" value={v(sum(p=>p.activity.messages).toLocaleString())} sub={span}/>,<S key="b" icon={<Phone size={14}/>} label="Calls joined" value={v(sum(p=>p.activity.calls))} sub={span}/>,
   <S key="c" icon={<Phone size={14}/>} label="Call time" value={v(mins(sum(p=>p.activity.callMinutes)))} sub={span}/>],
 };

 if(view==='projects'){
  const map=new Map<string,{id:string;name:string;color:string;done:number;open:number;people:{p:Person;done:number;open:number}[]}>();
  for(const p of data??[])for(const pr of p.projects){const e=map.get(pr.id)??{id:pr.id,name:pr.name,color:pr.color,done:0,open:0,people:[]};e.done+=pr.done;e.open+=pr.open;e.people.push({p,done:pr.done,open:pr.open});map.set(pr.id,e);}
  const list=[...map.values()].sort((a,b)=>b.done-a.done||b.open-a.open);
  return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent><Head view="projects"/>
   {err&&<p className="zb-err" role="alert">{err}</p>}
   {data===null?<p className="zn-note zpf-pad">Loading…</p>:!list.length?<p className="zn-note zpf-pad">No active projects with people on them.</p>:
   <div className="zpf-projects">{list.map(pr=>{const total=pr.done+pr.open;return <section key={pr.id} className="zpf-proj">
    <header><i className="zp-dot" style={{background:pr.color}}>{pr.name.slice(0,1).toUpperCase()}</i><Link href={`/zarn/projects/${pr.id}`}><b>{pr.name}</b></Link><small>{pr.done} done {span} · {pr.open} open</small></header>
    <div className="zpf-bar"><i style={{width:`${total?Math.round(pr.done/total*100):0}%`}}/></div>
    <ul>{pr.people.sort((a,b)=>b.done-a.done||b.open-a.open).map(x=><li key={x.p.user_id}><Link href={`/zarn/performance/p/${x.p.user_id}`}><Avatar m={dir[x.p.user_id]} size={22} name={x.p.name}/><span>{x.p.name}</span></Link><small>{x.done} done · {x.open} open</small></li>)}</ul>
   </section>;})}</div>}
  </div></div>;
 }

 return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent>
  <Head view={view} extra={search}/>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  <div className={`zpf-stats is-${stats[view].length}`}>{stats[view]}</div>
  {view==='tasks'&&data&&data.some(p=>p.overdueList.length)&&<><h3 className="zpf-h3">Overdue right now</h3><ul className="zpf-list zpf-wide">{data.flatMap(p=>p.overdueList.map(t=>({...t,p}))).sort((a,b)=>a.due.localeCompare(b.due)).slice(0,20).map(t=>
   <li key={`${t.p.user_id}-${t.id}`}><AlertTriangle size={14} className="zpf-bad"/><span>{t.title}</span><small>{t.project?`${t.project} · `:''}due {fmtDay(t.due)}</small><Link href={`/zarn/performance/p/${t.p.user_id}`} className="zpf-who-chip"><Avatar m={dir[t.p.user_id]} size={20} name={t.p.name}/>{t.p.name}</Link></li>)}</ul></>}
  {data===null?<p className="zn-note zpf-pad">Loading…</p>:rows.length===0?<p className="zn-note zpf-pad">{q?'Nobody matches.':'No team members yet.'}</p>:
  <div className="zpf-tablewrap"><table className="zpf-table">
   <thead><tr><th className="zpf-who">Person</th>{cols.map(c=><th key={c.key} title={c.tip}><button type="button" onClick={()=>setSort(s=>({key:c.key,desc:s.key===c.key?!s.desc:true}))} className={sort.key===c.key?'is-on':''}>
    {c.label}{sort.key===c.key&&(sort.desc?<ArrowDown size={12}/>:<ArrowUp size={12}/>)}</button></th>)}<th>Last active</th></tr></thead>
   <tbody>{rows.map(p=><tr key={p.user_id} tabIndex={0} onClick={()=>router.push(`/zarn/performance/p/${p.user_id}`)} onKeyDown={e=>{if(e.key==='Enter')router.push(`/zarn/performance/p/${p.user_id}`);}}>
    <td className="zpf-who"><Avatar m={dir[p.user_id]} size={30} name={p.name}/><span><b>{p.name}</b><small>{p.title||'Team member'}</small></span></td>
    {cols.map(c=><td key={c.key} className={c.tone?.(p)??''}>{c.show?c.show(p):String(c.val(p))}</td>)}
    <td className="zpf-muted">{ago(p.last_seen_at)}</td></tr>)}</tbody>
  </table></div>}
  {view==='meetings'&&<p className="zn-note zpf-pad zpf-foot">Counts meetings set up in ZARN Meetings. Who actually joined, and for how long, comes next from Zoho Meeting reports.</p>}
  {view!=='activity'&&view!=='work'&&view!=='meetings'&&<p className="zn-note zpf-pad zpf-foot">A task counts as completed when it’s marked done; its finish date is when it was last changed.</p>}
 </div></div>;
}

function S({icon,label,value,sub,bad}:{icon:React.ReactNode;label:string;value:React.ReactNode;sub:string;bad?:boolean}){
 return <div><small>{icon}{label}</small><b className={bad?'zpf-bad':''}>{value}</b><span>{sub}</span></div>;
}

// One person, full page.
export function PersonPerformance({id}:{id:string}){
 const {people:dir}=useZarn(),{data,err}=useContext(Ctx);
 const p=data?.find(x=>x.user_id===id);
 return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent>
  <header className="zn-page-head zpf-head"><div className="zpf-person-head"><Link href="/zarn/performance" className="zn-btn zpf-back" aria-label="Back to Performance"><ArrowLeft size={15}/></Link>
   {p?<><Avatar m={dir[id]} size={36} name={p.name}/><div><h1>{p.name}</h1><p>{p.title||'Team member'} · last active {ago(p.last_seen_at).toLowerCase()}</p></div></>:<div><h1><UserRound size={20}/>Person</h1></div>}</div>
   <PeriodSwitch/></header>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  {data===null?<p className="zn-note zpf-pad">Loading…</p>:!p?<p className="zn-note zpf-pad">This person isn’t an active team member.</p>:<div className="zpf-detail zpf-pad">
   <h3>Tasks</h3>
   <div className="zpf-mini">
    <div><b>{p.tasks.done}</b><small>Completed</small></div><div><b>{p.tasks.inProgress}</b><small>In progress</small></div><div><b>{p.tasks.review}</b><small>In review</small></div>
    <div><b className={p.tasks.overdue?'zpf-bad':''}>{p.tasks.overdue}</b><small>Overdue</small></div><div><b>{pct(p)}</b><small>On time</small></div><div><b>{p.tasks.created}</b><small>Tasks created</small></div>
   </div>
   <div className="zpf-two">
    <div><h3>Recently completed</h3>
     {p.doneList.length?<ul className="zpf-list">{p.doneList.map(t=><li key={t.id}><CheckCircle2 size={14} className={t.late?'zpf-bad':'zpf-good'}/><span>{t.title}</span><small>{t.project?`${t.project} · `:''}{fmtDay(t.at.slice(0,10))}{t.late?' · late':''}</small></li>)}</ul>:<p className="zn-note">Nothing completed in this period.</p>}</div>
    <div><h3>Overdue</h3>
     {p.overdueList.length?<ul className="zpf-list">{p.overdueList.map(t=><li key={t.id}><AlertTriangle size={14} className="zpf-bad"/><span>{t.title}</span><small>{t.project?`${t.project} · `:''}due {fmtDay(t.due)}</small></li>)}</ul>:<p className="zn-note">Nothing overdue.</p>}</div>
   </div>
   <h3>Projects</h3>
   {p.projects.length?<ul className="zpf-list">{p.projects.map(x=><li key={x.id}><i className="zp-dot" style={{background:x.color}}>{x.name.slice(0,1).toUpperCase()}</i><Link href={`/zarn/projects/${x.id}`}><span>{x.name}</span></Link><small>{x.done} done · {x.open} open</small></li>)}</ul>:<p className="zn-note">Not on any active project.</p>}
   <h3>Work</h3>
   <div className="zpf-mini is-five"><div><b>{p.work.docs}</b><small>Docs</small></div><div><b>{p.work.sheets}</b><small>Sheets</small></div><div><b>{p.work.forms}</b><small>Forms</small></div><div><b>{p.work.edits}</b><small>Saved versions</small></div><div><b>{p.work.files}</b><small>Files</small></div></div>
   <h3>Activity</h3>
   <h3>Meetings</h3>
   <div className="zpf-mini is-four"><div><b>{p.meetings.count}</b><small>Meetings</small></div><div><b>{p.meetings.hosted}</b><small>Hosted</small></div><div><b>{mins(p.meetings.minutes)}</b><small>Meeting time</small></div><div><b>{p.meetings.count?mins(Math.round(p.meetings.minutes/p.meetings.count)):'–'}</b><small>Average length</small></div></div>
   <h3>Chat and calls</h3>
   <div className="zpf-mini is-four"><div><b>{p.activity.messages.toLocaleString()}</b><small>Messages</small></div><div><b>{p.activity.calls}</b><small>Calls joined</small></div><div><b>{mins(p.activity.callMinutes)}</b><small>Call time</small></div><div><b>{ago(p.last_seen_at)}</b><small>Last active</small></div></div>
  </div>}
 </div></div>;
}
function PeriodSwitch(){const {period,setPeriod}=useContext(Ctx);
 return <div className="zm-filter zpf-period" role="tablist">{periods.map(([v,l])=><button key={v} type="button" role="tab" aria-selected={period===v} className={period===v?'is-on':''} onClick={()=>setPeriod(v)}>{l}</button>)}</div>;}

