'use client';
import {Linkify} from './SmartLink';
import Dropdown from '@/components/ui/Dropdown';
import {useConfirm} from './ConfirmProvider';
import ClientProjects from './ClientProjects';
import ProjectBoard from './ProjectBoard';
import ClientBrief from './ClientBrief';
import ClientVault from './ClientVault';
import NotesPanel from './NotesPanel';
import {ClientDeliverables,ClientReceipts,ClientReminders} from './ClientCare';
import {dueText,dueTone} from '@/lib/zarn-care';
import {useEffect,useState,useTransition} from 'react';
import {Download,Paperclip,Users} from 'lucide-react';
import type {ZAttachment,ZMember} from '@/lib/zarn';
import {useRouter} from 'next/navigation';
import {StickyNote,KeyRound,FolderKanban,Check,ExternalLink,FileText,Link2,Lock,Mail,MessageSquare,Phone,Receipt,ListChecks,LayoutGrid,History,UserPlus,X,Archive,Bell,PackageCheck,ReceiptText,ArchiveRestore,Ellipsis,Trash2} from 'lucide-react';
import {money,ago,dueLabel,dueState,invoiceState,invoiceStateStyle,fmtDate,type InvoiceStatus} from '@/lib/crm';
import {zarnApi} from '@/lib/zarn';
import {useZarn} from './ZarnProvider';
import {useShell} from './nav';
import LeadFiles,{type LeadFile} from '@/components/files/LeadFiles';
import ChannelView from './ChannelView';
import {Avatar} from './format';

type Lead={id:string;brief_html:string;name:string;company:string;email:string;phone:string;website:string;service_interested:string;budget_range:string;message:string;project_description:string;status:string;deal_value:number|null;currency:string;categories:string[];owner_id:string|null;created_at:string;last_activity_at:string};
export type SpaceData={
 files:LeadFile[];me:string;
 lead:Lead;channelId:string;stages:{key:string;label:string;color:string;kind:string;position:number}[];team:string[];
 tasks:{id:string;title:string;due_at:string|null;done_at:string|null;assignee_id:string|null;created_at:string}[];
 materials:{id:string;title:string;note:string;link:string;file_key:string|null;file_name:string;received_at:string|null}[];
 activities:{id:string;kind:string;body:string;meta:Record<string,string>;author_id:string|null;created_at:string}[];
 invoices:{id:string;number:string;status:string;total:number;amount_paid:number;currency:string;due_date:string}[]|null;
 care:{reminders:{id:string;title:string;next_on:string}[];deliverables:{id:string;title:string;next_on:string}[];today:string};
 names:Record<string,string>;canManage:boolean;canStudio:boolean;archived:boolean;canDelete:boolean;
};
type Tab='chat'|'overview'|'tasks'|'projects'|'reminders'|'deliverables'|'files'|'vault'|'receipts'|'activity'|'invoices'|'notes';

