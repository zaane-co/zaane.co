'use client';
import {Linkify} from './SmartLink';
import {useCallback,useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {ArrowLeft,Building2,CalendarDays,FileText,Globe,Link2,Mail,MapPin,MessageSquare,Pencil,Phone,Plus,StickyNote,Tag,Trash2,Users,Video,BellRing,Trophy,UserPlus,Briefcase,Cake,Sparkles,UserRound,MessageCircle,ArrowRight,FileSignature} from 'lucide-react';
import {money} from '@/lib/crm';
import {channels,decisionRoles,priorities,sumBy,stageOf,billingOf,statusOf,contractTypes,monthly,sourceName,activityKinds,type Activity,type Company,type Contact,type Deal} from '@/lib/biz';
import {fmtDay,lagosToday} from '@/lib/zarn-care';
import {useConfirm} from './ConfirmProvider';
import {useZarn} from './ZarnProvider';
import {bizApi,sums} from './BizMoney';
import {ContactDialog,BizReminder} from './BizCrm';
import BizEmail from './BizEmail';
import {DealDialog} from './BizDeals';
import {OutreachDialog} from './BizOutreach';

type Inv={id:string;number:string;status:string;total:number;amount_paid:number;currency:string;issue_date:string;due_date:string};
type Data={contact:Contact;company:Company|null;deals:Deal[];activities:Activity[];invoices:Inv[];companies:Company[];services:{id:string;name:string}[]};
const hue=(s:string)=>['#2563eb','#7c3aed','#0891b2','#d97706','#16a34a','#db2777','#4f46e5','#0d9488'][[...s].reduce((a,c)=>a+c.charCodeAt(0),0)%8];
const kindIcon={note:<StickyNote size={14}/>,call:<Phone size={14}/>,meeting:<Video size={14}/>,email:<Mail size={14}/>,whatsapp:<MessageCircle size={14}/>,text:<MessageSquare size={14}/>,stage:<ArrowRight size={14}/>,proposal:<FileSignature size={14}/>,invoice:<FileText size={14}/>};
const stamp=(t:string)=>new Date(t).toLocaleString('en-GB',{timeZone:'Africa/Lagos',day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit',hour12:true});
const localNow=()=>{const d=new Date(Date.now()+3600_000);return d.toISOString().slice(0,16);};

// One person's page: who they are, the work and contracts we have with them, invoices, and everything that happened.
export default function BizContact({id}:{id:string}){
 const confirm=useConfirm(),{people}=useZarn();
 const [mail,setMail]=useState(false),[remind,setRemind]=useState(false),[d,setD]=useState<Data|null>(null),[err,setErr]=useState(''),[edit,setEdit]=useState(false),[deal,setDeal]=useState<Deal|'new'|null>(null),[reach,setReach]=useState(false);
 const load=useCallback(async()=>{try{setD(await bizApi<Data>({action:'contact_detail',id}));setErr('');}catch(e){setErr((e as Error).message);}},[id]);
 useEffect(()=>{void (async()=>{await load();})();},[load]);
 const c=d?.contact;
 const stats=useMemo(()=>{if(!d)return null;
  const won=d.deals.filter(x=>x.stage==='won'),active=won.filter(x=>x.contract_status==='active');
  return {won:sumBy(won.filter(x=>x.value!=null&&x.billing==='one_time').map(x=>({amount:Number(x.value),currency:x.currency}))),
   mrr:sumBy(active.filter(x=>x.billing!=='one_time').map(x=>({amount:monthly(x),currency:x.currency}))),active:active.length,
   open:d.deals.filter(x=>x.stage!=='won'&&x.stage!=='lost').length,
   paid:sumBy(d.invoices.filter(i=>i.status!=='void').map(i=>({amount:Number(i.amount_paid),currency:i.currency})))};},[d]);
 // The timeline mixes what people wrote with things that happened on their own (added, deals made and won).
 const timeline=useMemo(()=>{if(!d||!c)return [];
  const auto=[{id:'added',at:c.created_at,icon:<UserPlus size={14}/>,text:`Added as a contact${c.source?` (${sourceName[c.source]??c.source})`:''}`},
   ...d.deals.map(x=>({id:`deal-${x.id}`,at:x.created_at,icon:<Briefcase size={14}/>,text:`Deal started: ${x.title}`})),
   ...d.deals.filter(x=>x.won_at).map(x=>({id:`won-${x.id}`,at:x.won_at!,icon:<Trophy size={14}/>,text:`Deal won: ${x.title}`})),
   ...d.invoices.map(i=>({id:`inv-${i.id}`,at:`${i.issue_date}T09:00:00+01:00`,icon:<FileText size={14}/>,text:`Invoice ${i.number} · ${money(Number(i.total),i.currency)} · ${i.status}`}))];
  return [...d.activities.map(a=>({id:a.id,at:a.happened_at,a})),...auto.map(x=>({...x,a:null as Activity|null}))].sort((x,y)=>y.at.localeCompare(x.at));},[d,c]);

 async function removeAct(a:Activity){if(!await confirm({title:'Delete this entry?',message:a.follow_up_on?'Its follow-up reminder is removed too.':'',confirm:'Delete',danger:true}))return;try{await bizApi({action:'activity_delete',id:a.id});void load();}catch(e){setErr((e as Error).message);}}
 async function removeDeal(x:Deal){if(!await confirm({title:`Delete ${x.title}?`,message:'This can’t be undone.',confirm:'Delete',danger:true}))return;await bizApi({action:'deal_delete',id:x.id}).catch(()=>{});setDeal(null);void load();}

 if(!d||!c)return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent><header className="zn-page-head"><div className="zbc-headl"><Link href="/zarn/business/contacts" className="zn-btn zbc-back" aria-label="Back to Contacts"><ArrowLeft size={15}/></Link><h1>Contact</h1></div></header>
  {err?<p className="zb-err" role="alert">{err}</p>:<p className="zn-note zbc-pad">Loading…</p>}</div></div>;
 const today=lagosToday();
 return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent>
  <header className="zn-page-head zbc-head"><div className="zbc-headl"><Link href="/zarn/business/contacts" className="zn-btn zbc-back" aria-label="Back to Contacts"><ArrowLeft size={15}/></Link>
   <span className="zb-avatar zbc-av" style={{background:hue(c.name)}}>{(c.name.trim()[0]??'?').toUpperCase()}</span>
   <div><h1>{c.name}{c.customer?<span className="zb-badge" style={{background:c.archived_at?'#52525b':'#16a34a'}}>{c.archived_at?'Past customer':'Customer'}</span>:<span className="zb-badge" style={{background:'#2563eb'}}>Lead</span>}</h1>
    <p>{[c.job_title,c.company].filter(Boolean).join(' at ')||'No company yet'}</p></div></div>
   <div className="zb-acts"><button type="button" className="zn-btn" onClick={()=>setReach(true)}><MessageCircle size={15}/>{c.whatsapp||c.phone?'WhatsApp':'Log a touch'}</button>{c.email&&<button type="button" className="zn-btn" onClick={()=>setMail(true)}><Mail size={15}/>Email</button>}<button type="button" className="zn-btn" onClick={()=>setRemind(true)}><BellRing size={15}/>Reminder</button>{c.phone&&<a className="zn-btn" href={`tel:${c.phone}`}><Phone size={15}/>Call</a>}
    <Link className="zn-btn" href={`/zarn/business/contacts/${c.id}/edit`}><Pencil size={15}/>Edit</Link><button type="button" className="zn-btn is-primary" onClick={()=>setDeal('new')}><Plus size={15}/>New deal</button></div></header>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  {stats&&<div className="zn-crm-stats">
   <div><small>Monthly recurring</small><b>{Object.keys(stats.mrr).length?sums(stats.mrr):'–'}</b><span>{stats.active} active contract{stats.active===1?'':'s'}</span></div>
   <div><small>One-time work won</small><b>{Object.keys(stats.won).length?sums(stats.won):'–'}</b><span>across all time</span></div>
   <div><small>Paid to us</small><b>{Object.keys(stats.paid).length?sums(stats.paid):'–'}</b><span>{d.invoices.length} invoice{d.invoices.length===1?'':'s'}</span></div>
   <div><small>Open deals</small><b>{stats.open}</b><span>still in progress</span></div>
  </div>}
  <div className="zbc-grid">
   <div className="zbc-main">
    <section className="zbc-card"><header><h2>Work and contracts</h2><button type="button" className="zn-btn" onClick={()=>setDeal('new')}><Plus size={14}/>New deal</button></header>
     {!d.deals.length?<p className="zn-note">No deals yet. Add one to record what you do for them and on what terms.</p>:<ul className="zbc-deals">{d.deals.map(x=>{const st=stageOf(x.stage),cs=statusOf(x.contract_status),b=billingOf(x.billing),late=x.renew_on&&x.renew_on<=today&&x.contract_status==='active';
      return <li key={x.id}><button type="button" className="zbc-deal" onClick={()=>setDeal(x)}>
       <div className="zbc-deal-top"><b>{x.title}</b><span className="zb-badge" style={{background:st.color}}>{st.label}</span>{x.stage==='won'&&x.contract_status&&<span className="zb-badge" style={{background:cs.color}}>{cs.label}</span>}</div>
       {x.services.length>0&&<div className="zb-svcs is-static">{x.services.map(s=><i key={s}>{s}</i>)}</div>}
       {x.scope&&<p className="zbc-scope">{x.scope}</p>}
       <div className="zbc-terms">
        {x.value!=null&&<span><b>{money(Number(x.value),x.currency)}</b>{b.per?` ${b.per}`:' one-time'}</span>}
        {x.contract_type&&<span>{contractTypes.find(t=>t.key===x.contract_type)?.label}</span>}
        {(x.start_on||x.end_on||x.ongoing)&&<span><CalendarDays size={12}/>{x.start_on?fmtDay(x.start_on):'No start date'} → {x.ongoing?'ongoing':x.end_on?fmtDay(x.end_on):'no end date'}</span>}
        {x.renew_on&&<span className={late?'zb-out':''}><BellRing size={12}/>Renews {fmtDay(x.renew_on)}</span>}
       </div></button></li>;})}</ul>}
    </section>
    <section className="zbc-card"><header><h2>Timeline</h2></header>
     <AddActivity contactId={c.id} deals={d.deals} onDone={()=>void load()}/>
     <ol className="zbc-tl">{timeline.map(t=>t.a?<li key={t.id}><span className={`zbc-tl-ic is-${t.a.kind}`}>{kindIcon[t.a.kind]}</span>
      <div><p className="zbc-tl-meta"><b>{activityKinds.find(k=>k.key===t.a!.kind)?.label}</b>{t.a.by?` by ${t.a.by}`:''} · {stamp(t.a.happened_at)}{t.a.deal_id?` · ${d.deals.find(x=>x.id===t.a!.deal_id)?.title??''}`:''}</p>
       <p className="zbc-tl-body"><Linkify text={t.a.body}/></p>
       {t.a.follow_up_on&&<span className={`zbc-fu${t.a.follow_up_on<today?' is-late':''}`}><BellRing size={12}/>Follow up {fmtDay(t.a.follow_up_on)}</span>}</div>
      <button type="button" className="zb-ic" aria-label="Delete" data-tip="Delete" onClick={()=>void removeAct(t.a!)}><Trash2 size={14}/></button></li>
      :<li key={t.id} className="is-auto"><span className="zbc-tl-ic">{'icon' in t?t.icon:null}</span><div><p className="zbc-tl-meta">{'text' in t?t.text:''} · {stamp(t.at)}</p></div></li>)}</ol>
    </section>
   </div>
   <aside className="zbc-side">
    <section className="zbc-card"><header><h2>Details</h2></header>
     <ul className="zbc-facts">
      {c.email&&<li><Mail size={14}/><a href={`mailto:${c.email}`}>{c.email}</a></li>}
      {c.phone&&<li><Phone size={14}/><a href={`tel:${c.phone}`}>{c.phone}</a></li>}
      {c.whatsapp&&<li><MessageSquare size={14}/><a href={`https://wa.me/${c.whatsapp.replace(/[^0-9]/g,'')}`} target="_blank" rel="noopener">WhatsApp {c.whatsapp}</a></li>}
      {c.preferred_channel&&<li><BellRing size={14}/><span>Prefers {channels.find(x=>x.key===c.preferred_channel)?.label.toLowerCase()}</span></li>}
      {c.birthday&&<li><Cake size={14}/><span>Birthday {new Date(`${c.birthday}T12:00:00Z`).toLocaleDateString('en-GB',{day:'numeric',month:'long',timeZone:'UTC'})}</span></li>}
      <li><Building2 size={14}/>{d.company?<span>{d.company.name}{d.company.industry?` · ${d.company.industry}`:''}</span>:<span className="zn-note">No company</span>}</li>
      {c.website&&<li><Globe size={14}/><a href={/^https?:/.test(c.website)?c.website:`https://${c.website}`} target="_blank" rel="noopener">{c.website}</a></li>}
      {c.decision_role&&<li><UserRound size={14}/><span>{decisionRoles.find(x=>x.key===c.decision_role)?.label}</span></li>}
      {c.linkedin&&<li><Link2 size={14}/><a href={/^https?:/.test(c.linkedin)?c.linkedin:`https://${c.linkedin}`} target="_blank" rel="noopener">LinkedIn</a></li>}
      {c.instagram&&<li><Link2 size={14}/><span>Instagram {c.instagram}</span></li>}
      {c.x_handle&&<li><Link2 size={14}/><span>X {c.x_handle}</span></li>}
      {c.social&&<li><Link2 size={14}/><span>{c.social}</span></li>}
      {(c.address||c.city||c.state||c.country)&&<li><MapPin size={14}/><span>{[c.address,c.city,c.state,c.country].filter(Boolean).join(', ')}{c.timezone?` · ${c.timezone.replace('_',' ')}`:''}</span></li>}
      {c.interests?.length>0&&<li><Sparkles size={14}/><span className="zb-tags">{c.interests.map(t=><i key={t}>{t}</i>)}</span></li>}
      {(c.budget||c.priority)&&<li><Trophy size={14}/><span>{[c.budget?`Budget ${c.budget}`:'',c.priority?`${priorities.find(x=>x.key===c.priority)?.label} priority`:''].filter(Boolean).join(' · ')}</span></li>}
      {c.owner_id&&<li><UserRound size={14}/><span>Looked after by {people[c.owner_id]?.display_name??'a teammate'}</span></li>}
      {c.referred_by&&<li><Users size={14}/><span>Referred by {c.referred_by}</span></li>}
      {c.tags.length>0&&<li><Tag size={14}/><span className="zb-tags">{c.tags.map(t=><i key={t}>{t}</i>)}</span></li>}
      <li><Users size={14}/><span>{sourceName[c.source]??c.source} · added {fmtDay(c.created_at.slice(0,10))}</span></li>
     </ul>
     {c.note&&<><h3>Notes</h3><p className="zbc-note">{c.note}</p></>}
    </section>
    {d.company&&<section className="zbc-card"><header><h2>{d.company.name}</h2></header>
     <ul className="zbc-facts">{d.company.website&&<li><Globe size={14}/><span>{d.company.website}</span></li>}{d.company.email&&<li><Mail size={14}/><span>{d.company.email}</span></li>}{d.company.phone&&<li><Phone size={14}/><span>{d.company.phone}</span></li>}{d.company.address&&<li><MapPin size={14}/><span>{d.company.address}</span></li>}</ul>
     <Link href="/zarn/business/companies" className="zn-link">Open Companies</Link></section>}
    {c.email&&<EmailHistory email={c.email} onWrite={()=>setMail(true)}/>}
    <section className="zbc-card"><header><h2>Invoices</h2><Link className="zn-btn" href={`/zarn/business/invoices/new?c=${c.id}`}><Plus size={14}/>New</Link></header>
     {!d.invoices.length?<p className="zn-note">No invoices yet.</p>:<ul className="zbc-inv">{d.invoices.slice(0,10).map(i=><li key={i.id}><Link href={`/zarn/business/invoices/${i.id}`}><b>{i.number}</b><small>{fmtDay(i.issue_date)} · {i.status}</small></Link><span>{money(Number(i.total),i.currency)}</span></li>)}</ul>}
    </section>
   </aside>
  </div>
  {reach&&<OutreachDialog person={{id:c.id,name:c.name,company:c.company,phone:c.phone,whatsapp:c.whatsapp,email:c.email}} deal={d.deals.find(x=>x.stage!=='won'&&x.stage!=='lost')??null} onClose={()=>setReach(false)} onDone={()=>{setReach(false);void load();}}/>}
  {mail&&<BizEmail contactId={c.id} name={c.name} email={c.email} onClose={()=>setMail(false)} onSent={()=>void load()}/>}
  {remind&&<BizReminder contacts={[{id:c.id,name:c.name,owner_id:c.owner_id}]} onClose={()=>setRemind(false)} onDone={()=>{setRemind(false);void load();}}/>}
  {edit&&<ContactDialog contact={c} companies={d.companies} onClose={()=>setEdit(false)} onDone={()=>{setEdit(false);void load();}}/>}
  {deal&&<DealDialog deal={deal==='new'?null:deal} stage={deal==='new'?'new':deal.stage} contacts={[{id:c.id,name:c.name,company:c.company,company_id:c.company_id,email:c.email}]} services={d.services} contactId={c.id}
   onDelete={deal!=='new'?()=>void removeDeal(deal):undefined} onClose={()=>setDeal(null)} onDone={()=>{setDeal(null);void load();}}/>}
 </div></div>;
}

function AddActivity({contactId,deals,onDone}:{contactId:string;deals:Deal[];onDone:()=>void}){
 const [kind,setKind]=useState<Activity['kind']>('note'),[body,setBody]=useState(''),[at,setAt]=useState(''),[deal,setDeal]=useState(''),[fu,setFu]=useState(''),[busy,setBusy]=useState(false),[err,setErr]=useState(''),[more,setMore]=useState(false);
 async function add(e:React.FormEvent){e.preventDefault();if(!body.trim())return;setBusy(true);setErr('');
  try{await bizApi({action:'activity_add',contact_id:contactId,kind,body,deal_id:deal||null,follow_up_on:fu||null,...(at?{happened_at:`${at}:00+01:00`}:{})});
   setBody('');setFu('');setAt('');setDeal('');setMore(false);onDone();}catch(x){setErr((x as Error).message);}finally{setBusy(false);}}
 return <form className="zbc-add" onSubmit={add}>
  <div className="zm-filter zbc-kinds" role="tablist">{activityKinds.map(k=><button key={k.key} type="button" role="tab" aria-selected={kind===k.key} className={kind===k.key?'is-on':''} onClick={()=>setKind(k.key)}>{kindIcon[k.key]}{k.label}</button>)}</div>
  <textarea className="zn-input" rows={3} maxLength={10000} value={body} onChange={e=>setBody(e.target.value)} placeholder={kind==='note'?'Write a note':kind==='call'?'What was discussed on the call?':kind==='meeting'?'What came out of the meeting?':'What was the email about?'}/>
  {more&&<div className="zn-form-row">
   <label className="zn-label">When<input className="zn-input" type="datetime-local" value={at||localNow()} onChange={e=>setAt(e.target.value)}/></label>
   <label className="zn-label">About a deal<select className="zn-input" value={deal} onChange={e=>setDeal(e.target.value)}><option value="">None</option>{deals.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label></div>}
  <div className="zbc-add-foot">
   <label className="zbc-fu-pick"><BellRing size={14}/>Follow up<input type="date" value={fu} onChange={e=>setFu(e.target.value)}/></label>
   {!more&&<button type="button" className="zn-link zb-linkbtn" onClick={()=>setMore(true)}>Date or deal</button>}
   {err&&<span className="zb-out">{err}</span>}
   <button type="submit" className="zn-btn is-primary" disabled={busy||!body.trim()}><MessageSquare size={14}/>{busy?'Saving…':'Add to timeline'}</button>
  </div>
 </form>;
}

// Emails with this person, straight from the signed-in teammate's Zoho mailbox.
function EmailHistory({email,onWrite}:{email:string;onWrite:()=>void}){
 const [rows,setRows]=useState<{id:string;subject:string;summary:string;from:string;fromAddress:string;at:number}[]|null>(null),[note,setNote]=useState('');
 useEffect(()=>{let live=true;void (async()=>{
  const r=await fetch('/api/zarn/mail',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'search',q:email})});
  const j=await r.json().catch(()=>({}));if(!live)return;
  if(!r.ok){setNote(r.status===409?'Connect Zoho Mail to see emails with them here.':'Couldn’t load emails right now.');setRows([]);return;}
  setRows((j.messages??[]).sort((a:{at:number},b:{at:number})=>b.at-a.at));})();return()=>{live=false;};},[email]);
 return <section className="zbc-card"><header><h2>Emails</h2><button type="button" className="zn-btn" onClick={onWrite}><Mail size={14}/>Write</button></header>
  {rows===null?<p className="zn-note">Loading…</p>:note?<p className="zn-note">{note} {note.startsWith('Connect')&&<Link href="/zarn/mail" className="zn-link">Open Mail</Link>}</p>:!rows.length?<p className="zn-note">No emails with them in your mailbox yet.</p>:
   <ul className="zbc-mails">{rows.slice(0,15).map(m=>{const inbound=m.fromAddress.toLowerCase().includes(email.toLowerCase());return <li key={m.id}>
    <span className={`zbc-dir${inbound?' is-in':''}`}>{inbound?'In':'Out'}</span><div><b>{m.subject||'(no subject)'}</b><small>{m.summary}</small></div><time>{m.at?new Date(m.at).toLocaleDateString('en-GB',{day:'numeric',month:'short'}):''}</time></li>;})}</ul>}
  </section>;
}
