'use client';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ChevronLeft,ChevronRight,ChevronUp,ListChecks,ListTodo,Lock,Maximize2,Minimize2,Minus,Paperclip,Pin,PinOff,PictureInPicture2,Trash2,Undo2,Users,UsersRound,X} from 'lucide-react';
import Dropdown from '@/components/ui/Dropdown';
import NoteAttachDialog,{kindIcon} from './NoteAttachDialog';
import NoteToTask from './NoteToTask';
import NoteBody,{type BodyApi} from './NoteBody';
import {MediaBar,sendNoteFiles,useNoteMedia,type Clip,type Doc} from './note-media';
import {isFileDrag} from './drop';
import {dayOf,timeOf} from './format';
import {useConfirm} from './ConfirmProvider';
import {useZarn} from './ZarnProvider';
import {AUDIO_BUCKET,FILES_BUCKET,NOTE_COLUMNS,attachPatch,audienceName,hasCheck,joinNote,scopeOf,splitNote,type Note,type NoteScope,type NoteVisibility} from '@/lib/zarn-notes';
import {emitNote,onNote,type OpenNote} from '@/lib/zarn-notes-bus';
import {appendAtts,buildBody,insertAt,parseBody,removeAtt,type Att} from '@/lib/zarn-note-blocks';

type Status='idle'|'saving'|'saved'|'error';
type Mode='float'|'full'|'min';
const SIZE_KEY='zarn-note-size';
const visIcon=(v:NoteVisibility)=>v==='private'?<Lock size={13}/>:v==='team'?<Users size={13}/>:<UsersRound size={13}/>;
const readSize=()=>{try{const s=JSON.parse(localStorage.getItem(SIZE_KEY)??'null') as {w:number;h:number}|null;if(s&&s.w>0&&s.h>0)return s;}catch{}return {w:400,h:480};};

