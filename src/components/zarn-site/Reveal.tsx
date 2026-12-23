'use client';
import {usePathname} from 'next/navigation';
import {useEffect} from 'react';

// Fades .rv elements up as they enter the viewport. Re-runs on every route change.
export default function Reveal(){
 const path=usePathname();
 useEffect(()=>{
  const els=[...document.querySelectorAll<HTMLElement>('.rv:not(.in)')];
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target);}}),{rootMargin:'0px 0px -8% 0px'});
  els.forEach(el=>io.observe(el));
  return()=>io.disconnect();
 },[path]);
 return null;
}
