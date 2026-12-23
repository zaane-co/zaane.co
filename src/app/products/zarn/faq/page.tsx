import type {Metadata} from 'next';
import {Cta,Faq,Tag} from '@/components/zarn-site/ui';
import {groups} from '@/lib/zarn-site/faq';

export const metadata:Metadata={title:'FAQ',description:'Answers about licensing ZARN, installation, hosting, data, branding, passwords and updates.'};

export default function FaqPage(){
 return <>
  <section className="sec"><div className="wrap hero">
   <Tag>FAQ</Tag><h1>Questions agencies ask us</h1>
   <p className="lead">Can’t find yours? Ask it when you book a demo.</p>
  </div></section>
  <section className="sec"><div className="wrap faq-groups">{groups.map(g=><div key={g.id} id={g.id}><Faq items={g.qs} title={g.title} more={false}/></div>)}</div></section>
  <Cta/>
 </>;
}
