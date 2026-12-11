'use client';
import {useCallback,useEffect,useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {ArrowLeft,CalendarClock,Check,Paperclip,Pencil,Plus,Repeat,Trash2} from 'lucide-react';
import {money,currencies} from '@/lib/crm';
import {billRepeats,repeatName,sumBy,type Bill,type BillRepeat} from '@/lib/biz';
import {lagosToday,fmtDay} from '@/lib/zarn-care';
import {Modal} from './Dialogs';
import {useConfirm} from './ConfirmProvider';
import {bizApi,finApi,sums,type MoneyRow} from './BizMoney';
import {FinTabs} from './FinBooks';
import {catNames,type Book,type Category} from '@/lib/fin';

const days=(d:string,today:string)=>Math.round((Date.parse(d)-Date.parse(today))/864e5);
// Bills we pay: what's overdue, what's due soon, what repeats. Paying one logs it in Money with its receipt.
export default function BizBills(){
 const confirm=useConfirm(),today=lagosToday();
 const [bills,setBills]=useState<Bill[]|null>(null),[err,setErr]=useState(''),[edit,setEdit]=useState<Bill|'new'|null>(null),[pay,setPay]=useState<Bill|null>(null),[flash,setFlash]=useState('');
 const [cats,setCats]=useState<Category[]>([]);
 const load=useCallback(async()=>{try{const d=await bizApi<{bills:Bill[]}>({action:'bills'});setBills(d.bills);setErr('');}catch(e){setErr((e as Error).message);setBills([]);}},[]);
 useEffect(()=>{void (async()=>{await load();})();},[load]);
 useEffect(()=>{void finApi<{categories:Category[]}>({action:'categories'}).then(d=>setCats(d.categories)).catch(()=>{});},[]);
 const open=(bills??[]).filter(b=>b.due_on),done=(bills??[]).filter(b=>!b.due_on);
 const overdue=open.filter(b=>days(b.due_on!,today)<0),soon=open.filter(b=>{const n=days(b.due_on!,today);return n>=0&&n<=7;}),later=open.filter(b=>days(b.due_on!,today)>7);
 const monthEnd=today.slice(0,8)+'31';
 const dueMonth=open.filter(b=>b.due_on!<=monthEnd);
 const monthly=sumBy((bills??[]).filter(b=>b.repeat!=='none').map(b=>({amount:b.repeat==='weekly'?b.amount*52/12:b.repeat==='yearly'?b.amount/12:b.amount,currency:b.currency})));
 async function remove(b:Bill){if(!await confirm({title:`Delete ${b.title}?`,message:'Payments already logged in Money stay there.',confirm:'Delete',danger:true}))return;await bizApi({action:'bill_delete',id:b.id}).catch(()=>{});void load();}
 const row=(b:Bill)=>{const n=b.due_on?days(b.due_on,today):null;
  return <li key={b.id}>
   <span className={`zb-due-ic${n!==null&&n<0?' is-late':n!==null&&n<=7?' is-soon':''}`}><CalendarClock size={16}/></span>
   <span className="zb-main"><Link href={`/zarn/business/bills/${b.id}`} className="zb-plain"><b>{b.title}</b></Link><small>{[b.vendor,b.category,b.repeat!=='none'?repeatName[b.repeat]:''].filter(Boolean).join(' · ')}</small></span>
   <span className="zb-when">{b.due_on?<><b className={n!<0?'zb-out':''}>{n===0?'Due today':n===1?'Due tomorrow':n!<0?`${-n!} day${n===-1?'':'s'} late`:`Due ${fmtDay(b.due_on)}`}</b>{b.last_paid_on&&<small>Last paid {fmtDay(b.last_paid_on)}</small>}</>:<small>Paid {b.last_paid_on?fmtDay(b.last_paid_on):''}</small>}</span>
   <span className="zb-amt">{money(b.amount,b.currency)}</span>
   <span className="zb-row-acts">
    {b.due_on&&<button type="button" className="zn-btn zb-pay" onClick={()=>setPay(b)}><Check size={14}/>Pay</button>}
    <button type="button" className="zb-ic" aria-label="Edit" data-tip="Edit" onClick={()=>setEdit(b)}><Pencil size={15}/></button>
    <button type="button" className="zb-ic" aria-label="Delete" data-tip="Delete" onClick={()=>void remove(b)}><Trash2 size={15}/></button>
   </span></li>;};
 const group=(t:string,l:Bill[])=>l.length>0&&<section className="zb-group"><h3>{t}<small>{l.length}</small></h3><ul className="zb-rows">{l.map(row)}</ul></section>;
 return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent>
  <header className="zn-page-head zb-head"><div><h1><CalendarClock size={20}/>Bills</h1><p>What we owe and when. Admins get a reminder two days before a bill is due.</p></div>
   <div className="zb-acts"><button type="button" className="zn-btn is-primary" onClick={()=>setEdit('new')}><Plus size={15}/>Add bill</button></div></header>
  <div className="zb-pad-x"><FinTabs on="bills"/></div>
  {err&&<p className="zb-err" role="alert">{err}</p>}{flash&&<p className="zb-flash" role="status">{flash}</p>}
  <div className="zn-crm-stats">
   <div><small>Overdue</small><b className={overdue.length?'zb-out':''}>{overdue.length}</b><span>{overdue.length?sums(sumBy(overdue)):'All caught up'}</span></div>
   <div><small>Due this month</small><b>{sums(sumBy(dueMonth))}</b><span>{dueMonth.length} bills</span></div>
   <div><small>Repeating, per month</small><b>{sums(monthly)}</b><span>{(bills??[]).filter(b=>b.repeat!=='none').length} subscriptions and fixed costs</span></div>
  </div>
  <div className="zb-bills">
   {bills===null?<p className="zn-note">Loading…</p>:!bills.length?<div className="zn-card zb-empty"><Repeat size={22}/><b>No bills yet</b><p className="zn-note">Add rent, salaries, software and anything else you pay. Repeating bills roll to the next date when you pay them.</p><button type="button" className="zn-btn is-primary" onClick={()=>setEdit('new')}><Plus size={15}/>Add bill</button></div>:<>
    {group('Overdue',overdue)}{group('Due in the next 7 days',soon)}{group('Coming up',later)}{group('Paid one-off bills',done)}</>}
  </div>
  {edit&&<BillDialog categories={cats} bill={edit==='new'?null:edit} onClose={()=>setEdit(null)} onDone={()=>{setEdit(null);void load();}}/>}
  {pay&&<PayDialog bill={pay} onClose={()=>setPay(null)} onDone={next=>{setPay(null);setFlash(next?`Paid and logged in Money. Next due ${fmtDay(next)}.`:'Paid and logged in Money.');void load();}}/>}
 </div></div>;
}

export function BillDialog({bill,onClose,onDone,categories}:{bill:Bill|null;onClose:()=>void;onDone:()=>void;categories?:Category[]}){
 const [v,setV]=useState({title:bill?.title??'',vendor:bill?.vendor??'',amount:bill?String(bill.amount):'',currency:bill?.currency??'NGN',category:bill?.category??'',due_on:bill?.due_on??lagosToday(),repeat:(bill?.repeat??'monthly') as BillRepeat,note:bill?.note??''});
 const [busy,setBusy]=useState(false),[err,setErr]=useState('');
 const f=(k:keyof typeof v)=>(e:React.ChangeEvent<HTMLInputElement|HTMLSelectElement>)=>setV(x=>({...x,[k]:e.target.value}));
 async function save(e:React.FormEvent){e.preventDefault();setErr('');setBusy(true);
  try{await bizApi({action:'bill_save',...(bill?{id:bill.id}:{}),...v,amount:Number(v.amount.replace(/,/g,'')),due_on:v.due_on||null});onDone();}catch(x){setErr((x as Error).message);setBusy(false);}}
 return <Modal title={bill?'Edit bill':'Add a bill'} onClose={onClose}><form className="zn-modal-body" onSubmit={save}>
  <label className="zn-label">Bill<input className="zn-input" value={v.title} maxLength={160} onChange={f('title')} placeholder="e.g. Office rent" autoFocus/></label>
  <div className="zn-form-row"><label className="zn-label">Amount<input className="zn-input" inputMode="decimal" value={v.amount} onChange={f('amount')} placeholder="0"/></label>
   <label className="zn-label">Currency<select className="zn-input" value={v.currency} onChange={f('currency')}>{currencies.map(c=><option key={c}>{c}</option>)}</select></label></div>
  <div className="zn-form-row"><label className="zn-label">Next due<input className="zn-input" type="date" value={v.due_on} onChange={f('due_on')}/></label>
   <label className="zn-label">Repeats<select className="zn-input" value={v.repeat} onChange={f('repeat')}>{billRepeats.map(r=><option key={r} value={r}>{repeatName[r]}</option>)}</select></label></div>
  <div className="zn-form-row"><label className="zn-label">Paid to<input className="zn-input" value={v.vendor} maxLength={160} onChange={f('vendor')} placeholder="Vendor or person"/></label>
   <label className="zn-label">Category<select className="zn-input" value={v.category} onChange={f('category')}><option value="">Choose</option>{[...new Set([...catNames(categories,'out').filter(c=>c!=='Transfer'),...(v.category?[v.category]:[])])].map(c=><option key={c}>{c}</option>)}</select></label></div>
  <label className="zn-label">Note <small>optional, e.g. account details</small><input className="zn-input" value={v.note} maxLength={2000} onChange={f('note')}/></label>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  <div className="zn-modal-foot"><button type="button" className="zn-btn" onClick={onClose}>Cancel</button><button type="submit" className="zn-btn is-primary" disabled={busy}>{busy?'Saving…':'Save'}</button></div>
 </form></Modal>;
}

export function PayDialog({bill,onClose,onDone}:{bill:Bill;onClose:()=>void;onDone:(next:string|null)=>void}){
 const [amount,setAmount]=useState(String(bill.amount)),[paid,setPaid]=useState(lagosToday()),[note,setNote]=useState(''),[file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[err,setErr]=useState('');
 const [books,setBooks]=useState<Book[]>([]),[book,setBook]=useState(''),[tax,setTax]=useState('');
 useEffect(()=>{void finApi<{books:Book[]}>({action:'books'}).then(d=>{const l=d.books.filter(b=>!b.archived_at&&b.currency===bill.currency);setBooks(l);setBook(l[0]?.id??'');}).catch(()=>{});},[bill.currency]);
 async function save(e:React.FormEvent){e.preventDefault();setErr('');setBusy(true);
  const f=new FormData();Object.entries({kind:'pay_bill',bill_id:bill.id,amount:amount.replace(/,/g,''),paid_on:paid,note,book_id:book,tax_amount:tax.replace(/,/g,'')}).forEach(([k,v])=>f.append(k,v));if(file)f.append('file',file);
  const r=await fetch('/api/zarn/biz/file',{method:'POST',body:f}).catch(()=>null);const j=await r?.json().catch(()=>({}));
  if(!r?.ok){setErr(j?.error||'Could not save.');setBusy(false);return;}onDone(j.next??null);}
 return <Modal title={`Pay ${bill.title}`} onClose={onClose}><form className="zn-modal-body" onSubmit={save}>
  <p className="zn-note">Record the payment once the money has gone out. It’s logged in Money{bill.repeat!=='none'?' and the bill moves to its next date':''}.</p>
  <div className="zn-form-row"><label className="zn-label">Amount ({bill.currency})<input className="zn-input" inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
   <label className="zn-label">Paid on<input className="zn-input" type="date" value={paid} onChange={e=>setPaid(e.target.value)}/></label></div>
  {books.length>0&&<div className="zn-form-row"><label className="zn-label">Paid from<select className="zn-input" value={book} onChange={e=>setBook(e.target.value)}>{books.map(b=><option key={b.id} value={b.id}>{b.name} · {money(b.balance,b.currency)}</option>)}</select></label>
   <label className="zn-label">VAT included <small>optional</small><input className="zn-input" inputMode="decimal" value={tax} onChange={e=>setTax(e.target.value)} placeholder="0"/></label></div>}
  <label className="zn-label">Note <small>optional</small><input className="zn-input" value={note} maxLength={2000} onChange={e=>setNote(e.target.value)} placeholder="e.g. transfer reference"/></label>
  <label className="zb-drop"><input type="file" accept="image/*,application/pdf" onChange={e=>setFile(e.target.files?.[0]??null)}/><Paperclip size={16}/>{file?file.name:'Attach the receipt (optional)'}</label>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  <div className="zn-modal-foot"><button type="button" className="zn-btn" onClick={onClose}>Cancel</button><button type="submit" className="zn-btn is-primary" disabled={busy}>{busy?'Saving…':'Mark as paid'}</button></div>
 </form></Modal>;
}

// One bill: what it is, when it's next due, and every time it has been paid (each payment is an entry in Money).
export function BillDetail({id}:{id:string}){
 const confirm=useConfirm(),router=useRouter(),today=lagosToday();
 const [bill,setBill]=useState<Bill|null>(null),[pays,setPays]=useState<MoneyRow[]|null>(null),[books,setBooks]=useState<Book[]>([]),[cats,setCats]=useState<Category[]>([]),[err,setErr]=useState(''),[flash,setFlash]=useState('');
 const [edit,setEdit]=useState(false),[pay,setPay]=useState(false);
 const load=useCallback(async()=>{try{const d=await bizApi<{bill:Bill;payments:MoneyRow[];books:Book[];categories:Category[]}>({action:'bill_detail',id});setBill(d.bill);setPays(d.payments);setBooks(d.books);setCats(d.categories);setErr('');}catch(e){setErr((e as Error).message);setPays([]);}},[id]);
 useEffect(()=>{void (async()=>{await load();})();},[load]);
 if(pays!==null&&!bill)return <div className="zn-page"><div className="zn-empty-state"><h2>Bill not found</h2><p>{err||'It may have been deleted.'}</p><Link className="zn-btn" href="/zarn/business/bills">Back to Bills</Link></div></div>;
 const n=bill?.due_on?days(bill.due_on,today):null,year=today.slice(0,4);
 const thisYear=(pays??[]).filter(p=>p.paid_on.startsWith(year)),total=(pays??[]).reduce((a,p)=>a+Number(p.amount),0);
 const avg=pays?.length?total/pays.length:0,bookName=(b?:string|null)=>books.find(x=>x.id===b)?.name??'';
 // Month by month for the last year, so a missed month stands out.
 const months=Array.from({length:12},(_,i)=>{const d=new Date(`${today.slice(0,7)}-01T12:00:00Z`);d.setUTCMonth(d.getUTCMonth()-11+i);return d.toISOString().slice(0,7);});
 const paidIn=(m:string)=>(pays??[]).filter(p=>p.paid_on.startsWith(m)).reduce((a,p)=>a+Number(p.amount),0);
 async function remove(){if(!bill||!await confirm({title:`Delete ${bill.title}?`,message:'Payments already logged in Money stay there.',confirm:'Delete',danger:true}))return;await bizApi({action:'bill_delete',id:bill.id}).catch(()=>{});router.push('/zarn/business/bills');}
 async function removePay(p:MoneyRow){if(!await confirm({title:'Delete this payment?',message:'It is removed from Money and from its book. The bill’s due date stays as it is.',confirm:'Delete',danger:true}))return;
  try{await bizApi({action:'entry_delete',id:p.id});void load();}catch(e){setErr((e as Error).message);}}
 return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent>
  <header className="zn-page-head zb-head"><div><h1><Link href="/zarn/business/bills" className="zb-back" aria-label="Back to bills"><ArrowLeft size={18}/></Link>{bill?.title??'Bill'}</h1>
   <p>{bill?[bill.vendor,bill.category,repeatName[bill.repeat]].filter(Boolean).join(' · '):'Loading…'}</p></div>
   {bill&&<div className="zb-acts"><button type="button" className="zn-btn" onClick={()=>setEdit(true)}><Pencil size={15}/>Edit</button><button type="button" className="zn-btn is-danger" onClick={()=>void remove()}><Trash2 size={15}/>Delete</button>
    {bill.due_on&&<button type="button" className="zn-btn is-primary" onClick={()=>setPay(true)}><Check size={15}/>Pay</button>}</div>}</header>
  {err&&<p className="zb-err" role="alert">{err}</p>}{flash&&<p className="zb-flash" role="status">{flash}</p>}
  {bill&&<div className="zn-crm-stats">
   <div><small>Amount</small><b>{money(bill.amount,bill.currency)}</b><span>{repeatName[bill.repeat]}</span></div>
   <div><small>Next due</small><b className={n!==null&&n<0?'zb-out':''}>{bill.due_on?fmtDay(bill.due_on):'Nothing due'}</b><span>{n===null?(bill.last_paid_on?`Paid ${fmtDay(bill.last_paid_on)}`:''):n===0?'today':n<0?`${-n} day${n===-1?'':'s'} late`:`in ${n} day${n===1?'':'s'}`}</span></div>
   <div><small>Paid in {year}</small><b>{money(thisYear.reduce((a,p)=>a+Number(p.amount),0),bill.currency)}</b><span>{thisYear.length} payment{thisYear.length===1?'':'s'}</span></div>
   <div><small>Paid all time</small><b>{money(total,bill.currency)}</b><span>{pays?.length?`average ${money(avg,bill.currency)}`:'no payments yet'}</span></div>
  </div>}
  {bill&&bill.repeat!=='none'&&<section className="zn-card zb-pad"><h3>The last 12 months</h3>
   <div className="zf-months">{months.map(m=>{const v=paidIn(m);return <div key={m} className={v>0?'is-paid':m<today.slice(0,7)?'is-missed':''} title={v>0?money(v,bill.currency):'Nothing paid'}><i/><small>{new Date(`${m}-01T12:00:00Z`).toLocaleDateString('en-GB',{month:'short',timeZone:'UTC'})}</small></div>;})}</div>
  </section>}
  <section className="zn-card zb-list-card zb-pad"><h3>Payments</h3>
   {pays===null?<p className="zn-note">Loading…</p>:!pays.length?<p className="zn-note">No payments yet. Use Pay when the money goes out; it’s logged in Money with its receipt.</p>:
    <ul className="zb-rows">{pays.map(p=><li key={p.id}>
     <span className="zb-dir is-out"><Check size={15}/></span>
     <span className="zb-main"><b>{fmtDay(p.paid_on)}</b><small>{[bookName(p.book_id),p.note,p.tax_amount?`VAT ${money(Number(p.tax_amount),p.currency)}`:''].filter(Boolean).join(' · ')||'Paid'}</small></span>
     <span className="zb-amt is-out">−{money(Number(p.amount),p.currency)}</span>
     <span className="zb-row-acts">{p.file_name&&<a href={`/api/zarn/biz/file?id=${p.id}`} target="_blank" rel="noreferrer" className="zb-ic" aria-label={`Open ${p.file_name}`} data-tip={p.file_name}><Paperclip size={15}/></a>}
      <button type="button" className="zb-ic" aria-label="Delete payment" data-tip="Delete" onClick={()=>void removePay(p)}><Trash2 size={15}/></button></span></li>)}</ul>}
  </section>
  {edit&&bill&&<BillDialog bill={bill} categories={cats} onClose={()=>setEdit(false)} onDone={()=>{setEdit(false);void load();}}/>}
  {pay&&bill&&<PayDialog bill={bill} onClose={()=>setPay(false)} onDone={next=>{setPay(false);setFlash(next?`Paid and logged in Money. Next due ${fmtDay(next)}.`:'Paid and logged in Money.');void load();}}/>}
 </div></div>;
}
