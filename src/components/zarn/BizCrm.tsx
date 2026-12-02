'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {useRouter,useSearchParams} from 'next/navigation';
import {Archive,ArchiveRestore,ArrowDown,ArrowUp,BellRing,Building2,ClipboardList,Download,FileSpreadsheet,FileText,Mail,MessageSquare,Phone,Plus,Search,Trash2,Upload,UserPlus,UserRound,Users} from 'lucide-react';
import {ago,money} from '@/lib/crm';
import {contactSources,sourceName,importFields,sumBy,csv,priorities,stageOf,statusOf,billingOf,type Company,type Contact,type DealStage} from '@/lib/biz';
import {fmtDay,lagosToday} from '@/lib/zarn-care';
import {blankForm,blankQ,type Form} from '@/lib/form';
import {useZarn} from './ZarnProvider';
import {Avatar} from './format';
import BizEmail from './BizEmail';
import {useConfirm} from './ConfirmProvider';
import {Modal} from './Dialogs';
import {bizApi,sums} from './BizMoney';

type DealLite={id:string;title:string;contact_id:string|null;company_id:string|null;stage:DealStage;value:number|null;currency:string;billing:string;services:string[];contract_status:string};
type Data={contacts:Contact[];companies:Company[];deals:DealLite[]};
// Everything the lead pages need, loaded once and reloaded after each change.
function useCrm(){
 const [d,setD]=useState<Data|null>(null),[err,setErr]=useState('');
 const load=useCallback(async()=>{try{setD(await bizApi<Data>({action:'contacts'}));setErr('');}catch(e){setErr((e as Error).message);setD({contacts:[],companies:[],deals:[]});}},[]);
 useEffect(()=>{void (async()=>{await load();})();},[load]);
 return {d,err,setErr,load};
}
const initial=(s:string)=>(s.trim()[0]??'?').toUpperCase();
const hue=(s:string)=>['#2563eb','#7c3aed','#0891b2','#d97706','#16a34a','#db2777','#4f46e5','#0d9488'][[...s].reduce((a,c)=>a+c.charCodeAt(0),0)%8];
const Empty=({icon,title,body,children}:{icon:React.ReactNode;title:string;body:string;children?:React.ReactNode})=><div className="zb-empty-in">{icon}<b>{title}</b><p className="zn-note">{body}</p>{children}</div>;