// A client's private space: team chat plus everything we're tracking for them.
export default function ClientSpace({data}:{data:SpaceData}){
 const {lead,stages}=data,z=useZarn(),router=useRouter(),confirm=useConfirm(),[pending,start]=useTransition(),isAdmin=z.me.zarnAdmin;
 // Deactivated people keep their messages but drop off the team.
 const team=data.team.filter(id=>z.people[id]&&!z.people[id]!.deactivated_at);
 const [tab,setTab]=useState<Tab>('chat'),[adding,setAdding]=useState(false),[flash,setFlash]=useState('');
 const stage=stages.find(s=>s.key===lead.status);
 const [menu,setMenu]=useState(false),[deleting,setDeleting]=useState(false);
 async function archive(on:boolean){
  if(on&&!await confirm({title:'Archive this client?',message:'It disappears from the Clients list but nothing is deleted. You can restore it any time from the Archived section.',confirm:'Archive',danger:false}))return;
  if(await act({action:'archive',archived:on},on?'Client archived.':'Client restored.')){await z.reload();if(on)router.push('/zarn/clients');else router.refresh();}
 }
 async function act(body:object,msg?:string){
  setFlash('');
  try{await zarnApi('/api/zarn/clients',{lead_id:lead.id,...body});if(msg)setFlash(msg);start(()=>router.refresh());return true;}
  catch(e){setFlash(e instanceof Error?e.message:'Something went wrong.');return false;}
 }
 const tabs:[Tab,string,React.ReactNode,number?][]=[['chat','Chat',<MessageSquare key="c" size={15}/>,z.unread[data.channelId]?.unread],['overview','Overview',<LayoutGrid key="o" size={15}/>],['tasks','Tasks',<ListChecks key="t" size={15}/>],['projects','Projects',<FolderKanban key="p" size={15}/>,(z.projects??[]).filter(p=>p.lead_id===lead.id).length||undefined],['reminders','Reminders',<Bell key="r" size={15}/>,data.care.reminders.filter(r=>r.next_on<=data.care.today).length||undefined],['deliverables','Deliverables',<PackageCheck key="d" size={15}/>,data.care.deliverables.filter(d=>d.next_on<=data.care.today).length||undefined],['notes','Notes',<StickyNote key="nt" size={15}/>],['vault','Vault',<KeyRound key="v" size={15}/>],['files','Files',<FileText key="f" size={15}/>,data.files.length],['activity','Activity',<History key="a" size={15}/>]];
 if(data.invoices)tabs.push(['receipts','Receipts',<ReceiptText key="rc" size={15}/>],['invoices','Invoices',<Receipt key="i" size={15}/>,data.invoices.length]);
 const name=lead.company||lead.name;
 return <div className="zn-client">
  <header className="zn-client-head">
   <div className="zn-client-title">
    <span className="zn-client-mark" style={{background:stage?.color??'#52525b'}}>{name.slice(0,1).toUpperCase()}</span>
    <div><h1>{name}<Lock size={13} className="zn-lock"/></h1><p>{lead.company?lead.name:''}{lead.service_interested&&<>{lead.company?' · ':''}{lead.service_interested}</>}</p></div>
   </div>
   <div className="zn-client-meta">
    <Dropdown variant="pill" label="Stage" value={lead.status} disabled={pending} onChange={async x=>{if(await act({action:'stage',status:x},'Stage updated.'))z.loadLead(lead.id,true);}} options={stages.map(s=>({value:s.key,label:s.label,color:s.color}))}/>
    <div className="zn-team-stack" title={team.map(id=>z.people[id]?.display_name??data.names[id]).join(', ')}>{team.slice(0,5).map(id=><Avatar key={id} m={z.people[id]} size={28} online={z.online.has(id)}/>)}{team.length>5&&<span className="zn-more">+{team.length-5}</span>}</div>
    {data.canManage&&!data.archived&&<button type="button" className="zn-btn is-primary" onClick={()=>setAdding(true)}><Mail size={14}/>Invite client</button>}
    {data.canManage&&<button type="button" className="zn-btn" onClick={()=>setAdding(true)}><UserPlus size={14}/>Team</button>}
    {data.canManage&&<div className="zn-kebab"><button type="button" className="zn-btn zn-kebab-btn" aria-label="More actions" aria-expanded={menu} onClick={()=>setMenu(v=>!v)}><Ellipsis size={16}/></button>{menu&&<><button type="button" className="zn-scrim" aria-label="Close" onClick={()=>setMenu(false)}/><div className="zn-kebab-pop" role="menu">
     <button type="button" role="menuitem" onClick={()=>{setMenu(false);void archive(!data.archived);}}>{data.archived?<><ArchiveRestore size={14}/>Restore client</>:<><Archive size={14}/>Archive client</>}</button>
     {data.canDelete&&<button type="button" role="menuitem" className="is-danger" onClick={()=>{setMenu(false);setDeleting(true);}}><Trash2 size={14}/>Delete client space…</button>}
    </div></>}</div>}
   </div>
  </header>
  {data.archived&&<div className="zn-archived-bar"><Archive size={14}/><span>This client is archived. It’s hidden from the Clients list, and nothing here has been deleted.</span>{data.canManage&&<button type="button" className="zn-btn is-primary" onClick={()=>void archive(false)}>Restore</button>}</div>}
  <nav className="zn-client-tabs" role="tablist">{tabs.map(([k,l,icon,n])=><button key={k} type="button" role="tab" aria-selected={tab===k} className={tab===k?'is-on':''} onClick={()=>setTab(k)}>{icon}{l}{n?<span>{n}</span>:null}</button>)}</nav>
  {flash&&<p className="zn-flash">{flash}</p>}
  {deleting&&<DeleteClient leadId={lead.id} name={lead.company||lead.name} onClose={()=>setDeleting(false)}/>}
  <div className="zn-client-body">
   {tab==='chat'&&<ChannelView id={data.channelId} embedded/>}
   {tab==='overview'&&<Overview data={data} onAct={act} onTab={setTab}/>}
   {tab==='tasks'&&<ProjectBoard leadId={lead.id}/>}
   {tab==='projects'&&<ClientProjects leadId={lead.id}/>}
   {tab==='reminders'&&<ClientReminders leadId={lead.id}/>}
   {tab==='deliverables'&&<ClientDeliverables leadId={lead.id}/>}
   {tab==='receipts'&&data.invoices&&<ClientReceipts leadId={lead.id} currency={lead.currency}/>}
   {tab==='notes'&&<div className="zn-pane"><div className="zn-pane-inner"><NotesPanel scope={{kind:'lead',id:lead.id}}/></div></div>}
   {tab==='vault'&&<ClientVault leadId={lead.id}/>}
   {tab==='files'&&<Files data={data}/>}
   {tab==='activity'&&<Activity data={data}/>}
   {tab==='invoices'&&data.invoices&&<div className="zn-pane"><div className="zn-pane-inner">
    {data.invoices.length?<ul className="zn-rows">{data.invoices.map(i=>{const st=invoiceStateStyle[invoiceState({status:i.status as InvoiceStatus,due_date:i.due_date,total:Number(i.total),amount_paid:Number(i.amount_paid)})]!;return <li key={i.id}>
     <span><b>{i.number}</b><small>Due {fmtDate(i.due_date)}</small></span><span className="zn-stage" style={{background:st.color}}>{st.label}</span>{isAdmin&&<b>{money(Number(i.total),i.currency)}</b>}
     {data.canStudio&&<a href={`/admin/invoices/${i.id}`} target="_blank" rel="noopener noreferrer" aria-label="Open in admin"><ExternalLink size={14}/></a>}</li>;})}</ul>
     :<p className="zn-note">No invoices for this client yet.</p>}</div></div>}
  </div>
  {adding&&<TeamDialog data={data} onClose={()=>setAdding(false)} onSave={async(add,remove)=>{if(await act({action:'team',add,remove},'Team updated.')){setAdding(false);await z.reload();}}}
   onInvite={async(name,email)=>{const r=await zarnApi<{emailed:boolean;existing:boolean}>('/api/zarn/clients',{action:'invite_client',lead_id:lead.id,name,email});await z.reload();start(()=>router.refresh());return r.emailed?`Invite sent to ${email}.`:r.existing?`${name} was added. The email didn’t send, so tell them to sign in.`:`${name} was added, but the invite email didn’t send. Check the Resend settings.`;}}/>}
 </div>;
}