// One note that floats over every ZARN page. It stays open while you move around, can be dragged bigger, tucked down to its title bar,
// or opened full screen. Press N or paste anywhere to start a note; it saves as you type.
export default function NoteWindow(){
 const z=useZarn(),{db,me,people}=z,confirm=useConfirm();
 const [open,setOpen]=useState(false),[mode,setMode]=useState<Mode>('float'),[size,setSize]=useState({w:400,h:480});
 const [note,setNote]=useState<Note|null>(null),[text,setText]=useState(''),[status,setStatus]=useState<Status>('idle'),[picking,setPicking]=useState(false);
 const [dVis,setDVis]=useState<NoteVisibility>('private'),[dAttach,setDAttach]=useState<NoteScope|null>(null),[names,setNames]=useState<Record<string,string>>({});
 const pipRef=useRef<Window|null>(null),audioRef=useRef(0),filesRef=useRef(0),recRef=useRef(false);
 const [pip,setPip]=useState<{root:HTMLElement}|null>(null),[siblings,setSiblings]=useState<Note[]>([]),[tasking,setTasking]=useState(false);
 const idRef=useRef<string|null>(null),latest=useRef(''),lastSaved=useRef(''),timer=useRef<ReturnType<typeof setTimeout>|null>(null),run=useRef<Promise<void>|null>(null);
 const draft=useRef<{vis:NoteVisibility;attach:NoteScope|null}>({vis:'private',attach:null});
 const winRef=useRef<HTMLElement>(null),titleRef=useRef<HTMLInputElement>(null),bodyApi=useRef<BodyApi|null>(null),drag=useRef<{x:number;y:number;w:number;h:number;dir:string}|null>(null);


 const target:NoteScope|null=note?scopeOf(note):dAttach;
 const vis:NoteVisibility=note?note.visibility:(!target&&dVis==='attached'?'private':dVis);
 const readOnly=!!note&&note.user_id!==me.user_id;
 // The chip needs the name of what the note is attached to. Tasks are looked up once.
 useEffect(()=>{
  if(target?.kind!=='task'||names[target.id])return;let live=true;const id=target.id;
  void (async()=>{const {data}=await db.from('zarn_tasks').select('title').eq('id',id).maybeSingle();if(live)setNames(n=>({...n,[id]:(data as {title:string}|null)?.title??'Task'}));})();
  return()=>{live=false;};
 },[db,target,names]);
 const nameOf=(s:NoteScope)=>s.kind==='project'?((z.projects??[]).find(p=>p.id===s.id)?.name??'Project'):s.kind==='lead'?(()=>{const c=z.channels.find(x=>x.kind==='client'&&x.lead_id===s.id);return c?z.title(c):'Client';})():(names[s.id]??'Task');

 // Saves what is on the page. It makes the note on the first words, then keeps updating it, and re-checks after each save so nothing typed in
 // the meantime is lost.
 async function loop(){
  for(;;){
   const t=latest.current;
   if(t===lastSaved.current||!t.trim())break;
   setStatus('saving');
   if(!idRef.current){
    const at=draft.current.attach,v:NoteVisibility=!at&&draft.current.vis==='attached'?'private':draft.current.vis;
    const {data,error}=await db.from('zarn_notes').insert({user_id:me.user_id,body:t,visibility:v,...attachPatch(at)}).select(NOTE_COLUMNS).single();
    if(error||!data){setStatus('error');return;}
    idRef.current=(data as Note).id;setNote(data as Note);emitNote({type:'upsert',note:data as Note});
   }else{
    const {data,error}=await db.from('zarn_notes').update({body:t}).eq('id',idRef.current).select(NOTE_COLUMNS).single();
    if(error||!data){setStatus('error');return;}
    setNote(data as Note);emitNote({type:'upsert',note:data as Note});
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
 // A recording or file needs a saved note to belong to, so make one first (titled "Voice note" or "Files" if nothing has been written yet).
 async function ensureNote(label='Voice note'){
  if(!idRef.current){if(!latest.current.trim()){latest.current=label;setText(label);}await flush();await flush();}
  return idRef.current;
 }
 // A new recording or file goes into the text where the cursor was.
 function placeAtt(a:Att){
  const {title:t,body:b}=splitNote(latest.current),m=parseBody(b),c=bodyApi.current?.caret();
  const slot=c?c.slot:m.texts.length-1,offset=c?c.offset:m.texts[m.texts.length-1]!.length;
  onText(joinNote(t,buildBody(insertAt(m,slot,offset,a))));
 }
 // Recordings or files that have no place in the text yet (added before they could be placed) are put at the end, once, by their author.
 function autoPlace(cl:Clip[],dl:Doc[]){
  const nid=(cl[0]??dl[0])?.note_id;if(!nid||nid!==idRef.current)return;
  const {title:t,body:b}=splitNote(latest.current),m=parseBody(b),have=new Set(m.atts.map(a=>a.id));
  const loose:Att[]=[...cl.filter(c=>!have.has(c.id)&&c.user_id===me.user_id).map(c=>({kind:'voice' as const,id:c.id})),...dl.filter(d=>!have.has(d.id)&&d.user_id===me.user_id).map(d=>({kind:'file' as const,id:d.id}))];
  if(loose.length)onText(joinNote(t,buildBody(appendAtts(m,loose))));
 }
 const media=useNoteMedia({noteId:note?.id??null,canEdit:!readOnly,ensureNote,onPlaced:placeAtt,onLoaded:autoPlace,
  onCounts:(noteId,a,f)=>{if(noteId===idRef.current){audioRef.current=a;filesRef.current=f;}emitNote({type:'audio',noteId,count:a});emitNote({type:'files',noteId,count:f});},
  onRecording:on=>{recRef.current=on;}});
 async function removeAttachment(a:Att){
  if(!(await confirm({title:a.kind==='voice'?'Delete this recording?':'Remove this file?',message:'This can’t be undone.',confirm:'Remove',danger:true})))return;
  if(!(await media.removeAtt(a)))return;
  const {title:t,body:b}=splitNote(latest.current),m=parseBody(b),i=m.atts.findIndex(x=>x.id===a.id);
  if(i>=0)onText(joinNote(t,buildBody(removeAtt(m,i))));
 }
 // Saves, and tears out the page if nothing was written. Returns false if the text could not be saved, so it is never thrown away.
 async function finish(){
  if(recRef.current&&!(await confirm({title:'Stop recording?',message:'The recording has not been kept yet. Leaving now throws it away.',confirm:'Throw it away',danger:true})))return false;
  if(recRef.current)media.cancelRec();
  if(timer.current)clearTimeout(timer.current);
  await flush();await flush();
  // A note whose words were cleared but that still has a recording keeps a title instead of being torn out.
  if(!latest.current.trim()&&idRef.current&&audioRef.current+filesRef.current>0){const t=audioRef.current>0?'Voice note':'Files';latest.current=t;setText(t);await flush();}
  const id=idRef.current;
  if(!latest.current.trim()){
   if(id){const {error}=await db.from('zarn_notes').delete().eq('id',id);if(!error)emitNote({type:'delete',id});}
  }else if(latest.current!==lastSaved.current){setStatus('error');return false;}
  idRef.current=null;return true;
 }
 const dropPip=()=>{pipRef.current?.close();};
 async function close(){if(await finish()){latest.current='';lastSaved.current='';dropPip();setOpen(false);setNote(null);setPicking(false);}}
 // Pop out: Chrome and Edge can keep a small always-on-top window over other programs. The note moves into it, keeps its state and keeps saving;
 // closing that window, or "Back to ZARN", puts the note back on the page. Other browsers don't have this, so the button is hidden there.
 const canPip=typeof window!=='undefined'&&'documentPictureInPicture' in window;
 async function popOut(){
  const api=(window as unknown as {documentPictureInPicture?:{requestWindow:(o:{width:number;height:number})=>Promise<Window>}}).documentPictureInPicture;
  if(!api||pipRef.current)return;
  try{
   const win=await api.requestWindow({width:Math.max(size.w,340),height:Math.max(size.h,380)});
   for(const sheet of Array.from(document.styleSheets)){
    try{const s=win.document.createElement('style');s.textContent=Array.from(sheet.cssRules).map(r=>r.cssText).join('\n');win.document.head.appendChild(s);}
    catch{if(sheet.href){const l=win.document.createElement('link');l.rel='stylesheet';l.href=sheet.href;win.document.head.appendChild(l);}}
   }
   win.document.documentElement.className=document.documentElement.className;
   const root=win.document.createElement('div');root.className=document.querySelector('.zarn')?.className??'zarn';
   win.document.body.style.margin='0';win.document.body.append(root);
   win.addEventListener('pagehide',()=>{pipRef.current=null;setPip(null);});
   pipRef.current=win;setMode('float');setPip({root});
   setTimeout(()=>bodyApi.current?.focusEnd(),100);
  }catch{}
 }
 async function load(d:OpenNote){
  if(idRef.current!==null||latest.current){if(!(await finish()))return;}
  const n=d.note??null,initial=d.initial??'';
  idRef.current=n?n.id:null;latest.current=n?n.body:initial;lastSaved.current=n?n.body:'';audioRef.current=0;filesRef.current=0;recRef.current=false;media.reset();
  draft.current={vis:'private',attach:d.attach??null};
  setSize(readSize());setSiblings(d.siblings??[]);setNote(n);setText(latest.current);setStatus('idle');setDVis('private');setDAttach(d.attach??null);setOpen(true);setMode(m=>m==='min'?'float':m);
  // A note with a checklist opens as a readable list you can tick; any other note opens ready to type.
  const startEditing=!n||!hasCheck(n.body);
  setTimeout(()=>{
   if(startEditing&&(!n||n.user_id===me.user_id))bodyApi.current?.focusEnd();
   else if(n&&n.user_id!==me.user_id)titleRef.current?.focus();
  },60);
  if(!n&&initial)void flush();
 }
 const act=useRef(load),hot=useRef({ok:false});
 act.current=load;hot.current={ok:!open&&!picking&&!tasking};
 // Step through the notes in the order the board showed them. Moving on saves the current note first.
 const idx=note?siblings.findIndex(x=>x.id===note.id):-1;
 function go(delta:number){const t=idx>=0?siblings[idx+delta]:undefined;if(t)void load({note:t,siblings});}
 const goRef=useRef(go);goRef.current=go;

 useEffect(()=>{
  const openEv=(e:Event)=>void act.current((e as CustomEvent<OpenNote>).detail??{});
  // Quick capture: N, or paste, anywhere outside a text field or dialog. Pasted text becomes the body of a new note.
  const free=(e:Event)=>{const t=e.target as HTMLElement|null;return hot.current.ok&&!document.querySelector('.zn-modal-scrim')&&!(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)));};
  const key=(e:KeyboardEvent)=>{if(e.key.toLowerCase()==='n'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey&&!e.repeat&&free(e)){e.preventDefault();void act.current({});}};
  const paste=(e:ClipboardEvent)=>{const t=e.clipboardData?.getData('text/plain')??'';if(!t.trim()||!free(e))return;e.preventDefault();
   // With a document open, a paste belongs in the document (phones often lose the cursor), not in a new note.
   const doc=document.querySelector<HTMLElement&{editor?:{chain:()=>{focus:(p?:string)=>{insertContent:(c:string)=>{run:()=>boolean}}}}}>('.ProseMirror[contenteditable="true"]');
   if(doc?.editor){const html=e.clipboardData?.getData('text/html')??'',esc=(x:string)=>x.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    doc.editor.chain().focus('end').insertContent(html.trim()?html:t.split(/\n{2,}/).map(p=>`<p>${esc(p).replace(/\n/g,'<br>')}</p>`).join('')).run();return;}
   void act.current({initial:'\n'+t.slice(0,7989)});};
  // Never leave the page with words that have not been saved.
  const leave=(e:BeforeUnloadEvent)=>{if(latest.current.trim()&&latest.current!==lastSaved.current)e.preventDefault();};
  window.addEventListener('zarn-note-open',openEv);window.addEventListener('keydown',key);window.addEventListener('paste',paste);window.addEventListener('beforeunload',leave);
  const off=onNote(d=>{
   if(d.type==='upsert')setSiblings(s=>s.map(x=>x.id===d.note.id?d.note:x));
   if(d.type==='delete')setSiblings(s=>s.filter(x=>x.id!==d.id));
   if(d.type==='upsert'&&d.note.id===idRef.current)setNote(d.note);
   if(d.type==='delete'&&d.id===idRef.current){idRef.current=null;latest.current='';lastSaved.current='';pipRef.current?.close();setOpen(false);setNote(null);}
  });
  return()=>{window.removeEventListener('zarn-note-open',openEv);window.removeEventListener('keydown',key);window.removeEventListener('paste',paste);window.removeEventListener('beforeunload',leave);off();};
 },[]);
 useEffect(()=>{
  if(!open)return;
  const k=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!picking&&winRef.current?.contains(document.activeElement))void close();if(e.altKey&&!picking&&(e.key==='ArrowDown'||e.key==='ArrowUp')){e.preventDefault();goRef.current(e.key==='ArrowDown'?1:-1);}};
  window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);
 },[open,picking]); // eslint-disable-line react-hooks/exhaustive-deps

 async function patch(values:Partial<Pick<Note,'pinned'|'visibility'|'project_id'|'lead_id'|'task_id'>>){
  if(!note)return false;
  const {data,error}=await db.from('zarn_notes').update(values).eq('id',note.id).select(NOTE_COLUMNS).single();
  if(error||!data)return false;
  setNote(data as Note);emitNote({type:'upsert',note:data as Note});return true;
 }
 // Moving or detaching a note changes who it is shared with when it is shared with "whoever is on the thing", so ask first.
 async function attachTo(to:NoteScope|null){
  setPicking(false);
  if(!note){draft.current={...draft.current,attach:to};setDAttach(to);return;}
  const from=scopeOf(note);
  if(note.visibility==='attached'){
   if(!to&&!(await confirm({title:'Detach this note?',message:'It is shared with the people on what it is attached to. Once detached it becomes private and only you can see it.',confirm:'Detach'})))return;
   if(to&&from&&(to.kind!==from.kind||to.id!==from.id)&&!(await confirm({title:'Move this note?',message:`It is shared with ${audienceName[from.kind].toLowerCase()}. After the move it is shared with ${audienceName[to.kind].toLowerCase()} of the new place instead.`,confirm:'Move note'})))return;
  }
  await patch({...attachPatch(to),visibility:!to&&note.visibility==='attached'?'private':note.visibility});
 }
 function setVisibility(v:NoteVisibility){if(note){if(v!==note.visibility)void patch({visibility:v});}else{draft.current={...draft.current,vis:v};setDVis(v);}}
 async function remove(){
  if(!note||!(await confirm({title:'Delete this note?',message:'This can’t be undone.',confirm:'Delete note',danger:true})))return;
  if(timer.current)clearTimeout(timer.current);
  // The recordings go with the note, so remember their files and remove those too.
  const [{data:clips},{data:docs}]=await Promise.all([db.from('zarn_note_audio').select('path').eq('note_id',note.id),db.from('zarn_note_files').select('path').eq('note_id',note.id)]);
  const {error}=await db.from('zarn_notes').delete().eq('id',note.id);
  if(error)return;
  const clipPaths=((clips??[]) as {path:string}[]).map(f=>f.path),docPaths=((docs??[]) as {path:string}[]).map(f=>f.path);
  if(clipPaths.length)void db.storage.from(AUDIO_BUCKET).remove(clipPaths);
  if(docPaths.length)void db.storage.from(FILES_BUCKET).remove(docPaths);
  const id=note.id;idRef.current=null;latest.current='';lastSaved.current='';dropPip();setOpen(false);setNote(null);emitNote({type:'delete',id});
 }

 // Drag the top-left corner to resize.
 const down=(dir:'l'|'t'|'tl')=>(e:React.PointerEvent)=>{e.preventDefault();(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,w:size.w,h:size.h,dir};};
 const move=(e:React.PointerEvent)=>{const d=drag.current;if(!d)return;setSize({w:d.dir.includes('l')?Math.round(Math.min(Math.max(d.w+d.x-e.clientX,320),window.innerWidth-24)):d.w,h:d.dir.includes('t')?Math.round(Math.min(Math.max(d.h+d.y-e.clientY,260),window.innerHeight-24)):d.h});};
 // Drag the title bar to move the window; it can't be pushed off the screen. Not on phones, where it is a bottom sheet.
 const [pos,setPos]=useState({x:0,y:0}),mv=useRef<{x:number;y:number;px:number;py:number;r:DOMRect}|null>(null);
 const grab=(e:React.PointerEvent)=>{
  if(mode==='full'||pip||window.innerWidth<=760||(e.target as HTMLElement).closest('button,input,a,[role=button]'))return;
  e.preventDefault();(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  mv.current={x:e.clientX,y:e.clientY,px:pos.x,py:pos.y,r:winRef.current!.getBoundingClientRect()};
 };
 const carry=(e:React.PointerEvent)=>{
  const m=mv.current;if(!m)return;
  const dx=Math.min(Math.max(e.clientX-m.x,-m.r.left),window.innerWidth-m.r.right),dy=Math.min(Math.max(e.clientY-m.y,-m.r.top),window.innerHeight-m.r.bottom);
  setPos({x:m.px+dx,y:m.py+dy});
 };
 const drop=()=>{mv.current=null;};
 const up=()=>{if(drag.current){drag.current=null;try{localStorage.setItem(SIZE_KEY,JSON.stringify(size));}catch{}}};

 if(!open)return null;
 const {title,body}=splitNote(text);
 const statusText=status==='saving'?'Saving…':status==='saved'?'Saved':status==='error'?'Could not save. Keep typing to retry.':'';
 const options=[{value:'private',label:'Only me',hint:'Just you'},{value:'team',label:'Everyone on the team',hint:'All team members'},...(target?[{value:'attached',label:audienceName[target.kind],hint:`Whoever can see “${nameOf(target)}”`}]:[])];
 const makeTask=()=>void (async()=>{if(timer.current)clearTimeout(timer.current);await flush();setTasking(true);})();
 const card=<section ref={winRef} className={`zno-win is-${pip?'pip':mode}`} style={{'--w':`${size.w}px`,'--h':`${size.h}px`,'--dx':`${pos.x}px`,'--dy':`${pos.y}px`} as React.CSSProperties} role="dialog" aria-label="Note"
  onDragOver={e=>{if(isFileDrag(e)){e.preventDefault();e.stopPropagation();}}}
  onDrop={e=>{if(!isFileDrag(e))return;e.preventDefault();e.stopPropagation();if(!readOnly)sendNoteFiles(Array.from(e.dataTransfer.files));}}>
  {mode==='float'&&!pip&&(['l','t','tl'] as const).map(d=><div key={d} className={`zno-resize is-${d}`} title="Drag to resize" aria-hidden onPointerDown={down(d)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}/>)}
  <header className="zno-win-bar" onPointerDown={grab} onPointerMove={carry} onPointerUp={drop} onPointerCancel={drop}>
   <button type="button" className="zno-win-name" onClick={()=>mode==='min'&&setMode('float')} aria-label={mode==='min'?'Open note':'Note'}>{mode==='min'?(title.trim()||'New note'):'Note'}</button>
   <span className={`zno-state${status==='error'?' is-error':''}`} role="status">{statusText}</span>
   <div className="zno-win-ctl">
    {pip?<button type="button" className="zp-icon-btn" aria-label="Back to ZARN" title="Back to ZARN" onClick={dropPip}><Undo2 size={16}/></button>:<>
    {idx>=0&&siblings.length>1&&<>
     <span className="zno-count" aria-hidden>{idx+1} / {siblings.length}</span>
     <button type="button" className="zp-icon-btn" aria-label="Previous note" title="Previous note (Alt+↑)" disabled={idx<=0} onClick={()=>go(-1)}><ChevronLeft size={16}/></button>
     <button type="button" className="zp-icon-btn" aria-label="Next note" title="Next note (Alt+↓)" disabled={idx>=siblings.length-1} onClick={()=>go(1)}><ChevronRight size={16}/></button>
    </>}
    {mode==='min'?<button type="button" className="zp-icon-btn" aria-label="Restore note" onClick={()=>setMode('float')}><ChevronUp size={16}/></button>
     :<button type="button" className="zp-icon-btn" aria-label="Minimize note" title="Minimize" onClick={()=>setMode('min')}><Minus size={16}/></button>}
    <button type="button" className="zp-icon-btn" aria-label={mode==='full'?'Exit full screen':'Full screen'} title={mode==='full'?'Exit full screen':'Full screen'} onClick={()=>setMode(m=>m==='full'?'float':'full')}>{mode==='full'?<Minimize2 size={15}/>:<Maximize2 size={15}/>}</button>
    {canPip&&<button type="button" className="zp-icon-btn" aria-label="Pop out over other apps" title="Pop out over other apps" onClick={()=>void popOut()}><PictureInPicture2 size={15}/></button>}
    </>}
    <button type="button" className="zp-icon-btn" aria-label="Close note" title="Close" onClick={()=>void close()}><X size={17}/></button>
   </div>
  </header>
  {mode!=='min'&&<>
   {!readOnly&&!pip&&<div className="zno-sheet-tools">
    <Dropdown variant="toolbar" label="Who can see this note" icon={visIcon(vis)} value={vis} onChange={v=>setVisibility(v as NoteVisibility)} options={options}/>
    {target?<span className="zno-chip is-set">{kindIcon(target.kind)}<span>{nameOf(target)}</span><button type="button" aria-label="Change what it is attached to" onClick={()=>setPicking(true)}><Paperclip size={12}/></button></span>
     :<button type="button" className="zp-btn" onClick={()=>setPicking(true)}><Paperclip size={14}/>Attach</button>}
    <button type="button" className="zp-icon-btn" aria-label="Checklist" title="Checklist: turn this line into a tick box" onMouseDown={e=>e.preventDefault()} onClick={()=>bodyApi.current?.toggleChecklist()}><ListChecks size={16}/></button>
    {note&&<button type="button" className="zp-icon-btn" aria-label="Make a task" title="Make a task from this note" onClick={makeTask}><ListTodo size={16}/></button>}
    {note&&<span className="zno-tools-end"><button type="button" className="zp-icon-btn" aria-label={note.pinned?'Unpin note':'Pin note'} title={note.pinned?'Unpin':'Pin to top'} onClick={()=>void patch({pinned:!note.pinned})}>{note.pinned?<PinOff size={16}/>:<Pin size={16}/>}</button>
     <button type="button" className="zp-icon-btn" aria-label="Delete note" title="Delete" onClick={()=>void remove()}><Trash2 size={16}/></button></span>}
   </div>}
   <div className="zno-page-body" data-lenis-prevent>
    <input ref={titleRef} className="zno-title" value={title} maxLength={160} readOnly={readOnly} placeholder="Title" aria-label="Title"
     onChange={e=>onText(joinNote(e.target.value.replace(/\n/g,' '),body))}
     onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();bodyApi.current?.focusEnd();}}}/>
    <NoteBody body={body} readOnly={readOnly} clips={media.clips} docs={media.docs} loaded={media.loaded} apiRef={bodyApi} onFiles={sendNoteFiles}
     onBody={nb=>onText(joinNote(title,nb))} onRemove={a=>void removeAttachment(a)}/>
    <MediaBar media={media} canEdit={!readOnly}/>
   </div>
   <footer className="zno-sheet-foot">
    {readOnly&&note?<span>By {people[note.user_id]?.display_name??'a teammate'} · {dayOf(note.updated_at)} {timeOf(note.updated_at)}</span>
     :note?<span>{dayOf(note.created_at)} {timeOf(note.created_at)}</span>:<span>New note</span>}
   </footer>
  </>}
  {tasking&&!pip&&note&&<NoteToTask note={note} onClose={()=>setTasking(false)}/>}
  {picking&&!pip&&<NoteAttachDialog current={target} onPick={s=>void attachTo(s)} onClose={()=>setPicking(false)}/>}
 </section>;
 return pip?createPortal(card,pip.root):card;
}
