import type {Metadata} from 'next';
import Link from 'next/link';
import {Check} from 'lucide-react';
import {Cta,Faq,Tag} from '@/components/zarn-site/ui';
import ShaderBand from '@/components/zarn-site/ShaderBand';
import {pick} from '@/lib/zarn-site/faq';

export const metadata:Metadata={title:'How it works',description:'How licensing ZARN works: demo, agreement, your own accounts, installation, handover and updates.'};

const steps=[
 {tag:'Step 1',title:'Book a demo, sign the licence.',text:'We walk you through ZARN with your agency in mind, agree the licence for your company, and you sign.',pts:['A 30-minute walkthrough','Your questions about the install','A licence for one company'],ask:'Show me how client spaces work.'},
 {tag:'Step 2',title:'Open four accounts in your name.',text:'You create the hosting, database, storage and email accounts and invite us as an admin. We send a short checklist.',pts:['Supabase for the database and sign-ins','Vercel to host it on your address','Cloudflare for files, Resend for email'],ask:'Which plan do we need on Supabase?'},
 {tag:'Step 3',title:'We install and brand it.',text:'ZARN is set up on your accounts with your own security keys, then given your name, logo and sign-in pictures.',pts:['Your own keys, never shared','Your web address, e.g. team.youragency.com','Your name and logo everywhere'],ask:'Use our logo on the installed app.'},
 {tag:'Step 4',title:'Tested on your address.',text:'We run the full test list on your real web address before anyone on your team signs in.',pts:['Invites, messages and calls','Uploads, clock-in and the Vault','Emails from your own domain'],ask:'Has the Vault passed its test?'},
 {tag:'Step 5',title:'Handover, and we step out.',text:'We walk your admin through it, hand you every key, and you remove our access from each account.',pts:['Admin walkthrough','Every login handed to you','Free fix period after handover'],ask:'Invite the design team and set their roles.'},
];
const need=[['Your accounts','Four providers in your company’s name. You pay them directly.','Supabase · Vercel · Cloudflare · Resend'],['Your details','Company name, logo, web address, time zone and currency.','team.youragency.com'],['Your first admin','The person who invites the team and manages roles after handover.','admin@youragency.com']];

export default function HowItWorks(){
 return <>
  <section className="sec"><div className="wrap hero-split">
   <div className="hero"><Tag>Licensing, step by step</Tag><h1>Licensed to you, installed on your accounts</h1>
    <p className="lead">ZARN isn’t a subscription on someone else’s servers. We install it for your company on accounts you own, then step out.</p>
    <div className="hero-actions"><Link href="/products/zarn/contact" className="btn btn-light">Book a demo</Link><Link href="/products/zarn/pricing" className="btn btn-dark">View pricing</Link></div></div>
   <ShaderBand><div className="steps-float">{['Open your accounts','We install and brand it','Tested on your address','Handover, we step out'].map((s,i)=><div key={s} style={{animationDelay:`${.3+i*.2}s`}}><i/>{s}</div>)}</div></ShaderBand>
  </div></section>

  <section className="sec">
   <div className="wrap sh"><Tag>What you bring</Tag><h2 className="rv">Whatever your agency does, the setup is the same</h2></div>
   <div className="rule"/>
   <div className="wrap"><div className="cards3">{need.map(([t,p,s])=><div key={t} className="rv">
    <div className="pic light"><ShaderBand className="fill"/><div className="askbar">{s}<i>↑</i></div></div><b>{t}</b><p>{p}</p></div>)}</div></div>
  </section>

  <section className="sec" id="steps"><div className="wrap">
   {steps.map((s,k)=><div key={s.tag} className={`row${k%2?' flip':''}`}>
    <div className="row-text rv"><div><Tag>{s.tag}</Tag><h3 style={{marginTop:20}}>{s.title}</h3><p className="lead">{s.text}</p></div>
     <ul>{s.pts.map(p=><li key={p}><Check/>{p}</li>)}</ul></div>
    <div className="row-panel light rv" style={{padding:0}}><ShaderBand className="fill"><div className="askbar"><i className="zm">Z</i>{s.ask}<i>↑</i></div></ShaderBand></div>
   </div>)}
  </div></section>

  <section className="sec"><div className="wrap"><Faq items={pick('How long does the install take?','Do we need a developer on staff?','Who pays for hosting?','How do we reset passwords once you’ve handed over?','What if something breaks after handover?')}/></div></section>
  <Cta/>
 </>;
}