function Overview({data,onAct,onTab}:{data:SpaceData;onAct:(b:object,m?:string)=>Promise<boolean>;onTab:(t:Tab)=>void}){
 const {lead}=data,z=useZarn(),{profile}=useShell(),isAdmin=z.me.zarnAdmin;
 const team=data.team.filter(id=>z.people[id]&&!z.people[id]!.deactivated_at);
 const [note,setNote]=useState(''),[copied,setCopied]=useState(false);
 const owner=lead.owner_id?(z.people[lead.owner_id]?.display_name??data.names[lead.owner_id]):null;
 const stage=data.stages.find(s=>s.key===lead.status);
 const open=data.tasks.filter(t=>!t.done_at),got=data.materials.filter(m=>m.received_at).length;
 const name=(id:string|null)=>id?(z.people[id]?.display_name??data.names[id]??'Someone'):'Unassigned';
 const coming=[...data.care.reminders.map(r=>({...r,kind:'reminder'})),...data.care.deliverables.map(d=>({...d,kind:'deliverable'}))].sort((a,b)=>a.next_on.localeCompare(b.next_on));
  return <div className="zn-pane"><div className="zn-pane-inner zn-ov">
  <div className="zn-ov-stats">
   <div><small>Stage</small><b><i style={{background:stage?.color??'#52525b'}}/>{stage?.label??lead.status}</b></div>
   {isAdmin&&<div><small>Deal value</small><b>{lead.deal_value!=null?money(Number(lead.deal_value),lead.currency):<span className="zn-muted">Not set</span>}</b></div>}
   <button type="button" onClick={()=>onTab('tasks')}><small>Open tasks</small><b>{open.length}</b></button>
   <button type="button" onClick={()=>onTab('files')}><small>Materials</small><b>{got}/{data.materials.length}</b></button>
   <button type="button" onClick={()=>onTab('activity')}><small>Last activity</small><b>{ago(lead.last_activity_at)}</b></button>
  </div>
  <div className="zn-ov-grid">
   <div className="zn-ov-main">
    <section className="zn-card">
     <div className="zn-card-head"><h3>Project brief</h3>{lead.service_interested&&<span className="zn-cat">{lead.service_interested}</span>}</div>
     <ClientBrief lead={lead} canEdit/>
     {lead.categories.length>0&&<div className="zn-cats">{lead.categories.map(c=><span key={c} className="zn-cat">{c}</span>)}</div>}
    </section>
    <section className="zn-card">
     <div className="zn-card-head"><h3>Next up</h3><button type="button" className="zn-link-btn" onClick={()=>onTab('tasks')}>All tasks →</button></div>
     {open.length?<ul className="zn-mini-tasks">{open.slice(0,4).map(t=><li key={t.id}><span className={`zn-dotline${t.due_at?` is-${dueState(t.due_at)}`:''}`}/><span><b>{t.title}</b><small>{name(t.assignee_id)}{t.due_at?` · ${dueLabel(t.due_at)}`:''}</small></span></li>)}</ul>
      :<p className="zn-empty-line">Nothing open. <button type="button" className="zn-link-btn" onClick={()=>onTab('tasks')}>Add a task</button></p>}
    </section>
    <section className="zn-card">
     <div className="zn-card-head"><h3>Coming up</h3><span className="zc-links"><button type="button" className="zn-link-btn" onClick={()=>onTab('reminders')}>Reminders →</button><button type="button" className="zn-link-btn" onClick={()=>onTab('deliverables')}>Deliverables →</button></span></div>
     {coming.length?<ul className="zn-mini-tasks">{coming.slice(0,5).map(c=><li key={c.id}><span className={`zn-dotline is-${({late:'overdue',today:'today',later:'upcoming',none:'upcoming'} as const)[dueTone(c.next_on,data.care.today)]}`}/><span><b>{c.title}</b><small>{c.kind==='deliverable'?'Deliverable':'Reminder'} · {dueText(c.next_on,data.care.today)}</small></span></li>)}</ul>
      :<p className="zn-empty-line">No reminders or deliverables set. <button type="button" className="zn-link-btn" onClick={()=>onTab('reminders')}>Add a reminder</button></p>}
    </section>
    <section className="zn-card">
     <div className="zn-card-head"><h3>Log a note</h3><small className="zn-muted">Goes on the CRM timeline, not the chat</small></div>
     <form className="zn-note-form" onSubmit={async e=>{e.preventDefault();if(await onAct({action:'note',body:note},'Note saved to the CRM.'))setNote('');}}>
      <textarea className="zn-input" rows={2} maxLength={5000} value={note} onChange={e=>setNote(e.target.value)} placeholder="e.g. Kickoff call done, they approved the moodboard."/>
      <button className="zn-btn is-primary" disabled={!note.trim()}>Save</button>
     </form>
    </section>
   </div>
   <aside className="zn-ov-side">
    <section className="zn-card">
     <div className="zn-card-head"><h3>Contact</h3></div>
     <div className="zn-contact"><span className="zn-avatar zn-contact-mark" style={{width:40,height:40,fontSize:15,background:stage?.color??'#52525b'}}>{(lead.name||'?').slice(0,1).toUpperCase()}</span><span><b>{lead.name}</b>{lead.company&&<small>{lead.company}</small>}</span></div>
     <div className="zn-contact-actions">
      {lead.email&&<a className="zn-btn" href={`mailto:${lead.email}`}><Mail size={14}/>Email</a>}
      {lead.phone&&<a className="zn-btn" href={`tel:${lead.phone}`}><Phone size={14}/>Call</a>}
      {lead.website&&<a className="zn-btn" href={lead.website} target="_blank" rel="noopener noreferrer"><Link2 size={14}/>Site</a>}
     </div>
     <dl className="zn-dl">
      {lead.email&&<><dt>Email</dt><dd><button type="button" className="zn-copy" onClick={()=>{void navigator.clipboard?.writeText(lead.email).then(()=>{setCopied(true);setTimeout(()=>setCopied(false),1500);});}}>{lead.email}{copied&&<em>Copied</em>}</button></dd></>}
      {lead.phone&&<><dt>Phone</dt><dd>{lead.phone}</dd></>}
      {owner&&<><dt>Owner</dt><dd>{owner}</dd></>}
      <dt>Client since</dt><dd>{fmtDate(lead.created_at)}</dd>
     </dl>
     {data.canStudio&&<a className="zn-link" href={`/admin/leads/${lead.id}`} target="_blank" rel="noopener noreferrer"><ExternalLink size={13}/>Edit in Studio admin</a>}
    </section>
    <section className="zn-card">
     <div className="zn-card-head"><h3>Team</h3><small className="zn-muted">{team.length} {team.length===1?'person':'people'}</small></div>
     <ul className="zn-team-list">{team.map(id=><li key={id} className="is-click" role="button" tabIndex={0} onClick={()=>profile(id)}><Avatar m={z.people[id]} size={32} online={z.online.has(id)}/><span><b>{z.people[id]?.display_name??data.names[id]??'Former member'}</b><small>{z.people[id]?.title||(z.online.has(id)?'Online':'Offline')}</small></span></li>)}</ul>
    </section>
   </aside>
  </div>
 </div></div>;
}

