'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {ArrowDownLeft,ArrowUpRight,BarChart3,CalendarClock,ChevronDown,Download,FileText,Filter,Landmark,Paperclip,Pencil,Trash2,X,Zap} from 'lucide-react';
import {money} from '@/lib/crm';
import {csv} from '@/lib/biz';
import {catNames,TRANSFER,type Book,type Category,type Line} from '@/lib/fin';
import {lagosToday,fmtDay} from '@/lib/zarn-care';
import {useConfirm} from './ConfirmProvider';
import {EntryDialog,bizApi,finApi,type MoneyRow} from './BizMoney';

const signed=(n:number,c:string)=>n<0?`−${money(-n,c)}`:money(n,c);

// Finance home, laid out exactly like Manaa's dashboard: the dark financial summary with Cash In and Cash Out,
// then every recent transaction across all books, with filters, export and the balance after each line.
export default function FinOverview(){
 const confirm=useConfirm(),router=useRouter(),today=lagosToday();
 const [lines,setLines]=useState<Line[]|null>(null),[books,setBooks]=useState<Book[]>([]),[cats,setCats]=useState<Category[]>([]),[contacts,setContacts]=useState<{id:string;name:string}[]>([]),[err,setErr]=useState('');
 const [cur,setCur]=useState('NGN'),[menu,setMenu]=useState(false),[filterOpen,setFilterOpen]=useState(false);
 const [fType,setFType]=useState<'all'|'in'|'out'>('all'),[fCat,setFCat]=useState('all'),[fFrom,setFFrom]=useState(''),[fTo,setFTo]=useState('');
 const [entry,setEntry]=useState<MoneyRow|'in'|'out'|null>(null);
 const load=useCallback(async()=>{try{const d=await finApi<{lines:Line[];books:Book[];categories:Category[];contacts:{id:string;name:string}[]}>({action:'overview'});setLines(d.lines);setBooks(d.books);setCats(d.categories);setContacts(d.contacts);setErr('');}catch(e){setErr((e as Error).message);setLines([]);}},[]);
 useEffect(()=>{void (async()=>{await load();})();},[load]);
 const curs=useMemo(()=>[...new Set(['NGN',...books.map(b=>b.currency),...(lines??[]).map(l=>l.currency)])],[books,lines]);
 const all=(lines??[]).filter(l=>l.currency===cur);
 const real=all.filter(l=>!l.transfer_id),totalIn=real.filter(l=>l.direction==='in').reduce((a,l)=>a+l.amount,0),totalOut=real.filter(l=>l.direction==='out').reduce((a,l)=>a+l.amount,0),net=totalIn-totalOut;
 const allCats=[...new Set(all.map(l=>l.category).filter(Boolean))].sort();
 const filtered=all.filter(l=>(fType==='all'||l.direction===fType)&&(fCat==='all'||l.category===fCat)&&(!fFrom||l.paid_on>=fFrom)&&(!fTo||l.paid_on<=fTo));
 const active=fType!=='all'||fCat!=='all'||!!fFrom||!!fTo;
 const clear=()=>{setFType('all');setFCat('all');setFFrom('');setFTo('');};
 const bookName=(id?:string|null)=>books.find(b=>b.id===id)?.name??'';
 const edit=(l:Line)=>setEntry({...l,file_size:0,file_type:'',source:'entry'} as unknown as MoneyRow);
 async function setCategory(l:Line,category:string){
  setLines(x=>(x??[]).map(y=>y.id===l.id&&y.source===l.source?{...y,category}:y));
  try{await bizApi({action:'entry_update',id:l.id,title:l.title,amount:l.amount,currency:l.currency,paid_on:l.paid_on,category,vendor:l.vendor,note:l.note});}catch(e){setErr((e as Error).message);void load();}}
 async function remove(l:Line){
  if(!await confirm({title:l.transfer_id?'Delete this transfer?':'Delete this transaction?',message:l.transfer_id?'Both sides of the move are removed.':l.file_name?'The receipt file is deleted too.':'This can’t be undone.',confirm:'Delete',danger:true}))return;
  try{if(l.transfer_id)await finApi({action:'transfer_delete',transfer_id:l.transfer_id});else await bizApi({action:'entry_delete',id:l.id});void load();}catch(e){setErr((e as Error).message);}}
 function exportCsv(){const out=csv([['Date','Description','Book','Category','Type','Amount','Balance'],...filtered.map(l=>[l.paid_on,l.title,bookName(l.book_id),l.category,l.direction==='in'?'Cash in':'Cash out',l.amount,l.balance??''])]);
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([out],{type:'text/csv'}));a.download=`zarn-transactions-${today}.csv`;a.click();URL.revokeObjectURL(a.href);}
 const catCell=(l:Line)=>l.source==='entry'&&!l.transfer_id?<select className="zf-cat" value={l.category} onChange={e=>void setCategory(l,e.target.value)} aria-label="Category">
  <option value="">Uncategorised</option>{[...new Set([...catNames(cats,l.direction).filter(c=>c!==TRANSFER),...(l.category?[l.category]:[])])].map(c=><option key={c}>{c}</option>)}</select>:<span className="zf-cat-text">{l.category||'Uncategorised'}</span>;
 const acts=(l:Line)=><span className="zf-tx-acts is-on">
  {l.file_name?<a href={`/api/zarn/biz/file?id=${l.id}`} target="_blank" rel="noreferrer" className="zb-ic" aria-label={`Open ${l.file_name}`} data-tip={l.file_name}><Paperclip size={14}/></a>:l.source==='invoice'?<Link href={`/zarn/business/invoices/${l.invoice_id}`} className="zb-ic" aria-label="Open invoice" data-tip="Open invoice"><FileText size={14}/></Link>:null}
  {l.source==='entry'&&!l.transfer_id&&<button type="button" className="zb-ic" aria-label="Edit" data-tip="Edit" onClick={()=>edit(l)}><Pencil size={14}/></button>}
  {l.source==='entry'&&<button type="button" className="zb-ic" aria-label="Delete" data-tip="Delete" onClick={()=>void remove(l)}><Trash2 size={14}/></button>}</span>;
 return <div className="zn-page" onClick={()=>{setMenu(false);setFilterOpen(false);}}><div className="zn-scroll" data-lenis-prevent>
  <header className="zf-head"><div><h1>Dashboard</h1><p>Overview across {books.filter(b=>!b.archived_at).length} {books.filter(b=>!b.archived_at).length===1?'book':'books'}</p></div>
   <div className="zf-head-acts">
    {curs.length>1&&<select className="zn-input zf-cur" value={cur} onChange={e=>setCur(e.target.value)} aria-label="Currency">{curs.map(c=><option key={c}>{c}</option>)}</select>}
    <span className="zf-pop-wrap" onClick={e=>e.stopPropagation()}><button type="button" className="zn-btn" onClick={()=>setMenu(v=>!v)}><Zap size={14}/>Quick actions<ChevronDown size={14}/></button>
     {menu&&<div className="zf-pop is-menu">{([['/zarn/business/books','Books',Landmark],['/zarn/business/reports','Reports',BarChart3],['/zarn/business/invoices','Invoices',FileText],['/zarn/business/bills','Bills',CalendarClock]] as const).map(([h,l,I])=><button key={h} type="button" onClick={()=>router.push(h)}><I size={14}/>{l}</button>)}</div>}</span>
   </div></header>
  <div className="zf-body">
   {err&&<p className="zb-err is-flush" role="alert">{err}</p>}
   <section className="zf-card">
    <small className="zf-card-label">Financial summary</small>
    <div className="zf-card-top is-flat"><div><small>Net balance</small><b className={net<0?'is-neg':''}>{signed(net,cur)}</b></div>
     <div className="zf-card-io"><span><small>Income</small><em className="is-in">{money(totalIn,cur)}</em></span><span><small>Expenses</small><em className="is-out">{money(totalOut,cur)}</em></span></div></div>
    <div className="zf-card-foot">
     <div className="zf-card-btns is-inline"><button type="button" className="is-in" onClick={()=>setEntry('in')}><ArrowDownLeft size={16}/>Cash In</button><button type="button" className="is-out" onClick={()=>setEntry('out')}><ArrowUpRight size={16}/>Cash Out</button></div>
     <div className="zf-card-meta"><div><small>Transactions</small><b>{all.length} <i>this period</i></b></div><span/><div><small>Today</small><b>{all.filter(l=>l.paid_on===today).length} <i>entries</i></b></div></div>
    </div>
   </section>
   <section>
    <div className="zf-sec-head"><div className="zf-sec-title"><h2>Recent transactions</h2>{active&&<span className="zf-chip">Filtered<button type="button" aria-label="Clear filters" onClick={clear}><X size={11}/></button></span>}</div>
     <div className="zf-head-acts">
      <span className="zf-pop-wrap" onClick={e=>e.stopPropagation()}><button type="button" className={`zn-btn zf-sm${active?' is-primary':''}`} onClick={()=>setFilterOpen(v=>!v)}><Filter size={13}/>Filter</button>
       {filterOpen&&<div className="zf-pop is-filter"><p>Filter transactions</p>
        <label className="zn-label">Type<select className="zn-input" value={fType} onChange={e=>setFType(e.target.value as 'all'|'in'|'out')}><option value="all">All types</option><option value="in">Cash in</option><option value="out">Cash out</option></select></label>
        <label className="zn-label">Category<select className="zn-input" value={fCat} onChange={e=>setFCat(e.target.value)}><option value="all">All categories</option>{allCats.map(c=><option key={c}>{c}</option>)}</select></label>
        <div className="zn-form-row"><label className="zn-label">From<input type="date" className="zn-input" value={fFrom} onChange={e=>setFFrom(e.target.value)}/></label><label className="zn-label">To<input type="date" className="zn-input" value={fTo} onChange={e=>setFTo(e.target.value)}/></label></div>
        <div className="zf-pop-foot"><button type="button" className="zn-btn" onClick={clear}>Clear</button><button type="button" className="zn-btn is-primary" onClick={()=>setFilterOpen(false)}>Apply</button></div></div>}</span>
      <button type="button" className="zb-ic zf-sq" aria-label="Export CSV" data-tip="Export" onClick={exportCsv} disabled={!filtered.length}><Download size={14}/></button>
      <Link href="/zarn/business/reports" className="zb-ic zf-sq" aria-label="Reports" data-tip="Reports"><BarChart3 size={14}/></Link>
     </div></div>
    {lines===null?<div className="zf-skel"><i/><i/><i/></div>
     :!all.length?<div className="zf-empty"><Landmark size={22}/><b>No transactions yet</b><p>Use Cash In or Cash Out above, or open a book and import a bank statement.</p></div>
     :!filtered.length?<p className="zf-none">No transactions match the current filters.</p>:<>
      <div className="zf-table zf-tx-table"><table><thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Type</th><th className="is-num">Amount</th><th className="is-num">Balance</th><th className="is-num">Actions</th></tr></thead>
       <tbody>{filtered.map(l=><tr key={`${l.source}-${l.id}`}>
        <td className="zf-muted">{fmtDay(l.paid_on)}</td>
        <td><b className="zf-desc">{l.title}</b><small className="zf-sub">{[bookName(l.book_id),l.note||l.contact||l.vendor].filter(Boolean).join(' · ')}</small></td>
        <td>{catCell(l)}</td>
        <td><span className={`zf-type is-${l.transfer_id?'move':l.direction}`}>{l.transfer_id?'Move':l.direction==='in'?'Cash in':'Cash out'}</span></td>
        <td className={`is-num ${l.direction==='in'?'zb-in':'zb-out'}`}><b>{l.direction==='in'?'+':'−'}{money(l.amount,cur)}</b></td>
        <td className="is-num zf-muted">{l.balance!==undefined?signed(l.balance,cur):''}</td>
        <td className="is-num">{acts(l)}</td></tr>)}</tbody></table></div>
      <ul className="zf-tx zf-tx-cards">{filtered.map(l=><li key={`${l.source}-${l.id}`}>
       <i className={`zf-dot is-${l.transfer_id?'move':l.direction}`}/>
       <span className="zf-tx-main"><b>{l.title}<em className="zf-pill">{l.transfer_id?'Move':l.direction==='in'?'In':'Out'}</em></b><small>{[l.note||l.category||bookName(l.book_id),fmtDay(l.paid_on)].filter(Boolean).join(' · ')}</small></span>
       <span className="zf-tx-amt"><b className={l.direction==='in'?'zb-in':'zb-out'}>{l.direction==='in'?'+':'−'}{money(l.amount,cur)}</b>{l.balance!==undefined&&<small>Bal: {signed(l.balance,cur)}</small>}</span>
       {acts(l)}</li>)}</ul></>}
   </section>
  </div>
  {entry&&<EntryDialog books={books} categories={cats} entry={typeof entry==='string'?null:entry} direction={typeof entry==='string'?entry:entry.direction} contacts={contacts} receipt={false} onClose={()=>setEntry(null)} onDone={()=>{setEntry(null);void load();}}/>}
 </div></div>;
}
