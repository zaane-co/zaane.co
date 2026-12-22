'use client';
import {Fragment,useEffect,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {useRouter} from 'next/navigation';
import {ArrowUpRight} from 'lucide-react';
import {loadPreview,type P} from './LinkPreview';

// Links to other websites open in a new tab; links to ZARN's own pages (a meeting invite, a doc, a task) open inside the app.
// Every other link in ZARN opens in a new tab. Hovering one for a moment shows a small card (site, title, picture).
// The page is only looked up when someone hovers, so a screen full of links costs nothing.
export const URL_RE=/https?:\/\/[^\s<>"]+[^\s<>"'.,:;!?)\]]/g;
export const hasUrl=(text:string)=>/https?:\/\/[^\s<>"]+[^\s<>"'.,:;!?)\]]/.test(text);

export default function SmartLink({href,children,className}:{href:string;children?:ReactNode;className?:string}){
 const router=useRouter();
 const a=useRef<HTMLAnchorElement|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const [pos,setPos]=useState<{x:number;y:number;below:boolean;host:Element}|null>(null),[p,setP]=useState<P|null>(null);
 // The path inside ZARN if this link points at ZARN itself, else null.
 const ownPath=()=>{try{const u=new URL(href,window.location.href);return u.origin===window.location.origin&&/^\/zarn(\/|$)/.test(u.pathname)?u.pathname+u.search+u.hash:null;}catch{return null;}};
 const stop=()=>{if(timer.current)clearTimeout(timer.current);timer.current=null;};
 useEffect(()=>stop,[]);
 const show=()=>{
  stop();if(ownPath())return;
  timer.current=setTimeout(()=>{
   const el=a.current;if(!el)return;
   const r=el.getBoundingClientRect(),below=r.top<190;
   setPos({host:el.closest('.zarn')??document.body,x:Math.min(Math.max(12,r.left),window.innerWidth-352),y:below?r.bottom+8:r.top-8,below});
   void loadPreview(href).then(x=>setP(x));
  },450);
 };
 const hide=()=>{stop();setPos(null);};

 const showImage=!!p?.image;
 return <>
  <a ref={a} href={href} target="_blank" rel="noopener noreferrer" className={className} onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide} onClick={e=>{e.stopPropagation();if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;const p=ownPath();if(p){e.preventDefault();router.push(p);}}}>{children??href}</a>
  {pos&&p&&createPortal(
   <a className="zn-hover-card" href={href} target="_blank" rel="noopener noreferrer" style={{left:pos.x,top:pos.y,transform:pos.below?undefined:'translateY(-100%)'}} onMouseEnter={stop} onMouseLeave={hide}>
    {showImage&&<img src={p.image} alt="" referrerPolicy="no-referrer" loading="lazy" onError={e=>{e.currentTarget.style.display='none';}}/>}
    <span className="zn-hover-site">{p.site}<ArrowUpRight size={12}/></span>
    <b>{p.title||href}</b>
    {p.description&&<em>{p.description}</em>}
   </a>,pos.host)}
 </>;
}

// Plain text with its web addresses turned into links.
export function Linkify({text}:{text:string}){
 const out:ReactNode[]=[];let last=0,k=0;
 for(const m of text.matchAll(URL_RE)){
  const i=m.index??0;if(i>last)out.push(<Fragment key={k++}>{text.slice(last,i)}</Fragment>);
  out.push(<SmartLink key={k++} href={m[0]} className="zn-autolink"/>);last=i+m[0].length;
 }
 if(last<text.length)out.push(<Fragment key={k++}>{text.slice(last)}</Fragment>);
 return <>{out}</>;
}

// Links inside rich text (documents, project briefs): in a read-only view a click opens a new tab; while editing, Ctrl/Cmd-click does,
// so a plain click can still place the cursor.
export function openRichLink(e:{target:EventTarget|null;ctrlKey:boolean;metaKey:boolean},canEdit:boolean){
 const a=(e.target as HTMLElement|null)?.closest?.('a[href]') as HTMLAnchorElement|null;
 if(!a||!/^https?:/i.test(a.href)||(canEdit&&!e.ctrlKey&&!e.metaKey))return false;
 window.open(a.href,'_blank','noopener,noreferrer');return true;
}