// Contacts: everyone, as a table you can sort, filter and act on in bulk. Leads uses the same table, filtered.
export function BizContacts({only}:{only?:'leads'}={}){
 const {db,me,people}=useZarn(),router=useRouter(),params=useSearchParams(),confirm=useConfirm();
 const {d,err,setErr,load}=useCrm();
 const [f,setF]=useState<'all'|'leads'|'customers'>(only??'all'),[q,setQ]=useState(''),[imp,setImp]=useState(false),[busy,setBusy]=useState(false);
 const [owner,setOwner]=useState(''),[prio,setPrio]=useState(''),[tag,setTag]=useState(''),[due,setDue]=useState(false);
 const [sort,setSort]=useState<{k:string;desc:boolean}>({k:'added',desc:true}),[sel,setSel]=useState<Set<string>>(new Set()),[limit,setLimit]=useState(200);
 const [mail,setMail]=useState<Contact|null>(null),[remind,setRemind]=useState<Contact[]|null>(null),[bulkTag,setBulkTag]=useState('');
 const deep=params.get('c');
 useEffect(()=>{if(deep)router.replace(`/zarn/business/contacts/${deep}`);},[deep,router]);
 const today=lagosToday();
 const openDeals=useMemo(()=>{const m:Record<string,{n:number;sum:Record<string,number>}>={};for(const x of d?.deals??[]){if(!x.contact_id||x.stage==='won'||x.stage==='lost')continue;const e=m[x.contact_id]??={n:0,sum:{}};e.n++;if(x.value!=null)e.sum[x.currency]=(e.sum[x.currency]??0)+Number(x.value);}return m;},[d]);
 const tags=useMemo(()=>[...new Set((d?.contacts??[]).flatMap(c=>c.tags))].sort(),[d]);
 const status=(c:Contact)=>!c.customer?'Lead':c.archived_at?'Past customer':'Customer';
 const val=(c:Contact,k:string):string|number=>k==='name'?c.name.toLowerCase():k==='company'?c.company.toLowerCase():k==='status'?status(c):k==='priority'?['','low','medium','high'].indexOf(c.priority??''):
  k==='owner'?(c.owner_id?people[c.owner_id]?.display_name??'':'').toLowerCase():k==='last'?c.last_activity_at??'':k==='next'?c.next_follow_up??'9999':k==='deals'?Object.values(openDeals[c.id]?.sum??{}).reduce((a,b)=>a+b,0):c.created_at;
 const list=useMemo(()=>{const t=q.trim().toLowerCase();
  return (d?.contacts??[]).filter(c=>(f==='all'||(f==='customers'?c.customer:!c.customer))&&(!owner||(owner==='none'?!c.owner_id:c.owner_id===owner))&&(!prio||c.priority===prio)&&(!tag||c.tags.includes(tag))&&(!due||(!!c.next_follow_up&&c.next_follow_up<=today))
   &&(!t||`${c.name} ${c.email} ${c.company} ${c.phone} ${c.whatsapp??''} ${c.job_title} ${c.tags.join(' ')} ${c.city}`.toLowerCase().includes(t)))
   .sort((a,b)=>{const x=val(a,sort.k),y=val(b,sort.k);const r=x<y?-1:x>y?1:0;return sort.desc?-r:r;});
 },[d,f,q,owner,prio,tag,due,sort,people,openDeals,today]);// eslint-disable-line react-hooks/exhaustive-deps
 const shown=list.slice(0,limit),allOn=shown.length>0&&shown.every(c=>sel.has(c.id));
 const toggle=(id:string)=>setSel(s=>{const n=new Set(s);if(n.has(id))n.delete(id);else n.add(id);return n;});
 const picked=(d?.contacts??[]).filter(c=>sel.has(c.id));
 async function bulk(patch:Record<string,unknown>,msg:string){try{await bizApi({action:'contacts_bulk',ids:[...sel],...patch});window.dispatchEvent(new CustomEvent('zarn-toast',{detail:msg}));if(patch.remove)setSel(new Set());void load();}catch(e){setErr((e as Error).message);}}
 async function removeSel(){if(!await confirm({title:`Delete ${sel.size} contact${sel.size===1?'':'s'}?`,message:'Their deals stay on the board without a contact. This can’t be undone.',confirm:'Delete',danger:true}))return;void bulk({remove:true},'Deleted');}
 // A ready-made lead form: the usual questions, open to anyone, adding each answer here as a contact with a new deal.
 async function makeForm(){
  setBusy(true);setErr('');
  const mk=(t:Parameters<typeof blankQ>[0],title:string,req=true)=>({...blankQ(t),title,...(req?{req:1 as const}:{})});
  const fm:Form={...blankForm(),desc:'Tell us a little about you and what you need. We’ll get back to you within one working day.',
   qs:[mk('short','Name'),mk('short','Email'),mk('short','Company',false),mk('short','Phone or WhatsApp',false),{...mk('radio','What do you need?'),opts:['Website','Branding','App','Marketing','Something else']},mk('para','Tell us about the project')],
   set:{...blankForm().set,open:true,who:'anyone',notify:1,lead:1}};
  const id=crypto.randomUUID();
  const {error}=await db.from('zarn_docs').insert({id,owner_id:me.user_id,title:'Work with us',drive:'my',kind:'form',content:JSON.stringify(fm)});
  if(error){setErr('Could not create the form.');setBusy(false);return;}
  router.push(`/zarn/forms/${id}`);
 }
 function exportCsv(){const rows=[['Name','Job title','Company','Email','Phone','WhatsApp','Status','Priority','Owner','City','Country','Tags','Last activity','Next follow-up','Added'],
  ...list.map(c=>[c.name,c.job_title,c.company,c.email,c.phone,c.whatsapp??'',status(c),c.priority??'',c.owner_id?people[c.owner_id]?.display_name??'':'',c.city,c.country,c.tags.join('; '),c.last_activity_at?.slice(0,10)??'',c.next_follow_up??'',c.created_at.slice(0,10)])];
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv(rows)],{type:'text/csv'}));a.download=`contacts-${today}.csv`;a.click();}
 const n=(k:typeof f)=>(d?.contacts??[]).filter(c=>k==='all'||(k==='customers'?c.customer:!c.customer)).length;
 const team=Object.values(people).filter(p=>p.account_type==='member'&&!p.deactivated_at).sort((a,b)=>a.display_name.localeCompare(b.display_name));
 const th=(k:string,label:string,cls='')=><th className={cls}><button type="button" className={sort.k===k?'is-on':''} onClick={()=>setSort(s=>({k,desc:s.k===k?!s.desc:k!=='name'&&k!=='company'&&k!=='next'}))}>{label}{sort.k===k&&(sort.desc?<ArrowDown size={12}/>:<ArrowUp size={12}/>)}</button></th>;
 const pr=(k:string)=>priorities.find(p=>p.key===k);
 return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent>
  <header className="zn-page-head zb-head"><div>{only?<><h1><UserPlus size={20}/>Leads</h1><p>People we’re talking to who haven’t bought yet. Winning a deal makes them a customer.</p></>:<><h1><Users size={20}/>Contacts</h1><p>Everyone we know. Add them by hand, import a sheet, or let a lead form fill this in.</p></>}</div>
   <div className="zb-acts"><button type="button" className="zn-btn" disabled={busy} onClick={()=>void makeForm()}><ClipboardList size={15}/>{busy?'Creating…':'Lead form'}</button>
    <button type="button" className="zn-btn" onClick={()=>setImp(true)}><Upload size={15}/>Import</button>
    <button type="button" className="zn-btn" onClick={exportCsv} disabled={!list.length}><Download size={15}/>Export</button>
    <Link className="zn-btn is-primary" href="/zarn/business/contacts/new"><Plus size={15}/>Add contact</Link></div></header>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  <div className="zct-bar">
   {!only&&<div className="zm-filter zct-seg" role="tablist">{([['all','All'],['leads','Leads'],['customers','Customers']] as const).map(([k,l])=><button key={k} type="button" role="tab" aria-selected={f===k} className={f===k?'is-on':''} onClick={()=>setF(k)}>{l} <small>{n(k)}</small></button>)}</div>}
   <select className="zn-input zct-pick" value={owner} onChange={e=>setOwner(e.target.value)} aria-label="Owner"><option value="">Any owner</option><option value={me.user_id}>Mine</option><option value="none">No owner</option>{team.filter(p=>p.user_id!==me.user_id).map(p=><option key={p.user_id} value={p.user_id}>{p.display_name}</option>)}</select>
   <select className="zn-input zct-pick" value={prio} onChange={e=>setPrio(e.target.value)} aria-label="Priority"><option value="">Any priority</option>{priorities.filter(p=>p.key).map(p=><option key={p.key} value={p.key}>{p.label}</option>)}</select>
   {tags.length>0&&<select className="zn-input zct-pick" value={tag} onChange={e=>setTag(e.target.value)} aria-label="Tag"><option value="">Any tag</option>{tags.map(t=><option key={t}>{t}</option>)}</select>}
   <button type="button" className={`zn-btn zct-due${due?' is-on':''}`} aria-pressed={due} onClick={()=>setDue(v=>!v)}><BellRing size={14}/>Follow-up due</button>
   <label className="zb-search zct-search"><Search size={14}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search name, email, company, phone, tag"/></label>
  </div>
  {sel.size>0&&<div className="zct-bulk" role="toolbar" aria-label="Bulk actions"><b>{sel.size} selected</b>
   <select className="zn-input zct-pick" value="" onChange={e=>{if(e.target.value)void bulk({owner_id:e.target.value==='none'?null:e.target.value},'Owner set');}} aria-label="Set owner"><option value="">Set owner…</option><option value="none">No owner</option>{team.map(p=><option key={p.user_id} value={p.user_id}>{p.display_name}</option>)}</select>
   <select className="zn-input zct-pick" value="" onChange={e=>{if(e.target.value)void bulk({priority:e.target.value==='none'?'':e.target.value},'Priority set');}} aria-label="Set priority"><option value="">Set priority…</option>{priorities.filter(p=>p.key).map(p=><option key={p.key} value={p.key}>{p.label}</option>)}<option value="none">Clear</option></select>
   <span className="zct-tagadd"><input value={bulkTag} onChange={e=>setBulkTag(e.target.value)} placeholder="Add a tag" maxLength={40} onKeyDown={e=>{if(e.key==='Enter'&&bulkTag.trim()){e.preventDefault();void bulk({add_tag:bulkTag.trim()},'Tag added');setBulkTag('');}}}/></span>
   <button type="button" className="zn-btn" onClick={()=>setRemind(picked)}><BellRing size={14}/>Remind me</button>
   <button type="button" className="zn-btn" onClick={()=>void bulk({customer:true},'Marked as customers')}><UserRound size={14}/>Make customer</button>
   <button type="button" className="zn-btn zb-danger-text" onClick={()=>void removeSel()}><Trash2 size={14}/>Delete</button>
   <button type="button" className="zn-link zb-linkbtn" onClick={()=>setSel(new Set())}>Clear</button></div>}
  {d===null?<p className="zn-note zbc-pad">Loading…</p>:!list.length?<div className="zct-empty">{q||owner||prio||tag||due?<p className="zn-note">Nobody matches these filters.</p>:<Empty icon={<Users size={22}/>} title="No contacts yet" body="Add someone, import a sheet from Excel or Google Sheets, or share a lead form."><div className="zb-acts"><button type="button" className="zn-btn" onClick={()=>setImp(true)}><Upload size={15}/>Import</button><Link className="zn-btn is-primary" href="/zarn/business/contacts/new"><Plus size={15}/>Add contact</Link></div></Empty>}</div>:
  <div className="zct-wrap"><table className="zct">
   <thead><tr><th className="zct-check"><input type="checkbox" checked={allOn} onChange={()=>setSel(allOn?new Set():new Set(shown.map(c=>c.id)))} aria-label="Select all"/></th>
    {th('name','Name','zct-namecol')}{th('company','Company')}{th('status','Status')}{th('priority','Priority')}{th('owner','Owner')}{th('last','Last activity')}{th('next','Next follow-up')}{th('deals','Open deals','zct-num')}{th('added','Added')}<th className="zct-actcol"/></tr></thead>
   <tbody>{shown.map(c=>{const od=openDeals[c.id],late=c.next_follow_up&&c.next_follow_up<=today,p=pr(c.priority??''),st=status(c);
    return <tr key={c.id} className={sel.has(c.id)?'is-sel':''} onClick={e=>{if((e.target as HTMLElement).closest('button,a,input,select'))return;router.push(`/zarn/business/contacts/${c.id}`);}}>
     <td className="zct-check"><input type="checkbox" checked={sel.has(c.id)} onChange={()=>toggle(c.id)} aria-label={`Select ${c.name}`}/></td>
     <td className="zct-namecol"><Link href={`/zarn/business/contacts/${c.id}`} className="zct-name"><span className="zb-avatar" style={{background:hue(c.name)}}>{initial(c.name)}</span><span><b>{c.name}</b><small>{c.job_title||c.email||c.phone||'No details yet'}</small></span></Link></td>
     <td>{c.company||<span className="zct-dim">–</span>}</td>
     <td><span className="zb-badge" style={{background:st==='Lead'?'#2563eb':st==='Customer'?'#16a34a':'#52525b'}}>{st}</span></td>
     <td>{p&&p.key?<span className="zct-prio"><i style={{background:p.color}}/>{p.label}</span>:<span className="zct-dim">–</span>}</td>
     <td>{c.owner_id&&people[c.owner_id]?<span className="zct-owner"><Avatar m={people[c.owner_id]} size={20}/>{people[c.owner_id].display_name.split(' ')[0]}</span>:<span className="zct-dim">–</span>}</td>
     <td className="zct-dimtext">{c.last_activity_at?ago(c.last_activity_at):<span className="zct-dim">Never</span>}</td>
     <td>{c.next_follow_up?<span className={`zct-fu${late?' is-late':''}`}><BellRing size={12}/>{c.next_follow_up===today?'Today':fmtDay(c.next_follow_up)}</span>:<span className="zct-dim">–</span>}</td>
     <td className="zct-num">{od?<span title={`${od.n} open`}>{Object.keys(od.sum).length?sums(od.sum):od.n}</span>:<span className="zct-dim">–</span>}</td>
     <td className="zct-dimtext">{fmtDay(c.created_at.slice(0,10))}</td>
     <td className="zct-actcol"><span className="zct-acts">
      {c.email&&<button type="button" className="zb-ic" aria-label={`Email ${c.name}`} data-tip="Email" onClick={()=>setMail(c)}><Mail size={15}/></button>}
      <button type="button" className="zb-ic" aria-label={`Remind me about ${c.name}`} data-tip="Reminder" onClick={()=>setRemind([c])}><BellRing size={15}/></button>
      {(c.whatsapp||c.phone)&&<a className="zb-ic" href={c.whatsapp?`https://wa.me/${c.whatsapp.replace(/[^0-9]/g,'')}`:`tel:${c.phone}`} target={c.whatsapp?'_blank':undefined} rel="noopener" aria-label={c.whatsapp?'WhatsApp':'Call'} data-tip={c.whatsapp?'WhatsApp':'Call'}>{c.whatsapp?<MessageSquare size={15}/>:<Phone size={15}/>}</a>}
     </span></td></tr>;})}</tbody></table>
   {list.length>limit&&<button type="button" className="zn-btn zct-more" onClick={()=>setLimit(l=>l+200)}>Show more ({list.length-limit} left)</button>}
   <p className="zct-count">{list.length} contact{list.length===1?'':'s'}</p>
  </div>}
  {imp&&<ImportDialog onClose={()=>setImp(false)} onDone={()=>void load()}/>}
  {mail&&<BizEmail contactId={mail.id} name={mail.name} email={mail.email} onClose={()=>setMail(null)} onSent={()=>void load()}/>}
  {remind&&<BizReminder contacts={remind} onClose={()=>setRemind(null)} onDone={()=>{setRemind(null);void load();}}/>}
 </div></div>;
}

