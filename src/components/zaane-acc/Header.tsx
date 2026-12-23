'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {useEffect,useState} from 'react';
import {ChevronDown,Menu,X} from 'lucide-react';

// Zaane pages in the Accrue look (everything but the homepage). Same bar as the ZARN pages, with Zaane's links and logo.
const nav:[string,string][]=[['About','/about'],['Projects','/projects'],['Shop','/products/zarn'],['Journal','/blog']];
const company:[string,string,string][]=[
 ['Careers','/careers','Build with us'],
 ['Partnerships','/brand-partnerships','Work with Zaane long term'],
 ['Client stories','/testimonials','What clients say'],
 ['Resources','/resources','Guides and downloads'],
 ['FAQ','/faq','Answers to common questions'],
];

export default function Header(){
 const path=usePathname(),[open,setOpen]=useState(false),[dark,setDark]=useState(false);
 useEffect(()=>{setOpen(false);},[path]);
 // The bar turns dark while it sits over a dark section.
 useEffect(()=>{
  const f=()=>{const y=36;setDark([...document.querySelectorAll('[data-dark]')].some(el=>{const r=el.getBoundingClientRect();return r.top<=y&&r.bottom>=y;}));};
  f();window.addEventListener('scroll',f,{passive:true});window.addEventListener('resize',f);
  return()=>{window.removeEventListener('scroll',f);window.removeEventListener('resize',f);};
 },[path]);
 const on=(href:string)=>path===href||path.startsWith(href+'/');
 return <header className={`hd${dark&&!open?' on-dark':''}${open?' open':''}`}>
  <div className="wrap">
   <Link href="/" className="hd-brand za-brand" aria-label="Zaane home"><img className="lg-l" src="/zaane-logo.svg" alt="zaane.co" width={127} height={22}/><img className="lg-d" src="/zaane-logo-light.svg" alt="" width={127} height={22}/></Link>
   <nav className="hd-nav" aria-label="Main">
    {nav.map(([l,h])=><Link key={h} href={h} aria-current={on(h)?'page':undefined}>{l}</Link>)}
    <div className="hd-dd"><button type="button" aria-haspopup="true">Company<ChevronDown/></button>
     <div className="hd-menu"><div>{company.map(([l,h,n])=><Link key={h} href={h}>{l}<small>{n}</small></Link>)}</div></div>
    </div>
   </nav>
   <div className="hd-cta"><Link href="/contact" className="btn btn-light">Start a project</Link></div>
   <button type="button" className="hd-burger" aria-label={open?'Close menu':'Open menu'} aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?<X size={22}/>:<Menu size={22}/>}</button>
   <div className="hd-sheet">
    {[...nav,...company.map(([l,h])=>[l,h] as [string,string]),['Contact','/contact'] as [string,string]].map(([l,h])=><Link key={h} href={h}>{l}</Link>)}
   </div>
  </div>
 </header>;
}
