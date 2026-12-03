'use client';
import {useEffect,useRef,useState} from 'react';
import {ExternalLink,FilePlus,FileText,Trash2} from 'lucide-react';
import {useConfirm} from './ConfirmProvider';
import {useZarn} from './ZarnProvider';
import {FILES_BUCKET,FILE_ACCEPT,FILE_COLUMNS,MAX_FILES_PER_NOTE,MAX_FILE_BYTES,fileExt,fileMime,fmtSize,isImage,type NoteFile} from '@/lib/zarn-notes';

type Item=NoteFile&{url:string};
// Hand files to whichever note window is open (drop or paste); this component picks them up.
export const sendNoteFiles=(files:File[])=>window.dispatchEvent(new CustomEvent<File[]>('zarn-note-files',{detail:files}));

// Files on a note: documents and images. Add with the button, by dropping them on the note, or by pasting an image. They are opened through
// short-lived links, and anyone who can see the note can open them. If the note has not been created yet, `ensureNote` creates it first.
export default function NoteFiles({noteId,canEdit,ensureNote,onCount}:{noteId:string|null;canEdit:boolean;ensureNote:(label:string)=>Promise<string|null>;onCount:(noteId:string,count:number)=>void}){
 const {db,me}=useZarn(),confirm=useConfirm();
 const [items,setItems]=useState<Item[]>([]),[busy,setBusy]=useState(0),[err,setErr]=useState('');
 const loadedFor=useRef<string|null>(null),saving=useRef(false),input=useRef<HTMLInputElement>(null),count=useRef(0);

 // Load this note's files once. A note that was just created here already knows its list.
 useEffect(()=>{
  if(!noteId||loadedFor.current===noteId||saving.current)return;loadedFor.current=noteId;let live=true;
  void (async()=>{
   const {data}=await db.from('zarn_note_files').select(FILE_COLUMNS).eq('note_id',noteId).order('created_at');
   const rows=(data??[]) as NoteFile[];
   const signed=rows.length?await db.storage.from(FILES_BUCKET).createSignedUrls(rows.map(r=>r.path),3600):null;
   if(!live)return;
   const urls=new Map<string,string>((signed?.data??[]).map((s:{path:string|null;signedUrl:string})=>[s.path??'',s.signedUrl] as [string,string]));
   count.current=rows.length;setItems(rows.map(r=>({...r,url:urls.get(r.path)??''})));onCount(noteId,rows.length);
  })();
  return()=>{live=false;};
 },[db,noteId]); // eslint-disable-line react-hooks/exhaustive-deps

 async function add(list:File[]){
  if(!canEdit||!list.length)return;
  setErr('');saving.current=true;
  const problems:string[]=[];
  try{
   for(const f of list){
    const mime=fileMime(f.name);
    if(!mime){problems.push(`${f.name}: this type of file can’t be attached.`);continue;}
    if(f.size<1){problems.push(`${f.name}: the file is empty.`);continue;}
    if(f.size>MAX_FILE_BYTES){problems.push(`${f.name}: larger than ${fmtSize(MAX_FILE_BYTES)}.`);continue;}
    if(count.current>=MAX_FILES_PER_NOTE){problems.push(`A note can hold up to ${MAX_FILES_PER_NOTE} files.`);break;}
    setBusy(n=>n+1);
    try{
     const id=await ensureNote('Files');if(!id)throw new Error('Could not save the note first.');
     loadedFor.current=id;
     const path=`${me.user_id}/${id}/${crypto.randomUUID()}.${fileExt(f.name)}`;
     const up=await db.storage.from(FILES_BUCKET).upload(path,f,{contentType:mime,upsert:false});
     if(up.error)throw new Error('upload failed');
     const {data,error}=await db.from('zarn_note_files').insert({note_id:id,user_id:me.user_id,path,name:f.name.slice(0,200),mime,size_bytes:f.size}).select(FILE_COLUMNS).single();
     if(error||!data){await db.storage.from(FILES_BUCKET).remove([path]);throw new Error('save failed');}
     const url=(await db.storage.from(FILES_BUCKET).createSignedUrl(path,3600)).data?.signedUrl??'';
     count.current+=1;
     setItems(a=>{const next=[...a,{...(data as NoteFile),url}];onCount(id,next.length);return next;});
    }catch{problems.push(`${f.name}: could not be added. Check your connection and try again.`);}
    finally{setBusy(n=>n-1);}
   }
  }finally{saving.current=false;}
  if(problems.length)setErr(problems.join(' '));
 }
 const addRef=useRef(add);
 useEffect(()=>{addRef.current=add;});
 useEffect(()=>{const h=(e:Event)=>void addRef.current((e as CustomEvent<File[]>).detail??[]);window.addEventListener('zarn-note-files',h);return()=>window.removeEventListener('zarn-note-files',h);},[]);

 async function remove(it:Item){
  if(!(await confirm({title:'Remove this file?',message:`“${it.name}” will be removed from the note. This can’t be undone.`,confirm:'Remove',danger:true})))return;
  const {error}=await db.from('zarn_note_files').delete().eq('id',it.id);
  if(error){setErr('Could not remove that file.');return;}
  void db.storage.from(FILES_BUCKET).remove([it.path]);
  setItems(a=>{const next=a.filter(x=>x.id!==it.id);count.current=next.length;onCount(it.note_id,next.length);return next;});
 }

 if(!canEdit&&!items.length)return null;
 return <div className="zno-files">
  {items.length>0&&<ul className="zno-file-list">{items.map(it=><li key={it.id} className="zno-file-row">
   {it.url&&isImage(it.mime)
    ?<a href={it.url} target="_blank" rel="noopener noreferrer" className="zno-file-thumb" aria-label={`Open ${it.name}`}>
     {/* eslint-disable-next-line @next/next/no-img-element */}
     <img src={it.url} alt="" loading="lazy"/></a>
    :<span className="zno-file-icon" aria-hidden><FileText size={18}/></span>}
   <span className="zno-file-name"><b title={it.name}>{it.name}</b><small>{fmtSize(it.size_bytes)}</small></span>
   {it.url?<a className="zp-icon-btn" href={it.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${it.name}`} title="Open"><ExternalLink size={15}/></a>:<small className="zno-clip-miss">Reopen the note to load it.</small>}
   {canEdit&&<button type="button" className="zp-icon-btn" aria-label={`Remove ${it.name}`} title="Remove" onClick={()=>void remove(it)}><Trash2 size={14}/></button>}
  </li>)}</ul>}
  {canEdit&&<>
   <button type="button" className={`zno-mic${busy>0?' is-busy':''}`} disabled={busy>0||items.length>=MAX_FILES_PER_NOTE} aria-label="Attach a file" title={busy>0?'Adding…':items.length>=MAX_FILES_PER_NOTE?'File limit reached':'Attach a file'} onClick={()=>input.current?.click()}><FilePlus size={16}/></button>
   <input ref={input} type="file" multiple hidden accept={FILE_ACCEPT} onChange={e=>{const l=Array.from(e.target.files??[]);e.target.value='';void add(l);}}/>
  </>}
  {err&&<p className="zn-error" role="alert">{err}</p>}
 </div>;
}
