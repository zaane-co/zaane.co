import Link from 'next/link';
import {Database,Lock,ShieldCheck,UserCheck} from 'lucide-react';
import {Cta,Faq,Tag} from '@/components/zarn-site/ui';
import ShaderBand from '@/components/zarn-site/ShaderBand';
import AppMock from '@/components/zarn-site/AppMock';
import Capabilities from '@/components/zarn-site/Capabilities';
import UseCases from '@/components/zarn-site/UseCases';
import PoweredBy from '@/components/zarn-site/PoweredBy';
import {homeFaq} from '@/lib/zarn-site/faq';

const bits='1011 0110 1110 0101 1101 0011 1010 1111 0100 1011 0111 1001 0110 1101 1110 0011 '.repeat(60);
const services=[['supabase','Supabase'],['vercel','Vercel'],['cloudflare','Cloudflare'],['resend','Resend']];
const added=[
 ['Dec 2026','Your name and logo','Admins rename the app, upload a logo and change the sign-in pictures.'],
 ['Dec 2026','Books and reports','Bank and cash books, statement import, cash flow and tax reports.'],
 ['Nov 2026','Admin rights picker','Choose exactly what each admin can manage. The owner stays protected.'],
 ['Oct 2026','Client care','Reminders, deliverables and receipts inside every client space.'],
];

