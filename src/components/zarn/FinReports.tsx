'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {BarChart3,Download,Landmark,LineChart,Receipt,Scale,TrendingUp} from 'lucide-react';
import {money} from '@/lib/crm';
import {csv} from '@/lib/biz';
import {monthsBetween,periodRange,periods,shortMonth,type Book,type Period} from '@/lib/fin';
import {lagosToday,fmtDay} from '@/lib/zarn-care';
import {finApi} from './BizMoney';
import {KindIcon} from './FinBooks';

type Row={direction:'in'|'out';amount:number;currency:string;paid_on:string;category:string;book_id:string|null;tax:number;wht:number;bill:boolean};
type Inv={id:string;number:string;currency:string;issue_date:string;total:number;paid:number;tax:number;client:string};
type Tab='cash'|'pl'|'books'|'trends'|'tax';
const TABS:[Tab,string,typeof BarChart3][]=[['cash','Cash flow',BarChart3],['pl','Profit & loss',Scale],['books','Books',Landmark],['trends','Trends',LineChart],['tax','Tax',Receipt]];
const sum=(l:{amount:number}[])=>l.reduce((a,r)=>a+r.amount,0);
const pct=(a:number,b:number)=>b?`${Math.round(a/b*100)}%`:'–';
function group(l:Row[]){const m=new Map<string,number>();for(const r of l)m.set(r.category,(m.get(r.category)??0)+r.amount);return [...m.entries()].map(([k,v])=>({k,v})).sort((a,b)=>b.v-a.v);}

