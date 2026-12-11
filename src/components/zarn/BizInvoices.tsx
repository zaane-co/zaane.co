'use client';
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {BarChart3,Users,ArrowLeft,Ban,Check,Copy,CopyPlus,FileText,Plus,Printer,RotateCcw,Search,Send,Trash2,Wallet,X} from 'lucide-react';
import {currencies,paymentMethods,invoiceTotals,invoiceState,invoiceStateStyle,money,fmtDate,type InvoiceItem,type Payment} from '@/lib/crm';
import {pickAccount,type BankAccount} from '@/lib/bank';
import {lagosToday} from '@/lib/zarn-care';
import {sumBy,contactName,type Contact} from '@/lib/biz';
import {Modal} from './Dialogs';
import {useConfirm} from './ConfirmProvider';
import {sums,bizApi,finApi} from './BizMoney';
import {monthsBetween,shortMonth,type Book} from '@/lib/fin';

export type BizInvoice={id:string;contact_id:string;number:string;status:'draft'|'sent'|'paid'|'void';currency:string;issue_date:string;due_date:string;items:InvoiceItem[];tax_rate:number;discount:number;subtotal:number;total:number;amount_paid:number;notes:string;bank_account_id:string|null;public_token:string;sent_at:string|null;paid_at:string|null;created_at:string;updated_at:string};
type Invoice=BizInvoice;
export type InvRow=Invoice&{client:string};
const Badge=({i}:{i:Pick<Invoice,'status'|'due_date'|'total'|'amount_paid'>})=>{const s=invoiceStateStyle[invoiceState(i)];return <span className="zb-badge" style={{background:s.color}}>{s.label}</span>;};
const FILTERS=[['all','All'],['draft','Drafts'],['unpaid','Unpaid'],['overdue','Overdue'],['paid','Paid']] as const;

// Every invoice, with what's owed and what's late at the top.
export type PaidRow={amount:number;currency:string;paid_on:string};
export function InvoiceList({invoices,payments}:{invoices:InvRow[];payments:PaidRow[]}){
 const [f,setF]=useState<typeof FILTERS[number][0]>('all'),[q,setQ]=useState(''),[view,setView]=useState<'list'|'clients'|'revenue'>('list');
 const thisMonth=lagosToday().slice(0,7),collected=payments.filter(p=>p.paid_on.startsWith(thisMonth));
 const owed=invoices.filter(i=>i.status==='sent'),late=owed.filter(i=>invoiceState(i)==='overdue');
 const due=(l:InvRow[])=>sumBy(l.map(i=>({amount:Number(i.total)-Number(i.amount_paid),currency:i.currency})));
 const list=invoices.filter(i=>{const s=invoiceState(i);
  if(f==='draft'&&s!=='draft')return false;if(f==='unpaid'&&i.status!=='sent')return false;if(f==='overdue'&&s!=='overdue')return false;if(f==='paid'&&s!=='paid')return false;
  const t=q.trim().toLowerCase();return !t||i.number.toLowerCase().includes(t)||i.client.toLowerCase().includes(t);});
 return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent>
  <header className="zn-page-head zb-head"><div><h1><FileText size={20}/>Invoices</h1><p>Invoices for Business contacts. Send one with a link, then record payments as they land.</p></div>
   <div className="zb-acts"><Link href="/zarn/business/invoices/new" className="zn-btn is-primary"><Plus size={15}/>New invoice</Link></div></header>
  <div className="zn-crm-stats">
   <div><small>Waiting to be paid</small><b>{sums(due(owed))}</b><span>{owed.length} invoices</span></div>
   <div><small>Overdue</small><b className={late.length?'zb-out':''}>{sums(due(late))}</b><span>{late.length} late</span></div>
   <div><small>Collected this month</small><b className="zb-in">{sums(sumBy(collected))}</b><span>from recorded payments</span></div>
   <div><small>Drafts</small><b>{invoices.filter(i=>i.status==='draft').length}</b><span>not sent yet</span></div>
  </div>
  <div className="zf-tabs zb-pad-x">{([['list','Invoices',FileText],['clients','Clients',Users],['revenue','Revenue',BarChart3]] as const).map(([k,l,I])=><button key={k} type="button" className={view===k?'is-on':''} onClick={()=>setView(k)}><I size={15}/>{l}</button>)}</div>
  {view==='clients'&&<InvoiceClients invoices={invoices}/>}
  {view==='revenue'&&<InvoiceRevenue invoices={invoices} payments={payments}/>}
  {view==='list'&&<section className="zn-card zb-list-card zb-pad">
   <div className="zb-filter">{FILTERS.map(([k,l])=><button key={k} type="button" className={f===k?'is-on':''} onClick={()=>setF(k)}>{l}</button>)}
    <label className="zb-search"><Search size={14}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search number or client"/></label></div>
   {!list.length?<p className="zn-note">{invoices.length?'No invoices match.':'No invoices yet. Make your first one.'}</p>:
    <ul className="zb-rows">{list.map(i=><li key={i.id} className="is-link"><Link href={`/zarn/business/invoices/${i.id}`} className="zb-rowlink">
     <span className="zb-main"><b>{i.number} · {i.client||'Contact'}</b><small>Issued {fmtDate(i.issue_date)} · due {fmtDate(i.due_date)}</small></span>
     <Badge i={i}/><span className="zb-amt">{money(Number(i.total),i.currency)}{i.status==='sent'&&Number(i.amount_paid)>0&&<small>{money(Number(i.total)-Number(i.amount_paid),i.currency)} left</small>}</span></Link></li>)}</ul>}
  </section>}
 </div></div>;
}

