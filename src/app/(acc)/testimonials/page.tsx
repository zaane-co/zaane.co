import {Tag} from '@/components/zarn-site/ui';
import {Cta} from '@/components/zaane-acc/ui';
import {records} from '@/lib/content';
import {safeUrl} from '@/lib/cms';

export const metadata={title:'Client stories | Zaane',description:'Client feedback from design and development engagements with Zaane.'};

export default async function Page(){
 const rows=await records('testimonials');
 const rated=rows.filter(r=>Number(r.rating)>0);
 const average=rated.length?rated.reduce((n,r)=>n+Number(r.rating),0)/rated.length:0;
 const [lead,...rest]=rows;
 return <>
  <section className="sec"><div className="wrap hero">
   <Tag>Client stories</Tag><h1>Good work.{' '}<br/>Real relationships.</h1>
   <p className="lead">Feedback from the people we build with, shared with their approval.</p>
  </div></section>

  {lead?<>
   <section className="sec dark" data-dark><div className="wrap ts-lead">
    <blockquote className="rv">&ldquo;{String(lead.quote)}&rdquo;</blockquote>
    <figure>{safeUrl(lead.photo_url)&&<img src={safeUrl(lead.photo_url)} alt=""/>}<figcaption><b>{String(lead.client_name)}</b>{!!lead.client_role&&<small>{String(lead.client_role)}</small>}</figcaption></figure>
   </div></section>
   {rest.length>0&&<section className="sec"><div className="wrap pj-head"><Tag>More voices</Tag><h2 className="rv">More client perspectives</h2></div><div className="rule"/>
    <div className="wrap ts-grid">{rest.map(r=><figure key={String(r.id)} className="ts-card">
     <blockquote>&ldquo;{String(r.quote)}&rdquo;</blockquote>
     <figcaption>{safeUrl(r.photo_url)&&<img src={safeUrl(r.photo_url)} alt=""/>}<span><b>{String(r.client_name)}</b>{!!r.client_role&&<small>{String(r.client_role)}</small>}</span></figcaption>
    </figure>)}</div>
   </section>}
   {rated.length>0&&<section className="sec"><div className="wrap ts-stats">
    <div><strong>{average.toFixed(1)}/5</strong><span>Average published client rating</span></div>
    <div><strong>{rows.length}</strong><span>Published client {rows.length===1?'review':'reviews'}</span></div>
   </div></section>}
  </>:<section className="sec"><div className="wrap pj-empty">Client stories are on the way.</div></section>}

  <Cta/>
 </>;
}
