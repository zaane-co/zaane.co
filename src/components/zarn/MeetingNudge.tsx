'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {Video,X} from 'lucide-react';
type Soon={id:string;title:string;at:string;href:string|null};
// A Join banner when one of your meetings is about to start or has just started. Checked once a minute.
export default function MeetingNudge(){
 const path=usePathname(),[soon,setSoon]=useState<Soon[]>([]),[hidden,setHidden]=useState<string[]>([]);
 useEffect(()=>{let on=true;
  const check=async()=>{if(document.hidden)return;try{const r=await fetch('/api/zarn/meetings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'soon'})});const d=await r.json();if(on&&r.ok)setSoon(d.soon??[]);}catch{}};
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reads this tab's dismissed banners once
  try{setHidden(JSON.parse(sessionStorage.getItem('zarn_meet_hidden')??'[]'));}catch{}
  void check();const t=window.setInterval(()=>void check(),60_000);const v=()=>{if(!document.hidden)void check();};document.addEventListener('visibilitychange',v);
  return()=>{on=false;window.clearInterval(t);document.removeEventListener('visibilitychange',v);};},[]);
 const s=soon.find(x=>!hidden.includes(x.id)&&x.href&&!path.startsWith(`/zarn/meet/${x.id}`));
 if(!s||path.startsWith('/zarn/meet/'))return null;
 // eslint-disable-next-line react-hooks/purity -- minutes left, refreshed by the minute check
 const mins=Math.round((Date.parse(s.at)-Date.now())/60_000);
 const hide=()=>{const n=[...hidden,s.id];setHidden(n);try{sessionStorage.setItem('zarn_meet_hidden',JSON.stringify(n));}catch{}};
 const inApp=s.href!.startsWith('/');
 return <div className="zmr-nudge" role="status"><span className="zmr-nudge-ic"><Video size={18}/></span>
  <div><b>{s.title}</b><small>{mins>0?`Starts in ${mins} min`:'Happening now'}</small></div>
  {inApp?<Link className="zn-btn is-primary" href={s.href!} onClick={hide}>Join</Link>:<a className="zn-btn is-primary" href={s.href!} target="_blank" rel="noopener" onClick={hide}>Join</a>}
  <button type="button" className="zmr-nudge-x" aria-label="Hide" onClick={hide}><X size={16}/></button></div>;
}
