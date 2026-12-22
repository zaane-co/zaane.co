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
// Is this a link to one of our meeting rooms (the short /zarn/m/… form or the full /zarn/meet/… form)?
export const isRoomLink=(l:unknown)=>/\/zarn\/(meet|m)\//.test(String(l??''));
export const meetRoomPath=(p:string|null)=>p&&/^\/zarn\/(meet\/[0-9a-f-]{36}|m\/[0-9a-f]{8})\/?$/i.test(p.split(/[?#]/)[0])?p:null;
