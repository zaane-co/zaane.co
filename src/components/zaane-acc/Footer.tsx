import Link from 'next/link';
import {Asterisk,Search,Sparkles} from 'lucide-react';
import {settings} from '@/lib/content';
import {safeUrl} from '@/lib/cms';

const q=encodeURIComponent('What is Zaane (zaane.co), the design and development studio, and who is it for?');
const cols:[string,[string,string][]][]=[
 ['Explore',[['About','/about'],['Projects','/projects'],['Shop','/products/zarn'],['Journal','/blog']]],
 ['Company',[['Careers','/careers'],['Partnerships','/brand-partnerships'],['Client stories','/testimonials'],['Resources','/resources']]],
 ['Support',[['Contact','/contact'],['FAQ','/faq'],['Privacy policy','/privacy-policy'],['Terms of service','/terms-of-service']]],
];

export default async function Footer(){
 const s=await settings().catch(()=>({} as Record<string,string>));
 const social=(['instagram','linkedin','whatsapp'] as const).map(k=>[k,safeUrl(s[`${k}_url`])] as const).filter(([,u])=>u);
 return <footer className="ft" data-dark>
  <div className="wrap ft-top">
   <div className="ft-brand">
    <Link href="/" className="hd-brand za-brand"><img src="/zaane-logo-light.svg" alt="zaane.co" width={150} height={26}/></Link>
    <p>An independent design and development studio. Brands, websites, apps and first products, built properly.</p>
    <div className="ft-ask">Ask AI
     <a href={`https://chatgpt.com/?q=${q}`} target="_blank" rel="noreferrer" aria-label="Ask ChatGPT about Zaane"><Sparkles/></a>
     <a href={`https://claude.ai/new?q=${q}`} target="_blank" rel="noreferrer" aria-label="Ask Claude about Zaane"><Asterisk/></a>
     <a href={`https://www.perplexity.ai/search?q=${q}`} target="_blank" rel="noreferrer" aria-label="Ask Perplexity about Zaane"><Search/></a>
    </div>
   </div>
   {cols.map(([h,ls])=><div key={h} className="ft-col"><h4>{h}</h4>{ls.map(([l,href])=><Link key={l} href={href}>{l}</Link>)}</div>)}
  </div>
  <div className="rule"/>
  <div className="wrap ft-mark" aria-hidden>
   <svg className="base" viewBox="0 0 1236 300"><text x="0" y="282" fontSize="380" textLength="1236" lengthAdjust="spacingAndGlyphs">Zaane</text></svg>
   <svg className="glow" viewBox="0 0 1236 300"><text x="0" y="282" fontSize="380" textLength="1236" lengthAdjust="spacingAndGlyphs">Zaane</text></svg>
  </div>
  <div className="rule"/>
  <div className="wrap ft-bottom"><span>© {new Date().getFullYear()} Zaane. All rights reserved.</span><span className="za-social">{social.map(([k,u])=><a key={k} href={u} target="_blank" rel="noreferrer">{k}</a>)}</span></div>
 </footer>;
}
