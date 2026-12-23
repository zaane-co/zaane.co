import Link from 'next/link';
import {notFound} from 'next/navigation';
import {ArrowLeft,ArrowRight} from 'lucide-react';
import {records} from '@/lib/content';
import {safeUrl} from '@/lib/cms';
import {Copy} from '@/components/PageParts';
import {Cta} from '@/components/zaane-acc/ui';
import {ImageZoom} from '@/components/zaane-acc/ImageZoom';

export async function generateMetadata({params}:{params:Promise<{slug:string}>}){
 const {slug}=await params;const row=(await records('projects')).find(r=>r.slug===slug);
 return {title:row?`${row.title} | Zaane`:'Project not found',description:row?String(row.short_description):undefined};
}

const text=(v:unknown)=>v==null?'':String(v).trim();
// "What was achieved" is one point per line; each becomes a list item.
const points=(v:string)=>v.split(/\n+/).map(l=>l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/,'').replace(/\*\*/g,'').trim()).filter(Boolean);

export default async function Page({params}:{params:Promise<{slug:string}>}){
 const {slug}=await params;
 const all=await records('projects');
 const i=all.findIndex(r=>r.slug===slug);
 if(i<0)notFound();
 const row=all[i]!;
 const next=all.length>1?all[(i+1)%all.length]!:null;
 const images=(await records('project_images')).filter(r=>r.project_id===row.id&&safeUrl(r.image_url)).map(r=>safeUrl(r.image_url));
 const cover=safeUrl(row.cover_image);
 const tools=(Array.isArray(row.tools_used)?row.tools_used:text(row.tools_used).split(',')).map(t=>String(t).trim()).filter(Boolean);
 const goal=text(row.goal),achieved=text(row.what_was_achieved),list=points(achieved);
 const rate=row.satisfaction_rate==null||row.satisfaction_rate===''?null:Number(row.satisfaction_rate);
 const facts=[['Client',text(row.client_name)],['Industry',text(row.industry_tag)],['Discipline',text(row.sub_category)||text(row.category)],['Category',text(row.category)]].filter(([,v])=>v);
 const [first,...rest]=images;

 return <>
  <ImageZoom/>
  <section className="sec">
   {cover&&<div className="wrap cs-banner"><img src={cover} alt={text(row.title)} data-zoom=""/><span className="cs-banner-over"><b>{text(row.client_name)||text(row.title)}</b>{rate!=null&&Number.isFinite(rate)&&<span className="cs-stat"><strong>{rate}%</strong><small>Client satisfaction</small></span>}</span></div>}
   <div className="wrap cs-head">
    <Link href="/projects" className="link-mono cs-back"><ArrowLeft/>Back</Link>
    <h1>{text(row.title)}</h1>
    {text(row.short_description)&&<p className="lead">{text(row.short_description)}</p>}
   </div>
  </section>

  <section className="sec"><div className="wrap cs-body">
   <article className="cs-main">
    {goal&&<div className="cs-block"><h2>The goal</h2><p>{goal}</p></div>}
    {first&&<img className="cs-img" data-zoom="" src={first} alt={`${text(row.title)}, project visual 1`} loading="lazy"/>}
    {achieved&&<div className="cs-block"><h2>What we built</h2>{list.length>1?<ul>{list.map((p,n)=><li key={n}>{p}</li>)}</ul>:<Copy text={achieved}/>}</div>}
    {rest.length>0&&<div className="cs-gallery">{rest.map((src,n)=><img key={n} data-zoom="" src={src} alt={`${text(row.title)}, project visual ${n+2}`} loading="lazy"/>)}</div>}
   </article>
   <aside className="cs-side">
    {facts.map(([k,v])=><div key={k}><h4>{k}</h4><p>{v}</p></div>)}
    {tools.length>0&&<div><h4>Built with</h4><div className="cs-tools">{tools.map(t=><span key={t} className="chip">{t}</span>)}</div></div>}
    {rate!=null&&Number.isFinite(rate)&&<div><h4>Key metrics</h4><ul><li><b>{rate}%</b> client satisfaction</li></ul></div>}
    <Link href="/contact" className="btn btn-dark cs-start">Start a project like this</Link>
   </aside>
  </div></section>

  {next&&<section className="sec"><Link href={`/projects/${next.slug}`} className="wrap cs-next">
   <span className="mono">Next project</span>
   <span className="cs-next-row"><h2>{text(next.title)}</h2><ArrowRight/></span>
  </Link></section>}

  <Cta/>
 </>;
}
