'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {ArrowDown,ArrowLeftRight,ArrowUp,Download,ListOrdered,Paperclip,Search} from 'lucide-react';
import {money} from '@/lib/crm';
import {sumBy,csv} from '@/lib/biz';
import {fmtDay,lagosToday} from '@/lib/zarn-care';
import {type Book} from '@/lib/fin';
import {bizApi,sums,type MoneyRow} from './BizMoney';

// Every transaction in one table: money in and out, invoice payments, bill payments, transfers between books and imported statement lines.
type Row=MoneyRow&{import_ref?:string|null};
type Kind='entry'|'invoice'|'bill'|'transfer'|'import';
const kindOf=(r:Row):Kind=>r.transfer_id?'transfer':r.source==='invoice'?'invoice':r.bill_id?'bill':r.import_ref?'import':'entry';
const KIND_LABEL:Record<Kind,string>={entry:'Entry',invoice:'Invoice payment',bill:'Bill payment',transfer:'Transfer',import:'Imported'};
const PAGE=200;
const daysAgo=(n:number)=>{const d=new Date(`${lagosToday()}T12:00:00Z`);d.setUTCDate(d.getUTCDate()-n);return d.toISOString().slice(0,10);};
const RANGES:[string,string][]=[['30','Last 30 days'],['90','Last 90 days'],['year','This year'],['365','Last 12 months'],['all','All time'],['custom','Custom']];

