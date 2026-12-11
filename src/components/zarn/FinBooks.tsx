'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {Archive,ArrowDownLeft,ArrowLeft,ArrowLeftRight,ArrowUpRight,Banknote,CreditCard,Download,FileText,Landmark,MonitorSmartphone,Paperclip,Pencil,Plus,Search,Smartphone,Trash2,Upload,Wallet} from 'lucide-react';
import {money,currencies} from '@/lib/crm';
import {csv,monthKey,monthName,sumBy} from '@/lib/biz';
import {bookColors,bookKinds,kindName,type Book,type BookKind,type Category,type Line} from '@/lib/fin';
import {lagosToday,fmtDay} from '@/lib/zarn-care';
import {Modal} from './Dialogs';
import {useConfirm} from './ConfirmProvider';
import {EntryDialog,bizApi,finApi,sums,type MoneyRow} from './BizMoney';
import FinImport from './FinImport';

export const KindIcon=({kind,size=18}:{kind:string;size?:number})=>kind==='cash'?<Banknote size={size}/>:kind==='wallet'?<Smartphone size={size}/>:kind==='card'?<CreditCard size={size}/>:kind==='pos'?<MonitorSmartphone size={size}/>:kind==='bank'?<Landmark size={size}/>:<Wallet size={size}/>;
const signed=(n:number,c:string)=>n<0?`−${money(-n,c)}`:money(n,c);

// Every place money sits (bank accounts, cash, wallets), each with its balance. Manaa's "books".
export function BooksPage(){
 const [books,setBooks]=useState<Book[]|null>(null),[err,setErr]=useState(''),[edit,setEdit]=useState<Book|'new'|null>(null),[move,setMove]=useState(false),[showArchived,setShowArchived]=useState(false);
 const load=useCallback(async()=>{try{const d=await finApi<{books:Book[]}>({action:'books'});setBooks(d.books);setErr('');}catch(e){setErr((e as Error).message);setBooks([]);}},[]);
 useEffect(()=>{void (async()=>{await load();})();},[load]);
 const open=(books??[]).filter(b=>!b.archived_at),archived=(books??[]).filter(b=>b.archived_at);
 const total=sumBy(open.map(b=>({amount:b.balance,currency:b.currency})));
 const card=(b:Book)=><Link key={b.id} href={`/zarn/business/books/${b.id}`} className={`zf-book${b.archived_at?' is-dim':''}`}>
  <span className="zf-book-ic" style={{background:b.color}}><KindIcon kind={b.kind}/></span>
  <span className="zf-book-name"><b>{b.name}</b><small>{[kindName(b.kind),b.bank,b.account_number&&`•••• ${b.account_number.slice(-4)}`].filter(Boolean).join(' · ')}</small></span>
  <span className="zf-book-bal"><small>Balance</small><b className={b.balance<0?'zb-out':''}>{signed(b.balance,b.currency)}</b></span>
  <span className="zf-book-foot"><span className="zb-in">+{money(b.money_in,b.currency)}</span><span className="zb-out">−{money(b.money_out,b.currency)}</span><span>{b.entries} {b.entries===1?'entry':'entries'}{b.last_on?` · last ${fmtDay(b.last_on)}`:''}</span></span>
 </Link>;
 return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent>
  <header className="zn-page-head zb-head"><div><h1><Landmark size={20}/>Books</h1><p>Each bank account, wallet and cash box is a book. Everything in Money, Bills and Invoices lands in one, so every balance stays true.</p></div>
   <div className="zb-acts">{open.length>1&&<button type="button" className="zn-btn" onClick={()=>setMove(true)}><ArrowLeftRight size={15}/>Move money</button>}
    <button type="button" className="zn-btn is-primary" onClick={()=>setEdit('new')}><Plus size={15}/>Add book</button></div></header>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  <div className="zn-crm-stats">
   <div><small>Total balance</small><b>{sums(total)}</b><span>across {open.length} open {open.length===1?'book':'books'}</span></div>
   <div><small>Money in, all time</small><b className="zb-in">{sums(sumBy(open.map(b=>({amount:b.money_in,currency:b.currency}))))}</b><span>including invoice payments</span></div>
   <div><small>Money out, all time</small><b className="zb-out">{sums(sumBy(open.map(b=>({amount:b.money_out,currency:b.currency}))))}</b><span>bills, expenses and moves out</span></div>
  </div>
  {books===null?<p className="zn-note zb-pad">Loading…</p>:!open.length&&!archived.length?<div className="zn-card zb-pad zb-empty-in"><Landmark size={22}/><b>No books yet</b><p className="zn-note">Add your bank accounts, cash and wallets. Then pick a book whenever you record money, and its balance keeps itself up to date.</p><button type="button" className="zn-btn is-primary" onClick={()=>setEdit('new')}><Plus size={15}/>Add book</button></div>:<>
   <div className="zf-books">{open.map(card)}</div>
   {archived.length>0&&<div className="zb-pad"><button type="button" className="zb-linkbtn" onClick={()=>setShowArchived(v=>!v)}>{showArchived?'Hide':'Show'} archived books ({archived.length})</button>
    {showArchived&&<div className="zf-books is-flush">{archived.map(card)}</div>}</div>}
  </>}
  {edit&&<BookDialog book={edit==='new'?null:edit} onClose={()=>setEdit(null)} onDone={()=>{setEdit(null);void load();}}/>}
  {move&&<TransferDialog books={open} onClose={()=>setMove(false)} onDone={()=>{setMove(false);void load();}}/>}
 </div></div>;
}

