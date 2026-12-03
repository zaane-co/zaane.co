'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import Link from 'next/link';
import {FolderKanban,ListChecks,Lock,Paperclip,Pin,PinOff,Plus,Search,Trash2,Unlink,UserRound,Users,UsersRound,X} from 'lucide-react';
import Dropdown from '@/components/ui/Dropdown';
import {Modal} from './Dialogs';
import {Avatar,dayOf,timeOf} from './format';
import {useConfirm} from './ConfirmProvider';
import {useZarn} from './ZarnProvider';
import {NOTE_COLUMNS,accentFor,attachPatch,audienceName,joinNote,kindNoun,lastProject,scopeColumn,scopeOf,sortNotes,splitNote,type Note,type NoteKind,type NoteScope,type NoteVisibility} from '@/lib/zarn-notes';

type Db=ReturnType<typeof useZarn>['db'];
type Filter='all'|'mine'|'shared'|'loose'|'pinned';
type TaskInfo={title:string;project_id:string|null};
type Status='idle'|'saving'|'saved'|'error';
const filters:[Filter,string][]=[['all','All'],['mine','Mine'],['shared','Shared with me'],['loose','Not attached'],['pinned','Pinned']];
const kindIcon=(k:NoteKind,size=12)=>k==='project'?<FolderKanban size={size}/>:k==='lead'?<UserRound size={size}/>:<ListChecks size={size}/>;
const visIcon=(v:NoteVisibility)=>v==='private'?<Lock size={13}/>:v==='team'?<Users size={13}/>:<UsersRound size={13}/>;