// Who we bill: totals per client across every invoice that went out.
function InvoiceClients({invoices}:{invoices:InvRow[]}){
 const [q,setQ]=useState('');
 const rows=useMemo(()=>{const m=new Map<string,{id:string;name:string;currency:string;count:number;billed:number;paid:number;owed:number;late:number;last:string}>();
  for(const i of invoices){if(i.status==='draft'||i.status==='void')continue;const k=`${i.contact_id}:${i.currency}`,r=m.get(k)??{id:i.contact_id,name:i.client||'Contact',currency:i.currency,count:0,billed:0,paid:0,owed:0,late:0,last:''};
   r.count++;r.billed+=Number(i.total);r.paid+=Number(i.amount_paid);if(i.status==='sent'){const left=Number(i.total)-Number(i.amount_paid);r.owed+=left;if(invoiceState(i)==='overdue')r.late+=left;}if(i.issue_date>r.last)r.last=i.issue_date;m.set(k,r);}
  return [...m.values()].sort((a,b)=>b.billed-a.billed);},[invoices]);
 const t=q.trim().toLowerCase(),list=rows.filter(r=>!t||r.name.toLowerCase().includes(t));
 return <section className="zn-card zb-list-card zb-pad">
  <div className="zb-filter"><label className="zb-search"><Search size={14}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search clients"/></label></div>
  {!list.length?<p className="zn-note">{rows.length?'No clients match.':'Clients show here once their first invoice is sent.'}</p>:
   <div className="zf-table" data-lenis-prevent><table><thead><tr><th>Client</th><th className="is-num">Invoices</th><th className="is-num">Billed</th><th className="is-num">Paid</th><th className="is-num">Owed</th><th>Last invoice</th></tr></thead>
    <tbody>{list.map(r=><tr key={`${r.id}:${r.currency}`}><td><Link href={`/zarn/business/contacts/${r.id}`} className="zb-plain"><b>{r.name}</b></Link></td><td className="is-num">{r.count}</td><td className="is-num">{money(r.billed,r.currency)}</td><td className="is-num zb-in">{money(r.paid,r.currency)}</td>
     <td className={`is-num${r.late>0?' zb-out':''}`}>{r.owed>0?money(r.owed,r.currency):'Nothing'}{r.late>0&&<small> · {money(r.late,r.currency)} late</small>}</td><td>{fmtDate(r.last)}</td></tr>)}</tbody></table></div>}
 </section>;
}

