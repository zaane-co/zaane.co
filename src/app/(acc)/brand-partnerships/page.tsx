import {Tag} from '@/components/zarn-site/ui';
import {Cta} from '@/components/zaane-acc/ui';
import InquiryForm from '@/components/InquiryForm';
import {pageCopy} from '@/lib/content';

export const metadata={title:'Brand partnerships | Zaane',description:'An ongoing creative and technical partnership for ambitious brands.'};

const kinds:[string,string][]=[
 ['Creative partnership','A consistent design partner for campaigns, launches and the everyday work of growing a brand.'],
 ['Technical partnership','Development support for websites, apps and the systems behind your customer experience.'],
 ['Product partnership','A collaborative team to explore opportunities, validate ideas and keep improving your product.'],
];
const examples:[string,string][]=[
 ['A growing commerce brand','A store that evolves alongside your catalog, campaigns and customers.'],
 ['A founder-led business','A coherent identity and digital presence, supported as the business grows.'],
 ['A product team','A design and development partner for your next release.'],
];
const steps=['Share your goals','Agree on scope and capacity','Set a working rhythm','Review, learn and evolve'];

export default async function Page(){
 const intro=await pageCopy('brand-partnerships','intro','Build a lasting relationship with a team that understands your brand and keeps your creative and technical work moving.');
 return <>
  <section className="sec"><div className="wrap hero">
   <Tag>Partnerships</Tag><h1>More than a project.{' '}<br/>A partnership.</h1>
   <p className="lead">{intro}</p>
  </div></section>

  <section className="sec">
   <div className="wrap pj-head"><Tag>What we offer</Tag><h2 className="rv">A shared direction</h2></div>
   <div className="rule"/>
   <ol className="wrap st-row st-3">{kinds.map(([t,text],i)=><li key={t}><span className="mono st-n">{String(i+1).padStart(2,'0')}</span><h3>{t}</h3><p>{text}</p></li>)}</ol>
  </section>

  <section className="sec dark" data-dark><div className="wrap ab-story">
   <Tag>The right fit</Tag>
   <p className="rv">For brands with a clear ambition, a collaborative mindset and a need for consistent creative or technical capacity.</p>
  </div></section>

  <section className="sec">
   <div className="wrap pj-head"><Tag>Examples</Tag><h2 className="rv">What this could look like</h2></div>
   <div className="rule"/>
   <div className="wrap rt-grid rt-3">{examples.map(([t,text])=><div key={t} className="rt-cell"><span className="pill">Partnership example</span><h3>{t}</h3><p>{text}</p></div>)}</div>
  </section>

  <section className="sec">
   <div className="wrap pj-head"><Tag>How it starts</Tag><h2 className="rv">Start aligned.{' '}<br/>Stay connected.</h2></div>
   <div className="rule"/>
   <ol className="wrap st-row st-4">{steps.map((t,i)=><li key={t}><span className="mono st-n">{String(i+1).padStart(2,'0')}</span><h3>{t}</h3></li>)}</ol>
  </section>

  <section className="sec"><div className="wrap contact">
   <div><Tag>Explore a partnership</Tag><h2>Let&rsquo;s see what we can do together</h2><p className="lead">Tell us about your brand, your goals and the kind of support you&rsquo;re looking for.</p></div>
   <div><InquiryForm kind="partnership"/></div>
  </div></section>

  <Cta/>
 </>;
}
