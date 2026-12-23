import Link from 'next/link';
import {Asterisk,Search,Sparkles} from 'lucide-react';

const q=encodeURIComponent('What is ZARN, the licensed agency workspace from Zaane, and how does licensing it work?');
const cols:[string,[string,string][]][]=[
 ['Explore',[['Features','/products/zarn/features'],['How it works','/products/zarn/how-it-works'],['Pricing','/products/zarn/pricing'],['Security','/products/zarn/security']]],
 ['Resources',[['FAQ','/products/zarn/faq'],['The steps','/products/zarn/how-it-works#steps'],['Book a demo','/products/zarn/contact']]],
 ['More',[['Zaane','https://zaane.co']]],
];

export default function Footer(){
 return <footer className="ft" data-dark>
  <div className="wrap ft-top">
   <div className="ft-brand">
    <Link href="/products/zarn" className="hd-brand"><span className="wm">ZARN</span></Link>
    <p>The workspace your agency owns. Chat, calls, projects, clients, docs and money, installed on your accounts under your name.</p>
    <div className="ft-ask">Ask AI
     <a href={`https://chatgpt.com/?q=${q}`} target="_blank" rel="noreferrer" aria-label="Ask ChatGPT about ZARN"><Sparkles/></a>
     <a href={`https://claude.ai/new?q=${q}`} target="_blank" rel="noreferrer" aria-label="Ask Claude about ZARN"><Asterisk/></a>
     <a href={`https://www.perplexity.ai/search?q=${q}`} target="_blank" rel="noreferrer" aria-label="Ask Perplexity about ZARN"><Search/></a>
    </div>
   </div>
   {cols.map(([h,ls])=><div key={h} className="ft-col"><h4>{h}</h4>{ls.map(([l,href])=>href.startsWith('http')?<a key={l} href={href} target="_blank" rel="noreferrer">{l}</a>:<Link key={l} href={href}>{l}</Link>)}</div>)}
  </div>
  <div className="rule"/>
  <div className="wrap ft-mark" aria-hidden>
   <svg className="base" viewBox="0 0 1236 300"><text x="0" y="282" fontSize="380" textLength="1236" lengthAdjust="spacingAndGlyphs">ZARN</text></svg>
   <svg className="glow" viewBox="0 0 1236 300"><text x="0" y="282" fontSize="380" textLength="1236" lengthAdjust="spacingAndGlyphs">ZARN</text></svg>
  </div>
  <div className="rule"/>
  <div className="wrap ft-bottom"><span>© {new Date().getFullYear()} ZARN, made by Zaane.</span><a href="https://zaane.co" target="_blank" rel="noreferrer">zaane.co</a></div>
 </footer>;
}
