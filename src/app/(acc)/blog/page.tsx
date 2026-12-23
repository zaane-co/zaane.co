import {ArrowUpRight} from 'lucide-react';
import {Tag} from '@/components/zarn-site/ui';
import {Cta} from '@/components/zaane-acc/ui';
import PostGrid,{type Post} from '@/components/zaane-acc/PostGrid';
import {records} from '@/lib/content';
import {safeUrl} from '@/lib/cms';

export const metadata={title:'Journal | Zaane',description:'Notes on design, development and building products from the Zaane studio.'};

export default async function Page(){
 const [rows,categories,curated]=await Promise.all([records('blog_posts'),records('blog_categories'),records('blog_curated').catch(()=>[])]);
 const name=(id:unknown)=>String(categories.find(c=>c.id===id)?.name||'Studio journal');
 const posts:Post[]=[...rows].sort((a,b)=>String(b.published_at).localeCompare(String(a.published_at))).map(r=>({
  slug:String(r.slug),title:String(r.title),excerpt:String(r.excerpt||''),cover:safeUrl(r.cover_image)||'',category:name(r.category_id),
  date:r.published_at?new Date(String(r.published_at)).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'',
 }));
 const used=[...new Set(posts.map(p=>p.category))];
 return <>
  <section className="sec"><div className="wrap hero">
   <Tag>Journal</Tag><h1>Ideas worth sharing</h1>
   <p className="lead">Notes from the studio on design, development and the journey from a first idea to a useful product.</p>
  </div></section>

  <section className="sec"><PostGrid posts={posts} categories={used}/></section>

  {curated.length>0&&<section className="sec">
   <div className="wrap pj-head"><Tag>Curated</Tag><h2 className="rv">Worth reading elsewhere</h2></div>
   <div className="rule"/>
   <div className="wrap bl-grid">{curated.map(l=><a key={String(l.id)} href={safeUrl(l.url)} target="_blank" rel="noopener noreferrer" className="bl-card">
    <div className="bl-pic">{safeUrl(l.cover_image)?<img src={safeUrl(l.cover_image)} alt="" loading="lazy"/>:<b>{String(l.source_name)}</b>}</div>
    <span className="mono bl-cat">{String(l.source_name)}</span>
    <h3>{String(l.title)}</h3>
    {!!l.excerpt&&<p>{String(l.excerpt)}</p>}
    <span className="link-mono">Read on {String(l.source_name)}<ArrowUpRight/></span>
   </a>)}</div>
  </section>}

  <Cta/>
 </>;
}
