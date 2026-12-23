'use client';
import {useEffect,useState} from 'react';
import {Check} from 'lucide-react';
import {Sidebar} from './ZarnUI';
const heads=['Northwind Foods','# retainers','Bluefin Vault','# launch-pr','Lumen Health'];

// Dark tabbed section over a tick-mark ruler. Each tab shows a scene of the app with an ask bar.
const cases=[
 {tab:'Creative studios',title:'Every brief, file and approval in one thread.',text:'Keep feedback rounds, final files and sign-offs next to the client they belong to.',pts:['Previews for images, video and PDFs in chat','A brief with pictures per client','Deliverables marked done with the file'],ask:'Which Northwind assets are still waiting for approval?'},
 {tab:'Marketing agencies',title:'Retainers that run themselves.',text:'Recurring deliverables, reminders and monthly reports roll forward on their own.',pts:['Deliverables that repeat monthly','Morning email for what is due','Forms that feed your CRM'],ask:'What is due for my retainers this week?'},
 {tab:'Dev studios',title:'Client logins out of the chat history.',text:'Keys, environment variables and hosting logins live in an encrypted Vault, shared with links that expire.',pts:['AES-256-GCM encrypted Vault','Every view logged','Share links with a password and expiry'],ask:'Share the Bluefin staging keys with their CTO.'},
 {tab:'PR and comms',title:'Fast replies without losing the record.',text:'Calls, voice notes and threads keep the conversation moving, and search keeps it findable.',pts:['Voice and video calls in any channel','Voice notes up to 15 minutes','Search across months of chats'],ask:'Summarise what the client said about the launch date.'},
 {tab:'Consultancies',title:'Know where every engagement stands.',text:'Deals, invoices and hours sit beside the work, visible only to the people who should see them.',pts:['Deals board with renewals','Invoices and books for admins only','Hours and performance by person'],ask:'Which engagements renew next month?'},
];
const scenes=[
 'radial-gradient(80% 70% at 30% 30%,#6d6763,#2a2523 55%,#141110)',
 'radial-gradient(70% 60% at 70% 30%,#8a8481,#36302e 50%,#141110)',
 'linear-gradient(160deg,#2b2726,#141110 60%),radial-gradient(60% 50% at 80% 20%,#5d5855,transparent)',
 'radial-gradient(90% 70% at 50% 0%,#77716e,#2a2523 55%,#0e0b0a)',
 'radial-gradient(70% 70% at 20% 80%,#625c59,#231f1d 55%,#0e0b0a)',
];

export default function UseCases(){
 const [i,setI]=useState(0),[auto,setAuto]=useState(true);
 useEffect(()=>{if(!auto)return;const id=setInterval(()=>setI(v=>(v+1)%cases.length),7000);return()=>clearInterval(id);},[auto]);
 const c=cases[i];
 return <>
  <div className="tabs" style={{'--n':cases.length} as React.CSSProperties} role="tablist">
   {cases.map((x,k)=><button key={x.tab} role="tab" aria-selected={k===i} className={k===i?'on':''} onClick={()=>{setI(k);setAuto(false);}}>{x.tab}</button>)}
  </div>
  <div className="ruler" aria-hidden><i style={{left:`${(i+.5)/cases.length*100}%`}}/></div>
  <div className="rule"/>
  <div className="uc" key={i}>
   <div className="uc-text"><h3 style={{animation:'zl-fadein .5s var(--ease)'}}>{c.title}</h3>
    <div><p>{c.text}</p><ul>{c.pts.map(p=><li key={p}><Check/>{p}</li>)}</ul></div></div>
   <div className="uc-pic"><div className="scene" style={{background:scenes[i]}}>
    <div className="zui uc-z"><div className="z-app">
     <Sidebar mode={i===0||i===4?'clients':'chat'}/>
     <div className="z-main"><div className="z-head"><h1>{heads[i]}</h1><span className="z-topic">{c.tab}</span></div>
      <div style={{padding:12,display:'flex',flexDirection:'column',gap:10}}>
       <div className="z-cardp"><h3>What your team gets</h3>{c.pts.map((p,k)=><div key={p} className="z-row z-pop" style={{animationDelay:`${.15+k*.15}s`}}><span className="z-tick on"><Check/></span><span>{p}</span></div>)}</div>
      </div></div>
    </div></div>
    <div className="askbar"><i className="zm">Z</i>{c.ask}<i>↑</i></div>
   </div></div>
  </div>
 </>;
}
