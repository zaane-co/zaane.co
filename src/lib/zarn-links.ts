// A link that points at ZARN itself (a meeting invite, a doc, a task) should open inside the app, never in a browser tab.
// Returns the in-app path ("/zarn/meet/…") when the link is ours, else null. The same site can be reached on more than one
// address (zaane.co, www.zaane.co, the address in NEXT_PUBLIC_SITE_URL, or whatever the user is on now), so all count.
const hostOf=(u:string)=>{try{return new URL(u).host.toLowerCase();}catch{return '';}};
export function zarnPath(href:string):string|null{
 if(typeof window==='undefined')return null;
 try{
  const u=new URL(href,window.location.href);
  const ours=new Set([window.location.host.toLowerCase(),'zaane.co','www.zaane.co',hostOf(process.env.NEXT_PUBLIC_SITE_URL??'')].filter(Boolean));
  if(!ours.has(u.host.toLowerCase())||!/^\/zarn(\/|$)/.test(u.pathname))return null;
  return u.pathname+u.search+u.hash;
 }catch{return null;}
}
// Open a ZARN path in the app. A short meeting link (/zarn/m/ab12cd34) is turned into the full room address with one small
// request first, so we skip the slow server redirect; the answer is remembered so a second click is instant.
export async function openZarnPath(path:string,push:(p:string)=>void){
 const m=/^\/zarn\/m\/([0-9a-f]{8})\/?$/i.exec(path.split(/[?#]/)[0]);
 if(!m)return push(path);
 const code=m[1].toLowerCase(),key='zarn_room_'+code;
 try{
  let id=sessionStorage.getItem(key);
  if(!id){
   const r=await fetch('/api/zarn/meet',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'resolve',code})});
   id=r.ok?(await r.json() as {id?:string}).id??null:null;
   if(id)sessionStorage.setItem(key,id);
  }
  push(id?`/zarn/meet/${id}`:path); // if it can't be resolved, the server page still handles it
 }catch{push(path);}
}
// Is this a link to one of our meeting rooms (the short /zarn/m/… form or the full /zarn/meet/… form)?
export const isRoomLink=(l:unknown)=>/\/zarn\/(meet|m)\//.test(String(l??''));
export const meetRoomPath=(p:string|null)=>p&&/^\/zarn\/(meet\/[0-9a-f-]{36}|m\/[0-9a-f]{8})\/?$/i.test(p.split(/[?#]/)[0])?p:null;