// Set a follow-up for one or more people: it goes on their timeline and into someone's To-dos.
export function BizReminder({contacts,onClose,onDone}:{contacts:{id:string;name:string;owner_id?:string|null}[];onClose:()=>void;onDone:()=>void}){
 const {me,people}=useZarn();
 const [base]=useState(()=>Date.now());
 const plus=(n:number)=>new Date(base+3600_000+n*864e5).toISOString().slice(0,10);
 const [on,setOn]=useState(()=>plus(1)),[note,setNote]=useState(''),[who,setWho]=useState(contacts.length===1&&contacts[0].owner_id?contacts[0].owner_id:me.user_id),[busy,setBusy]=useState(false),[err,setErr]=useState('');
 const team=Object.values(people).filter(p=>p.account_type==='member'&&!p.deactivated_at).sort((a,b)=>a.display_name.localeCompare(b.display_name));
 const quick:[string,number][]=[['Tomorrow',1],['In 3 days',3],['Next week',7],['In 2 weeks',14],['In a month',30]];
 async function save(e:React.FormEvent){e.preventDefault();setBusy(true);setErr('');
  try{for(const c of contacts)await bizApi({action:'activity_add',contact_id:c.id,kind:'note',body:note.trim()||'Follow up',follow_up_on:on,for_user:who});
   window.dispatchEvent(new CustomEvent('zarn-toast',{detail:contacts.length===1?'Reminder set':`${contacts.length} reminders set`}));onDone();}
  catch(x){setErr((x as Error).message);setBusy(false);}}
 return <Modal title={contacts.length===1?`Remind about ${contacts[0].name}`:`Remind about ${contacts.length} people`} onClose={onClose}><form className="zn-modal-body" onSubmit={save}>
  <div className="zn-label">When<div className="zcf-seg">{quick.map(([l,n])=><button key={l} type="button" className={on===plus(n)?'is-on':''} onClick={()=>setOn(plus(n))}>{l}</button>)}</div>
   <input className="zn-input zcf-date" type="date" value={on} min={plus(0)} onChange={e=>setOn(e.target.value)} required/></div>
  <label className="zn-label">What to do <small>optional</small><input className="zn-input" value={note} maxLength={400} onChange={e=>setNote(e.target.value)} placeholder="e.g. Send the revised quote" autoFocus/></label>
  <label className="zn-label">Remind<select className="zn-input" value={who} onChange={e=>setWho(e.target.value)}>{team.map(p=><option key={p.user_id} value={p.user_id}>{p.user_id===me.user_id?'Me':p.display_name}</option>)}</select></label>
  <p className="zn-note">It shows on their timeline and in {who===me.user_id?'your':'their'} To-dos on that day.</p>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  <div className="zn-modal-foot"><button type="button" className="zn-btn" onClick={onClose}>Cancel</button><button type="submit" className="zn-btn is-primary" disabled={busy}>{busy?'Saving…':'Set reminder'}</button></div>
 </form></Modal>;
}