// Money invoiced and collected, month by month for the last year.
function InvoiceRevenue({invoices,payments}:{invoices:InvRow[];payments:PaidRow[]}){
 const curs=[...new Set([...payments.map(p=>p.currency),...invoices.map(i=>i.currency)])];
 const [cur,setCur]=useState(curs.includes('NGN')?'NGN':curs[0]??'NGN');
 const today=lagosToday(),start=(()=>{const d=new Date(`${today.slice(0,7)}-01T12:00:00Z`);d.setUTCMonth(d.getUTCMonth()-11);return d.toISOString().slice(0,10);})();
 const months=monthsBetween(start,today);
 const data=months.map(m=>({m,billed:invoices.filter(i=>i.currency===cur&&i.status!=='draft'&&i.status!=='void'&&i.issue_date.startsWith(m)).reduce((a,i)=>a+Number(i.total),0),got:payments.filter(p=>p.currency===cur&&p.paid_on.startsWith(m)).reduce((a,p)=>a+p.amount,0)}));
 const max=Math.max(1,...data.map(d=>Math.max(d.billed,d.got))),got=data.reduce((a,d)=>a+d.got,0),billed=data.reduce((a,d)=>a+d.billed,0);
 const best=data.reduce((a,d)=>d.got>a.got?d:a,data[0]);
 return <section className="zn-card zb-pad">
  <div className="zf-chart-head"><div><h3>Last 12 months</h3><p className="zn-note">Invoiced {money(billed,cur)} · collected {money(got,cur)}{best&&best.got>0?` · best month ${shortMonth(best.m)}`:''}</p></div>
   {curs.length>1&&<select className="zn-input zb-month" value={cur} onChange={e=>setCur(e.target.value)} aria-label="Currency">{curs.map(c=><option key={c}>{c}</option>)}</select>}</div>
  <div className="zf-bars">{data.map(d=><div key={d.m} title={`${shortMonth(d.m)}: invoiced ${money(d.billed,cur)}, collected ${money(d.got,cur)}`}>
   <span><i className="is-a" style={{height:`${d.billed/max*100}%`}}/><i className="is-in" style={{height:`${d.got/max*100}%`}}/></span><small>{shortMonth(d.m)}</small></div>)}</div>
  <div className="zf-legend"><span><i className="is-a"/>Invoiced</span><span><i className="is-in"/>Collected</span></div>
 </section>;
}

