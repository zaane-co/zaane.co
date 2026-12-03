'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import Link from 'next/link';
import {Check,Ellipsis,FolderKanban,ListChecks,Lock,Paperclip,Pencil,Pin,PinOff,Plus,Search,Trash2,Unlink,UserRound,Users,UsersRound,X} from 'lucide-react';
import Dropdown from '@/components/ui/Dropdown';
import {Modal} from './Dialogs';
import {Avatar,dayOf,timeOf} from './format';
import {useConfirm} from './ConfirmProvider';
import {useZarn} from './ZarnProvider';
import {NOTE_COLUMNS,accentFor,attachPatch,audienceName,kindNoun,lastProject,scopeColumn,scopeOf,sortNotes,type Note,type NoteKind,type NoteScope,type NoteVisibility} from '@/lib/zarn-notes';

type Db=ReturnType<typeof useZarn>['db'];
type Filter='all'|'mine'|'shared'|'loose'|'pinned';
type TaskInfo={title:string;project_id:string|null};
const filters:[Filter,string][]=[['all','All'],['mine','Mine'],['shared','Shared with me'],['loose','Not attached'],['pinned','Pinned']];
const kindIcon=(k:NoteKind,size=12)=>k==='project'?<FolderKanban size={size}/>:k==='lead'?<UserRound size={size}/>:<ListChecks size={size}/>;
const visIcon=(v:NoteVisibility)=>v==='private'?<Lock size={13}/>:v==='team'?<Users size={13}/>:<UsersRound size={13}/>;