function Files({data}:{data:SpaceData}){
 const got=data.materials.filter(m=>m.received_at).length;
 return <div className="zn-pane"><div className="zn-pane-inner">
  <section className="zn-card"><div className="zn-card-head"><h3>Files</h3><small className="zn-muted">Shared with the team and staff</small></div>
   <LeadFiles preview endpoint="/api/zarn/clients/files" leadId={data.lead.id} initial={data.files} names={data.names} me={data.me}/></section>
  <h3 className="zn-files-sub">Materials checklist</h3>
  <p className="zn-note">Materials from the client: {got} of {data.materials.length} received.{data.canStudio?' Add or tick items off in the Studio admin (Leads → Materials).':''}</p>
  {data.materials.length?<ul className="zn-rows">{data.materials.map(m=><li key={m.id}><span className={`zn-tick${m.received_at?' is-on':''}`}>{m.received_at?<Check size={13}/>:null}</span><span><b>{m.title}</b>{m.note&&<small>{m.note}</small>}</span>
   {m.link&&<a href={m.link} target="_blank" rel="noopener noreferrer"><Link2 size={14}/>Link</a>}
   {m.file_key&&<a href={`/api/zarn/clients/file?id=${m.id}`}><FileText size={14}/>{m.file_name||'File'}</a>}</li>)}</ul>:<p className="zn-note">No materials tracked yet.</p>}
 </div></div>;
}

