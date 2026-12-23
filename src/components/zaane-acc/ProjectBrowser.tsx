'use client';
import Link from 'next/link';
import {useMemo,useState} from 'react';
import {ArrowRight,Search} from 'lucide-react';

export type ProjectItem={slug:string;title:string;group:string;line:string;cover:string;client:string};

// "All projects": search plus category tabs over every published case study.
export default function ProjectBrowser({items}:{items:ProjectItem[]}){
 const [q,setQ]=useState(''),[group,setGroup]=useState('All');
 const groups=useMemo(()=>['All',...[...new Set(items.map(i=>i.group).filter(Boolean))]],[items]);
 const s=q.trim().toLowerCase();
 const shown=items.filter(i=>(group==='All'||i.group===group)&&(!s||[i.title,i.line,i.client,i.group].join(' ').toLowerCase().includes(s)));
 return <>
  <div className="wrap pj-tools">
   <label className="pj-search"><Search aria-hidden/><input type="search" value={q} onChange={e=>setQ(e.target.value)} placeholder="Search projects" aria-label="Search projects"/></label>
   <div className="pj-tabs" role="group" aria-label="Filter projects">
    {groups.map(g=><button key={g} type="button" aria-pressed={group===g} onClick={()=>setGroup(g)}>{g}</button>)}
   </div>
  </div>
  <div className="rule"/>
  {shown.length===0?<div className="wrap pj-empty">Nothing matches that search.</div>:
  <div className="wrap pj-grid">
   {shown.map(p=><Link key={p.slug} href={`/projects/${p.slug}`} className="pj-cell">
    <div className="pj-pic">{p.cover?<img src={p.cover} alt="" loading="lazy"/>:<b>{p.title.slice(0,1)}</b>}</div>
    {p.group&&<span className="pill">{p.group}</span>}
    <h3>{p.title}</h3>
    {p.line&&<p>{p.line}</p>}
    <span className="link-mono">View case study<ArrowRight/></span>
   </Link>)}
  </div>}
 </>;
}
