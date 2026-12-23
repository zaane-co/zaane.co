'use client';
import {useEffect,useRef,useState} from 'react';
import {Clock,FileText,FolderKanban,Lock,MessagesSquare,Phone,Receipt,Sparkles,Table2,Users,Wallet,ClipboardList,Bell,CheckCircle2,Check,Package,Paperclip} from 'lucide-react';
import {Av,C as Z,Composer,FileCard,Msg} from './ZarnUI';

function Chat(){
 const [n,setN]=useState(0),[c,setC]=useState(0);
 useEffect(()=>{const id=setInterval(()=>setN(v=>{if(v>=4){setC(x=>x+1);return 0;}return v+1;}),1400);return()=>clearInterval(id);},[]);
 return <div className="cap-card zui z-shot"><div className="z-head"><h1># bluefin-travel</h1><span className="z-topic">Client channel</span><span className="pill z-live">Live</span></div>
  <div className="z-msgs" key={c} style={{minHeight:300}}>
   <div className="z-day"><span>Today</span></div>
   {n>=1&&<div className="z-pop"><Msg who="Ada Okafor" ini="AO" c={Z.ada} time="10:41 AM">Can someone send Bluefin the hosting logins?</Msg></div>}
   {n>=2&&<div className="z-pop"><Msg who="Sola Martins" ini="SM" c={Z.sola} time="10:42 AM" extra={<FileCard name="Bluefin hosting" meta="Vault · link expires Friday" kind="KEY" color="#16a34a"/>}>Shared from the Vault with a password link.</Msg></div>}
   {n>=3&&<div className="z-pop"><Msg who="Ada Okafor" ini="AO" c={Z.ada} time="10:43 AM" extra={<div className="z-reacts"><span className="mine">👍<b>2</b></span></div>}>Perfect. <span className="z-ment">@Tobi</span> add a task to renew their domain.</Msg></div>}
   {n>=4&&<div className="z-msg z-pop"><Av n="TK" c={Z.tobi} on/><div className="z-msg-main"><div className="z-msg-head"><b>Tobi Kalu</b><time>typing</time></div><div className="dots" style={{padding:'6px 0!important'}}><i/><i/><i/></div></div></div>}
  </div>
  <Composer to="#bluefin-travel"/>
 </div>;
}
const ini:Record<string,string>={Tobi:'TK',Kemi:'KA',Ada:'AO',Sola:'SM'};
const col:Record<string,string>={Tobi:Z.tobi,Kemi:Z.kemi,Ada:Z.ada,Sola:Z.sola};
function Kanban(){
 const lane=(t:string,color:string,n:number,cards:[string,string,string,string][],slot=true)=><div className="z-col"><header><i style={{background:color}}/>{t}<small>{n}</small></header>{slot&&<div className="z-slot"/>}
  {cards.map(([b,p,pc,who])=><div key={b} className="z-card"><span className="z-pri" style={{background:pc}}>{p}</span><b>{b}</b><footer><span>{who}</span><Av n={ini[who]} c={col[who]} sm/></footer></div>)}</div>;
 return <div className="cap-card zui z-shot">
  <div className="z-head"><h1>Website rebuild</h1><span className="z-topic">Northwind Foods</span></div>
  <div className="z-tabs"><span>Chat</span><span>List</span><span className="on">Kanban</span><span>Timeline</span><span>Brief</span></div>
  <div className="z-kanban">
   {lane('To-do','#6b7280',3,[['Footer links','Low','#4b5563','Tobi'],['Contact form','Medium','#d97706','Kemi']])}
   {lane('In progress','#3b82f6',2,[['Blog layout','High','#dc2626','Ada'],['Client review','Medium','#d97706','Sola']],false)}
   {lane('Done','#16a34a',4,[['Brand fonts','Low','#4b5563','Sola']])}
   <div className="z-card z-move"><span className="z-pri" style={{background:'#dc2626'}}>High</span><b>Homepage hero</b><footer><span>Due today</span><Av n="AO" c={Z.ada} sm/></footer></div>
  </div>
 </div>;
}
function Flow(){
 const [k,setK]=useState(0);
 useEffect(()=>{const id=setInterval(()=>setK(v=>(v+1)%4),1500);return()=>clearInterval(id);},[]);
 return <div className="cap-card zui z-shot">
  <div className="z-client-head"><span className="z-client-mark" style={{background:'#16a34a'}}>N</span><div><b>Northwind Foods</b><small>Retainer · Owner Ada Okafor · 4 people</small></div></div>
  <div className="z-tabs"><span>Overview</span><span>Chat</span><span className="on">Care<em>3</em></span><span>Brief</span><span>Vault</span></div>
  <div className="z-client-body">
   <div className="z-cardp"><h3><Bell/>Reminders</h3>
    {[['Photos due from client','Fri'],['Monthly report','Mon'],['Renew domain','Jan 4']].map(([t,d],i)=><div key={t} className={`z-row${i<k?' done':''}`}><span className={`z-tick${i<k?' on':''}`}>{i<k&&<Check/>}</span><span>{t}</span><small>{d}</small></div>)}</div>
   <div className="z-cardp"><h3><Package/>Deliverables</h3>
    {[['Social calendar','Monthly'],['Ad creatives','Weekly'],['SEO report','Monthly']].map(([t,d],i)=><div key={t} className="z-row"><span>{t}</span><small>{i<k?<span className="z-chip pop" style={{background:'#16a34a'}}>Delivered</span>:d}</small></div>)}</div>
   <div className="z-cardp" style={{gridColumn:'1/-1'}}><h3><Paperclip/>Still owed by the client</h3>
    <div className="z-row"><span className="z-tick on"><Check/></span><span>Logo files</span><small>Received</small></div>
    <div className="z-row"><span className="z-tick"/><span>Product photos</span><small>Reminded today</small></div></div>
  </div>
 </div>;
}
const mods:[typeof Clock,string][]=[[MessagesSquare,'Chat'],[Phone,'Calls'],[FolderKanban,'Projects'],[Users,'Client spaces'],[Lock,'Vault'],[FileText,'Docs'],[Table2,'Sheets'],[ClipboardList,'Forms'],[Wallet,'CRM'],[Receipt,'Invoices'],[Clock,'Clock-in'],[Sparkles,'Assistant'],[Bell,'Reminders'],[CheckCircle2,'Approvals']];
function Modules(){
 const a=mods.slice(0,7),b=mods.slice(7);
 const row=(l:typeof mods,rev?:boolean)=><div className="mq"><div className={`mq-track${rev?' rev':''}`}>{[...l,...l].map(([I,t],i)=><span key={i} className="mod"><I/>{t}</span>)}</div></div>;
 return <div className="cap-card zui z-shot"><div className="z-head"><h1>Your Agency</h1><span className="z-topic">Everything in one workspace</span></div>
  <div style={{display:'flex',flexDirection:'column',justifyContent:'center',padding:'40px 0',minHeight:300}}>{row(a)}{row(b,true)}{row(a.slice().reverse())}</div></div>;
}

