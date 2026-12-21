'use client';
import {useCallback,useEffect,useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useEditor,EditorContent} from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import LinkExt from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import {ArrowLeft,Copy,Eye,FileSignature,Plus,Search,Send,Trash2} from 'lucide-react';
import {money,currencies} from '@/lib/crm';
import {contactName,proposalStatus,type Proposal} from '@/lib/biz';
import {fmtDay} from '@/lib/zarn-care';
import {Modal} from './Dialogs';
import {useConfirm} from './ConfirmProvider';
import {Toolbar} from './DocPage';
import {crmApi} from './BizOutreach';

type Row=Omit<Proposal,'content'>;
type P={id:string;name:string;company:string;email:string};
type D={id:string;title:string;contact_id:string|null;value:number|null;currency:string;stage:string};
const ago=(t:string)=>{const m=Math.round((Date.now()-Date.parse(t))/60000);return m<60?`${Math.max(1,m)} min ago`:m<1440?`${Math.round(m/60)} h ago`:fmtDay(t.slice(0,10));};
export const proposalLink=(token:string)=>`${location.origin}/p/${token}`;

// Proposals: write it, send a link, see when they open it, and they accept it online. Accepting wins the deal.
export default function BizProposals({id}:{id?:string}){
 const [d,setD]=useState<{proposals:Row[];contacts:P[];deals:D[]}|null>(null),[err,setErr]=useState(''),[q,setQ]=useState(''),[pick,setPick]=useState(false);
 const load=useCallback(async()=>{try{setD(await crmApi({action:'proposals'}));setErr('');}catch(e){setErr((e as Error).message);}},[]);
 useEffect(()=>{void (async()=>{await load();})();},[load]);
 if(id)return <ProposalEditor id={id==='new'?null:id} contacts={d?.contacts??[]} deals={d?.deals??[]}/>;
 const people=new Map((d?.contacts??[]).map(c=>[c.id,c])),t=q.trim().toLowerCase();
 const list=(d?.proposals??[]).filter(p=>!t||`${p.title} ${p.contact_id?contactName(people.get(p.contact_id)):''}`.toLowerCase().includes(t));
 const won=(d?.proposals??[]).filter(p=>p.status==='accepted').length,out=(d?.proposals??[]).filter(p=>p.status==='sent'||p.status==='viewed').length;
 return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent>
  <header className="zn-page-head zb-head"><div><h1><FileSignature size={20}/>Proposals</h1><p>Send a link. You see when they open it, and they can accept online, which wins the deal.</p></div>
   <div className="zb-acts"><label className="zb-search"><Search size={14}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search proposals"/></label>
    <button type="button" className="zn-btn is-primary" onClick={()=>setPick(true)}><Plus size={15}/>New proposal</button></div></header>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  <div className="zn-crm-stats"><div><small>Waiting on them</small><b>{out}</b><span>sent or opened</span></div><div><small>Accepted</small><b className="zb-in">{won}</b><span>of {(d?.proposals??[]).filter(p=>p.status!=='draft').length} sent</span></div></div>
  <div className="zb-grid is-one"><section className="zn-card">
   {!d?<p className="zn-note">Loading…</p>:!list.length?<p className="zn-note">{t?'No proposals match.':'No proposals yet. Start one from a deal so accepting it wins the deal.'}</p>:
   <ul className="zb-rows">{list.map(p=>{const st=proposalStatus[p.status],c=p.contact_id?people.get(p.contact_id):null;
    return <li key={p.id} className="is-link"><Link href={`/zarn/business/proposals/${p.id}`} className="zpr-row">
     <span className="zb-main"><b>{p.title}</b><small>{[c?contactName(c):'',p.amount!=null?money(Number(p.amount),p.currency):'',p.valid_until?`valid until ${fmtDay(p.valid_until)}`:''].filter(Boolean).join(' · ')}</small></span>
     <span className="zpr-seen">{p.status==='accepted'&&p.signer_name?`Accepted by ${p.signer_name}`:p.status==='declined'?'Declined':p.last_viewed_at?<><Eye size={12}/>Opened {p.views}× · {ago(p.last_viewed_at)}</>:p.sent_at?`Sent ${ago(p.sent_at)}`:`Edited ${ago(p.updated_at)}`}</span>
     <span className="zb-badge" style={{background:st.color}}>{st.label}</span></Link></li>;})}</ul>}
  </section></div>
  {pick&&d&&<NewProposal contacts={d.contacts} deals={d.deals} onClose={()=>setPick(false)}/>}
 </div></div>;
}