type C=Pick<Contact,'id'|'name'|'company'|'email'>;
// One editor for a new invoice and an existing one.
export function InvoiceEditor({invoice,payments=[],clients,accounts,emailReady,origin,preset}:{invoice:Invoice|null;preset?:string;payments?:Payment[];clients:C[];accounts:BankAccount[];emailReady:boolean;origin:string}){
 const router=useRouter(),confirm=useConfirm(),today=lagosToday();
 const plus=(d:string,n:number)=>{const t=new Date(`${d}T12:00:00Z`);t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10);};
 const [lead,setLead]=useState(invoice?.contact_id??(clients.some(c=>c.id===preset)?preset!:'')),[nc,setNc]=useState({name:'',email:'',company:'',phone:''}),[newClient,setNewClient]=useState(!invoice&&!clients.length);
 const [currency,setCurrency]=useState(invoice?.currency??'NGN'),[issue,setIssue]=useState(invoice?.issue_date??today),[dueOn,setDueOn]=useState(invoice?.due_date??plus(today,14));
 const [items,setItems]=useState<InvoiceItem[]>(invoice?.items?.length?invoice.items:[{description:'',qty:1,unit_price:0}]);
 const [tax,setTax]=useState(String(invoice?.tax_rate??0)),[discount,setDiscount]=useState(String(invoice?.discount??0)),[notes,setNotes]=useState(invoice?.notes??''),[bank,setBank]=useState(invoice?.bank_account_id??'');
 const [busy,setBusy]=useState(''),[err,setErr]=useState(''),[flash,setFlash]=useState(''),[payOpen,setPayOpen]=useState(false),[sendOpen,setSendOpen]=useState(false);
 const t=invoiceTotals(items,Number(tax)||0,Number(discount)||0);
 const locked=!!invoice&&(invoice.status==='paid'||invoice.status==='void');
 const client=clients.find(c=>c.id===lead);
 const accts=useMemo(()=>accounts.filter(a=>a.currency===currency),[accounts,currency]);
 const setItem=(i:number,p:Partial<InvoiceItem>)=>setItems(l=>l.map((x,j)=>j===i?{...x,...p}:x));
 const values=()=>({currency,issue_date:issue,due_date:dueOn,items:items.filter(i=>i.description.trim()).map(i=>({description:i.description.trim(),qty:Number(i.qty)||0,unit_price:Number(i.unit_price)||0})),tax_rate:Number(tax)||0,discount:Number(discount)||0,notes,bank_account_id:bank||pickAccount(accounts,currency)?.id||null});
 async function run(label:string,fn:()=>Promise<unknown>,done?:string){setBusy(label);setErr('');setFlash('');try{await fn();if(done)setFlash(done);router.refresh();}catch(e){setErr((e as Error).message);}setBusy('');}
 async function save(){
  if(!invoice){
   if(newClient&&!nc.name.trim())return setErr('Enter the customer’s name.');
   if(!newClient&&!lead)return setErr('Choose who this is for.');
   setBusy('save');setErr('');
   try{const cid=newClient?(await bizApi<{id:string}>({action:'contact_save',...nc,stage:'won'})).id:lead;
    const r=await bizApi<{id:string}>({action:'invoice_save',contact_id:cid,...values()});router.replace(`/zarn/business/invoices/${r.id}`);}
   catch(e){setErr((e as Error).message);setBusy('');}
   return;
  }
  await run('save',()=>bizApi({action:'invoice_save',id:invoice.id,contact_id:lead,...values()}),'Saved.');
 }
 const link=invoice?`${origin}/invoice/b/${invoice.public_token}`:'';
 return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent>
  <header className="zn-page-head zb-head"><div><h1><Link href="/zarn/business/invoices" className="zb-back" aria-label="Back to invoices"><ArrowLeft size={18}/></Link>{invoice?<>{invoice.number}<Badge i={invoice}/></>:'New invoice'}</h1>
   <p>{invoice?`${client?.company||client?.name||'Contact'} · ${money(Number(invoice.total),invoice.currency)}${Number(invoice.amount_paid)>0?` · ${money(Number(invoice.amount_paid),invoice.currency)} paid`:''}`:'Fill it in, save, then send it from here.'}</p></div>
   <div className="zb-acts">
    {invoice&&<>
     <a className="zn-btn" href={`/invoice/b/print/${invoice.id}`} target="_blank" rel="noreferrer"><Printer size={15}/>Print or PDF</a>
     {invoice.status!=='draft'&&<button type="button" className="zn-btn" onClick={()=>{void navigator.clipboard.writeText(link);setFlash('Client link copied.');}}><Copy size={15}/>Copy client link</button>}
     {(invoice.status==='draft'||invoice.status==='sent')&&<button type="button" className="zn-btn" onClick={()=>setSendOpen(true)}><Send size={15}/>{invoice.status==='draft'?'Send':'Send again'}</button>}
     {invoice.status==='sent'&&<button type="button" className="zn-btn is-primary" onClick={()=>setPayOpen(true)}><Wallet size={15}/>Record payment</button>}
    </>}
    {!locked&&<button type="button" className={`zn-btn${invoice?.status==='sent'?'':' is-primary'}`} disabled={!!busy} onClick={()=>void save()}>{busy==='save'?'Saving…':invoice?'Save':'Create invoice'}</button>}
   </div></header>
  {err&&<p className="zb-err" role="alert">{err}</p>}{flash&&<p className="zb-flash" role="status">{flash}</p>}
  <div className={`zb-inv${invoice?'':' is-one'}`}>
   <section className="zn-card zb-inv-main">
    <h3>Bill to</h3>
    {invoice?<select className="zn-input" value={lead} disabled={locked} onChange={e=>setLead(e.target.value)}>{clients.map(c=><option key={c.id} value={c.id}>{contactName(c)}</option>)}</select>:
     <><div className="zb-seg"><button type="button" className={!newClient?'is-on':''} onClick={()=>setNewClient(false)} disabled={!clients.length}>Existing contact</button><button type="button" className={newClient?'is-on':''} onClick={()=>setNewClient(true)}>New customer</button></div>
      {newClient?<div className="zn-form-row"><input className="zn-input" placeholder="Name" value={nc.name} onChange={e=>setNc({...nc,name:e.target.value})}/><input className="zn-input" type="email" placeholder="Email (to send it)" value={nc.email} onChange={e=>setNc({...nc,email:e.target.value})}/><input className="zn-input" placeholder="Company (optional)" value={nc.company} onChange={e=>setNc({...nc,company:e.target.value})}/><input className="zn-input" placeholder="Phone (optional)" value={nc.phone} onChange={e=>setNc({...nc,phone:e.target.value})}/></div>:
       <select className="zn-input" value={lead} onChange={e=>setLead(e.target.value)}><option value="">Choose a contact</option>{clients.map(c=><option key={c.id} value={c.id}>{contactName(c)}</option>)}</select>}</>}
    <div className="zb-three">
     <label className="zn-label">Currency<select className="zn-input" value={currency} disabled={locked} onChange={e=>{setCurrency(e.target.value);setBank('');}}>{currencies.map(c=><option key={c}>{c}</option>)}</select></label>
     <label className="zn-label">Issued<input className="zn-input" type="date" value={issue} disabled={locked} onChange={e=>setIssue(e.target.value)}/></label>
     <label className="zn-label">Due<input className="zn-input" type="date" value={dueOn} disabled={locked} onChange={e=>setDueOn(e.target.value)}/></label>
    </div>
    <h3>Items</h3>
    <div className="zb-items">
     <div className="zb-item is-head"><span>Description</span><span>Qty</span><span>Price</span><span>Amount</span><span/></div>
     {items.map((it,i)=><div key={i} className="zb-item">
      <input className="zn-input" value={it.description} disabled={locked} maxLength={500} placeholder="What you did or sold" onChange={e=>setItem(i,{description:e.target.value})} aria-label="Description"/>
      <input className="zn-input" inputMode="decimal" value={String(it.qty)} disabled={locked} onChange={e=>setItem(i,{qty:e.target.value.replace(/[^\d.]/g,'') as unknown as number})} aria-label="Quantity"/>
      <input className="zn-input" inputMode="decimal" value={String(it.unit_price)} disabled={locked} onChange={e=>setItem(i,{unit_price:e.target.value.replace(/[^\d.]/g,'') as unknown as number})} aria-label="Unit price"/>
      <b>{money((Number(it.qty)||0)*(Number(it.unit_price)||0),currency)}</b>
      {!locked&&<button type="button" className="zb-ic" aria-label="Remove line" onClick={()=>setItems(l=>l.length>1?l.filter((_,j)=>j!==i):[{description:'',qty:1,unit_price:0}])}><X size={15}/></button>}
     </div>)}
     {!locked&&<button type="button" className="zn-btn zb-addline" onClick={()=>setItems(l=>[...l,{description:'',qty:1,unit_price:0}])}><Plus size={15}/>Add line</button>}
    </div>
    <div className="zb-totals">
     <label>Discount<input className="zn-input" inputMode="decimal" value={discount} disabled={locked} onChange={e=>setDiscount(e.target.value)}/></label>
     <label>Tax %<input className="zn-input" inputMode="decimal" value={tax} disabled={locked} onChange={e=>setTax(e.target.value)}/></label>
     <p><span>Subtotal</span><b>{money(t.subtotal,currency)}</b></p>
     {t.tax>0&&<p><span>Tax</span><b>{money(t.tax,currency)}</b></p>}
     <p className="is-total"><span>Total</span><b>{money(t.total,currency)}</b></p>
    </div>
    <label className="zn-label">Notes for the client <small>optional, e.g. payment terms</small><textarea className="zn-input zb-area" value={notes} disabled={locked} maxLength={5000} onChange={e=>setNotes(e.target.value)}/></label>
    {accts.length>0&&<label className="zn-label">Pay into<select className="zn-input" value={bank||pickAccount(accounts,currency)?.id||''} disabled={locked} onChange={e=>setBank(e.target.value)}>{accts.map(a=><option key={a.id} value={a.id}>{a.bank} · {a.account_number}</option>)}</select></label>}
   </section>
   {invoice&&<aside className="zb-inv-side">
    <section className="zn-card"><h3>Payments</h3>
     {payments.length?<ul className="zb-rows">{payments.map(p=><li key={p.id}><span className="zb-main"><b>{money(Number(p.amount),invoice.currency)}</b><small>{fmtDate(p.paid_on)} · {p.method}{Number((p as {wht_amount?:number}).wht_amount??0)>0?` · ${money(Number((p as {wht_amount?:number}).wht_amount),invoice.currency)} WHT withheld`:''}{p.note?` · ${p.note}`:''}</small></span>
      <button type="button" className="zb-ic" aria-label="Delete payment" onClick={async()=>{if(await confirm({title:'Delete this payment?',confirm:'Delete',danger:true}))void run('pay',()=>bizApi({action:'payment_delete',id:p.id}));}}><Trash2 size={15}/></button></li>)}</ul>:<p className="zn-note">No payments recorded yet.</p>}
     {invoice.status==='sent'&&<button type="button" className="zn-btn" onClick={()=>setPayOpen(true)}><Wallet size={15}/>Record payment</button>}
    </section>
    <section className="zn-card"><h3>More</h3>
     <div className="zb-more">
      {invoice.status==='draft'&&<button type="button" className="zn-btn" onClick={()=>void run('sent',()=>bizApi({action:'invoice_status',id:invoice.id,to:'sent'}),'Marked as sent.')}><Check size={15}/>Mark as sent (sent another way)</button>}
      <button type="button" className="zn-btn" onClick={()=>void run('dup',async()=>{const r=await bizApi<{id:string}>({action:'invoice_duplicate',id:invoice.id});router.push(`/zarn/business/invoices/${r.id}`);})}><CopyPlus size={15}/>Duplicate</button>
      {invoice.status==='void'?<button type="button" className="zn-btn" onClick={()=>void run('reopen',()=>bizApi({action:'invoice_status',id:invoice.id,to:'reopen'}),'Reopened.')}><RotateCcw size={15}/>Reopen</button>:
       invoice.status!=='paid'&&<button type="button" className="zn-btn" onClick={async()=>{if(await confirm({title:'Void this invoice?',message:'The client link will show it as void.',confirm:'Void',danger:true}))void run('void',()=>bizApi({action:'invoice_status',id:invoice.id,to:'void'}),'Voided.');}}><Ban size={15}/>Void</button>}
      {(invoice.status==='draft'||invoice.status==='void')&&<button type="button" className="zn-btn zb-danger-text" onClick={async()=>{if(await confirm({title:`Delete ${invoice.number}?`,message:'This can’t be undone.',confirm:'Delete',danger:true}))void run('del',async()=>{await bizApi({action:'invoice_delete',id:invoice.id});router.replace('/zarn/business/invoices');});}}><Trash2 size={15}/>Delete</button>}
     </div>
    </section>
   </aside>}
  </div>
  {payOpen&&invoice&&<PaymentDialog invoice={invoice} onClose={()=>setPayOpen(false)} onSave={v=>run('pay',async()=>{await bizApi({action:'payment_add',invoice_id:invoice.id,...v});setPayOpen(false);},'Payment recorded.')}/>}
  {sendOpen&&invoice&&<SendDialog email={client?.email??''} emailReady={emailReady} onClose={()=>setSendOpen(false)} onSend={m=>run('send',async()=>{await bizApi({action:'invoice_send',id:invoice.id,...(m?{message:m}:{})});setSendOpen(false);},`Sent to ${client?.email}.`)}/>}
 </div></div>;
}

