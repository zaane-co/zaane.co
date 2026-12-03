'use client';
import {useEffect,useState} from 'react';
import {FolderKanban,ListChecks,Unlink,UserRound} from 'lucide-react';
import {Modal} from './Dialogs';
import {useZarn} from './ZarnProvider';
import type {NoteKind,NoteScope} from '@/lib/zarn-notes';

export const kindIcon=(k:NoteKind,size=12)=>k==='project'?<FolderKanban size={size}/>:k==='lead'?<UserRound size={size}/>:<ListChecks size={size}/>;

// Pick what a note is attached to: a project, a client or a task. Detach puts it back on its own.
export default function NoteAttachDialog({current,onPick,onClose}:{current:NoteScope|null;onPick:(s:NoteScope|null)=>void;onClose:()=>void}){
 const z=useZarn(),{db}=z;
 const projects=(z.projects??[]).filter(p=>!p.archived_at).map(p=>({id:p.id,name:p.name}));
 const clients=z.channels.filter(c=>c.kind==='client'&&c.lead_id).map(c=>({id:c.lead_id as string,name:z.title(c)}));
 const [kind,setKind]=useState<NoteKind>(current?.kind??'project'),[q,setQ]=useState(''),[tasks,setTasks]=useState<{id:string;title:string}[]|null>(null);
 useEffect(()=>{
  if(kind!=='task')return;let live=true;
  const wait=setTimeout(()=>{void (async()=>{
   let query=db.from('zarn_tasks').select('id,title').order('created_at',{ascending:false}).limit(50);
   const s=q.trim().replace(/[%_\\,()]/g,'');if(s)query=query.ilike('title',`%${s}%`);
   const {data}=await query;if(live)setTasks((data??[]) as {id:string;title:string}[]);
  })();},q?250:0);
  return()=>{live=false;clearTimeout(wait);};
 },[db,kind,q]);
 const needle=q.trim().toLowerCase();
 const rows:{id:string;name:string}[]=kind==='project'?projects.filter(p=>p.name.toLowerCase().includes(needle)):kind==='lead'?clients.filter(c=>c.name.toLowerCase().includes(needle)):(tasks??[]).map(t=>({id:t.id,name:t.title||'Untitled task'}));
 const tabs:[NoteKind,string][]=[['project','Project'],['lead','Client'],['task','Task']];
 return <Modal title="Attach note" onClose={onClose}>
  <div className="zn-modal-body">
   <div className="zno-seg" role="tablist">{tabs.map(([k,l])=><button key={k} type="button" role="tab" aria-selected={kind===k} className={kind===k?'is-on':''} onClick={()=>{setKind(k);setQ('');}}>{kindIcon(k,14)}{l}</button>)}</div>
   <input className="zn-input" value={q} onChange={e=>setQ(e.target.value)} placeholder={`Search ${kind==='lead'?'clients':kind==='project'?'projects':'tasks'}`} aria-label="Search"/>
   <ul className="zn-list zn-list-scroll">
    {rows.map(r=><li key={r.id}><button type="button" className="zno-pick" onClick={()=>onPick({kind,id:r.id})}><span>{r.name}</span>{current?.kind===kind&&current.id===r.id&&<em>Current</em>}</button></li>)}
    {!rows.length&&<li className="zno-none">{kind==='task'&&tasks===null?'Loading…':'Nothing found.'}</li>}
   </ul>
  </div>
  <div className="zn-modal-foot">{current&&<button type="button" className="zn-btn" onClick={()=>onPick(null)}><Unlink size={14}/>Detach</button>}<button type="button" className="zn-btn" onClick={onClose}>Cancel</button></div>
 </Modal>;
}