// Write a note and choose who sees it. With a scope it belongs to that project, client or task; without one it is your own
// notes page, where a note can stand alone and be attached, moved or detached later.
export default function NotesPanel({scope,compact}:{scope?:NoteScope;compact?:boolean}){
 const z=useZarn(),{db,me,people}=z,confirm=useConfirm();
 const [notes,setNotes]=useState<Note[]>([]),[loaded,setLoaded]=useState(false),[err,setErr]=useState('');
 const [draft,setDraft]=useState(''),[vis,setVis]=useState<NoteVisibility>('private'),[attach,setAttach]=useState<NoteScope|null>(null),[busy,setBusy]=useState(false);
 const [filter,setFilter]=useState<Filter>('all'),[q,setQ]=useState('');
 const [menu,setMenu]=useState<string|null>(null),[editing,setEditing]=useState<{id:string;text:string}|null>(null),[picking,setPicking]=useState<string|null>(null),[open,setOpen]=useState<Set<string>>(new Set());
 const [tasks,setTasks]=useState<Record<string,TaskInfo>>({});
 // The composer is one quiet line until you use it. The project you opened last is offered as a one-tap place to file loose notes.
 const [focused,setFocused]=useState(false),[lastId]=useState(()=>lastProject()),formRef=useRef<HTMLFormElement>(null);
 const scopeKey=scope?`${scope.kind}:${scope.id}`:'all';

 useEffect(()=>{let live=true;void (async()=>{
  let query=db.from('zarn_notes').select(NOTE_COLUMNS).order('created_at',{ascending:false}).limit(300);
  if(scope)query=query.eq(scopeColumn[scope.kind],scope.id);
  const {data,error}=await query;
  if(!live)return;
  if(error){setErr('Could not load notes.');setLoaded(true);return;}
  setNotes(sortNotes((data??[]) as Note[]));setLoaded(true);
 })();return()=>{live=false;};},[db,scopeKey]); // eslint-disable-line react-hooks/exhaustive-deps

 // Close the composer when you click elsewhere, but not on its own dropdown menu, which is drawn outside the form.
 useEffect(()=>{
  if(!focused)return;
  const down=(e:PointerEvent)=>{const t=e.target as Element|null;if(t&&(formRef.current?.contains(t)||t.closest('.dd-menu')))return;setFocused(false);};
  document.addEventListener('pointerdown',down);
  return()=>document.removeEventListener('pointerdown',down);
 },[focused]);

 // On the notes page, look up the titles of the tasks that notes are attached to.
 const missingTasks=useMemo(()=>[...new Set(notes.map(n=>n.task_id).filter((x):x is string=>!!x))].filter(id=>!tasks[id]),[notes,tasks]);
 useEffect(()=>{
  if(scope||!missingTasks.length)return;let live=true;
  void (async()=>{
   const {data}=await db.from('zarn_tasks').select('id,title,project_id').in('id',missingTasks.slice(0,100));
   if(!live)return;
   setTasks(t=>{const next={...t};for(const r of (data??[]) as {id:string;title:string;project_id:string|null}[])next[r.id]={title:r.title,project_id:r.project_id};for(const id of missingTasks)next[id]??={title:'Task',project_id:null};return next;});
  })();
  return()=>{live=false;};
 },[db,scope,missingTasks]);

 const clientName=(id:string)=>{const c=z.channels.find(x=>x.kind==='client'&&x.lead_id===id);return c?z.title(c):'Client';};
 const nameOf=(s:NoteScope)=>s.kind==='project'?((z.projects??[]).find(p=>p.id===s.id)?.name??'Project'):s.kind==='lead'?clientName(s.id):(tasks[s.id]?.title??'Task');
 const hrefOf=(s:NoteScope)=>s.kind==='project'?`/zarn/projects/${s.id}`:s.kind==='lead'?`/zarn/clients/${s.id}`:tasks[s.id]?.project_id?`/zarn/projects/${tasks[s.id]!.project_id}`:'/zarn/todos';
 // A thin edge in the project's own colour shows where a note belongs. Clients and tasks without a project get a steady colour of their own.
 const projectColor=(id:string)=>(z.projects??[]).find(p=>p.id===id)?.color??accentFor(id);
 const accentOf=(at:NoteScope)=>at.kind==='project'?projectColor(at.id):at.kind==='lead'?accentFor(at.id):tasks[at.id]?.project_id?projectColor(tasks[at.id]!.project_id!):accentFor(at.id);
 const suggest=(z.projects??[]).find(p=>p.id===lastId&&!p.archived_at);

 const target=scope??attach;
 // A note with nothing to be "attached" to can only be private or team-wide.
 const effVis:NoteVisibility=!target&&vis==='attached'?'private':vis;
 const expanded=focused||!!draft||!!attach||vis!=='private';
 const visOptions=(t:NoteScope|null)=>[{value:'private',label:'Only me',hint:'Just you'},{value:'team',label:'Everyone on the team',hint:'All team members'},...(t?[{value:'attached',label:audienceName[t.kind],hint:`Whoever can see “${nameOf(t)}”`}]:[])];
 const visTip=(v:NoteVisibility,at:NoteScope|null)=>v==='private'?'Only you can see this':v==='team'?'Everyone on the team can see this':`${at?audienceName[at.kind]:'Members'} can see this`;

 async function add(){
  const body=draft.trim();if(!body||busy)return;
  setBusy(true);setErr('');
  const {data,error}=await db.from('zarn_notes').insert({user_id:me.user_id,body,visibility:effVis,...attachPatch(target)}).select(NOTE_COLUMNS).single();
  setBusy(false);
  if(error||!data){setErr('Could not save that note. Try again.');return;}
  setNotes(n=>sortNotes([data as Note,...n]));setDraft('');setFocused(false);
 }
 async function patch(id:string,values:Partial<Pick<Note,'body'|'pinned'|'visibility'|'project_id'|'lead_id'|'task_id'>>){
  setErr('');
  const {data,error}=await db.from('zarn_notes').update(values).eq('id',id).select(NOTE_COLUMNS).single();
  if(error||!data){setErr('Could not change that note.');return false;}
  const row=data as Note;
  setNotes(n=>sortNotes(n.map(x=>x.id===id?row:x).filter(x=>!scope||x[scopeColumn[scope.kind]]===scope.id)));
  return true;
 }
 // Moving or detaching a note changes who it is shared with when it is shared with "whoever is on the thing", so ask first.
 async function reattach(n:Note,to:NoteScope|null){
  const from=scopeOf(n);
  if(n.visibility==='attached'){
   if(!to&&!(await confirm({title:'Detach this note?',message:'It is shared with the people on what it is attached to. Once detached it becomes private and only you can see it.',confirm:'Detach'})))return;
   if(to&&from&&(to.kind!==from.kind||to.id!==from.id)&&!(await confirm({title:'Move this note?',message:`It is shared with ${audienceName[from.kind].toLowerCase()}. After the move it is shared with ${audienceName[to.kind].toLowerCase()} of the new place instead.`,confirm:'Move note'})))return;
  }
  await patch(n.id,{...attachPatch(to),visibility:!to&&n.visibility==='attached'?'private':n.visibility});
 }
 async function remove(n:Note){
  if(!(await confirm({title:'Delete this note?',message:'This can’t be undone.',confirm:'Delete note',danger:true})))return;
  const {error}=await db.from('zarn_notes').delete().eq('id',n.id);
  if(error){setErr('Could not delete that note.');return;}
  setNotes(a=>a.filter(x=>x.id!==n.id));
 }
 async function picked(s:NoteScope|null){
  const which=picking;setPicking(null);
  if(which==='new'){setAttach(s);return;}
  const n=notes.find(x=>x.id===which);if(n)await reattach(n,s);
 }

 const shown=useMemo(()=>{const needle=q.trim().toLowerCase();return notes.filter(n=>(filter==='all'||(filter==='mine'&&n.user_id===me.user_id)||(filter==='shared'&&n.user_id!==me.user_id)||(filter==='loose'&&!scopeOf(n))||(filter==='pinned'&&n.pinned))&&(!needle||n.body.toLowerCase().includes(needle)));},[notes,filter,q,me.user_id]);
 if(me.account_type==='guest')return <p className="zn-empty-line">Notes are for team members.</p>;

 function card(n:Note){
  const mine=n.user_id===me.user_id,at=scopeOf(n),long=n.body.length>320||n.body.split('\n').length>6,isOpen=open.has(n.id);
  const who=mine?'You':people[n.user_id]?.display_name??'Someone';
  const edge=!scope&&at?{'--note-accent':accentOf(at)} as React.CSSProperties:undefined;
  return <article key={n.id} style={edge} className={`zno-card${n.pinned?' is-pinned':''}${!scope?(at?' is-filed':' is-loose'):''}`}>
   <header>
    <span className="zno-by">{!mine&&<Avatar m={people[n.user_id]} size={22}/>}<b>{who}</b></span>
    <time>{dayOf(n.created_at)} {timeOf(n.created_at)}</time>
    <span className="zno-vis" title={visTip(n.visibility,at)} aria-label={visTip(n.visibility,at)} role="img">{visIcon(n.visibility)}</span>
    {n.pinned&&<Pin size={13} className="zno-pin" aria-label="Pinned"/>}
    {mine&&<div className="zno-menu-wrap">
     <button type="button" className="zp-icon-btn" aria-label="Note options" aria-expanded={menu===n.id} onClick={()=>setMenu(m=>m===n.id?null:n.id)}><Ellipsis size={16}/></button>
     {menu===n.id&&<><button type="button" className="zno-menu-scrim" aria-label="Close menu" onClick={()=>setMenu(null)}/>
      <div className="zno-menu" role="menu">
       <button type="button" role="menuitem" onClick={()=>{setMenu(null);setEditing({id:n.id,text:n.body});}}><Pencil size={14}/>Edit</button>
       <button type="button" role="menuitem" onClick={()=>{setMenu(null);void patch(n.id,{pinned:!n.pinned});}}>{n.pinned?<><PinOff size={14}/>Unpin</>:<><Pin size={14}/>Pin to top</>}</button>
       <button type="button" role="menuitem" onClick={()=>{setMenu(null);setPicking(n.id);}}><Paperclip size={14}/>{at?'Move to…':'Attach to…'}</button>
       {at&&<button type="button" role="menuitem" onClick={()=>{setMenu(null);void reattach(n,null);}}><Unlink size={14}/>Detach</button>}
       <p className="zno-menu-label">Who can see it</p>
       {visOptions(at).map(o=><button key={o.value} type="button" role="menuitemradio" aria-checked={n.visibility===o.value} onClick={()=>{setMenu(null);if(n.visibility!==o.value)void patch(n.id,{visibility:o.value as NoteVisibility});}}>{n.visibility===o.value?<Check size={14}/>:<span className="zno-gap"/>}{o.label}</button>)}
       <button type="button" role="menuitem" className="is-danger" onClick={()=>{setMenu(null);void remove(n);}}><Trash2 size={14}/>Delete</button>
      </div></>}
    </div>}
   </header>
   {editing?.id===n.id?<div className="zno-edit">
     <textarea className="zno-text" rows={4} maxLength={8000} autoFocus value={editing.text} onChange={e=>setEditing({id:n.id,text:e.target.value})} aria-label="Edit note"/>
     <div className="zno-edit-bar"><button type="button" className="zp-btn" onClick={()=>setEditing(null)}>Cancel</button><button type="button" className="zp-btn is-dark" disabled={!editing.text.trim()} onClick={async()=>{if(await patch(n.id,{body:editing.text.trim()}))setEditing(null);}}>Save</button></div>
    </div>
    :<><p className={`zno-body${long&&!isOpen?' is-clamped':''}`}>{n.body}</p>
     {long&&<button type="button" className="zn-link-btn" onClick={()=>setOpen(s=>{const x=new Set(s);if(x.has(n.id))x.delete(n.id);else x.add(n.id);return x;})}>{isOpen?'Show less':'Show more'}</button>}</>}
   {!scope&&<footer>
    {at?<Link className="zno-chip" href={hrefOf(at)}>{kindIcon(at.kind)}<span>{nameOf(at)}</span></Link>
     :mine?<><button type="button" className="zno-file" onClick={()=>setPicking(n.id)}><Paperclip size={12}/>Not filed yet</button>
       {suggest&&<button type="button" className="zno-suggest" onClick={()=>void reattach(n,{kind:'project',id:suggest.id})}><Plus size={12}/>File under <b>{suggest.name}</b></button>}</>
      :<span className="zno-loose">Not attached</span>}
   </footer>}
  </article>;
 }

 return <div className={`zno${compact?' is-compact':''}`}>
  <form ref={formRef} className={`zno-compose${expanded?' is-open':''}`} onFocus={()=>setFocused(true)} onSubmit={e=>{e.preventDefault();void add();}}>
   <textarea className="zno-text" rows={expanded?(compact?2:3):1} maxLength={8000} value={draft} aria-label="New note"
    placeholder={scope?`Write a note about this ${kindNoun[scope.kind]}…`:'Jot something down…'}
    onChange={e=>setDraft(e.target.value)}
    onKeyDown={e=>{if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();void add();}else if(e.key==='Escape'&&!draft){setFocused(false);e.currentTarget.blur();}}}/>
   <div className="zno-compose-bar">
    <Dropdown variant="toolbar" label="Who can see this note" icon={visIcon(effVis)} value={effVis} onChange={v=>setVis(v as NoteVisibility)} options={visOptions(target)}/>
    {!scope&&(attach?<span className="zno-chip is-set">{kindIcon(attach.kind)}<span>{nameOf(attach)}</span><button type="button" aria-label="Remove attachment" onClick={()=>setAttach(null)}><X size={12}/></button></span>
     :<button type="button" className="zp-btn" onClick={()=>setPicking('new')}><Paperclip size={14}/>Attach</button>)}
    <button type="submit" className="zp-btn is-dark zno-save" disabled={busy||!draft.trim()}>{busy?'Saving…':'Save note'}</button>
   </div>
  </form>
  {err&&<p className="zn-error" role="alert">{err}</p>}
  {!scope&&notes.length>0&&<div className="zno-tools">
   <div className="zno-filters" role="group" aria-label="Filter notes">{filters.map(([k,l])=><button key={k} type="button" aria-pressed={filter===k} className={filter===k?'is-on':''} onClick={()=>setFilter(k)}>{l}</button>)}</div>
   <label className="zp-search"><Search size={14}/><input placeholder="Search notes" value={q} onChange={e=>setQ(e.target.value)} aria-label="Search notes"/></label>
  </div>}
  {!loaded?<p className="zn-loading">Loading notes…</p>
   :shown.length?<div className="zno-list">{shown.map(card)}</div>
   :<p className="zn-empty-line">{notes.length?'No notes match.':scope?`No notes on this ${kindNoun[scope.kind]} yet.`:'No notes yet. Write your first one above.'}</p>}
  {picking&&<AttachDialog current={picking==='new'?attach:scopeOf(notes.find(x=>x.id===picking)??{project_id:null,lead_id:null,task_id:null})} db={db}
   projects={(z.projects??[]).filter(p=>!p.archived_at).map(p=>({id:p.id,name:p.name}))}
   clients={z.channels.filter(c=>c.kind==='client'&&c.lead_id).map(c=>({id:c.lead_id as string,name:z.title(c)}))}
   onPick={s=>void picked(s)} onClose={()=>setPicking(null)}/>}
 </div>;
}

