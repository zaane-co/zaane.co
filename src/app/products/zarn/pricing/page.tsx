import type {Metadata} from 'next';
import Link from "next/link";
import {Fragment} from "react";
import {Check,X} from 'lucide-react';
import {Cta,Faq,Tag} from '@/components/zarn-site/ui';
import {prices} from '@/lib/zarn-site/pricing';
import {pick} from '@/lib/zarn-site/faq';
import PoweredBy from '@/components/zarn-site/PoweredBy';

export const metadata:Metadata={title:'Pricing',description:'ZARN pricing: a licence and setup fee, with optional updates and support.'};

const plans=[
 {name:'Licence and setup',note:'Everything to get your team on ZARN',v:prices.setup,unit:'one-time',main:true,cta:'Get a quote',items:['Licence for your company','Install on your own accounts','Your name, logo and sign-in pictures','Full test on your web address','Admin walkthrough and handover','Free fix period after handover']},
 {name:'Updates',note:'New features and fixes as ZARN grows',v:prices.updates,unit:'per year, optional',cta:'Ask about updates',items:['New versions installed for you','Database changes applied safely','Without it, you keep your version']},
 {name:'Support',note:'Help after the free fix period',v:prices.support,unit:'optional',cta:'Ask about support',items:['Questions from your admins','Help with settings and accounts','Fixes for reported problems']},
];
type Cell=boolean|string;
const cmp:{group:string;rows:[string,Cell,Cell,Cell][]}[]=[
 {group:'Getting started',rows:[['Licence for one company',true,false,false],['Install on your accounts',true,false,false],['Branding and test on your address',true,false,false],['Admin walkthrough',true,false,false]]},
 {group:'After handover',rows:[['Defect fixes','Free fix period',false,true],['New versions installed',false,true,false],['Database changes applied',false,true,false],['Help for your admins',false,false,true]]},
 {group:'Always yours',rows:[['Your data on your accounts',true,true,true],['Every login handed to you',true,true,true],['Rename and rebrand any time',true,true,true]]},
];
const C=({v}:{v:Cell})=>v===true?<Check/>:v===false?<X className="no"/>:<>{v}</>;

export default function Pricing(){
 return <>
  <section className="sec"><div className="wrap hero">
   <Tag>Pricing</Tag><h1>Pay for the licence once, own the setup</h1>
   <p className="lead">Our fees cover the licence, the install and any plan you choose. Hosting is billed to you directly by the providers.</p>
  </div></section>

  <section className="sec"><div className="wrap" style={{padding:0}}><div className="plans">
   {plans.map(p=><div key={p.name} className={`plan${p.main?' main':''}`}>
    <h3>{p.name}{p.main&&<span className="badge">Start here</span>}</h3><small>{p.note}</small>
    <div className="price">{p.v??'Talk to us'}<small>{p.v?p.unit:`quoted for your team, ${p.unit}`}</small></div>
    <Link href="/products/zarn/contact" className={`btn btn-wide ${p.main?'btn-dark':'btn-light'}`}>{p.cta}</Link>
    <hr/><h6>What’s included</h6><ul>{p.items.map(t=><li key={t}><Check/>{t}</li>)}</ul>
   </div>)}
  </div></div></section>

  <PoweredBy/>

  <section className="sec white"><div className="wrap cmp-wrap">
   <table className="cmp">
    <thead className="cmp-head"><tr><th>Compare plans</th><th>Licence and setup</th><th>Updates</th><th>Support</th></tr></thead>
    <tbody>{cmp.map(g=><Fragment key={g.group}>{[<tr key={g.group} className="grp"><td colSpan={4}>{g.group}</td></tr>,...g.rows.map(r=><tr key={r[0]}><td>{r[0]}</td><td><C v={r[1]}/></td><td><C v={r[2]}/></td><td><C v={r[3]}/></td></tr>),<tr key={g.group+'e'} className="end"><td colSpan={4}/></tr>]}</Fragment>)}</tbody>
   </table>
  </div></section>

  <section className="sec"><div className="wrap"><Faq items={pick('Is this a monthly subscription?','Who pays for hosting?','Do we get the source code?','Will ZARN get new features?','What happens if the licence ends?')}/></div></section>
  <Cta title={<>Get a quote{' '}<br/>for your team</>} text="Tell us your team size and what you need, and we’ll send you a quote with the install timeline."/>
 </>;
}
