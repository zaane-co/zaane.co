import Link from 'next/link';
import {ArrowRight,ArrowUpRight,Check} from 'lucide-react';
import {Tag} from '@/components/zarn-site/ui';
import {Cta} from '@/components/zaane-acc/ui';
import ContactTabs from '@/components/contact/ContactTabs';
import {pageCopy,records,settings} from '@/lib/content';
import {safeUrl} from '@/lib/cms';

export const metadata={title:'Contact | Zaane',description:'Start a project or ask a question. Talk to the Zaane studio.'};

const next:[string,string][]=[
 ['We read it','A real person on the team reads every message and replies within two working days.'],
 ['We talk','For projects, a short call to understand the goal, the timeline and what success looks like.'],
 ['We plan','You get a clear scope, approach and price, so you can decide with everything in front of you.'],
];
const routes:[string,string,string][]=[
 ['Brand partnerships','Collaborations and co-branded work.','/brand-partnerships'],
 ['Careers','Want to build with us? See open roles.','/careers'],
 ['ZARN','Our team workspace for agencies.','/products/zarn'],
 ['FAQ','Answers to what people usually ask first.','/faq'],
];

export default async function Page(){
 const [s,quotes,intro]=await Promise.all([
  settings(),
  records('testimonials').catch(()=>[]),
  pageCopy('contact','intro','Tell us about the product you want to build, the problem you are stuck on, or just say hello. Every message reaches the team directly.'),
 ]);
 const email=s.contact_email||'hello@zaane.co';
 const quote=quotes.find(q=>String(q.quote||'').length>20&&String(q.quote).length<260);
 const socials=(['whatsapp','instagram','linkedin'] as const).map(k=>[k,safeUrl(s[`${k}_url`])] as const).filter(([,u])=>u);

 return <>
  <section className="sec"><div className="wrap contact">
   <div>
    <Tag>Contact</Tag>
    <h1>Talk to our team</h1>
    <p className="lead">{intro}</p>
    <div className="ct-direct">
     <a href={`mailto:${email}`} className="ct-mail">{email}<ArrowUpRight/></a>
     {s.phone&&<a href={`tel:${s.phone.replace(/[^+\d]/g,'')}`} className="ct-line">{s.phone}</a>}
     {socials.length>0&&<div className="ct-socials">{socials.map(([k,u])=><a key={k} href={u} target="_blank" rel="noreferrer" className="link-mono">{k}<ArrowUpRight/></a>)}</div>}
    </div>
    {quote?<figure className="ct-quote">
     <blockquote>&ldquo;{String(quote.quote)}&rdquo;</blockquote>
     <figcaption>{safeUrl(quote.photo_url)&&<img src={safeUrl(quote.photo_url)} alt=""/>}<span><b>{String(quote.client_name)}</b>{!!quote.client_role&&<small>{String(quote.client_role)}</small>}</span></figcaption>
    </figure>:<div className="contact-note"><b>When you write to us</b><ul>{['A real person replies within two working days','No sales scripts, just a conversation','Project briefs go straight to the team'].map(t=><li key={t}><Check/>{t}</li>)}</ul></div>}
   </div>
   <div><ContactTabs booking={s.calendly_url||process.env.NEXT_PUBLIC_CALENDLY_URL||''}/></div>
  </div></section>

  <section className="sec">
   <div className="wrap pj-head"><Tag>After you send</Tag><h2 className="rv">What happens next</h2></div>
   <div className="rule"/>
   <ol className="wrap st-row st-3">
    {next.map(([t,text],i)=><li key={t}><span className="mono st-n">{String(i+1).padStart(2,'0')}</span><h3>{t}</h3><p>{text}</p></li>)}
   </ol>
  </section>

  <section className="sec">
   <div className="wrap pj-head"><Tag>Elsewhere</Tag><h2 className="rv">Looking for something else?</h2></div>
   <div className="rule"/>
   <div className="wrap rt-grid">
    {routes.map(([t,text,h])=><Link key={h} href={h} className="rt-cell"><h3>{t}</h3><p>{text}</p><span className="link-mono">Go<ArrowRight/></span></Link>)}
   </div>
  </section>

  <Cta title={<>Prefer to just{' '}<br/>send an email?</>} text={`Write to ${email} and a real person on the team will reply within two working days.`} second={['See our projects','/projects']}/>
 </>;
}