// Pick what a note is attached to: a project, a client or a task. Detach puts it back on its own.
function AttachDialog({current,projects,clients,db,onPick,onClose}:{current:NoteScope|null;projects:{id:string;name:string}[];clients:{id:string;name:string}[];db:Db;onPick:(s:NoteScope|null)=>void;onClose:()=>void}){
 const [kind,setKind]=useState<NoteKind>(current?.kind??'project'),[q,setQ]=useState(''),[tasks,setTasks]=useState<{id:string;title:string}[]|null>(null);
 useEffect(()=>{
  if(kind!=='task')return;let live=true;
  const wait=setTimeout(()=>{void (async()=>{
   let query=db.from('zarn_tasks').select('id,title').order('created_at',{ascending:false}).limit(50);
   const s=q.trim().replace(/[%_\\,()]/g,'');if(s)query=query.ilike('title',`%${s}%`);
   const {data}=await query;if(live)setTasks((data??[]) as {id:string;title:string}[]);
  })();},q?250:0);
  return()=>{live=false;clearTimeout(wait);};
 },[db,kind,q]);
 const needle=q.trim().toLowerCase();
 const rows:{id:string;name:string}[]=kind==='project'?projects.filter(p=>p.name.toLowerCase().includes(needle)):kind==='lead'?clients.filter(c=>c.name.toLowerCase().includes(needle)):(tasks??[]).map(t=>({id:t.id,name:t.title||'Untitled task'}));
 const tabs:[NoteKind,string][]=[['project','Project'],['lead','Client'],['task','Task']];
 return <Modal title="Attach note" onClose={onClose}>
  <div className="zn-modal-body">
   <div className="zno-seg" role="tablist">{tabs.map(([k,l])=><button key={k} type="button" role="tab" aria-selected={kind===k} className={kind===k?'is-on':''} onClick={()=>{setKind(k);setQ('');}}>{kindIcon(k,14)}{l}</button>)}</div>
   <input className="zn-input" value={q} onChange={e=>setQ(e.target.value)} placeholder={`Search ${kind==='lead'?'clients':kind==='project'?'projects':'tasks'}`} aria-label="Search"/>
   <ul className="zn-list zn-list-scroll">
    {rows.map(r=><li key={r.id}><button type="button" className="zno-pick" onClick={()=>onPick({kind,id:r.id})}><span>{r.name}</span>{current?.kind===kind&&current.id===r.id&&<em>Current</em>}</button></li>)}
    {!rows.length&&<li className="zno-none">{kind==='task'&&tasks===null?'Loading…':'Nothing found.'}</li>}
   </ul>
  </div>
  <div className="zn-modal-foot">{current&&<button type="button" className="zn-btn" onClick={()=>onPick(null)}><Unlink size={14}/>Detach</button>}<button type="button" className="zn-btn" onClick={onClose}>Cancel</button></div>
 </Modal>;
}
