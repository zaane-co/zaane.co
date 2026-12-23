import Link from 'next/link';
import {ArrowRight} from 'lucide-react';
import {Tag,Faq} from '@/components/zarn-site/ui';
import {Cta} from '@/components/zaane-acc/ui';
import ProjectBrowser,{type ProjectItem} from '@/components/zaane-acc/ProjectBrowser';
import {faqs,pageCopy,records} from '@/lib/content';
import {safeUrl} from '@/lib/cms';

export const metadata={
 title:'Projects | Zaane',
 description:'Case studies from Zaane: brands, websites, apps and first products we designed and built.',
};

const services:[string,string,string,string[]][]=[
 ['Graphics & Brand Design','2-3 weeks','Visual identities, graphic systems and brand assets that make you recognisable.',['Identity','Brand systems']],
 ['UI/UX Design','2-4 weeks','Research, user journeys, interfaces and prototypes built around the people using them.',['Research','Interfaces','Prototypes']],
 ['Web Development','3-6 weeks','Responsive websites and web platforms with considered design and reliable foundations.',['Websites','Web platforms']],
 ['App Development','6-10 weeks','Mobile experiences designed and developed for the way your customers move.',['iOS','Android']],
 ['MVP Development','6-8 weeks','A focused first product: the essential journey, a clear scope and a foundation to build on.',['Scope','Design','Build']],
 ['Brand Partnerships','Ongoing','An ongoing creative and technical partnership for brands ready to keep moving.',['Retainer','Ongoing']],
];
const steps:[string,string,string][]=[
 ['Discovery','1-2 weeks','Define the problem, the audience and what success looks like.'],
 ['Design','2-3 weeks','Explore the direction and validate the experience before code.'],
 ['Build','3-5 weeks','Bring the approved design to life, one milestone at a time.'],
 ['Launch','1 week','Test, refine and get ready for real users.'],
 ['Support','Ongoing','Hand over with care and plan what comes next.'],
];
const logos=['Frame 99.svg','Frame 100.svg','Frame 101.svg','Frame 102.svg','Frame 104.svg','Frame 110.svg'];

export default async function Page(){
 const [projects,intro]=await Promise.all([
  records('projects').catch(()=>[]),
  pageCopy('projects','intro','Brands, websites, apps and first products we designed and built with founders and growing businesses.'),
 ]);
 const items:ProjectItem[]=projects.map(p=>({slug:String(p.slug),title:String(p.title),group:String(p.category||''),line:String(p.short_description||''),cover:safeUrl(p.cover_image)||'',client:String(p.client_name||'')}));
 const withCover=items.filter(i=>i.cover);
 const starred=projects.filter(p=>p.featured&&safeUrl(p.cover_image)).map(p=>items.find(i=>i.slug===String(p.slug))!);
 const [big,side]=[...starred,...withCover.filter(i=>!starred.includes(i))];

 return <>
  <section className="sec"><div className="wrap hero">
   <Tag>Projects</Tag>
   <h1>Good ideas,{' '}<br/>built properly</h1>
   <p className="lead">{intro}</p>
  </div>
  {big&&<div className="wrap pj-feature rv">
   <Link href={`/projects/${big.slug}`} className="pj-big"><img src={big.cover} alt=""/><span className="pj-over"><b>{big.title}</b>{big.group&&<small>{big.group}</small>}</span></Link>
   {side&&<Link href={`/projects/${side.slug}`} className="pj-side"><img src={side.cover} alt=""/><span className="pj-over">{side.line&&<em>{side.line}</em>}<b>{side.title}</b></span></Link>}
  </div>}
  </section>

  <section className="sec"><div className="wrap pj-logos">
   <span>Trusted by</span>
   <div className="mq"><div className="mq-track">{[...logos,...logos].map((f,i)=><img key={i} src={`/client icons/${encodeURIComponent(f)}`} alt="" loading="lazy"/>)}</div></div>
  </div></section>

  <section className="sec" id="all">
   <div className="wrap pj-head"><h2 className="rv">All projects</h2></div>
   <ProjectBrowser items={items}/>
  </section>

  <section className="sec">
   <div className="wrap pj-head"><Tag>Services</Tag><h2 className="rv">What we can build{' '}<br/>for you</h2></div>
   <div className="rule"/>
   <div className="wrap sv-grid">
    {services.map(([name,time,line,tags])=><div key={name} className="sv-cell">
     <span className="pill">{time}</span>
     <h3>{name}</h3>
     <p>{line}</p>
     <div className="sv-tags">{tags.map(t=><span key={t} className="chip">{t}</span>)}</div>
     <Link href="/contact" className="link-mono">Start this project<ArrowRight/></Link>
    </div>)}
   </div>
  </section>

  <section className="sec">
   <div className="wrap pj-head"><Tag>How we work</Tag><h2 className="rv">One team from first call{' '}<br/>to launch</h2></div>
   <div className="rule"/>
   <ol className="wrap st-row">
    {steps.map(([t,time,text],i)=><li key={t}><span className="mono st-n">{String(i+1).padStart(2,'0')}</span><h3>{t}</h3><p>{text}</p><span className="pill">{time}</span></li>)}
   </ol>
  </section>

  <section className="sec"><div className="wrap">
   <Faq items={faqs.slice(0,6).map(f=>[f.q,<p key={f.q}>{f.a}</p>] as [string,React.ReactNode])} more={false}/>
  </div></section>

  <Cta/>
 </>;
}