function Activity({data}:{data:SpaceData}){
 const z=useZarn();
 const who=(id:string|null)=>id?(z.people[id]?.display_name??data.names[id]??'Someone'):'System';
 const label=(a:SpaceData['activities'][number])=>a.kind==='stage'?`moved the deal from ${a.meta.from} to ${a.meta.to}`:a.kind==='email'?`emailed the client: ${a.meta.subject??''}`:a.kind==='task'?'completed a task':a.kind==='call'?'logged a call':a.kind==='meeting'?'logged a meeting':'added a note';
 return <div className="zn-pane"><div className="zn-pane-inner">
  {data.activities.length?<ol className="zn-timeline">{data.activities.map(a=><li key={a.id}><b>{who(a.author_id)}</b> {label(a)}<time>{ago(a.created_at)}</time>{a.body&&a.kind!=='stage'&&<p><Linkify text={a.body}/></p>}</li>)}</ol>:<p className="zn-note">No CRM activity yet.</p>}
 </div></div>;
}

function TeamDialog({data,onClose,onSave,onInvite}:{data:SpaceData;onClose:()=>void;onSave:(add:string[],remove:string[])=>Promise<void>;onInvite:(name:string,email:string)=>Promise<string>}){
 const z=useZarn(),confirm=useConfirm();
 const [sel,setSel]=useState<string[]>([]),[q,setQ]=useState(''),[busy,setBusy]=useState(false);
 const [gName,setGName]=useState(''),[gEmail,setGEmail]=useState(''),[msg,setMsg]=useState('');
 const guests=z.members.filter(m=>!m.deactivated_at&&m.account_type==='guest'&&data.team.includes(m.user_id));
 const staff=z.members.filter(m=>!m.deactivated_at&&m.account_type==='member');
 const onTeam=staff.filter(m=>data.team.includes(m.user_id)),pool=staff.filter(m=>!data.team.includes(m.user_id)&&`${m.display_name} ${m.title}`.toLowerCase().includes(q.toLowerCase()));
 async function run(add:string[],remove:string[]){setBusy(true);try{await onSave(add,remove);}finally{setBusy(false);}}
 return <div className="zn-modal-scrim" onClick={onClose}><div className="zn-modal" role="dialog" aria-label="Client team" onClick={e=>e.stopPropagation()}>
  <div className="zn-modal-head"><h2>Client team</h2><button type="button" aria-label="Close" onClick={onClose}><X size={18}/></button></div>
  <p className="zn-note">Only these people (and admins) can see this client’s space and chat.</p>
  <p className="zn-section-label">On this client · {onTeam.length}</p>
  <ul className="zn-list zn-member-list">{onTeam.length?onTeam.map(m=><li key={m.user_id}><div className="zn-person"><Avatar m={m} size={28}/><span><b>{m.display_name}</b><small>{m.title||m.email}</small></span><button type="button" className="zn-remove" disabled={busy} onClick={async()=>{if(await confirm({title:`Remove ${m.display_name}?`,message:'They will lose access to this client’s space and chat.',confirm:'Remove',danger:true}))void run([],[m.user_id]);}}>Remove</button></div></li>):<li className="zn-note">No one yet. Add people below.</li>}</ul>
  <p className="zn-section-label">Client contacts · {guests.length}</p>
  <p className="zn-note">People from the client. They only see this chat and what’s shared in it, never your brief, Vault, tasks, notes or anything else on ZARN.</p>
  {guests.length>0&&<ul className="zn-list zn-member-list">{guests.map(m=><li key={m.user_id}><div className="zn-person"><Avatar m={m} size={28}/><span><b>{m.display_name}<span className="zn-guest-tag">Client</span></b><small>{m.email}</small></span><button type="button" className="zn-remove" disabled={busy} onClick={async()=>{if(await confirm({title:`Remove ${m.display_name}?`,message:'They lose access to this client space straight away.',confirm:'Remove',danger:true}))void run([],[m.user_id]);}} aria-label={`Remove ${m.display_name}`}><X size={14}/></button></div></li>)}</ul>}
  <form className="zn-invite-client" onSubmit={async e=>{e.preventDefault();setBusy(true);setMsg('');try{setMsg(await onInvite(gName.trim(),gEmail.trim()));setGName('');setGEmail('');}catch(err){setMsg(err instanceof Error?err.message:'Could not send the invite.');}finally{setBusy(false);}}}>
   <input className="zn-input" placeholder="Their name" value={gName} onChange={e=>setGName(e.target.value)} required maxLength={80}/>
   <input className="zn-input" type="email" placeholder="Their email" value={gEmail} onChange={e=>setGEmail(e.target.value)} required maxLength={254}/>
   <button type="submit" className="zn-btn is-primary" disabled={busy||!gName.trim()||!gEmail.trim()}><Mail size={14}/>Invite</button>
  </form>
  {msg&&<p className="zn-note">{msg}</p>}
  <p className="zn-section-label">Add people from your team</p>
  <input className="zn-input" placeholder="Search staff" value={q} onChange={e=>setQ(e.target.value)}/>
  <ul className="zn-list zn-list-scroll">{pool.map(m=><li key={m.user_id}><button type="button" className={sel.includes(m.user_id)?'is-on':''} onClick={()=>setSel(s=>s.includes(m.user_id)?s.filter(x=>x!==m.user_id):[...s,m.user_id])}><Avatar m={m} size={28}/><span><b>{m.display_name}</b><small>{m.title||m.email}</small></span>{sel.includes(m.user_id)&&<Check size={16} className="zn-check"/>}</button></li>)}</ul>
  <div className="zn-modal-foot"><button type="button" className="zn-btn" onClick={onClose}>Cancel</button><button type="button" className="zn-btn is-primary" disabled={busy||!sel.length} onClick={()=>void run(sel,[])}>Add {sel.length||''}</button></div>
 </div></div>;
}