// Finance reports, Manaa-style: cash flow, profit and loss, books, trends and tax for any period. Moves between books are left out.
export default function FinReports(){
 const today=lagosToday();
 const [tab,setTab]=useState<Tab>('cash'),[period,setPeriod]=useState<Period>('12m'),[custom,setCustom]=useState<[string,string]>(periodRange('month',today));
 const [from,to]=period==='custom'?custom:periodRange(period,today);
 const [data,setData]=useState<{rows:Row[];invoiced:Inv[];books:Book[]}|null>(null),[err,setErr]=useState(''),[cur,setCur]=useState('NGN');
 const load=useCallback(async()=>{setData(null);try{const d=await finApi<{rows:Row[];invoiced:Inv[];books:Book[]}>({action:'report',from,to});setData(d);setErr('');}catch(e){setErr((e as Error).message);setData({rows:[],invoiced:[],books:[]});}},[from,to]);
 useEffect(()=>{void (async()=>{await load();})();},[load]);
 const curs=useMemo(()=>{const s=new Set<string>(['NGN']);for(const r of data?.rows??[])s.add(r.currency);for(const b of data?.books??[])s.add(b.currency);return [...s];},[data]);
 const rows=(data?.rows??[]).filter(r=>r.currency===cur),inv=(data?.invoiced??[]).filter(i=>i.currency===cur),books=(data?.books??[]).filter(b=>b.currency===cur);
 const ins=rows.filter(r=>r.direction==='in'),outs=rows.filter(r=>r.direction==='out'),tIn=sum(ins),tOut=sum(outs);
 const months=monthsBetween(from,to);
 const byMonth=months.map(m=>{const i=sum(ins.filter(r=>r.paid_on.startsWith(m))),o=sum(outs.filter(r=>r.paid_on.startsWith(m)));return {m,i,o,n:i-o};});
 const m$=(n:number)=>money(n,cur),s$=(n:number)=>n<0?`−${money(-n,cur)}`:money(n,cur);

 function exportCsv(){
  let out:(string|number)[][]=[];
  if(tab==='cash'){let run=0;out=[['Month','Money in','Money out','Net','Running total'],...byMonth.map(r=>{run+=r.n;return [r.m,r.i,r.o,r.n,run];})];}
  else if(tab==='pl')out=[['Type','Category','Amount'],...group(ins).map(g=>['Income',g.k,g.v]),...group(outs).map(g=>['Expense',g.k,g.v]),['','Net profit',tIn-tOut]];
  else if(tab==='books')out=[['Book','Money in (period)','Money out (period)','Balance now'],...books.map(b=>[b.name,sum(ins.filter(r=>r.book_id===b.id)),sum(outs.filter(r=>r.book_id===b.id)),b.balance])];
  else if(tab==='trends'){const cats=group(outs).map(g=>g.k);out=[['Category',...months],...cats.map(c=>[c,...months.map(m=>sum(outs.filter(r=>r.category===c&&r.paid_on.startsWith(m))))])];}
  else out=[['Item','Amount'],['VAT on invoices issued',sum(inv.map(i=>({amount:i.tax})))],['VAT in payments received',sum(ins.map(r=>({amount:r.tax})))],['VAT paid on expenses',sum(outs.map(r=>({amount:r.tax})))],['Withholding tax deducted by clients',sum(ins.map(r=>({amount:r.wht})))],['Taxes & fees paid',sum(outs.filter(r=>r.category==='Taxes & fees'))]];
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv(out)],{type:'text/csv'}));a.download=`zarn-${tab}-${from}-to-${to}.csv`;a.click();URL.revokeObjectURL(a.href);
 }

 const bars=(l:typeof byMonth)=>{const max=Math.max(1,...l.map(r=>Math.max(r.i,r.o)));
  return <><div className="zf-bars">{l.map(r=><div key={r.m} title={`${shortMonth(r.m)}: in ${m$(r.i)}, out ${m$(r.o)}, net ${s$(r.n)}`}><span><i className="is-in" style={{height:`${r.i/max*100}%`}}/><i className="is-out" style={{height:`${r.o/max*100}%`}}/></span><small>{shortMonth(r.m)}</small></div>)}</div>
   <div className="zf-legend"><span><i className="is-in"/>Money in</span><span><i className="is-out"/>Money out</span></div></>;};
 const catBars=(l:{k:string;v:number}[],total:number,kind:'in'|'out')=>{const max=Math.max(1,...l.map(g=>g.v));
  return l.length?<div className="zb-cats">{l.map(g=><div key={g.k}><span><b>{g.k}</b><small>{m$(g.v)} · {pct(g.v,total)}</small></span><i><em className={kind==='in'?'is-in':''} style={{width:`${Math.max(3,g.v/max*100)}%`}}/></i></div>)}</div>:<p className="zn-note">Nothing recorded for this period.</p>;};

 return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent>
  <header className="zn-page-head zb-head"><div><h1><TrendingUp size={20}/>Reports</h1><p>{fmtDay(from)} to {fmtDay(to)}. Cash basis: money counts when it lands or leaves a book. Moves between books aren’t counted.</p></div>
   <div className="zb-acts">
    <select className="zn-input zb-month" value={period} onChange={e=>setPeriod(e.target.value as Period)} aria-label="Period">{periods.map(p=><option key={p.key} value={p.key}>{p.label}</option>)}</select>
    {period==='custom'&&<><input type="date" className="zn-input zb-month" value={custom[0]} max={custom[1]} onChange={e=>setCustom([e.target.value,custom[1]])} aria-label="From"/><input type="date" className="zn-input zb-month" value={custom[1]} min={custom[0]} onChange={e=>setCustom([custom[0],e.target.value])} aria-label="To"/></>}
    {curs.length>1&&<select className="zn-input zb-month" value={cur} onChange={e=>setCur(e.target.value)} aria-label="Currency">{curs.map(c=><option key={c}>{c}</option>)}</select>}
    <button type="button" className="zn-btn" onClick={exportCsv} disabled={!data}><Download size={15}/>CSV</button>
   </div></header>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  <div className="zn-crm-stats">
   <div><small>Money in</small><b className="zb-in">{m$(tIn)}</b><span>{ins.length} payments</span></div>
   <div><small>Money out</small><b className="zb-out">{m$(tOut)}</b><span>{outs.length} expenses and bills</span></div>
   <div><small>Net</small><b className={tIn-tOut<0?'zb-out':''}>{s$(tIn-tOut)}</b><span>margin {pct(tIn-tOut,tIn)}</span></div>
   <div><small>Average spend a month</small><b>{m$(tOut/Math.max(1,months.length))}</b><span>over {months.length} month{months.length===1?'':'s'}</span></div>
  </div>
  <div className="zf-tabs zb-pad-x">{TABS.map(([k,l,I])=><button key={k} type="button" className={tab===k?'is-on':''} onClick={()=>setTab(k)}><I size={15}/>{l}</button>)}</div>
  {!data?<p className="zn-note zb-pad">Loading…</p>:<>
   {tab==='cash'&&<><section className="zn-card zb-pad"><h3>Money in and out, month by month</h3>{bars(byMonth)}</section>
    <section className="zn-card zb-pad"><div className="zf-table" data-lenis-prevent><table><thead><tr><th>Month</th><th className="is-num">In</th><th className="is-num">Out</th><th className="is-num">Net</th><th className="is-num">Running total</th></tr></thead>
     <tbody>{(()=>{let run=0;return byMonth.map(r=>{run+=r.n;return <tr key={r.m}><td>{new Date(`${r.m}-01T12:00:00Z`).toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'})}</td><td className="is-num zb-in">{m$(r.i)}</td><td className="is-num zb-out">{m$(r.o)}</td><td className={`is-num${r.n<0?' zb-out':''}`}>{s$(r.n)}</td><td className={`is-num${run<0?' zb-out':''}`}>{s$(run)}</td></tr>;});})()}</tbody>
     <tfoot><tr><td>Total</td><td className="is-num zb-in">{m$(tIn)}</td><td className="is-num zb-out">{m$(tOut)}</td><td className="is-num">{s$(tIn-tOut)}</td><td/></tr></tfoot></table></div></section></>}
   {tab==='pl'&&<div className="zf-two">
    <section className="zn-card"><h3>Income<small className="zf-count">{m$(tIn)}</small></h3>{catBars(group(ins),tIn,'in')}</section>
    <section className="zn-card"><h3>Expenses<small className="zf-count">{m$(tOut)}</small></h3>{catBars(group(outs),tOut,'out')}</section>
    <section className="zn-card zf-span"><div className="zf-pl">
     <div><small>Income</small><b className="zb-in">{m$(tIn)}</b></div><span>−</span><div><small>Expenses</small><b className="zb-out">{m$(tOut)}</b></div><span>=</span>
     <div><small>{tIn-tOut<0?'Loss':'Profit'}</small><b className={tIn-tOut<0?'zb-out':''}>{s$(tIn-tOut)}</b></div></div>
     <p className="zn-note">Invoiced in this period: {m$(sum(inv.map(i=>({amount:i.total}))))} across {inv.length} invoice{inv.length===1?'':'s'}, of which {m$(sum(inv.map(i=>({amount:Math.max(0,i.total-i.paid)}))))} is still unpaid.</p></section>
   </div>}
   {tab==='books'&&<section className="zn-card zb-pad">{!books.length?<p className="zn-note">No {cur} books yet. <Link href="/zarn/business/books">Add one in Books.</Link></p>:
    <div className="zf-table" data-lenis-prevent><table><thead><tr><th>Book</th><th className="is-num">In this period</th><th className="is-num">Out this period</th><th className="is-num">Net</th><th className="is-num">Balance now</th></tr></thead>
     <tbody>{books.map(b=>{const i=sum(ins.filter(r=>r.book_id===b.id)),o=sum(outs.filter(r=>r.book_id===b.id));return <tr key={b.id}>
      <td><Link href={`/zarn/business/books/${b.id}`} className="zf-cell-book"><span className="zf-book-ic is-xs" style={{background:b.color}}><KindIcon kind={b.kind} size={12}/></span><b>{b.name}</b>{b.archived_at&&<small> · archived</small>}</Link></td>
      <td className="is-num zb-in">{m$(i)}</td><td className="is-num zb-out">{m$(o)}</td><td className={`is-num${i-o<0?' zb-out':''}`}>{s$(i-o)}</td><td className={`is-num${b.balance<0?' zb-out':''}`}><b>{s$(b.balance)}</b></td></tr>;})}</tbody>
     <tfoot><tr><td>All books</td><td className="is-num zb-in">{m$(sum(ins.filter(r=>books.some(b=>b.id===r.book_id))))}</td><td className="is-num zb-out">{m$(sum(outs.filter(r=>books.some(b=>b.id===r.book_id))))}</td><td/><td className="is-num"><b>{s$(books.reduce((a,b)=>a+b.balance,0))}</b></td></tr></tfoot></table></div>}
    {rows.some(r=>!r.book_id)&&<p className="zn-note">{m$(sum(rows.filter(r=>!r.book_id)))} in this period isn’t in any book yet.</p>}</section>}
   {tab==='trends'&&(()=>{const cats=group(outs).slice(0,10),max=Math.max(1,...cats.flatMap(c=>months.map(m=>sum(outs.filter(r=>r.category===c.k&&r.paid_on.startsWith(m))))));
    const half=Math.floor(months.length/2),early=months.slice(0,half),late=months.slice(half);
    return <><section className="zn-card zb-pad"><h3>Where spending goes, month by month</h3>{!cats.length?<p className="zn-note">No spending in this period.</p>:
     <div className="zf-table" data-lenis-prevent><table className="zf-heat"><thead><tr><th>Category</th>{months.map(m=><th key={m} className="is-num">{shortMonth(m)}</th>)}<th className="is-num">Total</th></tr></thead>
      <tbody>{cats.map(c=><tr key={c.k}><td>{c.k}</td>{months.map(m=>{const v=sum(outs.filter(r=>r.category===c.k&&r.paid_on.startsWith(m)));return <td key={m} className="is-num" style={v?{background:`color-mix(in srgb,#dc2626 ${Math.round(15+60*v/max)}%,var(--z-panel))`,color:v/max>0.55?'#fff':undefined}:undefined}>{v?money(v,cur).replace(/\.00$/,''):''}</td>;})}<td className="is-num"><b>{m$(c.v)}</b></td></tr>)}</tbody></table></div>}</section>
     {months.length>=2&&cats.length>0&&<section className="zn-card zb-pad"><h3>Rising and falling</h3><p className="zn-note">Average a month in the second half of this period against the first half.</p>
      <ul className="zb-rows">{cats.map(c=>{const a=sum(outs.filter(r=>r.category===c.k&&early.some(m=>r.paid_on.startsWith(m))))/Math.max(1,early.length),b=sum(outs.filter(r=>r.category===c.k&&late.some(m=>r.paid_on.startsWith(m))))/Math.max(1,late.length),d=b-a;
       return <li key={c.k}><span className="zb-main"><b>{c.k}</b><small>{m$(a)} → {m$(b)} a month</small></span><span className={`zb-amt ${d>0?'zb-out':d<0?'zb-in':''}`}>{d===0?'No change':`${d>0?'+':'−'}${m$(Math.abs(d))}${a?` (${d>0?'+':'−'}${Math.round(Math.abs(d)/a*100)}%)`:''}`}</span></li>;})}</ul></section>}</>;})()}
   {tab==='tax'&&(()=>{const vatOut=sum(inv.map(i=>({amount:i.tax}))),vatGot=sum(ins.map(r=>({amount:r.tax}))),vatIn=sum(outs.map(r=>({amount:r.tax}))),wht=sum(ins.map(r=>({amount:r.wht}))),fees=sum(outs.filter(r=>/tax/i.test(r.category)));
    return <><div className="zf-two">
     <section className="zn-card"><h3>VAT</h3><dl className="zf-dl">
      <dt>VAT on invoices issued</dt><dd>{m$(vatOut)}</dd>
      <dt>VAT inside payments received</dt><dd>{m$(vatGot)}</dd>
      <dt>VAT paid on expenses and bills</dt><dd>−{m$(vatIn)}</dd>
      <dt><b>VAT to remit (invoices issued minus VAT paid)</b></dt><dd><b className={vatOut-vatIn<0?'zb-in':''}>{s$(vatOut-vatIn)}</b></dd></dl>
      <p className="zn-note">Set the tax rate on each invoice, and fill in “VAT included” when you record an expense or pay a bill, so this stays accurate.</p></section>
     <section className="zn-card"><h3>Withholding tax and other taxes</h3><dl className="zf-dl">
      <dt>WHT deducted by clients</dt><dd>{m$(wht)}</dd>
      <dt>Taxes and fees paid</dt><dd>{m$(fees)}</dd></dl>
      <p className="zn-note">WHT clients deduct can be set against your company income tax. Ask each client for the credit note and keep it with the payment.</p></section></div>
     {inv.length>0&&<section className="zn-card zb-pad"><h3>Invoices with VAT in this period</h3><div className="zf-table" data-lenis-prevent><table><thead><tr><th>Invoice</th><th>Client</th><th>Issued</th><th className="is-num">Total</th><th className="is-num">VAT</th></tr></thead>
      <tbody>{inv.filter(i=>i.tax>0).map(i=><tr key={i.id}><td><Link href={`/zarn/business/invoices/${i.id}`} className="zb-plain"><b>{i.number}</b></Link></td><td>{i.client}</td><td>{fmtDay(i.issue_date)}</td><td className="is-num">{m$(i.total)}</td><td className="is-num">{m$(i.tax)}</td></tr>)}</tbody></table>
      {!inv.some(i=>i.tax>0)&&<p className="zn-note">None of the invoices issued in this period have a tax rate set.</p>}</div></section>}</>;})()}
  </>}
 </div></div>;
}