function PaymentDialog({invoice,onClose,onSave}:{invoice:Invoice;onClose:()=>void;onSave:(v:{amount:number;paid_on:string;method:string;note?:string;book_id?:string;wht_amount?:number})=>Promise<void>}){
 const left=Math.max(0,Number(invoice.total)-Number(invoice.amount_paid));
 const [amount,setAmount]=useState(String(left)),[paid,setPaid]=useState(lagosToday()),[method,setMethod]=useState(paymentMethods[0]),[note,setNote]=useState(''),[busy,setBusy]=useState(false);
 const [books,setBooks]=useState<Book[]>([]),[book,setBook]=useState(''),[wht,setWht]=useState('');
 useEffect(()=>{void finApi<{books:Book[]}>({action:'books'}).then(d=>{const l=d.books.filter(b=>!b.archived_at&&b.currency===invoice.currency);setBooks(l);setBook(l[0]?.id??'');}).catch(()=>{});},[invoice.currency]);
 // Withholding tax: the client keeps part and pays the rest, so what landed is the amount minus the WHT.
 const w=Number(wht.replace(/,/g,''))||0;
 return <Modal title="Record a payment" onClose={onClose}><form className="zn-modal-body" onSubmit={async e=>{e.preventDefault();setBusy(true);await onSave({amount:Number(amount.replace(/,/g,'')),paid_on:paid,method,...(note.trim()?{note:note.trim()}:{}),...(books.length?{book_id:book,wht_amount:w}:{})});setBusy(false);}}>
  <p className="zn-note">{money(left,invoice.currency)} is still owed on {invoice.number}.</p>
  <div className="zn-form-row"><label className="zn-label">Amount ({invoice.currency})<input className="zn-input" inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} autoFocus/></label>
   <label className="zn-label">Paid on<input className="zn-input" type="date" value={paid} onChange={e=>setPaid(e.target.value)}/></label></div>
  <div className="zn-form-row"><label className="zn-label">Method<select className="zn-input" value={method} onChange={e=>setMethod(e.target.value)}>{paymentMethods.map(m=><option key={m}>{m}</option>)}</select></label>
   {books.length>0&&<label className="zn-label">Landed in<select className="zn-input" value={book} onChange={e=>setBook(e.target.value)}>{books.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}</div>
  {books.length>0&&<label className="zn-label">Withholding tax deducted <small>optional; the amount above is what actually landed</small>
   <span className="zf-inline"><input className="zn-input" inputMode="decimal" value={wht} onChange={e=>setWht(e.target.value)} placeholder="0"/>{[5,10].map(r=><button key={r} type="button" className="zn-btn" onClick={()=>{const a=Number(amount.replace(/,/g,''))||0;const tw=Math.round(a*r/(100-r)*100)/100;setWht(String(tw));}}>{r}%</button>)}</span></label>}
  {w>0&&<p className="zn-note">Counts as {money((Number(amount.replace(/,/g,''))||0)+w,invoice.currency)} paid on the invoice: {money(Number(amount.replace(/,/g,''))||0,invoice.currency)} received and {money(w,invoice.currency)} withheld.</p>}
  <label className="zn-label">Note <small>optional</small><input className="zn-input" value={note} maxLength={500} onChange={e=>setNote(e.target.value)} placeholder="e.g. transfer reference"/></label>
  <div className="zn-modal-foot"><button type="button" className="zn-btn" onClick={onClose}>Cancel</button><button type="submit" className="zn-btn is-primary" disabled={busy}>{busy?'Saving…':'Record payment'}</button></div>
 </form></Modal>;
}