export function BookDialog({book,onClose,onDone,onDeleted}:{book:Book|null;onClose:()=>void;onDone:()=>void;onDeleted?:()=>void}){
 const confirm=useConfirm();
 const [v,setV]=useState({name:book?.name??'',kind:(book?.kind??'bank') as BookKind,bank:book?.bank??'',account_number:book?.account_number??'',currency:book?.currency??'NGN',opening:book?String(book.opening_balance):'0',color:book?.color??bookColors[0],note:book?.note??''});
 const [busy,setBusy]=useState(false),[err,setErr]=useState('');
 const f=(k:keyof typeof v)=>(e:React.ChangeEvent<HTMLInputElement|HTMLSelectElement>)=>setV(x=>({...x,[k]:e.target.value}));
 async function save(e:React.FormEvent){e.preventDefault();setErr('');const o=Number(v.opening.replace(/,/g,''));if(!Number.isFinite(o))return setErr('Enter the opening balance as a number.');setBusy(true);
  try{await finApi({action:'book_save',...(book?{id:book.id}:{}),name:v.name,kind:v.kind,bank:v.kind==='bank'||v.kind==='wallet'||v.kind==='card'?v.bank:'',account_number:v.account_number,currency:v.currency,opening_balance:o,color:v.color,note:v.note});onDone();}
  catch(x){setErr((x as Error).message);setBusy(false);}}
 async function archive(){if(!book)return;setBusy(true);try{await finApi({action:'book_archive',id:book.id,archived:!book.archived_at});onDone();}catch(x){setErr((x as Error).message);setBusy(false);}}
 async function remove(){if(!book||!await confirm({title:`Delete ${book.name}?`,message:'Only empty books can be deleted. A book with entries can be archived instead.',confirm:'Delete',danger:true}))return;
  setBusy(true);try{await finApi({action:'book_delete',id:book.id});(onDeleted??onDone)();}catch(x){setErr((x as Error).message);setBusy(false);}}
 const bankish=v.kind==='bank'||v.kind==='wallet'||v.kind==='card';
 return <Modal title={book?'Edit book':'Add a book'} onClose={onClose}><form className="zn-modal-body" onSubmit={save}>
  <div className="zf-kinds">{bookKinds.map(k=><button key={k.key} type="button" className={v.kind===k.key?'is-on':''} onClick={()=>setV(x=>({...x,kind:k.key}))}><KindIcon kind={k.key} size={16}/>{k.label}</button>)}</div>
  <label className="zn-label">Name<input className="zn-input" value={v.name} maxLength={80} onChange={f('name')} placeholder={v.kind==='cash'?'e.g. Office cash':v.kind==='pos'?'e.g. Moniepoint POS':'e.g. GTBank current'} autoFocus/></label>
  {bankish&&<div className="zn-form-row"><label className="zn-label">{v.kind==='wallet'?'Provider':'Bank'}<input className="zn-input" value={v.bank} maxLength={80} onChange={f('bank')} placeholder={v.kind==='wallet'?'e.g. Kuda, OPay':'e.g. GTBank'}/></label>
   <label className="zn-label">Account number <small>optional</small><input className="zn-input" value={v.account_number} maxLength={40} inputMode="numeric" onChange={f('account_number')}/></label></div>}
  <div className="zn-form-row"><label className="zn-label">Currency<select className="zn-input" value={v.currency} onChange={f('currency')} disabled={!!book&&book.entries>0}>{currencies.map(c=><option key={c}>{c}</option>)}</select></label>
   <label className="zn-label">Opening balance <small>before the first entry here</small><input className="zn-input" inputMode="decimal" value={v.opening} onChange={f('opening')}/></label></div>
  <div className="zn-label">Colour<div className="zf-colors">{bookColors.map(c=><button key={c} type="button" aria-label={c} className={v.color===c?'is-on':''} style={{background:c}} onClick={()=>setV(x=>({...x,color:c}))}/>)}</div></div>
  <label className="zn-label">Note <small>optional</small><input className="zn-input" value={v.note} maxLength={1000} onChange={f('note')}/></label>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  <div className="zn-modal-foot">{book&&<><button type="button" className="zn-btn zb-left" onClick={()=>void archive()} disabled={busy}><Archive size={15}/>{book.archived_at?'Unarchive':'Archive'}</button>
   {book.entries===0&&<button type="button" className="zn-btn is-danger" onClick={()=>void remove()} disabled={busy}><Trash2 size={15}/>Delete</button>}</>}
   <button type="button" className="zn-btn" onClick={onClose}>Cancel</button><button type="submit" className="zn-btn is-primary" disabled={busy}>{busy?'Saving…':'Save'}</button></div>
 </form></Modal>;
}

