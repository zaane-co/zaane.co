'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {ArrowDownLeft,ArrowUpRight,Download,FileText,Paperclip,Pencil,Plus,Receipt,Trash2,Wallet} from 'lucide-react';
import {money,currencies} from '@/lib/crm';
import {inCategories,outCategories,sumBy,monthKey,monthName,csv,type Bill,type Entry} from '@/lib/biz';
import {lagosToday,fmtDay} from '@/lib/zarn-care';
import {catNames,TRANSFER,type Book,type Category} from '@/lib/fin';
import {Modal} from './Dialogs';
import {useConfirm} from './ConfirmProvider';

type Row=Entry&{book_id?:string|null;tax_amount?:number;wht_amount?:number;transfer_id?:string|null};
export type MoneyRow=Row;
export const finApi=async<T=Record<string,unknown>>(body:object):Promise<T>=>{const r=await fetch('/api/zarn/fin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Something went wrong.');return d;};
export const bizApi=async<T=Record<string,unknown>>(body:object):Promise<T>=>{const r=await fetch('/api/zarn/biz',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Something went wrong.');return d;};
export const sums=(m:Record<string,number>)=>Object.keys(m).length?Object.entries(m).map(([c,v])=>money(v,c)).join(' · '):money(0,'NGN');
const yearAgo=()=>{const d=new Date();d.setMonth(d.getMonth()-11,1);return d.toISOString().slice(0,8)+'01';};

// The money book (every naira in and out) and the receipt holder are one list seen two ways.
export default function BizMoney({mode}:{mode:'money'|'receipts'}){
 const confirm=useConfirm();
 const [rows,setRows]=useState<Row[]|null>(null),[contacts,setContacts]=useState<{id:string;name:string}[]>([]),[err,setErr]=useState(''),[books,setBooks]=useState<Book[]>([]),[catList,setCats]=useState<Category[]>([]),[bookF,setBookF]=useState('');
 const [month,setMonth]=useState(monthKey(lagosToday())),[dir,setDir]=useState<'all'|'in'|'out'>('all'),[noFile,setNoFile]=useState(false);
 const [edit,setEdit]=useState<Row|'in'|'out'|null>(null);
 const load=useCallback(async()=>{try{const d=await bizApi<{entries:Row[];contacts:{id:string;name:string}[];books?:Book[];categories?:Category[]}>({action:'money',from:yearAgo()});setRows(d.entries);setContacts(d.contacts);setBooks(d.books??[]);setCats(d.categories??[]);setErr('');}catch(e){setErr((e as Error).message);setRows([]);}},[]);
 useEffect(()=>{void (async()=>{await load();})();},[load]);
 const months=useMemo(()=>{const s=new Set<string>([monthKey(lagosToday())]);for(const r of rows??[])s.add(monthKey(r.paid_on));return [...s].sort().reverse();},[rows]);
 const inMonth=useMemo(()=>(rows??[]).filter(r=>(month==='year'||monthKey(r.paid_on)===month)&&(!bookF||r.book_id===bookF)),[rows,month,bookF]);
 // Moves between books are neither income nor spending.
 const counted=inMonth.filter(r=>!r.transfer_id);
 const bookName=(id?:string|null)=>books.find(b=>b.id===id)?.name??'';
 const ins=sumBy(counted.filter(r=>r.direction==='in')),outs=sumBy(counted.filter(r=>r.direction==='out'));
 const net:Record<string,number>={};for(const c of new Set([...Object.keys(ins),...Object.keys(outs)]))net[c]=(ins[c]??0)-(outs[c]??0);
 const cats=(()=>{const m=new Map<string,{amount:number;currency:string}[]>();for(const r of counted.filter(x=>x.direction==='out')){const k=r.category||'Uncategorised';m.set(k,[...(m.get(k)??[]),r]);}
  return [...m.entries()].map(([k,v])=>({k,sum:sumBy(v),n:v.reduce((a,b)=>a+Number(b.amount),0)})).sort((a,b)=>b.n-a.n);})();
 const maxCat=Math.max(1,...cats.map(c=>c.n));
 let list=inMonth.filter(r=>dir==='all'||r.direction===dir);
 if(mode==='receipts')list=list.filter(r=>r.source!=='invoice'&&(noFile?!r.file_name:!!r.file_name));
 async function remove(r:Row){if(!await confirm({title:r.transfer_id?'Delete this transfer?':'Delete this entry?',message:r.transfer_id?'Both sides of the move between books are removed.':r.file_name?'The receipt file is deleted too.':'This can’t be undone.',confirm:'Delete',danger:true}))return;
  try{if(r.transfer_id)await finApi({action:'transfer_delete',transfer_id:r.transfer_id});else await bizApi({action:'entry_delete',id:r.id});void load();}catch(e){setErr((e as Error).message);}}
 function exportCsv(){const out=csv([['Date','Direction','Title','Category','Contact','Vendor or payer','Amount','Currency','Note','Receipt'],...list.map(r=>[r.paid_on,r.direction==='in'?'In':'Out',r.title,r.category,r.contact??'',r.vendor,r.amount,r.currency,r.note,r.file_name])]);
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([out],{type:'text/csv'}));a.download=`zarn-${mode}-${month}.csv`;a.click();URL.revokeObjectURL(a.href);}
 return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent>
  <header className="zn-page-head zb-head"><div><h1>{mode==='money'?<><Wallet size={20}/>Money</>:<><Receipt size={20}/>Receipts</>}</h1><p>{mode==='money'?'Everything that came in and went out, with invoice payments included.':'Every receipt in one place. Add one with a photo or PDF.'}</p></div>
   <div className="zb-acts">
    {books.length>1&&<select className="zn-input zb-month" value={bookF} onChange={e=>setBookF(e.target.value)} aria-label="Book"><option value="">All books</option>{books.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select>}
    <select className="zn-input zb-month" value={month} onChange={e=>setMonth(e.target.value)} aria-label="Period">{months.map(m=><option key={m} value={m}>{monthName(m)}</option>)}<option value="year">Last 12 months</option></select>
    <button type="button" className="zn-btn" onClick={exportCsv} disabled={!list.length}><Download size={15}/>CSV</button>
    {mode==='money'&&<button type="button" className="zn-btn" onClick={()=>setEdit('in')}><ArrowDownLeft size={15}/>Money in</button>}
    <button type="button" className="zn-btn is-primary" onClick={()=>setEdit('out')}><Plus size={15}/>{mode==='money'?'Money out':'Add receipt'}</button>
   </div></header>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  {mode==='money'&&<div className="zn-crm-stats">
   <div><small>Money in</small><b className="zb-in">{sums(ins)}</b><span>{counted.filter(r=>r.direction==='in').length} payments</span></div>
   <div><small>Money out</small><b className="zb-out">{sums(outs)}</b><span>{counted.filter(r=>r.direction==='out').length} expenses</span></div>
   <div><small>Net</small><b>{sums(net)}</b><span>{month==='year'?'last 12 months':monthName(month)}</span></div>
   <div><small>Receipts missing</small><b>{inMonth.filter(r=>r.direction==='out'&&!r.file_name).length}</b><span><Link href="/zarn/business/receipts">Open receipts</Link></span></div>
  </div>}
  <div className={mode==='money'?'zb-grid':'zb-grid is-one'}>
   <section className="zn-card zb-list-card">
    <div className="zb-filter">
     {(['all','in','out'] as const).map(d=><button key={d} type="button" className={dir===d?'is-on':''} onClick={()=>setDir(d)}>{d==='all'?'All':d==='in'?'Money in':'Money out'}</button>)}
     {mode==='receipts'&&<label className="zb-check"><input type="checkbox" checked={noFile} onChange={e=>setNoFile(e.target.checked)}/>Missing a receipt</label>}
    </div>
    {rows===null?<p className="zn-note">Loading…</p>:!list.length?<p className="zn-note">{mode==='receipts'?(noFile?'Every entry here has its receipt.':'No receipts for this period yet.'):'Nothing recorded for this period yet.'}</p>:
     <ul className="zb-rows">{list.map(r=><li key={`${r.source}-${r.id}`}>
      <span className={`zb-dir is-${r.direction}`}>{r.direction==='in'?<ArrowDownLeft size={15}/>:<ArrowUpRight size={15}/>}</span>
      <span className="zb-main"><b>{r.title}</b><small>{[fmtDay(r.paid_on),books.length>1?bookName(r.book_id):'',r.category,r.contact,r.vendor].filter(Boolean).join(' · ')}</small></span>
      <span className={`zb-amt is-${r.direction}`}>{r.direction==='in'?'+':'−'}{money(r.amount,r.currency)}</span>
      <span className="zb-row-acts">
       {r.file_name?<a href={`/api/zarn/biz/file?id=${r.id}`} target="_blank" rel="noreferrer" className="zb-ic" aria-label={`Open ${r.file_name}`} data-tip={r.file_name}><Paperclip size={15}/></a>:r.source==='invoice'?<Link href={`/zarn/business/invoices/${r.invoice_id}`} className="zb-ic" aria-label="Open invoice" data-tip="Open invoice"><FileText size={15}/></Link>:null}
       {r.source!=='invoice'&&<>{!r.transfer_id&&<button type="button" className="zb-ic" aria-label="Edit" data-tip="Edit" onClick={()=>setEdit(r)}><Pencil size={15}/></button>}
        <button type="button" className="zb-ic" aria-label="Delete" data-tip="Delete" onClick={()=>void remove(r)}><Trash2 size={15}/></button></>}
      </span></li>)}</ul>}
   </section>
   {mode==='money'&&<section className="zn-card"><h3>Where the money went</h3>
    {cats.length?<div className="zb-cats">{cats.map(c=><div key={c.k}><span><b>{c.k}</b><small>{sums(c.sum)}</small></span><i><em style={{width:`${Math.max(4,c.n/maxCat*100)}%`}}/></i></div>)}</div>:<p className="zn-note">No spending recorded for this period.</p>}
   </section>}
  </div>
  {edit&&<EntryDialog books={books} categories={catList} book={bookF||undefined} entry={typeof edit==='string'?null:edit} direction={typeof edit==='string'?edit:edit.direction} contacts={contacts} receipt={mode==='receipts'} onClose={()=>setEdit(null)} onDone={()=>{setEdit(null);void load();}}/>}
 </div></div>;
}

export function EntryDialog({entry,direction:d0,contacts,receipt,onClose,onDone,books=[],categories,book:b0}:{entry:Row|null;direction:'in'|'out';contacts:{id:string;name:string}[];receipt:boolean;onClose:()=>void;onDone:()=>void;books?:Book[];categories?:Category[];book?:string}){
 const [direction,setDirection]=useState(d0),[title,setTitle]=useState(entry?.title??''),[amount,setAmount]=useState(entry?String(entry.amount):''),[cur0,setCurrency]=useState(entry?.currency??'NGN');
 const [paid,setPaid]=useState(entry?.paid_on??lagosToday()),[category,setCategory]=useState(entry?.category??''),[vendor,setVendor]=useState(entry?.vendor??''),[contact,setContact]=useState(entry?.contact_id??''),[note,setNote]=useState(entry?.note??'');
 const [file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[err,setErr]=useState('');
 // Paying a bill: picking one fills the form, and saving records it on the bill (a repeating bill moves to its next date).
 const [bills,setBills]=useState<Bill[]>([]),[billId,setBillId]=useState('');
 useEffect(()=>{if(entry)return;void bizApi<{bills:Bill[]}>({action:'bills'}).then(d=>setBills((d.bills??[]).filter(b=>b.due_on))).catch(()=>{});},[entry]);
 const open=books.filter(b=>!b.archived_at||b.id===entry?.book_id);
 const [bookId,setBookId]=useState(entry?.book_id??b0??open.find(b=>b.currency===(entry?.currency??'NGN'))?.id??open[0]?.id??''),[tax,setTax]=useState(entry?.tax_amount?String(entry.tax_amount):'');
 const pickBook=(v:string)=>{setBookId(v);const b=books.find(x=>x.id===v);if(b)setCurrency(b.currency);};
 const cats=catNames(categories,direction).filter(c=>c!==TRANSFER);
 function pickBill(id:string){
  setBillId(id);const b=bills.find(x=>x.id===id);if(!b)return;
  setTitle(b.title);setAmount(String(b.amount));setVendor(b.vendor);setCategory(b.category);setCurrency(b.currency);
  const bk=open.find(x=>x.id===bookId&&x.currency===b.currency)??open.find(x=>x.currency===b.currency);if(bk)setBookId(bk.id);
 }
 void inCategories;void outCategories;
 async function save(e:React.FormEvent){e.preventDefault();setErr('');const n=Number(amount.replace(/,/g,''));
  if(!title.trim())return setErr('Say what it was for.');if(!(n>0))return setErr('Enter the amount.');setBusy(true);
  try{
   const t=Number(tax.replace(/,/g,''))||0;if(t>n)throw new Error('The tax can’t be more than the amount.');
   const currency=books.find(b=>b.id===bookId)?.currency??cur0;
   if(entry)await bizApi({action:'entry_update',id:entry.id,title,amount:n,currency,paid_on:paid,category,vendor,note,...(books.length?{book_id:bookId||null,tax_amount:t}:{})});
   else if(billId&&direction==='out'){const f=new FormData();Object.entries({kind:'pay_bill',bill_id:billId,amount:String(n),paid_on:paid,note,book_id:bookId,tax_amount:String(t)}).forEach(([k,v])=>f.append(k,v));if(file)f.append('file',file);
    const r=await fetch('/api/zarn/biz/file',{method:'POST',body:f});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Could not save.');}
   else{const f=new FormData();Object.entries({direction,title,amount:String(n),currency,paid_on:paid,category,vendor,note,contact_id:contact,book_id:bookId,tax_amount:String(t)}).forEach(([k,v])=>f.append(k,v));if(file)f.append('file',file);
    const r=await fetch('/api/zarn/biz/file',{method:'POST',body:f});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Could not save.');}
   onDone();
  }catch(x){setErr((x as Error).message);setBusy(false);}}
 return <Modal title={entry?'Edit entry':receipt?'Add a receipt':direction==='in'?'Money in':'Money out'} onClose={onClose}>
  <form className="zn-modal-body" onSubmit={save}>
   {!entry&&<div className="zb-seg"><button type="button" className={direction==='out'?'is-on':''} onClick={()=>{setDirection('out');setCategory('');}}><ArrowUpRight size={15}/>We paid</button><button type="button" className={direction==='in'?'is-on':''} onClick={()=>{setDirection('in');setCategory('');setBillId('');}}><ArrowDownLeft size={15}/>We were paid</button></div>}
   {!entry&&direction==='out'&&bills.length>0&&<label className="zn-label">For a bill <small>optional</small><select className="zn-input" value={billId} onChange={e=>pickBill(e.target.value)}>
    <option value="">Not a bill</option>{bills.map(b=><option key={b.id} value={b.id}>{b.title} · {money(Number(b.amount),b.currency)} · due {fmtDay(b.due_on!)}</option>)}</select>
    {billId&&<small className="zb-bill-note">Saving marks this bill as paid{bills.find(b=>b.id===billId)?.repeat!=='none'?' and moves it to its next due date':''}.</small>}</label>}
   <label className="zn-label">What for<input className="zn-input" value={title} maxLength={160} onChange={e=>setTitle(e.target.value)} placeholder={direction==='in'?'e.g. Website deposit':'e.g. Figma subscription'} autoFocus/></label>
   <div className="zn-form-row"><label className="zn-label">Amount<input className="zn-input" inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0"/></label>
    {open.length?<label className="zn-label">Book<select className="zn-input" value={bookId} onChange={e=>pickBook(e.target.value)}>{open.map(b=><option key={b.id} value={b.id}>{b.name} · {b.currency}</option>)}</select></label>
     :<label className="zn-label">Currency<select className="zn-input" value={cur0} onChange={e=>setCurrency(e.target.value)}>{currencies.map(c=><option key={c}>{c}</option>)}</select></label>}</div>
   <div className="zn-form-row"><label className="zn-label">Date<input className="zn-input" type="date" value={paid} onChange={e=>setPaid(e.target.value)}/></label>
    <label className="zn-label">Category<select className="zn-input" value={category} onChange={e=>setCategory(e.target.value)}><option value="">Choose</option>{[...new Set([...cats,...(category?[category]:[])])].map(c=><option key={c}>{c}</option>)}</select></label></div>
   <div className="zn-form-row"><label className="zn-label">{direction==='in'?'Paid by':'Paid to'}<input className="zn-input" value={vendor} maxLength={160} onChange={e=>setVendor(e.target.value)} placeholder={direction==='in'?'Who paid':'Vendor or person'}/></label>
    {!entry&&<label className="zn-label">Contact <small>optional</small><select className="zn-input" value={contact} onChange={e=>setContact(e.target.value)}><option value="">None</option>{contacts.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}</div>
   <div className="zn-form-row"><label className="zn-label">Note <small>optional</small><input className="zn-input" value={note} maxLength={2000} onChange={e=>setNote(e.target.value)}/></label>
    {open.length>0&&<label className="zn-label">VAT included <small>optional</small><input className="zn-input" inputMode="decimal" value={tax} onChange={e=>setTax(e.target.value)} placeholder="0"/></label>}</div>
   {!entry&&<label className="zb-drop"><input type="file" accept="image/*,application/pdf" onChange={e=>setFile(e.target.files?.[0]??null)}/><Paperclip size={16}/>{file?file.name:'Attach the receipt (photo or PDF, up to 8 MB)'}</label>}
   {err&&<p className="zb-err" role="alert">{err}</p>}
   <div className="zn-modal-foot"><button type="button" className="zn-btn" onClick={onClose}>Cancel</button><button type="submit" className="zn-btn is-primary" disabled={busy}>{busy?'Saving…':'Save'}</button></div>
  </form></Modal>;
}
