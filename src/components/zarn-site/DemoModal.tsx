'use client';
import {useEffect,useState} from 'react';
import {usePathname} from 'next/navigation';
import {X} from 'lucide-react';
import DemoForm from './DemoForm';

// Every "Book a demo" link on the ZARN pages opens the form in a pop-up instead of leaving the page.
// The contact page keeps its own copy of the form, and a new-tab click still goes there.
const target='/products/zarn/contact';
export default function DemoModal(){
 const [open,setOpen]=useState(false),[run,setRun]=useState(0),path=usePathname();
 useEffect(()=>{
  const f=(e:MouseEvent)=>{
   if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
   const a=(e.target as Element).closest?.('a');if(!a)return;
   const u=new URL(a.href,location.href);if(u.origin!==location.origin||u.pathname!==target||location.pathname===target)return;
   e.preventDefault();setRun(r=>r+1);setOpen(true);
  };
  document.addEventListener('click',f,true);return()=>document.removeEventListener('click',f,true);
 },[]);
 // eslint-disable-next-line react-hooks/set-state-in-effect -- close the pop-up when the route changes
 useEffect(()=>{setOpen(false);},[path]);
 useEffect(()=>{
  if(!open)return;
  const k=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false);};
  document.addEventListener('keydown',k);const o=document.documentElement.style.overflow;document.documentElement.style.overflow='hidden';
  return()=>{document.removeEventListener('keydown',k);document.documentElement.style.overflow=o;};
 },[open]);
 if(!open)return null;
 return <div className="dm" role="dialog" aria-modal="true" aria-label="Book a ZARN demo" onClick={e=>{if(e.target===e.currentTarget)setOpen(false);}}>
  <div className="dm-panel" data-lenis-prevent>
   <div className="dm-head"><div><b>Book a demo</b><small>A 30-minute call · takes 2 minutes</small></div><button type="button" aria-label="Close" onClick={()=>setOpen(false)}><X/></button></div>
   <DemoForm key={run} onDone={()=>setOpen(false)}/>
  </div>
 </div>;
}