// Permanently deletes the client's ZARN space. The CRM record and invoices remain in the Studio admin.
function DeleteClient({leadId,name,onClose}:{leadId:string;name:string;onClose:()=>void}){
 const z=useZarn(),router=useRouter();
 const [typed,setTyped]=useState(''),[busy,setBusy]=useState(false),[err,setErr]=useState('');
 async function go(){
  setBusy(true);setErr('');
  try{
   const r=await fetch('/api/zarn/clients',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'delete_space',lead_id:leadId,confirm:typed})});
   const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Could not delete it.');
   await z.reload();router.push('/zarn/clients');
  }catch(e){setErr(e instanceof Error?e.message:'Could not delete it.');setBusy(false);}
 }
 return <div className="zn-modal-scrim" onClick={busy?undefined:onClose}><div className="zn-modal zn-confirm" role="alertdialog" aria-label="Delete client space" onClick={e=>e.stopPropagation()}>
  <span className="zn-confirm-ico is-danger"><Trash2 size={20}/></span>
  <h2>Delete {name}’s space?</h2>
  <p>This permanently deletes the chat, tasks, reminders, deliverables, vault logins and files, and the brief in ZARN. Projects and documents linked to this client are kept. The client’s CRM record, invoices and receipts are kept. This can’t be undone. If you may want it back, archive it instead.</p>
  <label className="zn-label" style={{width:'100%',textAlign:'left'}}>Type <b>{name}</b> to confirm<input className="zn-input" value={typed} onChange={e=>setTyped(e.target.value)} autoFocus autoComplete="off"/></label>
  {err&&<p className="zn-error" role="alert">{err}</p>}
  <div className="zn-modal-foot"><button type="button" className="zn-btn" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="zn-btn is-danger" disabled={busy||!typed.trim()} onClick={()=>void go()}>{busy?'Deleting…':'Delete space'}</button></div>
 </div></div>;
}