// Companies: made automatically from the company name on a contact, or added here.
export function BizCompanies(){
 const confirm=useConfirm(),router=useRouter();
 const {d,err,setErr,load}=useCrm();
 const [q,setQ]=useState(''),[edit,setEdit]=useState<Company|'new'|null>(null),[contact,setContact]=useState<Contact|null>(null);
 const rows=useMemo(()=>{const t=q.trim().toLowerCase();return (d?.companies??[]).filter(c=>!t||`${c.name} ${c.industry} ${c.website}`.toLowerCase().includes(t)).map(c=>{
  const people=(d?.contacts??[]).filter(x=>x.company_id===c.id),deals=(d?.deals??[]).filter(x=>x.company_id===c.id&&x.stage!=='won'&&x.stage!=='lost');
  return {...c,people,open:sumBy(deals.filter(x=>x.value).map(x=>({amount:Number(x.value),currency:x.currency}))),openN:deals.length,customer:people.some(p=>p.customer&&!p.archived_at)};});},[d,q]);
 async function remove(c:Company){if(!await confirm({title:`Delete ${c.name}?`,message:'Its contacts stay, without a company.',confirm:'Delete',danger:true}))return;try{await bizApi({action:'company_delete',id:c.id});void load();}catch(e){setErr((e as Error).message);}}
 return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent>
  <header className="zn-page-head zb-head"><div><h1><Building2 size={20}/>Companies</h1><p>Filled in for you: type a company on a contact and it’s saved here.</p></div>
   <div className="zb-acts"><button type="button" className="zn-btn is-primary" onClick={()=>setEdit('new')}><Plus size={15}/>Add company</button></div></header>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  <section className="zn-card zb-list-card zb-pad">
   <div className="zb-filter"><label className="zb-search"><Search size={14}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search companies"/></label></div>
   {d===null?<p className="zn-note">Loading…</p>:!rows.length?(q?<p className="zn-note">No company matches.</p>:<Empty icon={<Building2 size={22}/>} title="No companies yet" body="Add a contact with a company name and it shows up here."/>):
    <ul className="zb-rows">{rows.map(c=><li key={c.id}>
     <span className="zb-avatar is-square" style={{background:hue(c.name)}}>{initial(c.name)}</span>
     <button type="button" className="zb-main zb-plain" onClick={()=>setEdit(c)}><b>{c.name}</b><small>{[c.industry,c.website,`${c.people.length} contact${c.people.length===1?'':'s'}`].filter(Boolean).join(' · ')}</small></button>
     {c.openN>0&&<span className="zb-amt">{sums(c.open)}<small>{c.openN} open deal{c.openN===1?'':'s'}</small></span>}
     {c.customer&&<span className="zb-badge" style={{background:'#16a34a'}}>Customer</span>}
     <span className="zb-row-acts"><button type="button" className="zb-ic" aria-label="Delete" data-tip="Delete" onClick={()=>void remove(c)}><Trash2 size={15}/></button></span></li>)}</ul>}
  </section>
  {edit&&<CompanyDialog company={edit==='new'?null:edit} people={edit==='new'?[]:(d?.contacts??[]).filter(x=>x.company_id===edit.id)} deals={edit==='new'?[]:(d?.deals??[]).filter(x=>x.company_id===edit.id)} onOpen={c=>{setEdit(null);router.push(`/zarn/business/contacts/${c.id}`);}} onClose={()=>setEdit(null)} onDone={()=>{setEdit(null);void load();}}/>}
  {contact&&<ContactDialog contact={contact} companies={d?.companies??[]} onClose={()=>setContact(null)} onDone={()=>{setContact(null);void load();}}/>}
 </div></div>;
}