export default function BizTransactions(){
 const [rows,setRows]=useState<Row[]|null>(null),[books,setBooks]=useState<Book[]>([]),[err,setErr]=useState('');
 const [q,setQ]=useState(''),[range,setRange]=useState('90'),[from,setFrom]=useState(daysAgo(90)),[to,setTo]=useState(lagosToday());
 const [dir,setDir]=useState<'all'|'in'|'out'>('all'),[book,setBook]=useState(''),[cat,setCat]=useState(''),[kind,setKind]=useState<''|Kind>('');
 const [sort,setSort]=useState<{key:'date'|'amount';desc:boolean}>({key:'date',desc:true}),[shown,setShown]=useState(PAGE);
 // One load of everything; the filters work on this device, so they are instant.
 const load=useCallback(async()=>{try{const d=await bizApi<{entries:Row[];books?:Book[]}>({action:'money',from:'2000-01-01'});setRows(d.entries);setBooks(d.books??[]);setErr('');}catch(e){setErr((e as Error).message);setRows([]);}},[]);
 useEffect(()=>{void (async()=>{await load();})();},[load]);
 function pickRange(v:string){
  setRange(v);setShown(PAGE);
  if(v==='custom')return;
  setTo(lagosToday());setFrom(v==='all'?'2000-01-01':v==='year'?`${lagosToday().slice(0,4)}-01-01`:daysAgo(Number(v)));
 }
 const bookName=(id?:string|null)=>books.find(b=>b.id===id)?.name??'';
 const categories=useMemo(()=>[...new Set((rows??[]).map(r=>r.category).filter(Boolean))].sort(),[rows]);
 const list=useMemo(()=>{
  const t=q.trim().toLowerCase();
  const out=(rows??[]).filter(r=>r.paid_on>=from&&r.paid_on<=to&&(dir==='all'||r.direction===dir)&&(!book||r.book_id===book)&&(!cat||r.category===cat)&&(!kind||kindOf(r)===kind)
   &&(!t||[r.title,r.vendor,r.contact,r.note,r.category,bookName(r.book_id),String(r.amount)].join(' ').toLowerCase().includes(t)));
  const s=sort.desc?-1:1;
  return out.sort((a,b)=>s*(sort.key==='amount'?Number(a.amount)-Number(b.amount):a.paid_on.localeCompare(b.paid_on)||(a.created_at??'').localeCompare(b.created_at??'')));
 // eslint-disable-next-line react-hooks/exhaustive-deps -- bookName only reads books
 },[rows,q,from,to,dir,book,cat,kind,sort,books]);
 // Transfers move money between your own books: they are listed but not counted as income or spending.
 const counted=list.filter(r=>!r.transfer_id),ins=sumBy(counted.filter(r=>r.direction==='in')),outs=sumBy(counted.filter(r=>r.direction==='out'));
 const net:Record<string,number>={};for(const c of new Set([...Object.keys(ins),...Object.keys(outs)]))net[c]=(ins[c]??0)-(outs[c]??0);
 const sortBy=(key:'date'|'amount')=>setSort(s=>({key,desc:s.key===key?!s.desc:true}));
 const arrow=(key:'date'|'amount')=>sort.key===key?(sort.desc?<ArrowDown size={13}/>:<ArrowUp size={13}/>):null;
 function exportCsv(){
  const out=csv([['Date','Type','Description','Paid by or to','Contact','Book','Category','In','Out','Currency','Note'],...list.map(r=>[r.paid_on,KIND_LABEL[kindOf(r)],r.title,r.vendor,r.contact??'',bookName(r.book_id),r.category,r.direction==='in'?r.amount:'',r.direction==='out'?r.amount:'',r.currency,r.note??''])]);
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([out],{type:'text/csv'}));a.download=`zarn-transactions-${from}-to-${to}.csv`;a.click();URL.revokeObjectURL(a.href);
 }
 return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent>
  <header className="zn-page-head zb-head"><div><h1><ListOrdered size={20}/>Transactions</h1><p>Every transaction in one place: money in and out, invoice payments, bills, transfers and imported statements.</p></div>
   <div className="zb-acts"><button type="button" className="zn-btn" onClick={exportCsv} disabled={!list.length}><Download size={15}/>CSV</button></div></header>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  <div className="zn-crm-stats">
   <div><small>Money in</small><b className="zb-in">{sums(ins)}</b><span>{counted.filter(r=>r.direction==='in').length} transactions</span></div>
   <div><small>Money out</small><b className="zb-out">{sums(outs)}</b><span>{counted.filter(r=>r.direction==='out').length} transactions</span></div>
   <div><small>Net</small><b>{sums(net)}</b><span>for the filters below</span></div>
   <div><small>Showing</small><b>{list.length.toLocaleString()}</b><span>of {(rows?.length??0).toLocaleString()} in total</span></div>
  </div>
  <div className="zb-grid is-one">
  <section className="zn-card ztx-card">
   <div className="ztx-filters">
    <label className="zb-search ztx-search"><Search size={14}/><input value={q} onChange={e=>{setQ(e.target.value);setShown(PAGE);}} placeholder="Search description, payee, note, amount" aria-label="Search transactions"/></label>
    <select className="zn-input ztx-sel" value={range} onChange={e=>pickRange(e.target.value)} aria-label="Period">{RANGES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>
    {range==='custom'&&<><input type="date" className="zn-input ztx-sel" value={from} max={to} onChange={e=>setFrom(e.target.value)} aria-label="From"/><input type="date" className="zn-input ztx-sel" value={to} min={from} onChange={e=>setTo(e.target.value)} aria-label="To"/></>}
    <select className="zn-input ztx-sel" value={dir} onChange={e=>setDir(e.target.value as 'all'|'in'|'out')} aria-label="Direction"><option value="all">In and out</option><option value="in">Money in</option><option value="out">Money out</option></select>
    <select className="zn-input ztx-sel" value={kind} onChange={e=>setKind(e.target.value as ''|Kind)} aria-label="Type"><option value="">All types</option>{(Object.keys(KIND_LABEL) as Kind[]).map(k=><option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select>
    {books.length>1&&<select className="zn-input ztx-sel" value={book} onChange={e=>setBook(e.target.value)} aria-label="Book"><option value="">All books</option>{books.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select>}
    <select className="zn-input ztx-sel" value={cat} onChange={e=>setCat(e.target.value)} aria-label="Category"><option value="">All categories</option>{categories.map(c=><option key={c} value={c}>{c}</option>)}</select>
   </div>
   {rows===null?<p className="zn-note">Loading…</p>:!list.length?<p className="zn-note">No transactions match these filters.</p>:<>
    <div className="ztx-wrap"><table className="ztx">
     <thead><tr>
      <th><button type="button" onClick={()=>sortBy('date')}>Date{arrow('date')}</button></th>
      <th>Description</th><th>Type</th>{books.length>1&&<th>Book</th>}<th>Category</th>
      <th className="is-num"><button type="button" onClick={()=>sortBy('amount')}>Amount{arrow('amount')}</button></th><th aria-label="Attachment"/>
     </tr></thead>
     <tbody>{list.slice(0,shown).map(r=>{const k=kindOf(r);return <tr key={`${r.source}-${r.id}`} className={k==='transfer'?'is-transfer':''}>
      <td className="ztx-date">{fmtDay(r.paid_on)}</td>
      <td className="ztx-desc"><b>{r.title||'Untitled'}</b>{(r.vendor||r.contact||r.note)&&<small>{[r.vendor,r.contact,r.note].filter(Boolean).join(' · ')}</small>}</td>
      <td><span className={`ztx-kind is-${k}`}>{k==='transfer'&&<ArrowLeftRight size={12}/>}{KIND_LABEL[k]}</span></td>
      {books.length>1&&<td className="ztx-muted">{bookName(r.book_id)||'None'}</td>}
      <td className="ztx-muted">{r.category||'Uncategorised'}</td>
      <td className={`is-num ztx-amt is-${r.direction}`}>{r.direction==='in'?'+':'−'}{money(Number(r.amount),r.currency)}</td>
      <td className="ztx-att">{r.file_name?<a href={`/api/zarn/biz/file?id=${r.id}`} target="_blank" rel="noreferrer" aria-label={`Open ${r.file_name}`} data-tip={r.file_name}><Paperclip size={14}/></a>:r.source==='invoice'&&r.invoice_id?<Link href={`/zarn/business/invoices/${r.invoice_id}`} data-tip="Open invoice" aria-label="Open invoice"><ListOrdered size={14}/></Link>:null}</td>
     </tr>;})}</tbody>
    </table></div>
    {list.length>shown&&<div className="ztx-more"><button type="button" className="zn-btn" onClick={()=>setShown(n=>n+PAGE)}>Show {Math.min(PAGE,list.length-shown)} more</button><small>{shown} of {list.length}</small></div>}
   </>}
  </section>
  </div>
 </div></div>;
}
