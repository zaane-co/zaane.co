'use client';
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {FileText,ListChecks,Lock,Mic,Paperclip,Pin,Plus,Search,Users,UsersRound} from 'lucide-react';
import NoteAttachDialog,{kindIcon} from './NoteAttachDialog';
import {Avatar,dayOf} from './format';
import {useConfirm} from './ConfirmProvider';
import {useZarn} from './ZarnProvider';
import {NOTE_COLUMNS,accentFor,attachPatch,audienceName,checkProgress,kindNoun,lastProject,previewText,scopeColumn,scopeOf,sortNotes,splitNote,type Note,type NoteScope,type NoteVisibility} from '@/lib/zarn-notes';
import {emitNote,onNote,openNoteWindow} from '@/lib/zarn-notes-bus';

type Filter='all'|'mine'|'shared'|'loose'|'pinned';
type TaskInfo={title:string;project_id:string|null};
const filters:[Filter,string][]=[['all','All'],['mine','Mine'],['shared','Shared with me'],['loose','Not attached'],['pinned','Pinned']];
const visIcon=(v:NoteVisibility)=>v==='private'?<Lock size={13}/>:v==='team'?<Users size={13}/>:<UsersRound size={13}/>;

// Notes as a board of cards. Writing happens in the floating note window (press N, paste, or tap "New note"), which saves as you type;
// this board shows the notes and keeps in step with it.
export default function NotesPanel({scope,compact}:{scope?:NoteScope;compact?:boolean}){
 const z=useZarn(),{db,me,people}=z,confirm=useConfirm();
 const [notes,setNotes]=useState<Note[]>([]),[loaded,setLoaded]=useState(false),[err,setErr]=useState('');
 const [filter,setFilter]=useState<Filter>('all'),[q,setQ]=useState('');
 const [audio,setAudio]=useState<Record<string,number>>({}),[docs,setDocs]=useState<Record<string,number>>({}),[picking,setPicking]=useState<Note|null>(null),[tasks,setTasks]=useState<Record<string,TaskInfo>>({});
 const [lastId]=useState(()=>lastProject());
 const scopeKey=scope?`${scope.kind}:${scope.id}`:'all';

 useEffect(()=>{let live=true;void (async()=>{
  let query=db.from('zarn_notes').select(NOTE_COLUMNS).order('created_at',{ascending:false}).limit(300);
  if(scope)query=query.eq(scopeColumn[scope.kind],scope.id);
  const {data,error}=await query;
  if(!live)return;
  if(error){setErr('Could not load notes.');setLoaded(true);return;}
  setNotes(sortNotes((data??[]) as Note[]));setLoaded(true);
  // How many recordings each note has, for the mic mark on its card.
  const {data:clips}=await db.from('zarn_note_audio').select('note_id').limit(2000);
  if(!live)return;
  const counts:Record<string,number>={};for(const c of (clips??[]) as {note_id:string}[])counts[c.note_id]=(counts[c.note_id]??0)+1;
  setAudio(counts);
  const {data:fl}=await db.from('zarn_note_files').select('note_id').limit(2000);
  if(!live)return;
  const fc:Record<string,number>={};for(const c of (fl??[]) as {note_id:string}[])fc[c.note_id]=(fc[c.note_id]??0)+1;
  setDocs(fc);
 })();return()=>{live=false;};},[db,scopeKey]); // eslint-disable-line react-hooks/exhaustive-deps

 // Whatever the note window saves, moves or deletes shows up here at once.
 useEffect(()=>onNote(d=>{
  if(d.type==='audio'){setAudio(a=>({...a,[d.noteId]:d.count}));return;}
  if(d.type==='files'){setDocs(a=>({...a,[d.noteId]:d.count}));return;}
  if(d.type==='delete'){setNotes(n=>n.filter(x=>x.id!==d.id));return;}
  const row=d.note,inScope=!scope||row[scopeColumn[scope.kind]]===scope.id;
  setNotes(n=>sortNotes(inScope?(n.some(x=>x.id===row.id)?n.map(x=>x.id===row.id?row:x):[row,...n]):n.filter(x=>x.id!==row.id)));
 }),[scopeKey]); // eslint-disable-line react-hooks/exhaustive-deps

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
 const visTip=(v:NoteVisibility,at:NoteScope|null)=>v==='private'?'Only you can see this':v==='team'?'Everyone on the team can see this':`${at?audienceName[at.kind]:'Members'} can see this`;

 // Moving or detaching a note changes who it is shared with when it is shared with "whoever is on the thing", so ask first.
 async function reattach(n:Note,to:NoteScope|null){
  const from=scopeOf(n);
  if(n.visibility==='attached'){
   if(!to&&!(await confirm({title:'Detach this note?',message:'It is shared with the people on what it is attached to. Once detached it becomes private and only you can see it.',confirm:'Detach'})))return;
   if(to&&from&&(to.kind!==from.kind||to.id!==from.id)&&!(await confirm({title:'Move this note?',message:`It is shared with ${audienceName[from.kind].toLowerCase()}. After the move it is shared with ${audienceName[to.kind].toLowerCase()} of the new place instead.`,confirm:'Move note'})))return;
  }
  setErr('');
  const {data,error}=await db.from('zarn_notes').update({...attachPatch(to),visibility:!to&&n.visibility==='attached'?'private':n.visibility}).eq('id',n.id).select(NOTE_COLUMNS).single();
  if(error||!data){setErr('Could not change that note.');return;}
  emitNote({type:'upsert',note:data as Note});
 }

 const shown=useMemo(()=>{const needle=q.trim().toLowerCase();return notes.filter(n=>(filter==='all'||(filter==='mine'&&n.user_id===me.user_id)||(filter==='shared'&&n.user_id!==me.user_id)||(filter==='loose'&&!scopeOf(n))||(filter==='pinned'&&n.pinned))&&(!needle||n.body.toLowerCase().includes(needle)));},[notes,filter,q,me.user_id]);
 if(me.account_type==='guest')return <p className="zn-empty-line">Notes are for team members.</p>;
 const newNote=()=>openNoteWindow({attach:scope??null});

 function tile(n:Note){
  const mine=n.user_id===me.user_id,at=scopeOf(n),{title,body}=splitNote(n.body);
  const edge=!scope&&at?{'--note-accent':accentOf(at)} as React.CSSProperties:undefined;
  return <article key={n.id} style={edge} className={`zno-tile${n.pinned?' is-pinned':''}${!scope?(at?' is-filed':' is-loose'):''}`}>
   <button type="button" className="zno-tile-open" onClick={()=>openNoteWindow({note:n,siblings:shown})}>
    <b className="zno-tile-title">{title.trim()||'Untitled'}</b>
    {(()=>{const pv=previewText(body);return <span className={`zno-tile-text${pv?"":" is-empty"}`}>{pv||"No text"}</span>;})()}
   </button>
   <footer>
    <span className="zno-vis" title={visTip(n.visibility,at)} aria-label={visTip(n.visibility,at)} role="img">{visIcon(n.visibility)}</span>
    {n.pinned&&<Pin size={12} className="zno-pin" aria-label="Pinned"/>}
    {(()=>{const p=checkProgress(n.body);return p.total>0&&<span className="zno-prog" title={`${p.done} of ${p.total} done`}><ListChecks size={12}/>{p.done}/{p.total}</span>;})()}
    {(audio[n.id]??0)>0&&<span className="zno-prog" title={`${audio[n.id]} voice note${audio[n.id]===1?'':'s'}`}><Mic size={12}/>{audio[n.id]}</span>}
    {(docs[n.id]??0)>0&&<span className="zno-prog" title={`${docs[n.id]} file${docs[n.id]===1?'':'s'}`}><FileText size={12}/>{docs[n.id]}</span>}
    {!scope&&(at?<Link className="zno-chip" href={hrefOf(at)}>{kindIcon(at.kind)}<span>{nameOf(at)}</span></Link>
     :mine?<><button type="button" className="zno-file" onClick={()=>setPicking(n)}><Paperclip size={12}/>Not filed yet</button>
       {suggest&&<button type="button" className="zno-suggest" onClick={()=>void reattach(n,{kind:'project',id:suggest.id})}><Plus size={12}/>File under <b>{suggest.name}</b></button>}</>
      :<span className="zno-loose">Not attached</span>)}
    <span className="zno-tile-meta">{!mine&&<Avatar m={people[n.user_id]} size={16}/>}<time>{dayOf(n.updated_at)}</time></span>
   </footer>
  </article>;
 }

 return <div className={`zno${compact?' is-compact':''}`}>
  <div className="zno-top">
   {!scope&&notes.length>0?<div className="zno-filters" role="group" aria-label="Filter notes">{filters.map(([k,l])=><button key={k} type="button" aria-pressed={filter===k} className={filter===k?'is-on':''} onClick={()=>setFilter(k)}>{l}</button>)}</div>:<span/>}
   <div className="zno-top-right">
    {!scope&&notes.length>0&&<label className="zp-search"><Search size={14}/><input placeholder="Search notes" value={q} onChange={e=>setQ(e.target.value)} aria-label="Search notes"/></label>}
    <button type="button" className="zp-btn is-dark" title="New note (N)" onClick={newNote}><Plus size={15}/>New note</button>
   </div>
  </div>
  {err&&<p className="zn-error" role="alert">{err}</p>}
  {!loaded?<p className="zn-loading">Loading notes…</p>
   :<div className="zno-board">
    <button type="button" className="zno-new" onClick={newNote}><Plus size={18}/><span>New note</span><small>or press N, or paste</small></button>
    <button type="button" className="zno-fab" aria-label="New note" onClick={newNote}><Plus size={26}/></button>
    {shown.map(tile)}
   </div>}
  {loaded&&!shown.length&&<p className="zn-empty-line">{notes.length?'No notes match.':scope?`No notes on this ${kindNoun[scope.kind]} yet.`:'No notes yet. Tap “New note” and start writing.'}</p>}
  {picking&&<NoteAttachDialog current={scopeOf(picking)} onPick={s=>{const n=picking;setPicking(null);void reattach(n,s);}} onClose={()=>setPicking(null)}/>}
 </div>;
}