// Customers: contacts with a won deal (or marked by hand). Archive the ones you no longer work with.
export function BizCustomers({archived}:{archived:boolean}){
 const confirm=useConfirm();
 const {d,err,setErr,load}=useCrm();
 const [q,setQ]=useState(''),[edit,setEdit]=useState<Contact|null>(null),[add,setAdd]=useState(false);
 const list=useMemo(()=>{const t=q.trim().toLowerCase();return (d?.contacts??[]).filter(c=>c.customer&&!!c.archived_at===archived&&(!t||`${c.name} ${c.email} ${c.company}`.toLowerCase().includes(t)));},[d,q,archived]);
 const won=(c:Contact)=>sumBy((d?.deals??[]).filter(x=>x.contact_id===c.id&&x.stage==='won'&&x.value).map(x=>({amount:Number(x.value),currency:x.currency})));
 async function arch(c:Contact,v:boolean){try{await bizApi({action:'contact_archive',id:c.id,archived:v});void load();}catch(e){setErr((e as Error).message);}}
 async function unmark(c:Contact){if(!await confirm({title:`Move ${c.name} back to leads?`,message:'They stay in Contacts as a lead.',confirm:'Move'}))return;await bizApi({action:'contact_customer',id:c.id,customer:false}).catch(()=>{});void load();}
 const leads=(d?.contacts??[]).filter(c=>!c.customer);
 return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent>
  <header className="zn-page-head zb-head"><div><h1>{archived?<><Archive size={20}/>Archived customers</>:<><UserRound size={20}/>Active customers</>}</h1><p>{archived?'Past customers. Restore one when you work with them again.':'People we work with now. Winning a deal adds them here.'}</p></div>
   {!archived&&<div className="zb-acts"><button type="button" className="zn-btn is-primary" onClick={()=>setAdd(true)}><Plus size={15}/>Add customer</button></div>}</header>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  <section className="zn-card zb-list-card zb-pad">
   <div className="zb-filter"><label className="zb-search"><Search size={14}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search customers"/></label></div>
   {d===null?<p className="zn-note">Loading…</p>:!list.length?(q?<p className="zn-note">Nobody matches.</p>:<Empty icon={archived?<Archive size={22}/>:<UserRound size={22}/>} title={archived?'Nothing archived':'No customers yet'} body={archived?'Customers you archive show up here.':'Move a deal to Won, or add a customer from your contacts.'}/>):
    <ul className="zb-rows">{list.map(c=>{const w=won(c);return <li key={c.id}>
     <span className="zb-avatar" style={{background:hue(c.name)}}>{initial(c.name)}</span>
     <Link className="zb-main zb-plain" href={`/zarn/business/contacts/${c.id}`}><b>{c.company||c.name}{c.company?<span className="zb-sub"> · {c.name}</span>:null}</b><small>{[c.email,c.phone,c.customer_since?`Customer since ${fmtDay(c.customer_since.slice(0,10))}`:'',archived&&c.archived_at?`archived ${fmtDay(c.archived_at.slice(0,10))}`:''].filter(Boolean).join(' · ')}</small></Link>
     {Object.keys(w).length>0&&<span className="zb-amt">{sums(w)}<small>won</small></span>}
     <span className="zb-row-acts">
      {!archived&&<Link className="zb-ic" href={`/zarn/business/invoices/new?c=${c.id}`} aria-label={`Invoice ${c.name}`} data-tip="New invoice"><FileText size={15}/></Link>}
      {c.email&&<a className="zb-ic" href={`mailto:${c.email}`} aria-label={`Email ${c.name}`} data-tip="Email"><Mail size={15}/></a>}
      {archived?<button type="button" className="zb-ic" aria-label="Restore" data-tip="Restore" onClick={()=>void arch(c,false)}><ArchiveRestore size={15}/></button>:
       <button type="button" className="zb-ic" aria-label="Archive" data-tip="Archive" onClick={()=>void arch(c,true)}><Archive size={15}/></button>}
      <button type="button" className="zb-ic" aria-label="Move back to leads" data-tip="Back to leads" onClick={()=>void unmark(c)}><UserRound size={15}/></button>
     </span></li>;})}</ul>}
  </section>
  {edit&&<ContactDialog contact={edit} companies={d?.companies??[]} onClose={()=>setEdit(null)} onDone={()=>{setEdit(null);void load();}}/>}
  {add&&<Modal title="Add a customer" onClose={()=>setAdd(false)}><div className="zn-modal-body">
   {leads.length?<><p className="zn-note">Pick one of your leads, or add someone new from Contacts.</p><ul className="zb-rows zb-pick">{leads.slice(0,50).map(c=><li key={c.id}><span className="zb-main"><b>{c.name}</b><small>{[c.company,c.email].filter(Boolean).join(' · ')}</small></span><button type="button" className="zn-btn" onClick={async()=>{await bizApi({action:'contact_customer',id:c.id,customer:true}).catch(()=>{});setAdd(false);void load();}}>Add</button></li>)}</ul></>:<p className="zn-note">You have no leads to pick from. Add a contact first.</p>}
   <div className="zn-modal-foot"><Link className="zn-btn" href="/zarn/business/contacts">Go to Contacts</Link></div>
  </div></Modal>}
 </div></div>;
}

