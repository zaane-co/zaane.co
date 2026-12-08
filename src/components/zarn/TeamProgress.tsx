'use client';
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {ChevronDown,Users} from 'lucide-react';
import {useZarn} from './ZarnProvider';
import {Avatar} from './format';
import {RolePill} from './RolePick';

type T={id:string;project_id:string|null;lead_id:string|null;title:string;status:string;due_at:string|null;priority:string;role_id:string|null};
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const UNASSIGNED='__none';

// Team progress: a read-only look at how staff are doing, one folder per person. Only the tasks in projects and client spaces
// you are already a member of show up (that is decided by the same rules as everywhere else), and nothing here can be edited.
export default function TeamProgress(){
 const {db,me,people,projects,taskStatuses,rolesOf,roles}=useZarn();
 const allowed=me.zarnAdmin||rolesOf(me.user_id).some(r=>r.oversight)||roles.length===0;
 const [tasks,setTasks]=useState<T[]|null>(null),[links,setLinks]=useState<Record<string,string[]>>({}),[open,setOpen]=useState<string|null>(null),[failed,setFailed]=useState(false);
 useEffect(()=>{
  if(!allowed)return;let live=true;
  void (async()=>{
   const {data,error}=await db.from('zarn_tasks').select('id,project_id,lead_id,title,status,due_at,priority,role_id').or('project_id.not.is.null,lead_id.not.is.null').order('created_at',{ascending:false}).limit(2000);
   if(!live)return;if(error){setFailed(true);return;}
   const rows=(data??[]) as T[],map:Record<string,string[]>={};
   for(let i=0;i<rows.length;i+=100){
    const {data:a}=await db.from('zarn_task_assignees').select('task_id,user_id').in('task_id',rows.slice(i,i+100).map(t=>t.id));
    for(const r of (a??[]) as {task_id:string;user_id:string}[])(map[r.task_id]??=[]).push(r.user_id);
   }
   if(live){setLinks(map);setTasks(rows);}
  })();
  return()=>{live=false;};
 },[db,allowed]);

 const now=today();
 const folders=useMemo(()=>{
  const by=new Map<string,T[]>();
  for(const t of tasks??[]){const who=links[t.id]?.length?links[t.id]!:[UNASSIGNED];for(const u of who)(by.get(u)??by.set(u,[]).get(u)!).push(t);}
  const list=[...by.entries()].map(([user,ts])=>{
   const counts:Record<string,number>={};for(const t of ts)counts[t.status]=(counts[t.status]??0)+1;
   const overdue=ts.filter(t=>t.status!=='done'&&t.due_at&&t.due_at<now).length;
   return {user,ts,counts,overdue,done:counts.done??0};
  });
  return list.sort((a,b)=>(a.user===UNASSIGNED?1:0)-(b.user===UNASSIGNED?1:0)||b.overdue-a.overdue||(people[a.user]?.display_name??'').localeCompare(people[b.user]?.display_name??''));
 },[tasks,links,now,people]);
 const projectName=(id:string|null)=>id?projects?.find(p=>p.id===id)?.name??'Project':'Client task';

 if(!allowed)return <div className="zn-page"><header className="zn-page-head"><div><h1><Users size={20}/>Team progress</h1><p>This page is for roles an admin has given access to it.</p></div></header></div>;
 return <div className="zn-page">
  <header className="zn-page-head"><div><h1><Users size={20}/>Team progress</h1><p>How everyone is getting on, in the projects you are a member of. Look only: nothing here can be changed.</p></div></header>
  <div className="ztp" data-lenis-prevent>
   {failed?<p className="zn-empty-line">Could not load tasks. Try again in a moment.</p>
    :!tasks?<p className="zn-empty-line">Loading…</p>
    :!folders.length?<p className="zn-empty-line">No tasks to show yet. You only see tasks in projects you are a member of.</p>
    :<div className="ztp-grid">{folders.map(f=>{
     const p=f.user===UNASSIGNED?null:people[f.user],isOpen=open===f.user,pct=f.ts.length?Math.round(f.done/f.ts.length*100):0;
     const sorted=[...f.ts].sort((a,b)=>Number(a.status==='done')-Number(b.status==='done')||(a.due_at??'9999').localeCompare(b.due_at??'9999'));
     return <section key={f.user} className={`ztp-folder${isOpen?' is-open':''}`}>
      <button type="button" className="ztp-head" aria-expanded={isOpen} onClick={()=>setOpen(isOpen?null:f.user)}>
       {p?<Avatar m={p} size={38}/>:<span className="ztp-none"><Users size={18}/></span>}
       <span className="ztp-who"><b>{p?.display_name??(f.user===UNASSIGNED?'Not assigned yet':'Former member')}</b>
        <small>{p?rolesOf(p.user_id).map(r=>r.name).join(' · ')||p.title||'':'Tasks with nobody on them'}</small></span>
       <ChevronDown size={18} className="ztp-chev"/>
      </button>
      <div className="ztp-bar" role="img" aria-label={`${pct}% done`}><i style={{width:`${pct}%`}}/></div>
      <div className="ztp-counts">
       <span><b>{f.ts.length}</b> tasks</span>
       {taskStatuses.filter(s=>f.counts[s.key]).map(s=><span key={s.key}><i style={{background:s.color}}/><b>{f.counts[s.key]}</b> {s.label}</span>)}
       {f.overdue>0&&<span className="ztp-overdue"><b>{f.overdue}</b> overdue</span>}
      </div>
      {isOpen&&<ul className="ztp-list">{sorted.map(t=>{
       const st=taskStatuses.find(s=>s.key===t.status),late=t.status!=='done'&&!!t.due_at&&t.due_at<now;
       return <li key={t.id}>
        <Link href={t.project_id?`/zarn/projects/${t.project_id}`:t.lead_id?`/zarn/clients/${t.lead_id}`:'/zarn/todos'}>
         <b className={t.status==='done'?'is-done':''}>{t.title}</b>
         <small>{projectName(t.project_id)}{t.due_at?` · due ${new Date(t.due_at+'T00:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'})}`:''}{late?' · overdue':''}</small>
        </Link>
        <span className="ztp-tags"><RolePill id={t.role_id}/><span className="zp-pill" style={{background:st?.color??'#52525b'}}>{st?.label??t.status}</span></span>
       </li>;})}</ul>}
     </section>;})}</div>}
  </div>
 </div>;
}
