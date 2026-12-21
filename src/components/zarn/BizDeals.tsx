'use client';
import {useCallback,useEffect,useState} from 'react';
import {CalendarDays,KanbanSquare,Plus,Search,Trash2,X,Settings2,MessageCircle,BellRing,Hourglass,UserRound,FileText} from 'lucide-react';
import {money,currencies} from '@/lib/crm';
import {dealStages,stageOf,sumBy,contactName,billings,billingOf,contractTypes,contractStatuses,type Deal,type DealStage,type Billing,type ContractType,type ContractStatus,type Stage} from '@/lib/biz';
import {OutreachDialog,PipelineDialog,crmApi} from './BizOutreach';
import {fmtDay,lagosToday} from '@/lib/zarn-care';
import {Modal} from './Dialogs';
import {useConfirm} from './ConfirmProvider';
import {bizApi,sums} from './BizMoney';

const stamp=()=>Date.now();
export type C={id:string;name:string;company:string;company_id:string|null;email:string;phone?:string;whatsapp?:string};
export type Member={user_id:string;display_name:string};
const DAY=86400000;
// How many days a deal has sat in its stage without anyone touching it.
export const idleDays=(d:Deal)=>Math.floor((Date.now()-Math.max(Date.parse(d.stage_changed_at??d.updated_at),d.last_activity_at?Date.parse(d.last_activity_at):0))/DAY);
// Deals on a board: drag a card to move it. Won makes the contact a customer.
export default function BizDeals(){
 const confirm=useConfirm();
 const [deals,setDeals]=useState<Deal[]|null>(null),[contacts,setContacts]=useState<C[]>([]),[services,setServices]=useState<{id:string;name:string}[]>([]),[err,setErr]=useState(''),[q,setQ]=useState('');
 const [stages,setStages]=useState<Stage[]>(dealStages),[team,setTeam]=useState<Member[]>([]),[who,setWho]=useState(''),[pipe,setPipe]=useState(false),[reach,setReach]=useState<Deal|null>(null),[note,setNote]=useState('');
 const [edit,setEdit]=useState<Deal|{stage:DealStage}|null>(null),[drag,setDrag]=useState<string|null>(null),[over,setOver]=useState<string|null>(null);
 const load=useCallback(async()=>{try{const d=await bizApi<{deals:Deal[];contacts:C[];services:{id:string;name:string}[];stages?:Stage[];team?:Member[]}>({action:'deals'});setDeals(d.deals);if(d.stages?.length)setStages(d.stages);setTeam(d.team??[]);setContacts(d.contacts);setServices(d.services??[]);setErr('');}catch(e){setErr((e as Error).message);setDeals([]);}},[]);
 useEffect(()=>{void (async()=>{await load();})();},[load]);
 const byId=new Map(contacts.map(c=>[c.id,c]));
 const t=q.trim().toLowerCase();
 const shown=(deals??[]).filter(d=>{if(who&&d.owner_id!==who)return false;if(!t)return true;const c=d.contact_id?byId.get(d.contact_id):null;return `${d.title} ${c?.name??''} ${c?.company??''}`.toLowerCase().includes(t);});
 const col=(s:DealStage)=>shown.filter(d=>d.stage===s).sort((a,b)=>a.position-b.position);
 const kind=(k:string)=>stageOf(k,stages).kind,today=lagosToday();
 const open=(deals??[]).filter(d=>kind(d.stage)==='open');
 const names=new Map(team.map(m=>[m.user_id,m.display_name]));
 async function invoiceNow(d:Deal){try{await crmApi({action:'deal_invoice_now',id:d.id});setNote(`Draft invoice made for ${d.title}. Find it in Invoices.`);}catch(e){setErr((e as Error).message);}}
 async function move(id:string,stage:DealStage,before:string|null){
  const list=col(stage).filter(d=>d.id!==id),i=before?list.findIndex(d=>d.id===before):list.length;
  const prev=list[i-1]?.position,next=list[i]?.position;
  const position=prev==null&&next==null?stamp():prev==null?next!-1000:next==null?prev+1000:(prev+next)/2;
  const was=deals?.find(d=>d.id===id);if(!was||(was.stage===stage&&was.position===position))return;
  setDeals(l=>l?.map(d=>d.id===id?{...d,stage,position}:d)??null);
  try{await bizApi({action:'deal_move',id,stage,position});}catch(e){setErr((e as Error).message);void load();}
 }
 async function remove(d:Deal){if(!await confirm({title:`Delete ${d.title}?`,message:'This can’t be undone.',confirm:'Delete',danger:true}))return;await bizApi({action:'deal_delete',id:d.id}).catch(()=>{});void load();}
 return <div className="zn-page"><div className="zn-scroll zb-board-scroll" data-lenis-prevent>
  <header className="zn-page-head zb-head"><div><h1><KanbanSquare size={20}/>Deals</h1><p>Drag a deal across as it moves. Won makes the contact a customer.</p></div>
   <div className="zb-acts"><label className="zb-search"><Search size={14}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search deals"/></label>
    {team.length>1&&<select className="zn-input zb-who" value={who} onChange={e=>setWho(e.target.value)} aria-label="Whose deals"><option value="">Everyone’s deals</option>{team.map(m=><option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}</select>}
    <button type="button" className="zn-btn" onClick={()=>setPipe(true)}><Settings2 size={15}/>Stages</button>
    <button type="button" className="zn-btn is-primary" onClick={()=>setEdit({stage:stages.find(x=>x.kind==='open')?.key??'new'})}><Plus size={15}/>New deal</button></div></header>
  {err&&<p className="zb-err" role="alert">{err}</p>}{note&&<p className="zb-ok" role="status">{note}</p>}
  <div className="zn-crm-stats">
   <div><small>Open deals</small><b>{sums(sumBy(open.filter(d=>d.value).map(d=>({amount:Number(d.value),currency:d.currency}))))}</b><span>{open.length} in play</span></div>
   <div><small>Won this month</small><b className="zb-in">{sums(sumBy((deals??[]).filter(d=>kind(d.stage)==='won'&&d.won_at&&d.won_at.slice(0,7)===lagosToday().slice(0,7)&&d.value).map(d=>({amount:Number(d.value),currency:d.currency}))))}</b><span>{(deals??[]).filter(d=>kind(d.stage)==='won').length} won in total</span></div>
   <div><small>Follow-ups due</small><b className={open.some(d=>d.follow_up_on&&d.follow_up_on<=today)?'zb-out':''}>{open.filter(d=>d.follow_up_on&&d.follow_up_on<=today).length}</b><span>today or overdue</span></div>
   <div><small>Stuck deals</small><b>{open.filter(d=>{const l=stageOf(d.stage,stages).stale_days;return l!=null&&idleDays(d)>=l;}).length}</b><span>past their stage limit</span></div>
  </div>
  {deals===null?<p className="zn-note zb-pad">Loading…</p>:
  <div className="zb-board">{stages.map(s=>{const list=col(s.key),total=sumBy(list.filter(d=>d.value).map(d=>({amount:Number(d.value),currency:d.currency})));
   return <section key={s.key} className={`zb-col${over===s.key?' is-over':''}`} onDragOver={e=>{e.preventDefault();setOver(s.key);}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setOver(null);}}
    onDrop={e=>{e.preventDefault();setOver(null);const id=e.dataTransfer.getData('text/plain')||drag;if(id)void move(id,s.key,null);setDrag(null);}}>
    <header><span className="zb-col-dot" style={{background:s.color}}/><b>{s.label}</b><small>{list.length}</small></header>
    {Object.keys(total).length>0&&<p className="zb-col-sum">{sums(total)}</p>}
    <div className="zb-cards">{list.map(d=>{const c=d.contact_id?byId.get(d.contact_id):null;const isOpen=s.kind==='open',late=d.close_on&&d.close_on<today&&isOpen,idle=idleDays(d),stuck=isOpen&&s.stale_days!=null&&idle>=s.stale_days,due=isOpen&&d.follow_up_on&&d.follow_up_on<=today;
     return <article key={d.id} className={`zb-deal${drag===d.id?' is-drag':''}`} draggable onDragStart={e=>{e.dataTransfer.setData('text/plain',d.id);e.dataTransfer.effectAllowed='move';setDrag(d.id);}} onDragEnd={()=>{setDrag(null);setOver(null);}}
      onDragOver={e=>{e.preventDefault();e.stopPropagation();setOver(s.key);}} onDrop={e=>{e.preventDefault();e.stopPropagation();setOver(null);const id=e.dataTransfer.getData('text/plain')||drag;if(id&&id!==d.id)void move(id,s.key,d.id);setDrag(null);}}
      onClick={()=>setEdit(d)} tabIndex={0} onKeyDown={e=>{if(e.key==='Enter')setEdit(d);}}>
      <b>{d.title}</b>
      {c&&<small>{contactName(c)}</small>}
      {(due||stuck||(isOpen&&d.follow_up_on))&&<div className="zb-deal-flags">{d.follow_up_on&&isOpen&&<span className={due?'is-due':''}><BellRing size={11}/>{due?(d.follow_up_on<today?'Follow-up overdue':'Follow up today'):`Follow up ${fmtDay(d.follow_up_on)}`}</span>}{stuck&&<span className="is-stuck"><Hourglass size={11}/>{idle} days here</span>}</div>}
      {d.services?.length>0&&<span className="zb-deal-svc">{d.services.slice(0,3).join(' · ')}</span>}
      <div className="zb-deal-foot">{d.value!=null&&<span className="zb-deal-val">{money(Number(d.value),d.currency)}{billingOf(d.billing).per&&<small> {billingOf(d.billing).per}</small>}</span>}{d.close_on&&<span className={late?'zb-out':''}><CalendarDays size={12}/>{fmtDay(d.close_on)}</span>}{d.owner_id&&names.get(d.owner_id)&&<span className="zb-deal-owner" title={`Owner: ${names.get(d.owner_id)}`}><UserRound size={11}/>{names.get(d.owner_id)!.split(' ')[0]}</span>}</div>
      <div className="zb-deal-acts" onClick={e=>e.stopPropagation()}>{c&&isOpen&&<button type="button" onClick={()=>setReach(d)}><MessageCircle size={13}/>Reach out</button>}{s.kind==='won'&&c&&d.value!=null&&<button type="button" onClick={()=>void invoiceNow(d)}><FileText size={13}/>Invoice</button>}</div>
      <select className="zb-deal-move" value={d.stage} onClick={e=>e.stopPropagation()} onChange={e=>void move(d.id,e.target.value as DealStage,null)} aria-label={`Move ${d.title}`}>{stages.map(x=><option key={x.key} value={x.key}>{x.label}</option>)}</select>
     </article>;})}
     <button type="button" className="zb-col-add" onClick={()=>setEdit({stage:s.key})}><Plus size={14}/>Add deal</button>
    </div>
   </section>;})}</div>}
  {pipe&&<PipelineDialog stages={stages} onClose={()=>setPipe(false)} onDone={l=>{setStages(l);setPipe(false);void load();}}/>}
  {reach&&reach.contact_id&&byId.get(reach.contact_id)&&<OutreachDialog person={byId.get(reach.contact_id)!} deal={reach} stages={stages} onClose={()=>setReach(null)} onDone={()=>{setReach(null);void load();}}/>}
  {edit&&<DealDialog stages={stages} team={team} deal={'id' in edit?edit:null} stage={edit.stage} contacts={contacts} services={services} onDelete={'id' in edit?()=>{const d=edit;setEdit(null);void remove(d);}:undefined} onClose={()=>setEdit(null)} onDone={()=>{setEdit(null);void load();}}/>}
 </div></div>;
}