export function ContactDialog({contact,companies,onClose,onDone}:{contact:Contact|null;companies:Company[];onClose:()=>void;onDone:()=>void}){
 const [v,setV]=useState({name:contact?.name??'',job_title:contact?.job_title??'',email:contact?.email??'',phone:contact?.phone??'',company:contact?.company??'',website:contact?.website??'',social:contact?.social??'',address:contact?.address??'',city:contact?.city??'',country:contact?.country??'',tags:(contact?.tags??[]).join(', '),source:contact?.source??'manual',note:contact?.note??''});
 const [busy,setBusy]=useState(false),[err,setErr]=useState('');
 const f=(k:keyof typeof v)=>(e:React.ChangeEvent<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>)=>setV(x=>({...x,[k]:e.target.value}));
 const isNew=!!v.company.trim()&&!companies.some(c=>c.name.toLowerCase()===v.company.trim().toLowerCase());
 async function save(e:React.FormEvent){e.preventDefault();setErr('');setBusy(true);
  try{await bizApi({action:'contact_save',...(contact?{id:contact.id}:{}),...v,tags:[...new Set(v.tags.split(/[,;]/).map(t=>t.trim()).filter(Boolean))].slice(0,20)});onDone();}catch(x){setErr((x as Error).message);setBusy(false);}}
 return <Modal title={contact?contact.name:'Add a contact'} onClose={onClose} wide><form className="zn-modal-body" onSubmit={save}>
  <div className="zn-form-row"><label className="zn-label">Name<input className="zn-input" value={v.name} maxLength={160} onChange={f('name')} autoFocus={!contact}/></label>
   <label className="zn-label">Job title<input className="zn-input" value={v.job_title} maxLength={120} onChange={f('job_title')} placeholder="e.g. Marketing lead"/></label></div>
  <div className="zn-form-row"><label className="zn-label">Email<input className="zn-input" type="email" value={v.email} maxLength={254} onChange={f('email')}/></label>
   <label className="zn-label">Phone<input className="zn-input" value={v.phone} maxLength={40} onChange={f('phone')}/></label></div>
  <label className="zn-label">Company {isNew&&<small>New: it will be saved to Companies</small>}<input className="zn-input" list="zb-companies" value={v.company} maxLength={200} onChange={f('company')} placeholder="Start typing to pick one, or type a new one"/>
   <datalist id="zb-companies">{companies.map(c=><option key={c.id} value={c.name}/>)}</datalist></label>
  <div className="zn-form-row"><label className="zn-label">Website<input className="zn-input" value={v.website} maxLength={300} onChange={f('website')}/></label>
   <label className="zn-label">LinkedIn or social<input className="zn-input" value={v.social} maxLength={300} onChange={f('social')} placeholder="Profile link or @handle"/></label></div>
  <label className="zn-label">Address<input className="zn-input" value={v.address} maxLength={500} onChange={f('address')}/></label>
  <div className="zn-form-row"><label className="zn-label">City<input className="zn-input" value={v.city} maxLength={120} onChange={f('city')}/></label>
   <label className="zn-label">Country<input className="zn-input" value={v.country} maxLength={120} onChange={f('country')}/></label></div>
  <div className="zn-form-row"><label className="zn-label">Tags <small>comma separated</small><input className="zn-input" value={v.tags} onChange={f('tags')} placeholder="e.g. VIP, Lagos"/></label>
   <label className="zn-label">Came from<select className="zn-input" value={v.source} onChange={f('source')}>{contactSources.map(s=><option key={s} value={s}>{sourceName[s]}</option>)}</select></label></div>
  <label className="zn-label">Notes<textarea className="zn-input zb-area" value={v.note} maxLength={5000} onChange={f('note')} placeholder="What they need, what was said, next step"/></label>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  <div className="zn-modal-foot"><button type="button" className="zn-btn" onClick={onClose}>Cancel</button><button type="submit" className="zn-btn is-primary" disabled={busy}>{busy?'Saving…':'Save'}</button></div>
 </form></Modal>;
}

