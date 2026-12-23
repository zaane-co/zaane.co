import type {Metadata} from 'next';
import Link from 'next/link';
import {Check,Lock,Palette,Sparkles} from 'lucide-react';
import {Cta,Faq,Tag} from '@/components/zarn-site/ui';
import ShaderBand from '@/components/zarn-site/ShaderBand';
import {sections} from '@/lib/zarn-site/features';
import {pick} from '@/lib/zarn-site/faq';

export const metadata:Metadata={title:'Features',description:'Everything in ZARN: chat, calls, projects, client spaces, Vault, docs, sheets, forms, CRM, finance, clock-in, performance and an AI assistant.'};

const floats=[['Message sent','#general · 12 seen'],['Task created','Homepage hero · due today'],['Invoice paid','Bluefin Travel · admins only']];

export default function Features(){
 return <>
  <section className="sec">
   <div className="wrap hero">
    <Tag>For every team in the agency</Tag>
    <h1>One workspace for chat, projects, clients and money</h1>
    <p className="lead">ZARN replaces the pile of separate tools most agencies pay for. Here is every part, grouped the way your team will use it.</p>
    <div className="hero-actions"><Link href="/products/zarn/contact" className="btn btn-light">Book a demo</Link><Link href="/products/zarn/pricing" className="btn btn-dark">View pricing</Link></div>
   </div>
   <div className="wrap" style={{padding:0}}><ShaderBand className="light" >
    <div className="askbox fx-ask" style={{position:'absolute',left:'24%',top:'50%',transform:'translateY(-50%)',width:340}}><label>Ask ZARN</label><div className="field">What did I miss in Northwind?</div><div className="ask-input" style={{margin:0}}>@ client space<i/></div></div>
    <div className="steps-float">{floats.map(([a,b],i)=><div key={a} style={{animationDelay:`${.3+i*.25}s`,flexDirection:'column',alignItems:'flex-start',gap:2}}><b style={{fontWeight:500}}>{a}</b><small style={{color:'#888'}}>{b}</small></div>)}</div>
   </ShaderBand></div>
  </section>

  <section className="sec"><div className="wrap get">
   <div><Tag>What you get</Tag><h2 style={{marginTop:22}} className="rv">ZARN keeps the busywork in one place <span className="dim">and leaves the decisions with your team.</span></h2></div>
   <div className="get-items">
    <div className="rv"><span className="ico"><Sparkles/></span><div><b>Fewer tools</b><p>Chat, tasks, CRM, passwords, docs and invoices behind one sign-in, so nothing is copied between apps.</p></div></div>
    <div className="rv"><span className="ico"><Lock/></span><div><b>The right people see the right things</b><p>Client spaces for each client’s team, money for admins only, guests limited to the channels you pick.</p></div></div>
    <div className="rv"><span className="ico"><Palette/></span><div><b>It carries your name</b><p>Your app name, logo and sign-in pictures on every screen, email and the installed app.</p></div></div>
   </div>
  </div></section>

  <section className="sec">
   <div className="wrap sh center" style={{paddingBottom:48}}><Tag>Capabilities</Tag><h2 className="rv">Everything between the first message and the paid invoice</h2></div>
   <div className="wrap">
    {sections.map((s,k)=><div key={s.id} id={s.id} className={`row${k%2?' flip':''}`}>
     <div className="row-text rv"><div><h3>{s.title}{s.tag&&<span className="pill" style={{marginLeft:12,verticalAlign:'middle'}}>{s.tag}</span>}</h3><p className="lead">{s.text}</p></div>
      <ul>{s.items.slice(0,3).map(([b])=><li key={b}><Check/>{b}</li>)}</ul></div>
     <div className="row-panel rv"><div className="list-card"><div className="cap-card-hd">{s.title}<span className="pill">{s.items.length} parts</span></div>
      {s.items.map(([b,t],i)=><div key={b} className="li" style={{animationDelay:`${i*.08}s`}}><s.icon/><div><b>{b}</b><span>{t}</span></div></div>)}
     </div></div>
    </div>)}
   </div>
  </section>

  <section className="sec"><div className="wrap"><Faq items={pick('Can we call it something other than ZARN?','Does it work on phones?','Who can see money and invoices?','Can we add clients or freelancers?','Will ZARN get new features?')}/></div></section>
  <Cta title={<>Want to see a feature{' '}<br/>in action?</>} text="Tell us which parts matter most to your team and we’ll walk you through them in the demo."/>
 </>;
}
