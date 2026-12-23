import Link from 'next/link';
import {ArrowUpRight} from 'lucide-react';
import {Tag} from '@/components/zarn-site/ui';
import {Cta} from '@/components/zaane-acc/ui';
import InquiryForm from '@/components/InquiryForm';
import {records,pageCopy} from '@/lib/content';
import {safeUrl} from '@/lib/cms';

export const metadata={title:'Resources | Zaane',description:'Practical starting points for your next brand, website or product.'};

const defaults=[
 {id:'brief',title:'Project brief template',category:'Planning',description:'Frame your audience, goals, constraints and the outcome you need.',download_url:'/resources/project-brief.txt'},
 {id:'mvp',title:'MVP scope checklist',category:'MVP & Startups',description:'Separate the essential user journey from the features that can wait.',download_url:'/resources/mvp-checklist.txt'},
 {id:'launch',title:'Website launch checklist',category:'Development',description:'Review content, accessibility, forms and ownership before you launch.',download_url:'/resources/launch-checklist.txt'},
];

export default async function Page({searchParams}:{searchParams:Promise<{category?:string}>}){
 const [live,intro]=await Promise.all([records('resources'),pageCopy('resources','intro','Practical templates and checklists to help you ask better questions and start your next project with clarity.')]);
 const all=[...defaults,...live];
 const {category}=await searchParams;
 const cats=[...new Set(all.map(r=>String(r.category)))];
 const shown=all.filter(r=>!category||r.category===category);
 return <>
  <section className="sec"><div className="wrap hero">
   <Tag>Resources</Tag><h1>A little head start</h1>
   <p className="lead">{intro}</p>
  </div></section>

  <section className="sec">
   <div className="wrap pj-tools rs-tools"><div className="pj-tabs">
    <Link href="/resources" aria-current={!category?'page':undefined} className={!category?'on':''}>All</Link>
    {cats.map(c=><Link key={c} href={`/resources?category=${encodeURIComponent(c)}`} className={category===c?'on':''}>{c}</Link>)}
   </div></div>
   <div className="rule"/>
   <div className="wrap rt-grid rt-3">{shown.map(r=><div key={String(r.id)} className="rt-cell">
    <span className="pill">{String(r.category)}</span><h3>{String(r.title)}</h3><p>{String(r.description||'')}</p>
    {safeUrl(r.download_url)&&<a className="link-mono" href={safeUrl(r.download_url)} target="_blank" rel="noreferrer">Open resource<ArrowUpRight/></a>}
   </div>)}</div>
  </section>

  <section className="sec"><div className="wrap contact">
   <div><Tag>Stay curious</Tag><h2>More useful things, when they&rsquo;re ready</h2><p className="lead">Get new resources and studio notes by email. Unsubscribe at any time.</p></div>
   <div><InquiryForm kind="subscribe"/></div>
  </div></section>

  <Cta/>
 </>;
}
