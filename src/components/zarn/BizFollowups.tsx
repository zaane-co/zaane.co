'use client';
import {useCallback,useEffect,useState} from 'react';
import Link from 'next/link';
import {BellRing,Check,Hourglass,MessageCircle,Clock3} from 'lucide-react';
import {money} from '@/lib/crm';
import {stageOf,type Deal,type Stage} from '@/lib/biz';
import {fmtDay} from '@/lib/zarn-care';
import {OutreachDialog,crmApi,addDays,type Person} from './BizOutreach';

type Data={today:string;stages:Stage[];due:Deal[];stuck:{deal:Deal;days:number;limit:number}[];contacts:Person[]};
// Who to chase today: follow-ups that are due (or coming up this week) and deals that have gone quiet.
export default function BizFollowups(){
 const [d,setD]=useState<Data|null>(null),[err,setErr]=useState(''),[reach,setReach]=useState<{p:Person;deal:Deal}|null>(null);
 const load=useCallback(async()=>{try{setD(await crmApi<Data>({action:'attention'}));setErr('');}catch(e){setErr((e as Error).message);}},[]);
 useEffect(()=>{void (async()=>{await load();})();},[load]);
 const people=new Map((d?.contacts??[]).map(c=>[c.id,c]));
 async function snooze(deal:Deal,on:string|null){setD(x=>x?{...x,due:on?x.due.map(y=>y.id===deal.id?{...y,follow_up_on:on}:y):x.due.filter(y=>y.id!==deal.id)}:x);
  try{await crmApi({action:'deal_follow_up',id:deal.id,on});}catch(e){setErr((e as Error).message);}void load();}
 const today=d?.today??'',due=[...(d?.due??[])].sort((a,b)=>(a.follow_up_on??'').localeCompare(b.follow_up_on??''));
 const groups=[{k:'over',t:'Overdue',l:due.filter(x=>x.follow_up_on!<today)},{k:'today',t:'Today',l:due.filter(x=>x.follow_up_on===today)},{k:'week',t:'This week',l:due.filter(x=>x.follow_up_on!>today)}];
 const row=(deal:Deal,extra:React.ReactNode,flag?:'due'|'stuck')=>{const p=deal.contact_id?people.get(deal.contact_id):null,st=stageOf(deal.stage,d?.stages);
  return <li key={`${flag}-${deal.id}`} className="zfu-row">
   <span className="zb-col-dot" style={{background:st.color}}/>
   <div className="zfu-main"><b>{p?<Link href={`/zarn/business/contacts/${p.id}`}>{p.name}</Link>:deal.title}</b><small>{[deal.title!==p?.name?deal.title:'',p?.company,st.label,deal.value!=null?money(Number(deal.value),deal.currency):''].filter(Boolean).join(' · ')}</small></div>
   <span className={`zfu-when${flag==='stuck'||deal.follow_up_on!<today?' is-late':''}`}>{extra}</span>
   <div className="zfu-acts">{p&&<button type="button" className="zn-btn is-primary" onClick={()=>setReach({p,deal})}><MessageCircle size={14}/>Reach out</button>}
    {flag==='due'&&<><button type="button" className="zn-btn" title="Remind me in 3 days" onClick={()=>void snooze(deal,addDays(today,3))}><Clock3 size={14}/>Later</button>
     <button type="button" className="zn-btn" title="No follow-up needed" onClick={()=>void snooze(deal,null)}><Check size={14}/>Done</button></>}</div>
  </li>;};
 return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent>
  <header className="zn-page-head zb-head"><div><h1><BellRing size={20}/>Follow-ups</h1><p>Who to chase. Reaching out logs it on the contact and sets the next date.</p></div></header>
  {err&&<p className="zb-err zb-pad" role="alert">{err}</p>}
  {!d?<p className="zn-note zb-pad">Loading…</p>:<div className="zb-grid is-one zfu">
   {groups.map(g=>g.l.length>0&&<section key={g.k} className="zn-card"><h3>{g.t} <small>{g.l.length}</small></h3><ul className="zfu-list">{g.l.map(x=>row(x,g.k==='over'?`Due ${fmtDay(x.follow_up_on!)}`:g.k==='today'?'Today':fmtDay(x.follow_up_on!),'due'))}</ul></section>)}
   {d.stuck.length>0&&<section className="zn-card"><h3><Hourglass size={15}/>Gone quiet <small>{d.stuck.length}</small></h3><p className="zn-note">Deals that have sat in a stage longer than you allow. Change the limits under Deals › Stages.</p>
    <ul className="zfu-list">{[...d.stuck].sort((a,b)=>b.days-a.days).map(s=>row(s.deal,`${s.days} days in ${stageOf(s.deal.stage,d.stages).label}`,'stuck'))}</ul></section>}
   {!due.length&&!d.stuck.length&&<section className="zn-card"><p className="zn-note">Nothing to chase. Set a follow-up date when you reach out to someone, or on a deal, and it shows up here.</p></section>}
  </div>}
  {reach&&<OutreachDialog person={reach.p} deal={reach.deal} stages={d?.stages} onClose={()=>setReach(null)} onDone={()=>{setReach(null);void load();}}/>}
 </div></div>;
}
