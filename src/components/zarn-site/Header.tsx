'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {useEffect,useState} from 'react';
import {ChevronDown,Menu,Moon,Sun,X} from 'lucide-react';
import {company,nav} from '@/lib/zarn-site/site';

// Light/dark for the ZARN pages only (the .zl wrapper). The choice is kept in localStorage; the layout applies it before paint.
const root=()=>document.querySelector<HTMLElement>('.zl');
function useTheme(){
 const [t,setT]=useState<'light'|'dark'>('light');
 useEffect(()=>{setT(root()?.dataset.theme==='dark'?'dark':'light');},[]);
 const flip=()=>{const n=t==='dark'?'light':'dark';const h=root();if(h){h.dataset.theme=n;h.dataset.zui=n;}try{localStorage.setItem('zarn-theme',n);}catch{}setT(n);};
 return [t,flip] as const;
}
function ThemeBtn({t,flip,cls=''}:{t:'light'|'dark';flip:()=>void;cls?:string}){
 return <button type="button" className={`thm ${cls}`} onClick={flip} aria-label={t==='dark'?'Switch to light mode':'Switch to dark mode'} title={t==='dark'?'Light mode':'Dark mode'}>{t==='dark'?<Sun/>:<Moon/>}</button>;
}

export default function Header(){
 const [t,flip]=useTheme();
 const path=usePathname(),[open,setOpen]=useState(false),[dark,setDark]=useState(false);
 useEffect(()=>{setOpen(false);},[path]);
 // The bar turns dark while it sits over a dark section, as in the reference.
 useEffect(()=>{
  const f=()=>{const y=36;setDark([...document.querySelectorAll('[data-dark]')].some(el=>{const r=el.getBoundingClientRect();return r.top<=y&&r.bottom>=y;}));};
  f();window.addEventListener('scroll',f,{passive:true});window.addEventListener('resize',f);
  return()=>{window.removeEventListener('scroll',f);window.removeEventListener('resize',f);};
 },[path]);
 return <header className={`hd${dark&&!open?' on-dark':''}${open?' open':''}`}>
  <div className="wrap">
   <Link href="/products/zarn" className="hd-brand" aria-label="ZARN home"><span className="wm">ZARN</span></Link>
   <nav className="hd-nav" aria-label="Main">
    {nav.map(n=><Link key={n.href} href={n.href}>{n.label}</Link>)}
    <div className="hd-dd"><button type="button" aria-haspopup="true">Company<ChevronDown/></button>
     <div className="hd-menu"><div>{company.map(c=><Link key={c.href} href={c.href}>{c.label}<small>{c.note}</small></Link>)}</div></div>
    </div>
   </nav>
   <div className="hd-cta"><ThemeBtn t={t} flip={flip}/><Link href="/products/zarn/contact" className="btn btn-light">Book a demo</Link></div>
   <ThemeBtn t={t} flip={flip} cls="thm-m"/>
   <button type="button" className="hd-burger" aria-label={open?'Close menu':'Open menu'} aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?<X size={22}/>:<Menu size={22}/>}</button>
   <div className="hd-sheet">
    {[...nav,...company].map(n=><Link key={n.href} href={n.href}>{n.label}</Link>)}
   </div>
  </div>
 </header>;
}