const caps=[
 {id:'chat',label:'Team chat',icon:MessagesSquare,lead:'Talk by channel, client and project.',rest:' Threads, voice notes, files up to 5 GB, read ticks and calls, all in the same place your work lives.',vis:<Chat/>},
 {id:'projects',label:'Projects and tasks',icon:FolderKanban,lead:'Every project gets its own chat and five views.',rest:' List, kanban, timeline and brief. Turn any message, voice note or file into a task.',vis:<Kanban/>},
 {id:'clients',label:'Client spaces',icon:Users,lead:'One private space per client.',rest:' Brief, reminders, deliverables and receipts, seen only by that client’s team and your admins.',vis:<Flow/>},
 {id:'one',label:'Everything else',icon:Sparkles,lead:'Docs, sheets, forms, CRM, finance and clock-in.',rest:' The tools you pay for separately today, behind one sign-in with your name on it.',vis:<Modules/>},
];

export default function Capabilities(){
 const [on,setOn]=useState('chat');const refs=useRef<Record<string,HTMLDivElement|null>>({});
 useEffect(()=>{
  // The active item is the last block whose top has passed the middle of the screen.
  const f=()=>{let cur=caps[0].id;for(const c of caps){const el=refs.current[c.id];if(el&&el.getBoundingClientRect().top<innerHeight*.5)cur=c.id;}setOn(cur);};
  f();addEventListener('scroll',f,{passive:true});return()=>removeEventListener('scroll',f);
 },[]);
 return <div className="caps">
  <div className="caps-list"><ul>{caps.map(c=><li key={c.id} className={on===c.id?'on':''}><a href={`#${c.id}`} className="t18">{c.label}</a></li>)}</ul></div>
  <div className="caps-body">{caps.map(c=><div key={c.id} id={c.id} ref={el=>{refs.current[c.id]=el;}} className="cap">
   <div className="cap-text rv"><span className="ico"><c.icon/></span><p className="t18"><b>{c.lead}</b>{c.rest}</p></div>
   <div className="cap-panel rv">{c.vis}</div>
  </div>)}</div>
 </div>;
}
