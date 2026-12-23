'use client';
import {useEffect,useState} from 'react';

type Latest={id:string;from:string;subject:string;at:number};
type Reply={count?:number;folderId?:string;latest?:Latest[];connected?:boolean;error?:string};
async function call(body:object):Promise<{ok:boolean;data:Reply}>{
 try{const r=await fetch('/api/zarn/mail',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {ok:r.ok,data:await r.json().catch(()=>({}))};}
 catch{return {ok:false,data:{}};}
}
const POLL_MS=120000;
// Looks at the person's own Zoho inbox every couple of minutes while ZARN is open. Returns the unread count for the Mail badge,
// and tells them when something new arrives (a pill in the app, plus a system notification if the tab is in the background and they allowed notifications).
// Nothing happens for people who have not connected Zoho Mail. The first look only sets the starting point, so old unread mail never pops up.
export function useMailWatch(enabled:boolean){
 const [unread,setUnread]=useState(0);
 useEffect(()=>{
  if(!enabled)return;
  let live=true,busy=false,inbox:string|undefined,seen:Set<string>|null=null,timer:ReturnType<typeof setInterval>|undefined;
  const tick=async()=>{
   if(busy||!live)return;busy=true;
   const r=await call({action:'inbox_unread',folderId:inbox});busy=false;
   if(!live||!r.ok||typeof r.data.count!=='number')return;
   inbox=r.data.folderId;setUnread(r.data.count);
   const latest=r.data.latest??[];
   if(!seen){seen=new Set(latest.map(m=>m.id));return;}
   const fresh=latest.filter(m=>!seen!.has(m.id));
   fresh.forEach(m=>seen!.add(m.id));
   if(seen.size>200)seen=new Set(latest.map(m=>m.id));
   if(!fresh.length)return;
   const text=fresh.length===1?`New email from ${fresh[0]!.from.replace(/<.*$/,'').trim()||'someone'}: ${fresh[0]!.subject||'(no subject)'}`:`${fresh.length} new emails`;
   window.dispatchEvent(new CustomEvent('zarn-toast',{detail:text}));
   if(document.visibilityState==='hidden'&&typeof Notification!=='undefined'&&Notification.permission==='granted'){try{new Notification('New email',{body:text,tag:'zarn-mail'});}catch{/* some phones only allow notifications from a service worker */}}
  };
  void (async()=>{
   const s=await call({action:'status'});
   if(!live||!s.ok||!s.data.connected)return;
   await tick();
   if(!live)return;
   timer=setInterval(()=>{void tick();},POLL_MS);
  })();
  const vis=()=>{if(document.visibilityState==='visible')void tick();};
  // The Mail screen says when something was read, marked unread or moved: adjust the badge at once, then recount from Zoho.
  let again:ReturnType<typeof setTimeout>|undefined;
  const changed=(e:Event)=>{const d=Number((e as CustomEvent).detail)||0;if(d)setUnread(n=>Math.max(0,n+d));clearTimeout(again);again=setTimeout(()=>{void tick();},1500);};
  document.addEventListener('visibilitychange',vis);
  window.addEventListener('zarn-mail-changed',changed);
  return()=>{live=false;if(timer)clearInterval(timer);clearTimeout(again);document.removeEventListener('visibilitychange',vis);window.removeEventListener('zarn-mail-changed',changed);};
 },[enabled]);
 return unread;
}