export function TransferDialog({books,from:f0,onClose,onDone}:{books:Book[];from?:string;onClose:()=>void;onDone:()=>void}){
 const [from,setFrom]=useState(f0??books[0]?.id??''),[to,setTo]=useState(books.find(b=>b.id!==(f0??books[0]?.id))?.id??''),[amount,setAmount]=useState(''),[toAmount,setToAmount]=useState(''),[paid,setPaid]=useState(lagosToday()),[note,setNote]=useState('');
 const [busy,setBusy]=useState(false),[err,setErr]=useState('');
 const A=books.find(b=>b.id===from),B=books.find(b=>b.id===to),fx=!!A&&!!B&&A.currency!==B.currency;
 async function save(e:React.FormEvent){e.preventDefault();setErr('');const n=Number(amount.replace(/,/g,'')),m=Number(toAmount.replace(/,/g,''));
  if(!(n>0))return setErr('Enter the amount.');if(fx&&!(m>0))return setErr(`Enter how much arrived in ${B!.currency}.`);setBusy(true);
  try{await finApi({action:'transfer',from,to,amount:n,...(fx?{to_amount:m}:{}),paid_on:paid,note});onDone();}catch(x){setErr((x as Error).message);setBusy(false);}}
 return <Modal title="Move money between books" onClose={onClose}><form className="zn-modal-body" onSubmit={save}>
  <p className="zn-note">For moving your own money, like a bank withdrawal into cash or a top-up of a wallet. It isn’t counted as income or spending.</p>
  <div className="zn-form-row"><label className="zn-label">From<select className="zn-input" value={from} onChange={e=>setFrom(e.target.value)}>{books.map(b=><option key={b.id} value={b.id}>{b.name} · {money(b.balance,b.currency)}</option>)}</select></label>
   <label className="zn-label">To<select className="zn-input" value={to} onChange={e=>setTo(e.target.value)}>{books.filter(b=>b.id!==from).map(b=><option key={b.id} value={b.id}>{b.name} · {b.currency}</option>)}</select></label></div>
  <div className="zn-form-row"><label className="zn-label">Amount{A?` (${A.currency})`:''}<input className="zn-input" inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0" autoFocus/></label>
   {fx?<label className="zn-label">Arrived as ({B!.currency})<input className="zn-input" inputMode="decimal" value={toAmount} onChange={e=>setToAmount(e.target.value)} placeholder="0"/></label>
    :<label className="zn-label">Date<input className="zn-input" type="date" value={paid} onChange={e=>setPaid(e.target.value)}/></label>}</div>
  {fx&&<label className="zn-label">Date<input className="zn-input" type="date" value={paid} onChange={e=>setPaid(e.target.value)}/></label>}
  <label className="zn-label">Note <small>optional</small><input className="zn-input" value={note} maxLength={500} onChange={e=>setNote(e.target.value)} placeholder="e.g. ATM withdrawal"/></label>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  <div className="zn-modal-foot"><button type="button" className="zn-btn" onClick={onClose}>Cancel</button><button type="submit" className="zn-btn is-primary" disabled={busy||!to}>{busy?'Saving…':'Move money'}</button></div>
 </form></Modal>;
}