function NewProposal({contacts,deals,onClose}:{contacts:P[];deals:D[];onClose:()=>void}){
 const router=useRouter();
 const [deal,setDeal]=useState(''),[contact,setContact]=useState(''),[title,setTitle]=useState(''),[busy,setBusy]=useState(false),[err,setErr]=useState('');
 const dl=deals.find(x=>x.id===deal);
 async function go(e:React.FormEvent){e.preventDefault();setErr('');const name=title.trim()||dl?.title||'';if(!name)return setErr('Name the proposal or pick a deal.');setBusy(true);
  try{const r=await crmApi<{id:string}>({action:'proposal_save',deal_id:deal||null,contact_id:contact||dl?.contact_id||null,title:name,content:starter(name),amount:dl?.value??null,currency:dl?.currency??'NGN',valid_until:null});router.push(`/zarn/business/proposals/${r.id}`);}
  catch(x){setErr((x as Error).message);setBusy(false);}}
 return <Modal title="New proposal" onClose={onClose}><form className="zn-modal-body" onSubmit={go}>
  <label className="zn-label">For a deal <small>accepting it wins the deal</small><select className="zn-input" value={deal} onChange={e=>setDeal(e.target.value)}><option value="">No deal</option>{deals.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label>
  {!dl?.contact_id&&<label className="zn-label">For<select className="zn-input" value={contact} onChange={e=>setContact(e.target.value)}><option value="">Pick a contact</option>{contacts.map(c=><option key={c.id} value={c.id}>{contactName(c)}</option>)}</select></label>}
  <label className="zn-label">Title<input className="zn-input" value={title} maxLength={200} onChange={e=>setTitle(e.target.value)} placeholder={dl?.title??'e.g. Website redesign for Bola Foods'}/></label>
  {err&&<p className="zb-err is-flush" role="alert">{err}</p>}
  <div className="zn-modal-foot"><button type="button" className="zn-btn" onClick={onClose}>Cancel</button><button type="submit" className="zn-btn is-primary" disabled={busy}>{busy?'Starting…':'Start writing'}</button></div>
 </form></Modal>;
}
const starter=(t:string)=>`<h2>${t.replace(/[<>&]/g,'')}</h2><h3>What you need</h3><p>Your goals, in your words.</p><h3>What we will do</h3><ul><li>Deliverable one</li><li>Deliverable two</li></ul><h3>Timeline</h3><p>When each part is ready.</p><h3>Investment</h3><p>The price and how it is paid.</p><h3>Next steps</h3><p>Accept this proposal below and we will send the first invoice.</p>`;

function ProposalEditor({id,contacts,deals}:{id:string|null;contacts:P[];deals:D[]}){
 const router=useRouter(),confirm=useConfirm();
 const [p,setP]=useState<Proposal|null>(null),[err,setErr]=useState(''),[busy,setBusy]=useState(false),[dirty,setDirty]=useState(false),[ok,setOk]=useState(''),[send,setSend]=useState(false),[linkOpen,setLinkOpen]=useState(false),[url,setUrl]=useState('');
 const [v,setV]=useState({title:'',amount:'',currency:'NGN',valid_until:'',deal_id:'',contact_id:''});
 useEffect(()=>{if(!id)return;void crmApi<{proposal:Proposal}>({action:'proposal_get',id}).then(d=>{setP(d.proposal);setV({title:d.proposal.title,amount:d.proposal.amount!=null?String(d.proposal.amount):'',currency:d.proposal.currency,valid_until:d.proposal.valid_until??'',deal_id:d.proposal.deal_id??'',contact_id:d.proposal.contact_id??''});}).catch(e=>setErr((e as Error).message));},[id]);
 const locked=p?.status==='accepted';
 const editor=useEditor({immediatelyRender:false,shouldRerenderOnTransaction:true,content:p?.content??'',editable:!locked,
  extensions:[StarterKit.configure({link:false,underline:false}),Underline,LinkExt.configure({openOnClick:false}),Placeholder.configure({placeholder:'Write the proposal…'})],
  editorProps:{attributes:{class:'zd-prose zpr-prose','aria-label':'Proposal'}},onUpdate:()=>setDirty(true)},[p?.id,locked]);
 const f=(k:keyof typeof v)=>(e:React.ChangeEvent<HTMLInputElement|HTMLSelectElement>)=>{setV(x=>({...x,[k]:e.target.value}));setDirty(true);};
 async function save(quiet=false){if(!p||!editor)return false;setErr('');setOk('');setBusy(true);
  try{const amount=v.amount.trim()?Number(v.amount.replace(/,/g,'')):null;
   await crmApi({action:'proposal_save',id:p.id,title:v.title.trim()||p.title,content:editor.getHTML(),amount:amount!=null&&amount>=0?amount:null,currency:v.currency,valid_until:v.valid_until||null,deal_id:v.deal_id||null,contact_id:v.contact_id||null});
   setDirty(false);if(!quiet)setOk('Saved.');setBusy(false);return true;}
  catch(x){setErr((x as Error).message);setBusy(false);return false;}}
 async function remove(){if(!p||!await confirm({title:`Delete ${p.title}?`,message:'The link they have stops working.',confirm:'Delete',danger:true}))return;await crmApi({action:'proposal_delete',id:p.id}).catch(()=>{});router.push('/zarn/business/proposals');}
 if(!id)return null;
 if(!p)return <div className="zn-page"><div className="zn-scroll">{err?<p className="zb-err" role="alert">{err}</p>:<p className="zn-note zb-pad">Loading…</p>}</div></div>;
 const st=proposalStatus[p.status],c=contacts.find(x=>x.id===v.contact_id);
 return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent>
  <header className="zn-page-head zb-head"><div><Link href="/zarn/business/proposals" className="zn-back"><ArrowLeft size={15}/>Proposals</Link><h1><FileSignature size={20}/>{v.title||p.title} <span className="zb-badge" style={{background:st.color}}>{st.label}</span></h1>
   <p>{p.status==='accepted'?`Accepted by ${p.signer_name} on ${fmtDay((p.decided_at??'').slice(0,10))}.`:p.status==='declined'?`Declined${p.decline_reason?`: ${p.decline_reason}`:'.'}`:p.last_viewed_at?`Opened ${p.views} time${p.views===1?'':'s'}, last ${ago(p.last_viewed_at)}.`:p.sent_at?'Sent, not opened yet.':'Draft. Only your team can see it until you send the link.'}</p></div>
   <div className="zb-acts">{!locked&&<button type="button" className="zn-btn zb-danger-text" onClick={()=>void remove()}><Trash2 size={15}/>Delete</button>}
    <a className="zn-btn" href={`/p/${p.token}?preview=1`} target="_blank" rel="noopener"><Eye size={15}/>Preview</a>
    {!locked&&<button type="button" className="zn-btn" disabled={busy||!dirty} onClick={()=>void save()}>{busy?'Saving…':dirty?'Save':'Saved'}</button>}
    {p.status!=='accepted'&&p.status!=='declined'&&<button type="button" className="zn-btn is-primary" onClick={async()=>{if(dirty&&!await save(true))return;setSend(true);}}><Send size={15}/>Send</button>}</div></header>
  {err&&<p className="zb-err" role="alert">{err}</p>}{ok&&<p className="zb-ok zb-pad" role="status">{ok}</p>}
  <div className="zb-grid">
   <section className="zn-card zpr-doc">{editor&&!locked&&<Toolbar editor={editor} linkOpen={linkOpen} setLinkOpen={setLinkOpen} url={url} setUrl={setUrl}/>}<EditorContent editor={editor}/></section>
   <aside className="zn-card zpr-side">
    <label className="zn-label">Title<input className="zn-input" value={v.title} disabled={locked} maxLength={200} onChange={f('title')}/></label>
    <label className="zn-label">Deal<select className="zn-input" value={v.deal_id} disabled={locked} onChange={e=>{const d=deals.find(x=>x.id===e.target.value);setV(x=>({...x,deal_id:e.target.value,contact_id:d?.contact_id??x.contact_id}));setDirty(true);}}><option value="">No deal</option>{deals.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label>
    <label className="zn-label">For<select className="zn-input" value={v.contact_id} disabled={locked} onChange={f('contact_id')}><option value="">Pick a contact</option>{contacts.map(x=><option key={x.id} value={x.id}>{contactName(x)}</option>)}</select></label>
    <div className="zn-form-row"><label className="zn-label">Amount<input className="zn-input" inputMode="decimal" value={v.amount} disabled={locked} onChange={f('amount')} placeholder="0"/></label>
     <label className="zn-label">Currency<select className="zn-input" value={v.currency} disabled={locked} onChange={f('currency')}>{currencies.map(x=><option key={x}>{x}</option>)}</select></label></div>
    <label className="zn-label">Valid until<input className="zn-input" type="date" value={v.valid_until} disabled={locked} onChange={f('valid_until')}/></label>
    {p.status!=='draft'&&<div className="zn-label">Link<div className="ztp-link"><input className="zn-input" readOnly value={proposalLink(p.token)} onFocus={e=>e.target.select()}/><button type="button" className="zn-btn" aria-label="Copy link" onClick={()=>{void navigator.clipboard.writeText(proposalLink(p.token));setOk('Link copied.');}}><Copy size={14}/></button></div></div>}
   </aside>
  </div>
  {send&&<SendDialog p={p} email={c?.email??''} onClose={()=>setSend(false)} onDone={m=>{setSend(false);setOk(m);void crmApi<{proposal:Proposal}>({action:'proposal_get',id:p.id}).then(d=>setP(d.proposal));}}/>}
 </div></div>;
}

function SendDialog({p,email,onClose,onDone}:{p:Proposal;email:string;onClose:()=>void;onDone:(m:string)=>void}){
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[err,setErr]=useState('');
 async function go(byEmail:boolean){setErr('');setBusy(true);
  try{const r=await crmApi<{link:string}>({action:'proposal_send',id:p.id,email:byEmail,message});
   if(!byEmail)await navigator.clipboard.writeText(r.link).catch(()=>{});
   onDone(byEmail?`Emailed to ${email}.`:'Link copied. Paste it into WhatsApp or anywhere.');}
  catch(x){setErr((x as Error).message);setBusy(false);}}
 return <Modal title="Send the proposal" onClose={onClose}><div className="zn-modal-body">
  <p className="zn-note">They get a link to read it and accept or decline. You are told when they open it and when they answer.</p>
  {email?<label className="zn-label">Message <small>optional, goes above the link</small><textarea className="zn-input zb-area" value={message} maxLength={5000} onChange={e=>setMessage(e.target.value)} placeholder={`Please find our proposal for ${p.title} below.`}/></label>
   :<p className="zn-note">This contact has no email address, so copy the link and send it on WhatsApp.</p>}
  {err&&<p className="zb-err is-flush" role="alert">{err}</p>}
  <div className="zn-modal-foot"><button type="button" className="zn-btn" onClick={onClose}>Cancel</button><button type="button" className="zn-btn" disabled={busy} onClick={()=>void go(false)}><Copy size={15}/>Copy link</button>
   {email&&<button type="button" className="zn-btn is-primary" disabled={busy} onClick={()=>void go(true)}><Send size={15}/>Email {email}</button>}</div>
 </div></Modal>;
}