// One deal: the piece of work, what we do, and the contract terms. Used on the board and on a contact's page.
export function DealDialog({deal,stage,contacts,services,contactId,onDelete,onClose,onDone,stages=dealStages,team=[]}:{stages?:Stage[];team?:Member[];deal:Deal|null;stage:DealStage;contacts:C[];services:{id:string;name:string}[];contactId?:string;onDelete?:()=>void;onClose:()=>void;onDone:()=>void}){
 const [v,setV]=useState({title:deal?.title??'',contact_id:deal?.contact_id??contactId??'',stage:deal?.stage??stage,value:deal?.value!=null?String(deal.value):'',currency:deal?.currency??'NGN',close_on:deal?.close_on??'',note:deal?.note??'',
  services:deal?.services??[],scope:deal?.scope??'',contract_type:(deal?.contract_type??'') as ContractType,billing:(deal?.billing??'one_time') as Billing,start_on:deal?.start_on??'',end_on:deal?.end_on??'',ongoing:deal?.ongoing??false,renew_on:deal?.renew_on??'',contract_status:(deal?.contract_status??'') as ContractStatus,
  owner_id:deal?.owner_id??'',follow_up_on:deal?.follow_up_on??'',auto_invoice:deal?.auto_invoice??false,next_invoice_on:deal?.next_invoice_on??''});
 const [nc,setNc]=useState<{name:string;email:string;company:string}|null>(null),[busy,setBusy]=useState(false),[err,setErr]=useState(''),[svc,setSvc]=useState('');
 const f=(k:keyof typeof v)=>(e:React.ChangeEvent<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>)=>setV(x=>({...x,[k]:e.target.value}));
 const known=[...new Set([...services.map(x=>x.name),...v.services])];
 const toggle=(n:string)=>setV(x=>({...x,services:x.services.includes(n)?x.services.filter(s=>s!==n):[...x.services,n]}));
 const addSvc=()=>{const n=svc.trim();if(!n)return;if(!v.services.some(s=>s.toLowerCase()===n.toLowerCase()))setV(x=>({...x,services:[...x.services,n]}));setSvc('');};
 const per=billingOf(v.billing).per;
 async function save(e:React.FormEvent){e.preventDefault();setErr('');
  if(nc&&!nc.name.trim())return setErr('Enter the contact’s name.');
  if(v.start_on&&v.end_on&&!v.ongoing&&v.end_on<v.start_on)return setErr('The end date is before the start date.');
  setBusy(true);
  try{
   const cid=nc?(await bizApi<{id:string}>({action:'contact_save',...nc})).id:v.contact_id||null;
   const value=v.value.trim()?Number(v.value.replace(/,/g,'')):null;
   const title=v.title.trim()||(nc?(nc.company||nc.name):contacts.find(c=>c.id===cid)?.company||contacts.find(c=>c.id===cid)?.name||'');
   if(!title){setErr('Name the deal.');setBusy(false);return;}
   await bizApi({action:'deal_save',...(deal?{id:deal.id}:{}),title,contact_id:cid,stage:v.stage,value:value!=null&&value>=0?value:null,currency:v.currency,close_on:v.close_on||null,note:v.note,
    services:v.services,scope:v.scope,contract_type:v.contract_type,billing:v.billing,start_on:v.start_on||null,end_on:v.ongoing?null:v.end_on||null,ongoing:v.ongoing,renew_on:v.renew_on||null,contract_status:v.contract_status,
    ...(v.owner_id?{owner_id:v.owner_id}:{}),follow_up_on:v.follow_up_on||null,auto_invoice:v.auto_invoice&&v.billing!=='one_time',next_invoice_on:v.auto_invoice&&v.billing!=='one_time'?v.next_invoice_on||v.start_on||null:null});
   onDone();
  }catch(x){setErr((x as Error).message);setBusy(false);}}
 return <Modal title={deal?deal.title:'New deal'} onClose={onClose} wide><form className="zn-modal-body zb-dealform" onSubmit={save}>
  <h4>The deal</h4>
  <div className="zn-form-row"><label className="zn-label">Deal<input className="zn-input" value={v.title} maxLength={200} onChange={f('title')} placeholder="e.g. Bola Foods website" autoFocus={!deal}/></label>
   <label className="zn-label">Stage<select className="zn-input" value={v.stage} onChange={f('stage')}>{stages.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select></label></div>
  {contactId?null:nc?<div className="zn-label">New contact <small>saved to Contacts{nc.company?', company saved to Companies':''}</small>
   <div className="zn-form-row"><input className="zn-input" placeholder="Name" value={nc.name} onChange={e=>setNc({...nc,name:e.target.value})}/><input className="zn-input" placeholder="Company" value={nc.company} onChange={e=>setNc({...nc,company:e.target.value})}/></div>
   <input className="zn-input" type="email" placeholder="Email (optional)" value={nc.email} onChange={e=>setNc({...nc,email:e.target.value})}/>
   <button type="button" className="zn-link zb-linkbtn" onClick={()=>setNc(null)}>Pick an existing contact instead</button></div>:
   <label className="zn-label">Contact<select className="zn-input" value={v.contact_id} onChange={f('contact_id')}><option value="">No contact yet</option>{contacts.map(c=><option key={c.id} value={c.id}>{contactName(c)}</option>)}</select>
    <button type="button" className="zn-link zb-linkbtn" onClick={()=>setNc({name:'',email:'',company:''})}>+ New contact</button></label>}
  <h4>What we do for them</h4>
  <div className="zb-svcs">{known.map(n=><button key={n} type="button" className={v.services.includes(n)?'is-on':''} aria-pressed={v.services.includes(n)} onClick={()=>toggle(n)}>{n}{v.services.includes(n)&&<X size={12}/>}</button>)}
   <span className="zb-svc-add"><input value={svc} onChange={e=>setSvc(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addSvc();}}} placeholder="+ Add a service" maxLength={80}/>{svc.trim()&&<button type="button" onClick={addSvc}>Add</button>}</span></div>
  <label className="zn-label">Scope <small>what exactly is included</small><textarea className="zn-input zb-area" value={v.scope} maxLength={5000} onChange={f('scope')} placeholder="e.g. 5-page website, 2 rounds of changes, hosting for a year"/></label>
  <h4>Contract</h4>
  <div className="zn-form-row"><label className="zn-label">Contract type<select className="zn-input" value={v.contract_type} onChange={f('contract_type')}>{contractTypes.map(c=><option key={c.key} value={c.key}>{c.label}</option>)}</select></label>
   <label className="zn-label">Billing<select className="zn-input" value={v.billing} onChange={f('billing')}>{billings.map(b=><option key={b.key} value={b.key}>{b.label}</option>)}</select></label></div>
  <div className="zn-form-row"><label className="zn-label">{per?`Amount ${per.replace('/ ','per ')}`:'Amount'}<input className="zn-input" inputMode="decimal" value={v.value} onChange={f('value')} placeholder="0"/></label>
   <label className="zn-label">Currency<select className="zn-input" value={v.currency} onChange={f('currency')}>{currencies.map(c=><option key={c}>{c}</option>)}</select></label></div>
  <div className="zn-form-row"><label className="zn-label">Starts<input className="zn-input" type="date" value={v.start_on} onChange={f('start_on')}/></label>
   <label className="zn-label">Ends <label className="zb-inline-check"><input type="checkbox" checked={v.ongoing} onChange={e=>setV(x=>({...x,ongoing:e.target.checked}))}/>Ongoing</label>
    <input className="zn-input" type="date" value={v.ongoing?'':v.end_on} disabled={v.ongoing} min={v.start_on||undefined} onChange={f('end_on')}/></label></div>
  <div className="zn-form-row"><label className="zn-label">Renewal date<input className="zn-input" type="date" value={v.renew_on} onChange={f('renew_on')}/></label>
   <label className="zn-label">Contract status<select className="zn-input" value={v.contract_status} onChange={f('contract_status')}>{contractStatuses.map(c=><option key={c.key} value={c.key}>{c.label}</option>)}</select></label></div>
  {v.billing!=='one_time'&&<div className="zn-form-row"><label className="zn-label zb-check-label"><span className="zb-inline-check"><input type="checkbox" checked={v.auto_invoice} onChange={e=>setV(x=>({...x,auto_invoice:e.target.checked}))}/>Draft the invoice for me each {billingOf(v.billing).per.replace('/ ','')||'period'}</span><small>once the deal is won</small></label>
   <label className="zn-label">First invoice on<input className="zn-input" type="date" value={v.next_invoice_on} disabled={!v.auto_invoice} onChange={f('next_invoice_on')} placeholder={v.start_on}/></label></div>}
  <h4>Follow-through</h4>
  <div className="zn-form-row"><label className="zn-label">Expected close<input className="zn-input" type="date" value={v.close_on} onChange={f('close_on')}/></label>
   <label className="zn-label">Next follow-up <small>we remind you</small><input className="zn-input" type="date" value={v.follow_up_on} onChange={f('follow_up_on')}/></label></div>
  {team.length>0&&<label className="zn-label">Owner <small>who chases this deal</small><select className="zn-input" value={v.owner_id} onChange={f('owner_id')}><option value="">{deal?'No owner':'Me'}</option>{team.map(m=><option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}</select></label>}
  <label className="zn-label">Notes<textarea className="zn-input zb-area" value={v.note} maxLength={5000} onChange={f('note')} placeholder="Next step, who decides, anything to remember"/></label>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  <div className="zn-modal-foot">{onDelete&&<button type="button" className="zn-btn zb-danger-text zb-left" onClick={onDelete}><Trash2 size={15}/>Delete</button>}<button type="button" className="zn-btn" onClick={onClose}>Cancel</button><button type="submit" className="zn-btn is-primary" disabled={busy}>{busy?'Saving…':'Save'}</button></div>
 </form></Modal>;
}
