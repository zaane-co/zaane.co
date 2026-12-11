'use client';
import {useMemo,useState} from 'react';
import {FileUp,Undo2} from 'lucide-react';
import {money} from '@/lib/crm';
import {catNames,TRANSFER,type Book,type Category} from '@/lib/fin';
import {extractPdfPages,parseBankStatementPdf,parseNigerianDate,statementBanks,type BankId} from '@/lib/fin-statement-pdf';
import {Modal} from './Dialogs';
import {finApi} from './BizMoney';

type Row={date:string;description:string;amount:number;direction:'in'|'out';category:string;keep:boolean};
type Grid={head:string[];body:string[][]};
type Map={date:number;desc:number;inn:number;out:number;amount:number};

// A first guess at the category from the narration; the person can change any of them before importing.
const RULES:[RegExp,string,'in'|'out'|'any'][]=[
 [/\b(sms|stamp ?duty|commission|charges?|fee|maintenance|vat on|cot)\b/i,'Bank charges','out'],
 [/\b(airtime|data|mtn|glo|airtel|9mobile|internet|spectranet|starlink)\b/i,'Internet & phone','out'],
 [/\b(salary|salaries|payroll|wages?)\b/i,'Salaries','out'],
 [/\b(uber|bolt|fuel|petrol|diesel|transport)\b/i,'Transport','out'],
 [/\b(rent|nepa|phcn|ekedc|ikedc|electricity|dstv|gotv)\b/i,'Rent & utilities','out'],
 [/\b(google|figma|notion|vercel|github|aws|adobe|canva|apple\.com|microsoft|zoho|slack|openai)\b/i,'Software','out'],
 [/\b(facebook|meta|instagram|ads?|tiktok|linkedin)\b/i,'Marketing','out'],
 [/\b(tax|firs|lirs|wht|paye)\b/i,'Taxes & fees','out'],
 [/\b(refund|reversal|reversed)\b/i,'Refund','in'],
 [/\b(interest)\b/i,'Other income','in'],
];
const guess=(desc:string,d:'in'|'out',allowed:string[])=>{for(const [re,cat,dir] of RULES)if((dir==='any'||dir===d)&&re.test(desc)&&allowed.includes(cat))return cat;return '';};
const num=(s:string)=>{const neg=/^\(.*\)$/.test(s.trim())||/^-/.test(s.trim())||/\bDR\b/i.test(s);const n=parseFloat(s.replace(/[^0-9.]/g,''));return Number.isFinite(n)?(neg?-n:n):0;};
const find=(head:string[],re:RegExp)=>head.findIndex(h=>re.test(h));
function autoMap(head:string[]):Map{
 return {date:find(head,/date|time/i),desc:find(head,/narration|description|details|remark|particular|memo|reference/i),
  inn:find(head,/credit|money ?in|deposit|inflow|received|lodg/i),out:find(head,/debit|money ?out|withdraw|outflow|paid|spent/i),amount:find(head,/^amount$|amount\s*\(|value/i)};
}
// A stable reference for each statement line, so importing the same statement again adds nothing.
async function ref(r:Row,n:number){const b=new TextEncoder().encode(`${r.date}|${r.direction}|${r.amount.toFixed(2)}|${r.description.toLowerCase().replace(/\s+/g,' ')}|${n}`);
 const h=await crypto.subtle.digest('SHA-1',b);return 'st:'+[...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('');}

// Bank statement into a book: PDFs from the banks Manaa reads (Access, GTBank, Kuda, Moniepoint, OPay, PocketApp, Sterling),
// or any CSV or Excel export. Nothing is saved until the rows have been checked.
export default function FinImport({book,categories,onClose,onDone}:{book:Book;categories:Category[];onClose:()=>void;onDone:()=>void}){
 const [bank,setBank]=useState<BankId|''>(''),[rows,setRows]=useState<Row[]|null>(null),[grid,setGrid]=useState<Grid|null>(null),[map,setMap]=useState<Map|null>(null),[found,setFound]=useState('');
 const [busy,setBusy]=useState(''),[err,setErr]=useState(''),[done,setDone]=useState<{added:number;skipped:number;refs:string[]}|null>(null);
 const ins=catNames(categories,'in').filter(c=>c!==TRANSFER),outs=catNames(categories,'out').filter(c=>c!==TRANSFER);
 const label=(d:'in'|'out',desc:string)=>guess(desc,d,d==='in'?ins:outs);

 async function pick(file:File|undefined){
  if(!file)return;setErr('');setRows(null);setGrid(null);setFound('');setBusy('Reading the statement…');
  try{
   if(/\.pdf$/i.test(file.name)||file.type==='application/pdf'){
    const res=parseBankStatementPdf(await extractPdfPages(file),bank||undefined);
    if(!res.rows.length)throw new Error(`No transactions found${res.bank&&res.bank!=='Unknown Bank'?` in this ${res.bank} statement`:''}. Pick the bank above and try again, or export the statement as CSV or Excel.`);
    setFound(res.bank);
    setRows(res.rows.map(r=>{const d=r.type==='credit'?'in' as const:'out' as const;return {date:r.date,description:r.description.slice(0,160),amount:Math.abs(r.amount),direction:d,category:label(d,r.description),keep:r.amount!==0&&!!r.date};}));
   }else{
    const X=await import('xlsx');const wb=X.read(await file.arrayBuffer(),{type:'array'});const ws=wb.Sheets[wb.SheetNames[0]];
    const all=(X.utils.sheet_to_json(ws,{header:1,raw:false,defval:''}) as unknown[][]).map(r=>r.map(c=>String(c??'').trim())).filter(r=>r.some(Boolean));
    // The header is the first row that names a date column; anything above it (bank name, account details) is skipped.
    const at=all.findIndex(r=>r.some(c=>/date/i.test(c)));if(at<0)throw new Error('Couldn’t find a row with a Date column in that file.');
    const g={head:all[at],body:all.slice(at+1)};setGrid(g);setMap(autoMap(g.head));
   }
  }catch(e){setErr((e as Error).message||'Couldn’t read that file.');}
  setBusy('');
 }
 // Turn the sheet into rows once the columns are known.
 const fromGrid=useMemo(()=>{if(!grid||!map||map.date<0)return null;
  const out:Row[]=[];
  for(const r of grid.body){
   const date=parseNigerianDate(r[map.date]??'');if(!date)continue;
   let amount=0,dir:'in'|'out'='out';
   if(map.inn>=0||map.out>=0){const i=map.inn>=0?Math.abs(num(r[map.inn]??'')):0,o=map.out>=0?Math.abs(num(r[map.out]??'')):0;if(i>0){amount=i;dir='in';}else if(o>0){amount=o;dir='out';}}
   else if(map.amount>=0){const v=num(r[map.amount]??'');amount=Math.abs(v);dir=v<0?'out':'in';}
   if(!(amount>0))continue;
   const description=(map.desc>=0?r[map.desc]:'')?.slice(0,160)??'';
   out.push({date,description,amount,direction:dir,category:label(dir,description),keep:true});
  }
  return out;
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[grid,map]);
 const list=rows??fromGrid??[];
 const setRow=(i:number,p:Partial<Row>)=>{const base=rows??fromGrid??[];setRows(base.map((r,j)=>j===i?{...r,...p}:r));};
 const kept=list.filter(r=>r.keep),tIn=kept.filter(r=>r.direction==='in').reduce((a,r)=>a+r.amount,0),tOut=kept.filter(r=>r.direction==='out').reduce((a,r)=>a+r.amount,0);
 const range=kept.length?[kept.reduce((a,r)=>r.date<a?r.date:a,kept[0].date),kept.reduce((a,r)=>r.date>a?r.date:a,kept[0].date)]:null;

 async function save(){
  setErr('');setBusy('Importing…');
  try{
   const seen=new globalThis.Map<string,number>(),payload=[];
   for(const r of kept){const k=`${r.date}|${r.direction}|${r.amount}|${r.description}`,n=(seen.get(k)??0)+1;seen.set(k,n);
    payload.push({date:r.date,description:r.description,amount:Math.round(r.amount*100)/100,direction:r.direction,category:r.category,ref:await ref(r,n)});}
   const d=await finApi<{added:number;skipped:number;refs:string[]}>({action:'import',book_id:book.id,rows:payload});
   setDone(d);onDone();
  }catch(e){setErr((e as Error).message);}
  setBusy('');
 }
 async function undo(){if(!done)return;setBusy('Undoing…');try{await finApi({action:'import_undo',book_id:book.id,refs:done.refs});onDone();onClose();}catch(e){setErr((e as Error).message);setBusy('');}}

 if(done)return <Modal title="Statement imported" onClose={onClose}><div className="zn-modal-body">
  <p className="zb-flash-in">{done.added} {done.added===1?'line was':'lines were'} added to {book.name}.{done.skipped>0?` ${done.skipped} were already here from an earlier import and were skipped.`:''}</p>
  <p className="zn-note">Check the balance against your bank. If something looks wrong, undo this import and try again.</p>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  <div className="zn-modal-foot">{done.added>0&&<button type="button" className="zn-btn zb-left" onClick={()=>void undo()} disabled={!!busy}><Undo2 size={15}/>{busy||'Undo import'}</button>}<button type="button" className="zn-btn is-primary" onClick={onClose}>Done</button></div>
 </div></Modal>;

 const col=(k:keyof Map,l:string)=>grid&&map&&<label className="zn-label">{l}<select className="zn-input" value={map[k]} onChange={e=>{setRows(null);setMap({...map,[k]:Number(e.target.value)});}}><option value={-1}>None</option>{grid.head.map((h,i)=><option key={i} value={i}>{h||`Column ${i+1}`}</option>)}</select></label>;
 return <Modal title={`Import a statement into ${book.name}`} wide onClose={onClose}><div className="zn-modal-body">
  {!list.length&&!grid&&<>
   <p className="zn-note">Upload the statement PDF from your bank app, or a CSV or Excel export. You’ll see every line before anything is saved, and lines already imported are skipped.</p>
   <label className="zn-label">Bank <small>for PDFs</small><select className="zn-input" value={bank} onChange={e=>setBank(e.target.value as BankId|'')}><option value="">Work it out from the PDF</option>{statementBanks.map(b=><option key={b.id} value={b.id}>{b.label}</option>)}</select></label>
  </>}
  <label className="zb-drop"><input type="file" accept="application/pdf,.pdf,.csv,.xlsx,.xls,text/csv" onChange={e=>void pick(e.target.files?.[0])} disabled={!!busy}/><FileUp size={16}/>{busy||(list.length||grid?'Choose a different file':'Choose the statement (PDF, CSV or Excel)')}</label>
  {grid&&map&&<div className="zb-map">{col('date','Date')}{col('desc','Description')}{col('inn','Money in (credit)')}{col('out','Money out (debit)')}{col('amount','Amount, if one column')}</div>}
  {found&&<p className="zn-note">Read as a {found} statement.</p>}
  {list.length>0&&<>
   <div className="zf-imp-sum"><span><b>{kept.length}</b> of {list.length} lines</span>{range&&<span>{range[0]} to {range[1]}</span>}<span className="zb-in">+{money(tIn,book.currency)}</span><span className="zb-out">−{money(tOut,book.currency)}</span>
    <button type="button" className="zb-linkbtn" onClick={()=>setRows(list.map(r=>({...r,keep:!kept.length||kept.length<list.length})))}>{kept.length===list.length?'Untick all':'Tick all'}</button></div>
   <div className="zf-imp" data-lenis-prevent><table><thead><tr><th/><th>Date</th><th>Description</th><th>Category</th><th className="is-num">Amount</th></tr></thead>
    <tbody>{list.map((r,i)=><tr key={i} className={r.keep?'':'is-off'}>
     <td><input type="checkbox" checked={r.keep} onChange={e=>setRow(i,{keep:e.target.checked})} aria-label="Import this line"/></td>
     <td>{r.date}</td><td title={r.description}>{r.description||'No description'}</td>
     <td><select value={r.category} onChange={e=>setRow(i,{category:e.target.value})}><option value="">No category</option>{(r.direction==='in'?ins:outs).map(c=><option key={c}>{c}</option>)}</select></td>
     <td className={`is-num ${r.direction==='in'?'zb-in':'zb-out'}`}>{r.direction==='in'?'+':'−'}{money(r.amount,book.currency)}</td></tr>)}</tbody></table></div>
  </>}
  {grid&&map&&!list.length&&<p className="zn-note">{map.date<0?'Pick the Date column.':'No lines with a date and an amount yet. Check the columns above.'}</p>}
  {err&&<p className="zb-err" role="alert">{err}</p>}
  <div className="zn-modal-foot"><button type="button" className="zn-btn" onClick={onClose}>Cancel</button><button type="button" className="zn-btn is-primary" disabled={!kept.length||!!busy} onClick={()=>void save()}>{busy==='Importing…'?busy:`Import ${kept.length} ${kept.length===1?'line':'lines'}`}</button></div>
 </div></Modal>;
}