function CompanyDialog({company,people,deals,onOpen,onClose,onDone}:{company:Company|null;people:Contact[];deals:DealLite[];onOpen:(c:Contact)=>void;onClose:()=>void;onDone:()=>void}){
 const [v,setV]=useState({name:company?.name??'',industry:company?.industry??'',website:company?.website??'',email:company?.email??'',phone:company?.phone??'',address:company?.address??'',note:company?.note??''});
 const [busy,setBusy]=useState(false),[err,setErr]=useState('');
 const f=(k:keyof typeof v)=>(e:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>setV(x=>({...x,[k]:e.target.value}));
 async function save(e:React.FormEvent){e.preventDefault();setErr('');setBusy(true);try{await bizApi({action:'company_save',...(company?{id:company.id}:{}),...v});onDone();}catch(x){setErr((x as Error).message);setBusy(false);}}
 return <Modal title={company?company.name:'Add a company'} onClose={onClose} wide><form className="zn-modal-body" onSubmit={save}>
  <div className="zn-form-row"><label className="zn-label">Name<input className="zn-input" value={v.name} maxLength={200} onChange={f('name')} autoFocus={!company}/></label>
   <label className="zn-label">Industry<input className="zn-input" value={v.industry} maxLength={120} onChange={f('industry')} placeholder="e.g. Food and drink"/></label></div>
  <div className="zn-form-row"><label className="zn-label">Website<input className="zn-input" value={v.website} maxLength={300} onChange={f('website')}/></label>
   <label className="zn-label">Email<input className="zn-input" type="email" value={v.email} maxLength={254} onChange={f('email')}/></label></div>
  <div className="zn-form-row"><label className="zn-label">Phone<input className="zn-input" value={v.phone} maxLength={40} onChange={f('phone')}/></label>
   <label className="zn-label">Address<input className="zn-input" value={v.address} maxLength={500} onChange={f('address')}/></label></div>
  <label className="zn-label">Notes<textarea className="zn-input zb-area" value={v.note} maxLength={5000} onChange={f('note')}/></label>
  {company&&<div className="zn-label">People here<div className="zb-people">{people.length?people.map(p=><button key={p.id} type="button" className="zb-person" onClick={()=>onOpen(p)}><span className="zb-avatar" style={{background:hue(p.name)}}>{initial(p.name)}</span><span><b>{p.name}</b><small>{p.job_title||p.email}</small></span></button>):<small>No contacts at this company yet.</small>}</div></div>}
  {company&&deals.length>0&&<div className="zn-label">Work with them<ul className="zbc-mini-deals">{deals.map(x=><li key={x.id}><b>{x.title}</b>
   <small>{[stageOf(x.stage).label,x.contract_status?statusOf(x.contract_status).label:'',x.value!=null?`${money(Number(x.value),x.currency)}${billingOf(x.billing).per?` ${billingOf(x.billing).per}`:''}`:'',x.services.join(', ')].filter(Boolean).join(' · ')}</small></li>)}</ul></div>}
  {err&&<p className="zb-err" role="alert">{err}</p>}
  <div className="zn-modal-foot"><button type="button" className="zn-btn" onClick={onClose}>Cancel</button><button type="submit" className="zn-btn is-primary" disabled={busy}>{busy?'Saving…':'Save'}</button></div>
 </form></Modal>;
}

// Import contacts from Excel, CSV or a Google Sheets download. Columns are matched by their headings; adjust before importing.
function ImportDialog({onClose,onDone}:{onClose:()=>void;onDone:()=>void}){
 const [file,setFile]=useState(''),[head,setHead]=useState<string[]>([]),[rows,setRows]=useState<string[][]>([]),[map,setMap]=useState<Record<string,number>>({});
 const [dupes,setDupes]=useState(true),[busy,setBusy]=useState(false),[err,setErr]=useState(''),[done,setDone]=useState<{added:number;skipped:number;companies:number}|null>(null);
 async function read(fl:File){
  setErr('');setDone(null);
  try{
   const X=await import('xlsx');const wb=X.read(await fl.arrayBuffer(),{type:'array'});const ws=wb.Sheets[wb.SheetNames[0]];
   const all=(X.utils.sheet_to_json(ws,{header:1,raw:false,defval:''}) as unknown[][]).map(r=>r.map(c=>String(c??'').trim())).filter(r=>r.some(Boolean));
   if(all.length<2)return setErr('That sheet has no rows under its headings.');
   const h=all[0];const m:Record<string,number>={};
   for(const fd of importFields){const i=h.findIndex((x,j)=>fd.match.test(x)&&!Object.values(m).includes(j));if(i>=0)m[fd.key]=i;}
   setFile(fl.name);setHead(h);setRows(all.slice(1));setMap(m);
  }catch{setErr('Could not read that file. Use .xlsx, .xls, .csv or .ods.');}
 }
 const build=()=>rows.map(r=>{const g=(k:string)=>map[k]!==undefined?r[map[k]]??'':'';
  const name=(g('name')||[g('first'),g('last')].filter(Boolean).join(' ')||g('email')).slice(0,160);
  const email=g('email').toLowerCase();
  return {name,email:/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)?email:'',phone:g('phone').slice(0,40),company:g('company').slice(0,200),job_title:g('job_title').slice(0,120),website:g('website').slice(0,300),social:g('social').slice(0,300),address:g('address').slice(0,500),city:g('city').slice(0,120),country:g('country').slice(0,120),tags:g('tags').split(/[,;]/).map(t=>t.trim().slice(0,40)).filter(Boolean).slice(0,20),note:g('note').slice(0,5000)};}).filter(r=>r.name);
 const ready=head.length?build():[];
 async function go(){setBusy(true);setErr('');let added=0,skipped=0,companies=0;
  try{for(let i=0;i<ready.length;i+=2000){const r=await bizApi<{added:number;skipped:number;companies:number}>({action:'contact_import',rows:ready.slice(i,i+2000),skip_dupes:dupes});added+=r.added;skipped+=r.skipped;companies+=r.companies;}
   setDone({added,skipped,companies});onDone();}catch(e){setErr((e as Error).message);}setBusy(false);}
 return <Modal title="Import contacts" onClose={onClose} wide><div className="zn-modal-body">
  {done?<><p className="zb-flash-in">Imported {done.added} contact{done.added===1?'':'s'}{done.skipped?`, skipped ${done.skipped} already saved`:''}. {done.companies?`${done.companies} compan${done.companies===1?'y':'ies'} filed under Companies.`:''}</p><div className="zn-modal-foot"><button type="button" className="zn-btn is-primary" onClick={onClose}>Done</button></div></>:<>
   <label className="zb-drop"><input type="file" accept=".xlsx,.xls,.csv,.ods" onChange={e=>{const fl=e.target.files?.[0];if(fl)void read(fl);}}/><FileSpreadsheet size={16}/>{file||'Choose a sheet (Excel, CSV, or Google Sheets downloaded as .xlsx or .csv)'}</label>
   {head.length>0&&<>
    <p className="zn-note">We matched your columns. Change any that are wrong. Each row needs a name (or first and last name, or an email).</p>
    <div className="zb-map">{importFields.map(fd=><label key={fd.key} className="zn-label">{fd.label}<select className="zn-input" value={map[fd.key]??''} onChange={e=>setMap(m=>{const n={...m};if(e.target.value==='')delete n[fd.key];else n[fd.key]=Number(e.target.value);return n;})}><option value="">Skip</option>{head.map((h,i)=><option key={i} value={i}>{h||`Column ${i+1}`}</option>)}</select></label>)}</div>
    {ready.length>0&&<div className="zb-preview"><b>Preview</b>{ready.slice(0,4).map((r,i)=><span key={i}>{r.name}{r.company?` · ${r.company}`:''}{r.email?` · ${r.email}`:''}</span>)}{ready.length>4&&<small>and {ready.length-4} more</small>}</div>}
    <label className="zb-check is-left"><input type="checkbox" checked={dupes} onChange={e=>setDupes(e.target.checked)}/>Skip people whose email is already saved</label>
   </>}
   {err&&<p className="zb-err" role="alert">{err}</p>}
   <div className="zn-modal-foot"><button type="button" className="zn-btn" onClick={onClose}>Cancel</button><button type="button" className="zn-btn is-primary" disabled={busy||!ready.length} onClick={()=>void go()}>{busy?'Importing…':`Import ${ready.length||''} contact${ready.length===1?'':'s'}`}</button></div>
  </>}
 </div></Modal>;
}