// Notes as a board of cards. Tap "New note" and a blank page opens with the cursor in it: the first line is the title, it saves by itself,
// and nothing has to be chosen first. Who can see it and where it is filed can be set on the page, or later.
export default function NotesPanel({scope,compact}:{scope?:NoteScope;compact?:boolean}){
 const z=useZarn(),{db,me,people}=z,confirm=useConfirm();
 const [notes,setNotes]=useState<Note[]>([]),[loaded,setLoaded]=useState(false),[err,setErr]=useState('');
 const [filter,setFilter]=useState<Filter>('all'),[q,setQ]=useState('');
 const [picking,setPicking]=useState<string|null>(null),[tasks,setTasks]=useState<Record<string,TaskInfo>>({});
 const [lastId]=useState(()=>lastProject());
 // The writing page. A new note is only created once something is typed, then updated as you go.
 const [sheetOpen,setSheetOpen]=useState(false),[sheetId,setSheetId]=useState<string|null>(null),[text,setText]=useState(''),[status,setStatus]=useState<Status>('idle');
 const [dVis,setDVis]=useState<NoteVisibility>('private'),[dAttach,setDAttach]=useState<NoteScope|null>(null);
 const idRef=useRef<string|null>(null),latest=useRef(''),lastSaved=useRef(''),timer=useRef<ReturnType<typeof setTimeout>|null>(null),run=useRef<Promise<void>|null>(null);
 const draft=useRef<{vis:NoteVisibility;attach:NoteScope|null}>({vis:'private',attach:null}),bodyRef=useRef<HTMLTextAreaElement>(null);
 const scopeKey=scope?`${scope.kind}:${scope.id}`:'all';

 useEffect(()=>{let live=true;void (async()=>{
  let query=db.from('zarn_notes').select(NOTE_COLUMNS).order('created_at',{ascending:false}).limit(300);
  if(scope)query=query.eq(scopeColumn[scope.kind],scope.id);
  const {data,error}=await query;
  if(!live)return;
  if(error){setErr('Could not load notes.');setLoaded(true);return;}
  setNotes(sortNotes((data??[]) as Note[]));setLoaded(true);
 })();return()=>{live=false;};},[db,scopeKey]); // eslint-disable-line react-hooks/exhaustive-deps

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
 const visOptions=(t:NoteScope|null)=>[{value:'private',label:'Only me',hint:'Just you'},{value:'team',label:'Everyone on the team',hint:'All team members'},...(t?[{value:'attached',label:audienceName[t.kind],hint:`Whoever can see “${nameOf(t)}”`}]:[])];
 const visTip=(v:NoteVisibility,at:NoteScope|null)=>v==='private'?'Only you can see this':v==='team'?'Everyone on the team can see this':`${at?audienceName[at.kind]:'Members'} can see this`;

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

 // Saves what is on the page. It makes the note on the first words, then keeps updating it, and re-checks after each save so nothing typed in
 // the meantime is lost.
 async function loop(){
  for(;;){
   const t=latest.current;
   if(t===lastSaved.current||!t.trim())break;
   setStatus('saving');
   if(!idRef.current){
    const target=scope??draft.current.attach,v:NoteVisibility=!target&&draft.current.vis==='attached'?'private':draft.current.vis;
    const {data,error}=await db.from('zarn_notes').insert({user_id:me.user_id,body:t,visibility:v,...attachPatch(target)}).select(NOTE_COLUMNS).single();
    if(error||!data){setStatus('error');return;}
    idRef.current=(data as Note).id;setSheetId((data as Note).id);setNotes(n=>sortNotes([data as Note,...n]));
   }else{
    const {data,error}=await db.from('zarn_notes').update({body:t}).eq('id',idRef.current).select(NOTE_COLUMNS).single();
    if(error||!data){setStatus('error');return;}
    const row=data as Note;setNotes(n=>sortNotes(n.map(x=>x.id===row.id?row:x)));
   }
   lastSaved.current=t;
  }
  setStatus(latest.current.trim()?'saved':'idle');
 }
 function flush(){if(!run.current)run.current=loop().finally(()=>{run.current=null;});return run.current;}
 function onText(t:string){
  setText(t);latest.current=t;setStatus('saving');
  if(timer.current)clearTimeout(timer.current);
  timer.current=setTimeout(()=>void flush(),700);
 }
 function openNew(initial=''){
  idRef.current=null;latest.current=initial;lastSaved.current='';draft.current={vis:'private',attach:null};
  setText(initial);setStatus(initial?'saving':'idle');setSheetId(null);setDVis('private');setDAttach(null);setSheetOpen(true);
  if(initial){
   // Pasted text goes straight into the body, the cursor lands at its end, and it is saved without waiting.
   setTimeout(()=>{const b=bodyRef.current;if(b){b.focus();b.setSelectionRange(b.value.length,b.value.length);}},60);
   void flush();
  }
 }
 // Quick capture: press N, or paste, anywhere on the page (outside a text field) and a new note opens at once. Pasted text becomes its body.
 const hot=useRef<{open:(t:string)=>void;ok:boolean}>({open:()=>{},ok:false});
 hot.current={open:(t:string)=>openNew(t),ok:!compact&&!sheetOpen&&!picking&&me.account_type!=='guest'};
 useEffect(()=>{
  const free=(e:Event)=>{const t=e.target as HTMLElement|null;return hot.current.ok&&!document.querySelector('.zn-modal-scrim')&&!(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)));};
  const key=(e:KeyboardEvent)=>{if(e.key.toLowerCase()==='n'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey&&!e.repeat&&free(e)){e.preventDefault();hot.current.open('');}};
  const paste=(e:ClipboardEvent)=>{const t=e.clipboardData?.getData('text/plain')??'';if(!t.trim()||!free(e))return;e.preventDefault();hot.current.open('\n'+t.slice(0,7989));};
  window.addEventListener('keydown',key);window.addEventListener('paste',paste);
  return()=>{window.removeEventListener('keydown',key);window.removeEventListener('paste',paste);};
 },[]);
 function openNote(n:Note){
  idRef.current=n.id;latest.current=n.body;lastSaved.current=n.body;
  setText(n.body);setStatus('idle');setSheetId(n.id);setSheetOpen(true);
 }
 async function closeSheet(){
  if(timer.current)clearTimeout(timer.current);
  await flush();await flush();
  const id=idRef.current;
  if(!latest.current.trim()){
   // Nothing written, or everything cleared: like tearing out a blank page.
   if(id){const {error}=await db.from('zarn_notes').delete().eq('id',id);if(!error)setNotes(a=>a.filter(x=>x.id!==id));}
  }else if(latest.current!==lastSaved.current){setStatus('error');return;}
  setSheetOpen(false);setSheetId(null);idRef.current=null;
 }
 useEffect(()=>{
  if(!sheetOpen)return;
  const k=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!picking)void closeSheet();};
  window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);
 },[sheetOpen,picking]); // eslint-disable-line react-hooks/exhaustive-deps
 async function removeNote(n:Note){
  if(!(await confirm({title:'Delete this note?',message:'This can’t be undone.',confirm:'Delete note',danger:true})))return false;
  const {error}=await db.from('zarn_notes').delete().eq('id',n.id);
  if(error){setErr('Could not delete that note.');return false;}
  setNotes(a=>a.filter(x=>x.id!==n.id));return true;
 }
 async function picked(s:NoteScope|null){
  const which=picking;setPicking(null);
  if(which==='draft'){draft.current={...draft.current,attach:s};setDAttach(s);return;}
  const n=notes.find(x=>x.id===which);if(n)await reattach(n,s);
 }

 const shown=useMemo(()=>{const needle=q.trim().toLowerCase();return notes.filter(n=>(filter==='all'||(filter==='mine'&&n.user_id===me.user_id)||(filter==='shared'&&n.user_id!==me.user_id)||(filter==='loose'&&!scopeOf(n))||(filter==='pinned'&&n.pinned))&&(!needle||n.body.toLowerCase().includes(needle)));},[notes,filter,q,me.user_id]);
 if(me.account_type==='guest')return <p className="zn-empty-line">Notes are for team members.</p>;

 function tile(n:Note){
  const mine=n.user_id===me.user_id,at=scopeOf(n),{title,body}=splitNote(n.body);
  const edge=!scope&&at?{'--note-accent':accentOf(at)} as React.CSSProperties:undefined;
  return <article key={n.id} style={edge} className={`zno-tile${n.pinned?' is-pinned':''}${!scope?(at?' is-filed':' is-loose'):''}`}>
   <button type="button" className="zno-tile-open" onClick={()=>openNote(n)}>
    <b className="zno-tile-title">{title.trim()||'Untitled'}</b>
    {body.trim()&&<span className="zno-tile-text">{body.trim()}</span>}
   </button>
   <footer>
    <span className="zno-vis" title={visTip(n.visibility,at)} aria-label={visTip(n.visibility,at)} role="img">{visIcon(n.visibility)}</span>
    {n.pinned&&<Pin size={12} className="zno-pin" aria-label="Pinned"/>}
    {!scope&&(at?<Link className="zno-chip" href={hrefOf(at)}>{kindIcon(at.kind)}<span>{nameOf(at)}</span></Link>
     :mine?<><button type="button" className="zno-file" onClick={()=>setPicking(n.id)}><Paperclip size={12}/>Not filed yet</button>
       {suggest&&<button type="button" className="zno-suggest" onClick={()=>void reattach(n,{kind:'project',id:suggest.id})}><Plus size={12}/>File under <b>{suggest.name}</b></button>}</>
      :<span className="zno-loose">Not attached</span>)}
    <span className="zno-tile-meta">{!mine&&<Avatar m={people[n.user_id]} size={16}/>}<time>{dayOf(n.updated_at)}</time></span>
   </footer>
  </article>;
 }

 // The writing page for one note.
 const cur=sheetId?notes.find(x=>x.id===sheetId)??null:null;
 const readOnly=!!cur&&cur.user_id!==me.user_id;
 const sheetTarget:NoteScope|null=cur?scopeOf(cur):(scope??dAttach);
 const sheetVis:NoteVisibility=cur?cur.visibility:(!sheetTarget&&dVis==='attached'?'private':dVis);
 const {title:sTitle,body:sBody}=splitNote(text);
 const statusText=status==='saving'?'Saving…':status==='saved'?'Saved':status==='error'?'Could not save. Keep typing to retry.':'';
 const setVisibility=(v:NoteVisibility)=>{if(cur){if(v!==cur.visibility)void patch(cur.id,{visibility:v});}else{draft.current={...draft.current,vis:v};setDVis(v);}};

 return <div className={`zno${compact?' is-compact':''}`}>
  <div className="zno-top">
   {!scope&&notes.length>0?<div className="zno-filters" role="group" aria-label="Filter notes">{filters.map(([k,l])=><button key={k} type="button" aria-pressed={filter===k} className={filter===k?'is-on':''} onClick={()=>setFilter(k)}>{l}</button>)}</div>:<span/>}
   <div className="zno-top-right">
    {!scope&&notes.length>0&&<label className="zp-search"><Search size={14}/><input placeholder="Search notes" value={q} onChange={e=>setQ(e.target.value)} aria-label="Search notes"/></label>}
    <button type="button" className="zp-btn is-dark" title="New note (N)" onClick={()=>openNew()}><Plus size={15}/>New note</button>
   </div>
  </div>
  {err&&<p className="zn-error" role="alert">{err}</p>}
  {!loaded?<p className="zn-loading">Loading notes…</p>
   :<div className="zno-board">
    <button type="button" className="zno-new" onClick={()=>openNew()}><Plus size={18}/><span>New note</span><small>or press N, or paste</small></button>
    {shown.map(tile)}
   </div>}
  {loaded&&!shown.length&&<p className="zn-empty-line">{notes.length?'No notes match.':scope?`No notes on this ${kindNoun[scope.kind]} yet.`:'No notes yet. Tap “New note” and start writing.'}</p>}

  {sheetOpen&&<>
   <button type="button" className="zno-scrim" aria-label="Close note" onClick={()=>void closeSheet()}/>
   <aside className="zno-sheet" role="dialog" aria-label="Note">
    <header>
     <button type="button" className="zp-icon-btn" aria-label="Close note" onClick={()=>void closeSheet()}><X size={17}/></button>
     <span className={`zno-state${status==='error'?' is-error':''}`} role="status">{statusText}</span>
     {!readOnly&&<div className="zno-sheet-tools">
      <Dropdown variant="toolbar" label="Who can see this note" icon={visIcon(sheetVis)} value={sheetVis} onChange={v=>setVisibility(v as NoteVisibility)} options={visOptions(sheetTarget)}/>
      {!scope&&(sheetTarget?<span className="zno-chip is-set">{kindIcon(sheetTarget.kind)}<span>{nameOf(sheetTarget)}</span>
        <button type="button" aria-label="Change what it is attached to" onClick={()=>setPicking(cur?cur.id:'draft')}><Paperclip size={12}/></button></span>
       :<button type="button" className="zp-btn" onClick={()=>setPicking(cur?cur.id:'draft')}><Paperclip size={14}/>Attach</button>)}
      {cur&&<button type="button" className="zp-icon-btn" aria-label={cur.pinned?'Unpin note':'Pin note'} title={cur.pinned?'Unpin':'Pin to top'} onClick={()=>void patch(cur.id,{pinned:!cur.pinned})}>{cur.pinned?<PinOff size={16}/>:<Pin size={16}/>}</button>}
      {cur&&<button type="button" className="zp-icon-btn" aria-label="Delete note" title="Delete" onClick={async()=>{if(await removeNote(cur)){if(timer.current)clearTimeout(timer.current);latest.current='';lastSaved.current='';idRef.current=null;setSheetOpen(false);setSheetId(null);}}}><Trash2 size={16}/></button>}
     </div>}
    </header>
    <div className="zno-page-body" data-lenis-prevent>
     <input className="zno-title" value={sTitle} maxLength={160} readOnly={readOnly} autoFocus={!readOnly&&!cur} placeholder="Title" aria-label="Title"
      onChange={e=>onText(joinNote(e.target.value.replace(/\n/g,' '),sBody))}
      onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();bodyRef.current?.focus();}}}/>
     <textarea ref={bodyRef} className="zno-write" value={sBody} maxLength={8000} readOnly={readOnly} placeholder={readOnly?'':'Start writing…'} aria-label="Note"
      onChange={e=>onText(joinNote(sTitle,e.target.value))}/>
    </div>
    <footer className="zno-sheet-foot">
     {readOnly&&cur?<span>By {people[cur.user_id]?.display_name??'a teammate'} · {dayOf(cur.updated_at)} {timeOf(cur.updated_at)}</span>
      :cur?<span>{dayOf(cur.created_at)} {timeOf(cur.created_at)}</span>:<span>New note</span>}
    </footer>
   </aside></>}
  {picking&&<AttachDialog current={picking==='draft'?dAttach:scopeOf(notes.find(x=>x.id===picking)??{project_id:null,lead_id:null,task_id:null})} db={db}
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