function SendDialog({email,emailReady,onClose,onSend}:{email:string;emailReady:boolean;onClose:()=>void;onSend:(message:string)=>Promise<void>}){
 const [m,setM]=useState(''),[busy,setBusy]=useState(false);
 return <Modal title="Send invoice" onClose={onClose}>
  {emailReady?<form className="zn-modal-body" onSubmit={async e=>{e.preventDefault();setBusy(true);await onSend(m.trim());setBusy(false);}}>
   <p className="zn-note">We’ll email <b>{email||'this contact'}</b> a link to view and pay this invoice.</p>
   <label className="zn-label">Message <small>optional</small><textarea className="zn-input zb-area" value={m} maxLength={5000} onChange={e=>setM(e.target.value)} placeholder="Hi, here’s the invoice for this month’s work."/></label>
   <div className="zn-modal-foot"><button type="button" className="zn-btn" onClick={onClose}>Cancel</button><button type="submit" className="zn-btn is-primary" disabled={busy||!email}><Send size={15}/>{busy?'Sending…':'Send'}</button></div>
  </form>:<div className="zn-modal-body"><p className="zn-note">Email isn’t set up on this site yet. Use “Mark as sent” under More, then copy the client link and share it.</p><div className="zn-modal-foot"><button type="button" className="zn-btn" onClick={onClose}>OK</button></div></div>}
 </Modal>;
}