// What a client's own person sees: just the shared chat with the team, nothing internal.
// What the client's own people see: the shared chat, who is in the room, and the files posted in it. Nothing internal.
export function ClientGuestSpace({name,channelId}:{name:string;channelId:string}){
 const z=useZarn();
 const [tab,setTab]=useState<'chat'|'files'|'people'>('chat');
 const [ids,setIds]=useState<string[]>([]),[files,setFiles]=useState<GuestFile[]|null>(null);
 useEffect(()=>{
  let live=true;
  void (async()=>{
   const [{data:m},{data:msgs}]=await Promise.all([
    z.db.from('zarn_channel_members').select('user_id').eq('channel_id',channelId),
    z.db.from('zarn_messages').select('id,user_id,attachments,created_at').eq('channel_id',channelId).neq('attachments','[]').is('deleted_at',null).order('created_at',{ascending:false}).limit(300),
   ]);
   if(!live)return;
   setIds(((m??[]) as {user_id:string}[]).map(r=>r.user_id));
   setFiles(((msgs??[]) as {id:string;user_id:string|null;attachments:ZAttachment[];created_at:string}[]).flatMap(x=>(x.attachments??[]).map((a,i)=>({key:`${x.id}:${i}`,a,at:x.created_at,user_id:x.user_id,src:`/api/zarn/files?m=${x.id}&i=${i}`}))));
  })();
  return ()=>{live=false;};
 },[z.db,channelId,tab]);
 const people=ids.map(id=>z.people[id]).filter((p):p is ZMember=>!!p&&!p.deactivated_at);
 const team=people.filter(p=>p.account_type!=='guest'),yours=people.filter(p=>p.account_type==='guest');
 const row=(p:ZMember)=><li key={p.user_id} className="zn-guest-person"><Avatar m={p} size={36} online={z.online.has(p.user_id)}/><div><b>{p.display_name}{p.user_id===z.me.user_id?' (you)':''}</b><small>{p.account_type==='guest'?(p.title||name):(p.title||'Zaane team')}</small></div></li>;
 const tabs:[typeof tab,string,React.ReactNode,number?][]=[['chat','Chat',<MessageSquare key="c" size={14}/>],['files','Shared files',<Paperclip key="f" size={14}/>,files?.length],['people','People',<Users key="p" size={14}/>,people.length]];
 return <div className="zn-client is-guest">
  <header className="zn-client-head">
   <div className="zn-client-title">
    <span className="zn-client-mark" style={{background:'#f10c45'}}>{name.slice(0,1).toUpperCase()}</span>
    <div><h1>{name}</h1><p>Your private space with the Zaane team</p></div>
   </div>
   {team.length>0&&<div className="zn-client-meta"><div className="zn-team-stack" title={team.map(p=>p.display_name).join(', ')}>{team.slice(0,5).map(p=><Avatar key={p.user_id} m={p} size={28} online={z.online.has(p.user_id)}/>)}{team.length>5&&<span className="zn-more">+{team.length-5}</span>}</div></div>}
  </header>
  <nav className="zn-client-tabs" role="tablist">{tabs.map(([k,l,icon,n])=><button key={k} type="button" role="tab" aria-selected={tab===k} className={tab===k?'is-on':''} onClick={()=>setTab(k)}>{icon}{l}{n?<span>{n}</span>:null}</button>)}</nav>
  <div className="zn-client-body">
   {tab==='chat'&&<ChannelView id={channelId} embedded/>}
   {tab==='files'&&<div className="zn-guest-pane" data-lenis-prevent>
    <p className="zn-guest-note">Everything shared in your chat, by you or by the team. Post a file in the chat to add it here.</p>
    {files===null?<p className="zn-loading">Loading…</p>:files.length?<ul className="zn-guest-files">{files.map(f=><li key={f.key}>
     <span className="zn-guest-ext">{(f.a.name.split('.').pop()||'file').slice(0,4)}</span>
     <div><a href={f.src} target="_blank" rel="noopener noreferrer"><b>{f.a.name}</b></a><small>{fsize(f.a.size)} · {z.people[f.user_id??'']?.display_name??'Someone'} · {fmtDate(f.at)}</small></div>
     <a className="zn-btn" href={`${f.src}&download=1`} aria-label={`Download ${f.a.name}`}><Download size={14}/>Download</a>
    </li>)}</ul>:<div className="zn-empty-state"><h2>No files yet</h2><p>Files you or the team post in the chat will show up here.</p></div>}
   </div>}
   {tab==='people'&&<div className="zn-guest-pane" data-lenis-prevent>
    <h3 className="zn-guest-h">The Zaane team on your project</h3>
    <ul className="zn-guest-people">{team.map(row)}</ul>
    {yours.length>0&&<><h3 className="zn-guest-h">From {name}</h3><ul className="zn-guest-people">{yours.map(row)}</ul></>}
   </div>}
  </div>
 </div>;
}
type GuestFile={key:string;a:ZAttachment;at:string;user_id:string|null;src:string};
const fsize=(n=0)=>n>1024*1024?`${(n/1024/1024).toFixed(1)} MB`:`${Math.max(1,Math.round(n/1024))} KB`;
