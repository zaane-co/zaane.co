import {Tag,Faq} from '@/components/zarn-site/ui';
import {Cta} from '@/components/zaane-acc/ui';
import {faqs} from '@/lib/content';

export const metadata={title:'Frequently asked questions | Zaane',description:'Answers about our process, timelines, pricing, support and working together.'};

export default function Page(){
 const groups=[...new Set(faqs.map(f=>f.category))].map(c=>({title:c,qs:faqs.filter(f=>f.category===c).map(f=>[f.q,<p key={f.q}>{f.a}</p>] as [string,React.ReactNode])}));
 return <>
  <section className="sec"><div className="wrap hero">
   <Tag>FAQ</Tag><h1>Good questions,{' '}<br/>clear answers</h1>
   <p className="lead">A few things you might want to know before we work together. Can&rsquo;t find yours? Ask us directly.</p>
  </div></section>
  <section className="sec"><div className="wrap faq-groups">{groups.map(g=><div key={g.title}><Faq items={g.qs} title={g.title} more={false}/></div>)}</div></section>
  <Cta title={<>Still have{' '}<br/>a question?</>} text="Send it over and a real person on the team will reply within two working days." second={['Contact us','/contact']}/>
 </>;
}