export default function Home(){
 return <>
  <section className="sec">
   <div className="wrap hero">
    <Tag>For agencies and studios</Tag>
    <h1>The workspace your agency owns, <span className="dim">installed on your accounts under your name</span></h1>
    <div className="hero-actions"><Link href="/products/zarn/contact" className="btn btn-light">Book a demo</Link><Link href="/products/zarn/features" className="btn btn-dark">See features</Link></div>
   </div>
   <div className="wrap" style={{padding:0}}><ShaderBand><AppMock/></ShaderBand></div>
  </section>

  <PoweredBy/>

  <section className="sec">
   <div className="wrap sh"><div><Tag>Capabilities</Tag><h2 className="rv">One app instead of six, <span className="dim">built for how agencies work together.</span></h2></div></div>
   <div className="rule"/>
   <div className="wrap"><Capabilities/></div>
  </section>


  <section className="sec dark" data-dark>
   <div className="wrap sh center"><Tag>Who it’s for</Tag><h2 className="rv">Who it’s for, and what they get</h2></div>
   <div className="wrap"><UseCases/></div>
  </section>

  <section className="sec white">
   <div className="wrap sh"><Tag>How it works</Tag><h2 className="rv">You open the accounts, we install ZARN, and your team signs in under your name</h2></div>
   <div className="rule"/>
   <div className="wrap" style={{padding:0}}><div className="cols3">
    <div><div className="col-vis"><div className="orbit"><div className="orbit-spin">{services.map(([l,n],i)=>{const a=i/services.length*Math.PI*2-Math.PI/2;return <span key={n} title={n} style={{left:`${50+50*Math.cos(a)}%`,top:`${50+50*Math.sin(a)}%`}}><img src={`/zarn-site/logos/${l}.svg`} alt={n} width={20} height={20}/></span>;})}</div><div className="orbit-c"><span className="wm sm">ZARN</span></div></div></div>
     <div className="col-txt"><b>Open your accounts</b><p>Hosting, database, storage and email, in your company’s name. We give you a short checklist.</p></div></div>
    <div><div className="col-vis"><div className="askbox"><label>App name</label><div className="field"><span>Your Agency</span></div><label>Logo</label><div className="logo-row"><i/><i/><i/></div></div></div>
     <div className="col-txt"><b>We install and brand it</b><p>Your keys, your web address, your name, logo and sign-in pictures on every screen.</p></div></div>
    <div><div className="col-vis"><div className="checks-card"><b>Before handover</b>{['invites.test','messages.test','calls.test','uploads.test','vault.test'].map((t,i)=><div key={t}><ShieldCheck/>{t}<em style={{animationDelay:`${i*.6}s`}}>✓</em></div>)}</div></div>
     <div className="col-txt"><b>Test, hand over, step out</b><p>We run the full test list on your address, walk your admin through it, and you remove our access.</p></div></div>
   </div></div>
  </section>

  <section className="sec">
   <div className="wrap sh split"><div><Tag>What you own</Tag><h2 className="rv">Licensed to you, <span className="dim">not rented from us</span></h2></div><Link href="/products/zarn/security" className="link-mono">How your data is protected →</Link></div>
   <div className="rule"/>
   <div className="wrap" style={{padding:0}}><div className="stats">
    <div className="rv"><b>1</b><span>Licence</span><p>Per company. No per-seat billing from us.</p></div>
    <div className="rv"><b>4</b><span>Accounts</span><p>Hosting, database, storage and email, all in your name.</p></div>
    <div className="rv"><b>0</b><span>Copies with us</span><p>After handover we have no access to your data.</p></div>
    <div className="rv"><b>5 GB</b><span>Per file</span><p>Send video, design files and decks straight into chat.</p></div>
   </div></div>
  </section>

  <section className="sec dark" data-dark>
   <div className="wrap sh center" style={{paddingBottom:96}}><Tag>Security</Tag><h2 className="rv">Your data stays yours</h2><p className="lead rv">Access rules in the database, an encrypted Vault, and nobody gets in without an invite.</p></div>
   <div className="rule"/>
   <div className="wrap" style={{padding:0}}><div className="cols3">
    <div className="sec-col"><Database className="chrome" color="url(#chrome)" strokeWidth={1.3}/><b>Rules in the database</b><p>Who sees a channel, client or invoice is checked by the database itself.</p></div>
    <div className="sec-col"><Lock className="chrome" color="url(#chrome)" strokeWidth={1.3}/><b>Encrypted Vault</b><p>Client logins and keys sealed with AES-256-GCM. Every view is logged.</p></div>
    <div className="sec-col"><UserCheck className="chrome" color="url(#chrome)" strokeWidth={1.3}/><b>Invite-only sign-in</b><p>Admins invite people, set roles and give guests end dates.</p></div>
   </div></div>
  </section>

  <section className="sec dark" data-dark><div className="wrap" style={{padding:0}}><div className="brand-split">
   <div className="binary"><pre aria-hidden>{bits}</pre><Tag>Your brand</Tag><h2 className="rv">Your name on every screen</h2><p className="lead rv">Rename the app, upload your logo and change the sign-in pictures from the Workspace page. The installed app, emails and shared links follow.</p><Link href="/products/zarn/features#brand" className="btn btn-light">See branding</Link></div>
   <div className="brand-vis"><div className="win"><div className="win-dots"><i/><i/><i/></div>
    <h6>App name</h6><div className="f">Your Agency<em>Saved</em></div>
    <h6>Company</h6><div className="f">Your Agency Ltd<em>Saved</em></div>
    <h6>Sign-in pictures</h6><div className="pics"><i/><i/><i/></div>
   </div></div>
  </div></div></section>

  <section className="sec">
   <div className="wrap sh split" style={{paddingBottom:24}}><div><Tag>Recently added</Tag><h2 className="rv">ZARN keeps growing</h2></div><Link href="/products/zarn/pricing" className="link-mono">About the update plan →</Link></div>
   <div className="wrap"><div className="cl">{added.map(([d,t,p])=><div key={t} className="rv"><time>{d}</time><b>{t}</b><p>{p}</p></div>)}</div>
    <div className="ticks" aria-hidden>{[0,25,50,75].map(l=><i key={l} style={{left:`${l}%`}}/>)}</div></div>
  </section>

  <section className="sec"><div className="wrap"><Faq items={homeFaq}/></div></section>
  <Cta/>
 </>;
}
