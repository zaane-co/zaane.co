import Link from 'next/link';
import {ArrowRight} from 'lucide-react';

// Small metallic mark used inside every tag chip, like the 3D glyph in the reference.
export function TagIcon(){
 return <svg viewBox="0 0 16 16" aria-hidden>
  <defs><linearGradient id="tg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f4f4f4"/><stop offset=".45" stopColor="#7d7877"/><stop offset=".55" stopColor="#1d1918"/><stop offset="1" stopColor="#c9c6c5"/></linearGradient></defs>
  <path d="M2 9.5 9.5 2l1.6 1.6-7.5 7.5z" fill="url(#tg)"/><path d="M4.4 11.9 11.9 4.4l1.6 1.6L6 13.5z" fill="url(#tg)" opacity=".85"/><path d="M6.8 14.3l7.5-7.5" stroke="#3b6cf6" strokeWidth=".8" opacity=".6"/>
 </svg>;
}
export function Tag({children}:{children:React.ReactNode}){return <span className="tag"><TagIcon/>{children}</span>;}

// Gradient used to give lucide icons a chrome finish (stroke="url(#chrome)").
export function ChromeDefs(){
 return <svg width="0" height="0" style={{position:'absolute'}} aria-hidden><defs>
  <linearGradient id="chrome" x1="0" y1="0" x2="1" y2="1">
   <stop offset="0" stopColor="#ffffff"/><stop offset=".3" stopColor="#9c9796"/><stop offset=".48" stopColor="#f5f5f5"/><stop offset=".52" stopColor="#6d6866"/><stop offset=".7" stopColor="#e9e7e6"/><stop offset=".85" stopColor="#7aa0ff"/><stop offset="1" stopColor="#f2b38a"/>
  </linearGradient></defs></svg>;
}

export function Faq({items,title=<>Have questions?<br/>Find answers.</>,more=true}:{items:[string,React.ReactNode][];title?:React.ReactNode;more?:boolean}){
 return <div className="faq">
  <div><h2 className="rv">{title}</h2></div>
  <div className="rv">
   {items.map(([q,a],i)=><details key={q} className="qa" open={i===0}><summary>{q}<i/></summary><div className="ans">{a}</div></details>)}
   {more&&<div className="faq-more"><Link href="/products/zarn/faq" className="link-mono">See all questions<ArrowRight/></Link></div>}
  </div>
 </div>;
}

export function Cta({title=<>Ready to give your agency{' '}<br/>a workspace it owns?</>,text='Book a 30-minute demo. We’ll show you ZARN, how the install works and what it costs to run.'}:{title?:React.ReactNode;text?:string}){
 return <section className="sec dark cta" data-dark>
  <div className="wrap">
   <h2 className="rv">{title}</h2>
   <div className="rv"><p>{text}</p><div className="hero-actions"><Link href="/products/zarn/contact" className="btn btn-light">Book a demo</Link><Link href="/products/zarn/pricing" className="btn btn-dark">View pricing</Link></div></div>
  </div>
 </section>;
}
