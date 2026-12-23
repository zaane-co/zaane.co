import Link from 'next/link';
import {notFound} from 'next/navigation';
import {ArrowLeft} from 'lucide-react';
import {records} from '@/lib/content';
import {safeUrl} from '@/lib/cms';
import {isHtml,cleanHtml} from '@/lib/blog-html';
import {Copy} from '@/components/PageParts';
import {Cta} from '@/components/zaane-acc/ui';
import ViewTracker from '@/components/blog/ViewTracker';
import PostLike from '@/components/blog/PostLike';
import PostComments from '@/components/blog/PostComments';

export async function generateMetadata({params}:{params:Promise<{slug:string}>}){
 const {slug}=await params;const row=(await records('blog_posts')).find(r=>r.slug===slug);
 return {title:row?`${String(row.meta_title||row.title)} | Zaane`:'Article not found',description:row?String(row.meta_description||row.excerpt):undefined};
}

export default async function Page({params}:{params:Promise<{slug:string}>}){
 const {slug}=await params;
 const [posts,categories]=await Promise.all([records('blog_posts'),records('blog_categories')]);
 const row=posts.find(r=>r.slug===slug);
 if(!row)notFound();
 const category=String(categories.find(c=>c.id===row.category_id)?.name||'Studio journal');
 const related=posts.filter(p=>p.id!==row.id&&p.category_id===row.category_id).slice(0,3);
 const content=String(row.content||'');
 const mins=Math.max(1,Math.ceil(content.replace(/<[^>]+>/g,' ').split(/\s+/).filter(Boolean).length/200));
 const date=row.published_at?new Date(String(row.published_at)).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'}):'';
 const cover=safeUrl(row.cover_image);
 return <>
  <article>
   <section className="sec"><div className="wrap bp-head">
    <Link href="/blog" className="link-mono cs-back"><ArrowLeft/>Journal</Link>
    <span className="mono bl-cat">{category}</span>
    <h1>{String(row.title)}</h1>
    {!!row.excerpt&&<p className="lead">{String(row.excerpt)}</p>}
    <div className="bp-meta">{!!row.author_name&&<span>By {String(row.author_name)}</span>}{date&&<time dateTime={String(row.published_at)}>{date}</time>}<span>{mins} min read</span></div>
   </div>
   {cover&&<div className="wrap bp-cover"><img src={cover} alt={String(row.title)}/></div>}
   </section>
   <section className="sec"><div className="wrap bp-body">
    {isHtml(content)?<div className="prose" dangerouslySetInnerHTML={{__html:cleanHtml(content)}}/>:<Copy text={content}/>}
    <div className="bp-social"><PostLike postId={row.id}/></div>
    <div className="bp-comments"><PostComments postId={row.id}/></div>
   </div></section>
   <ViewTracker postId={row.id}/>
  </article>

  {related.length>0&&<section className="sec">
   <div className="wrap pj-head"><h2 className="rv">Keep exploring</h2></div>
   <div className="rule"/>
   <div className="wrap bl-grid">{related.map(r=><Link key={String(r.id)} href={`/blog/${r.slug}`} className="bl-card">
    <div className="bl-pic">{safeUrl(r.cover_image)?<img src={safeUrl(r.cover_image)} alt="" loading="lazy"/>:<b>Notes from the studio</b>}</div>
    <span className="mono bl-cat">{category}</span><h3>{String(r.title)}</h3>{!!r.excerpt&&<p>{String(r.excerpt)}</p>}
   </Link>)}</div>
  </section>}

  <Cta/>
 </>;
}