// One book: every line with the balance after it, newest first.
export function BookLedger({id}:{id:string}){
 const confirm=useConfirm(),router=useRouter();
 const [lines,setLines]=useState<Line[]|null>(null),[books,setBooks]=useState<Book[]>([]),[cats,setCats]=useState<Category[]>([]),[contacts,setContacts]=useState<{id:string;name:string}[]>([]),[err,setErr]=useState('');
 const [month,setMonth]=useState('all'),[dir,setDir]=useState<'all'|'in'|'out'>('all'),[q,setQ]=useState('');
 const [entry,setEntry]=useState<MoneyRow|'in'|'out'|null>(null),[editBook,setEditBook]=useState(false),[move,setMove]=useState(false),[imp,setImp]=useState(false);
 const load=useCallback(async()=>{try{const d=await finApi<{lines:Line[];books:Book[];categories:Category[];contacts:{id:string;name:string}[]}>({action:'ledger',id});setLines(d.lines);setBooks(d.books);setCats(d.categories);setContacts(d.contacts);setErr('');}catch(e){setErr((e as Error).message);setLines([]);}},[id]);
 useEffect(()=>{void (async()=>{await load();})();},[load]);
 const book=books.find(b=>b.id===id);
 const months=useMemo(()=>[...new Set((lines??[]).map(l=>monthKey(l.paid_on)))].sort().reverse(),[lines]);
 const inMonth=(lines??[]).filter(l=>month==='all'||monthKey(l.paid_on)===month);
 const t=q.trim().toLowerCase();
 const list=inMonth.filter(l=>(dir==='all'||l.direction===dir)&&(!t||`${l.title} ${l.category} ${l.vendor} ${l.contact} ${l.note}`.toLowerCase().includes(t)));
 const real=inMonth.filter(l=>!l.transfer_id),ins=real.filter(l=>l.direction==='in').reduce((a,l)=>a+l.amount,0),outs=real.filter(l=>l.direction==='out').reduce((a,l)=>a+l.amount,0);
 async function remove(l:Line){
  if(!await confirm({title:l.transfer_id?'Delete this transfer?':'Delete this entry?',message:l.transfer_id?'Both sides of the move are removed.':l.file_name?'The receipt file is deleted too.':'This can’t be undone.',confirm:'Delete',danger:true}))return;
  try{if(l.transfer_id)await finApi({action:'transfer_delete',transfer_id:l.transfer_id});else await bizApi({action:'entry_delete',id:l.id});void load();}
  catch(e){setErr((e as Error).message);}}
 function exportCsv(){if(!book)return;const out=csv([['Date','Description','Category','Contact or vendor','Money in','Money out','Balance','Note'],...list.map(l=>[l.paid_on,l.title,l.category,l.contact||l.vendor,l.direction==='in'?l.amount:'',l.direction==='out'?l.amount:'',l.balance??'',l.note])]);
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([out],{type:'text/csv'}));a.download=`${book.name.replace(/[^\w]+/g,'-')}-${month}.csv`;a.click();URL.revokeObjectURL(a.href);}
 if(lines!==null&&!book)return <div className="zn-page"><div className="zn-empty-state"><h2>Book not found</h2><p>{err||'It may have been deleted.'}</p><Link className="zn-btn" href="/zarn/business/books">Back to Books</Link></div></div>;
 const c=book?.currency??'NGN',open=books.filter(b=>!b.archived_at);
 return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent>
  <header className="zn-page-head zb-head"><div><h1><Link href="/zarn/business/books" className="zb-back" aria-label="Back to books"><ArrowLeft size={18}/></Link>
   {book&&<span className="zf-book-ic is-sm" style={{background:book.color}}><KindIcon kind={book.kind} size={15}/></span>}{book?.name??'Book'}{book?.archived_at&&<span className="zb-badge" style={{background:'#52525b'}}>Archived</span>}</h1>
   <p>{book?[kindName(book.kind),book.bank,book.account_number,book.currency].filter(Boolean).join(' · '):'Loading…'}</p></div>
   {book&&<div className="zb-acts">
    <button type="button" className="zn-btn" onClick={()=>setEditBook(true)}><Pencil size={15}/>Edit</button>
    <button type="button" className="zn-btn" onClick={exportCsv} disabled={!list.length}><Download size={15}/>CSV</button>
    {!book.archived_at&&<><button type="button" className="zn-btn" onClick={()=>setImp(true)}><Upload size={15}/>Import statement</button>
     {open.length>1&&<button type="button" className="zn-btn" onClick={()=>setMove(true)}><ArrowLeftRight size={15}/>Move</button>}
     <button type="button" className="zn-btn" onClick={()=>setEntry('in')}><ArrowDownLeft size={15}/>Money in</button>
     <button type="button" className="zn-btn is-primary" onClick={()=>setEntry('out')}><Plus size={15}/>Money out</button></>}
   </div>}</header>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  {book&&<div className="zn-crm-stats">
   <div><small>Balance now</small><b className={book.balance<0?'zb-out':''}>{signed(book.balance,c)}</b><span>opening {money(book.opening_balance,c)}</span></div>
   <div><small>Money in</small><b className="zb-in">{money(ins,c)}</b><span>{month==='all'?'all time':monthName(month)}, without moves</span></div>
   <div><small>Money out</small><b className="zb-out">{money(outs,c)}</b><span>{month==='all'?'all time':monthName(month)}, without moves</span></div>
   <div><small>Entries</small><b>{inMonth.length}</b><span>{inMonth.filter(l=>l.direction==='out'&&!l.file_name&&!l.transfer_id).length} without a receipt</span></div>
  </div>}
  <section className="zn-card zb-list-card zb-pad">
   <div className="zb-filter">
    {(['all','in','out'] as const).map(d=><button key={d} type="button" className={dir===d?'is-on':''} onClick={()=>setDir(d)}>{d==='all'?'All':d==='in'?'Money in':'Money out'}</button>)}
    <select className="zn-input zb-month" value={month} onChange={e=>setMonth(e.target.value)} aria-label="Month"><option value="all">All time</option>{months.map(m=><option key={m} value={m}>{monthName(m)}</option>)}</select>
    <label className="zb-search"><Search size={14}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search this book"/></label>
   </div>
   {lines===null?<p className="zn-note">Loading…</p>:!list.length?<p className="zn-note">{lines.length?'Nothing matches.':'Nothing in this book yet. Record money in or out, or import a bank statement.'}</p>:
    <ul className="zb-rows zf-ledger">{list.map(l=><li key={`${l.source}-${l.id}`}>
     <span className={`zb-dir is-${l.direction}`}>{l.transfer_id?<ArrowLeftRight size={15}/>:l.direction==='in'?<ArrowDownLeft size={15}/>:<ArrowUpRight size={15}/>}</span>
     <span className="zb-main"><b>{l.title}</b><small>{[fmtDay(l.paid_on),l.category,l.contact||l.vendor,l.import_ref?'From statement':'',l.wht_amount?`WHT ${money(l.wht_amount,c)}`:'',l.tax_amount?`VAT ${money(l.tax_amount,c)}`:''].filter(Boolean).join(' · ')}</small></span>
     <span className={`zb-amt is-${l.direction}`}>{l.direction==='in'?'+':'−'}{money(l.amount,c)}</span>
     <span className="zf-bal">{l.balance!==undefined?signed(l.balance,c):''}</span>
     <span className="zb-row-acts">
      {l.file_name?<a href={`/api/zarn/biz/file?id=${l.id}`} target="_blank" rel="noreferrer" className="zb-ic" aria-label={`Open ${l.file_name}`} data-tip={l.file_name}><Paperclip size={15}/></a>:l.source==='invoice'?<Link href={`/zarn/business/invoices/${l.invoice_id}`} className="zb-ic" aria-label="Open invoice" data-tip="Open invoice"><FileText size={15}/></Link>:null}
      {l.source==='entry'&&<>{!l.transfer_id&&<button type="button" className="zb-ic" aria-label="Edit" data-tip="Edit" onClick={()=>setEntry({...l,file_size:0,file_type:'',source:'entry'} as unknown as MoneyRow)}><Pencil size={15}/></button>}
       <button type="button" className="zb-ic" aria-label="Delete" data-tip="Delete" onClick={()=>void remove(l)}><Trash2 size={15}/></button></>}
     </span></li>)}</ul>}
  </section>
  {entry&&book&&<EntryDialog books={books} categories={cats} book={book.id} entry={typeof entry==='string'?null:entry} direction={typeof entry==='string'?entry:entry.direction} contacts={contacts} receipt={false} onClose={()=>setEntry(null)} onDone={()=>{setEntry(null);void load();}}/>}
  {editBook&&book&&<BookDialog book={book} onClose={()=>setEditBook(false)} onDone={()=>{setEditBook(false);void load();}} onDeleted={()=>router.push('/zarn/business/books')}/>}
  {move&&book&&<TransferDialog books={open} from={book.id} onClose={()=>setMove(false)} onDone={()=>{setMove(false);void load();}}/>}
  {imp&&book&&<FinImport book={book} categories={cats} onClose={()=>setImp(false)} onDone={()=>void load()}/>}
 </div></div>;
}
