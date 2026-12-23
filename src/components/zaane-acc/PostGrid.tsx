'use client';
import Link from 'next/link';
import {useState} from 'react';
import {Search} from 'lucide-react';

export type Post={slug:string;title:string;excerpt:string;cover:string;category:string;date:string};

// Journal: category tabs and a search over the posts, in a three-column grid.
export default function PostGrid({posts,categories}:{posts:Post[];categories:string[]}){
 const [cat,setCat]=useState('All'),[q,setQ]=useState('');
 const s=q.trim().toLowerCase();
 const shown=posts.filter(p=>(cat==='All'||p.category===cat)&&(!s||[p.title,p.excerpt,p.category].join(' ').toLowerCase().includes(s)));
 return <>
  <div className="wrap bl-bar">
   <h2>Recent posts</h2>
   <div className="bl-ctl">
    <div className="pj-tabs">{['All',...categories].map(c=><button key={c} type="button" aria-pressed={cat===c} onClick={()=>setCat(c)}>{c}</button>)}</div>
    <label className="pj-search bl-search"><Search aria-hidden/><input type="search" value={q} onChange={e=>setQ(e.target.value)} placeholder="Search" aria-label="Search the journal"/></label>
   </div>
  </div>
  <div className="rule"/>
  {shown.length===0?<div className="wrap pj-empty">{posts.length?'Nothing matches that search.':'New articles will appear here when they’re published.'}</div>:
  <div className="wrap bl-grid">{shown.map(p=><Link key={p.slug} href={`/blog/${p.slug}`} className="bl-card">
   <div className="bl-pic">{p.cover?<img src={p.cover} alt="" loading="lazy"/>:<b>Notes from the studio</b>}</div>
   <span className="mono bl-cat">{p.category}</span>
   <h3>{p.title}</h3>
   {p.excerpt&&<p>{p.excerpt}</p>}
   {p.date&&<small>{p.date}</small>}
  </Link>)}</div>}
 </>;
}
