'use client';
import {useEffect,useRef,useState} from 'react';
import {Check,FilePlus,Mic,X} from 'lucide-react';
import {useZarn} from './ZarnProvider';
import {AUDIO_BUCKET,AUDIO_COLUMNS,FILES_BUCKET,FILE_ACCEPT,FILE_COLUMNS,MAX_FILES_PER_NOTE,MAX_FILE_BYTES,fileExt,fileMime,fmtDuration,fmtSize,type NoteAudio,type NoteFile} from '@/lib/zarn-notes';
import type {Att} from '@/lib/zarn-note-blocks';

export type Clip=NoteAudio&{url:string};
export type Doc=NoteFile&{url:string};
const MAX_SECS=900;
const nowMs=()=>Date.now();

// Hand files to the note window (drop or paste); the hook below picks them up.
export const sendNoteFiles=(files:File[])=>window.dispatchEvent(new CustomEvent<File[]>('zarn-note-files',{detail:files}));

type Args={noteId:string|null;canEdit:boolean;ensureNote:(label:string)=>Promise<string|null>;onPlaced:(a:Att)=>void;onLoaded:(clips:Clip[],docs:Doc[])=>void;onCounts:(noteId:string,audio:number,files:number)=>void;onRecording:(on:boolean)=>void};

// Everything about a note's recordings and files: loading them with short-lived links, recording, uploading, removing. When a new one is
// saved, `onPlaced` is called so the note can put it in the text at the cursor. The note window owns where each one sits.
export function useNoteMedia({noteId,canEdit,ensureNote,onPlaced,onLoaded,onCounts,onRecording}:Args){
 const {db,me}=useZarn();
 const [clips,setClips]=useState<Record<string,Clip>>({}),[docs,setDocs]=useState<Record<string,Doc>>({}),[loaded,setLoaded]=useState(false);
 const [rec,setRec]=useState(false),[secs,setSecs]=useState(0),[busy,setBusy]=useState(0),[err,setErr]=useState('');
 const recorder=useRef<MediaRecorder|null>(null),chunks=useRef<Blob[]>([]),stream=useRef<MediaStream|null>(null),tick=useRef<ReturnType<typeof setInterval>|null>(null),startAt=useRef(0),discard=useRef(false);
 const loadedFor=useRef<string|null>(null),saving=useRef(false),input=useRef<HTMLInputElement>(null);
 const counts=useRef({audio:0,files:0}),[epoch,setEpoch]=useState(0);
 const cb=useRef({onPlaced,onLoaded,onCounts,onRecording,ensureNote,canEdit});
 useEffect(()=>{cb.current={onPlaced,onLoaded,onCounts,onRecording,ensureNote,canEdit};});

 // Load this note's recordings and files once. A note that was just created here already knows its (empty or new) lists.
 useEffect(()=>{
  if(!noteId||loadedFor.current===noteId||saving.current)return;loadedFor.current=noteId;let live=true;
  void (async()=>{
   const [a,f]=await Promise.all([db.from('zarn_note_audio').select(AUDIO_COLUMNS).eq('note_id',noteId).order('created_at'),db.from('zarn_note_files').select(FILE_COLUMNS).eq('note_id',noteId).order('created_at')]);
   const ar=(a.data??[]) as NoteAudio[],fr=(f.data??[]) as NoteFile[];
   const [sa,sf]=await Promise.all([ar.length?db.storage.from(AUDIO_BUCKET).createSignedUrls(ar.map(r=>r.path),3600):null,fr.length?db.storage.from(FILES_BUCKET).createSignedUrls(fr.map(r=>r.path),3600):null]);
   if(!live)return;
   const map=(s:{data?:{path:string|null;signedUrl:string}[]|null}|null)=>new Map<string,string>((s?.data??[]).map(x=>[x.path??'',x.signedUrl] as [string,string]));
   const ua=map(sa),uf=map(sf);
   const cl=ar.map(r=>({...r,url:ua.get(r.path)??''})),dl=fr.map(r=>({...r,url:uf.get(r.path)??''}));
   setClips(Object.fromEntries(cl.map(c=>[c.id,c])));setDocs(Object.fromEntries(dl.map(d=>[d.id,d])));setLoaded(true);
   counts.current={audio:cl.length,files:dl.length};cb.current.onCounts(noteId,cl.length,dl.length);cb.current.onLoaded(cl,dl);
  })();
  return()=>{live=false;};
 },[db,noteId,epoch]);

 // Starting over for another note.
 function reset(){
  cancelRec();loadedFor.current=null;counts.current={audio:0,files:0};setClips({});setDocs({});setLoaded(false);setErr('');setEpoch(e=>e+1);
 }

 const stopTracks=()=>{stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;if(tick.current)clearInterval(tick.current);tick.current=null;};
 async function start(){
  if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){setErr('Voice notes aren’t supported on this browser.');return;}
  setErr('');
  try{
   const s=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:false,noiseSuppression:true,autoGainControl:true}});
   stream.current=s;
   const mime=['audio/webm;codecs=opus','audio/mp4','audio/webm','audio/ogg'].find(t=>MediaRecorder.isTypeSupported(t));
   const r=new MediaRecorder(s,{...(mime?{mimeType:mime}:{}),audioBitsPerSecond:64000});
   chunks.current=[];discard.current=false;
   r.ondataavailable=e=>{if(e.data.size)chunks.current.push(e.data);};
   r.onstop=()=>{const n=Math.max(1,Math.round((nowMs()-startAt.current)/1000));stopTracks();cb.current.onRecording(false);if(discard.current){setRec(false);return;}void saveClip(new Blob(chunks.current,{type:r.mimeType||mime||'audio/webm'}),n);};
   startAt.current=nowMs();r.start();recorder.current=r;setRec(true);setSecs(0);cb.current.onRecording(true);
   tick.current=setInterval(()=>{const n=Math.round((nowMs()-startAt.current)/1000);setSecs(n);if(n>=MAX_SECS)keep();},250);
  }catch{stopTracks();setErr('Allow microphone access to record voice notes.');}
 }
 function keep(){if(recorder.current?.state==='recording')recorder.current.stop();}
 function cancelRec(){discard.current=true;if(recorder.current?.state==='recording')recorder.current.stop();else if(rec){stopTracks();setRec(false);cb.current.onRecording(false);}}
 useEffect(()=>()=>{discard.current=true;if(recorder.current?.state==='recording')recorder.current.stop();stopTracks();},[]);

 const publish=(id:string)=>cb.current.onCounts(id,counts.current.audio,counts.current.files);
 async function saveClip(blob:Blob,n:number){
  setBusy(b=>b+1);saving.current=true;
  try{
   if(blob.size<600)throw new Error('That was too short. Hold on a little longer.');
   const id=await cb.current.ensureNote('Voice note');if(!id)throw new Error('Could not save the note, so the recording was not kept.');
   loadedFor.current=id;
   const base=blob.type.split(';')[0]||'audio/webm',ext=base.includes('mp4')?'m4a':base.includes('ogg')?'ogg':'webm';
   const path=`${me.user_id}/${id}/${crypto.randomUUID()}.${ext}`;
   const up=await db.storage.from(AUDIO_BUCKET).upload(path,blob,{contentType:base,upsert:false});
   if(up.error)throw new Error('Could not upload the recording. Check your connection and try again.');
   const {data,error}=await db.from('zarn_note_audio').insert({note_id:id,user_id:me.user_id,path,mime:base,size_bytes:blob.size,duration_s:Math.min(n,MAX_SECS)}).select(AUDIO_COLUMNS).single();
   if(error||!data){await db.storage.from(AUDIO_BUCKET).remove([path]);throw new Error('Could not save the recording. Try again.');}
   const url=(await db.storage.from(AUDIO_BUCKET).createSignedUrl(path,3600)).data?.signedUrl??'';
   const row=data as NoteAudio;
   counts.current.audio+=1;setClips(c=>({...c,[row.id]:{...row,url}}));publish(id);cb.current.onPlaced({kind:'voice',id:row.id});
  }catch(e){setErr(e instanceof Error?e.message:'Could not save the recording.');}
  finally{saving.current=false;setBusy(b=>b-1);setRec(false);}
 }

 async function addFiles(list:File[]){
  if(!cb.current.canEdit||!list.length)return;
  setErr('');saving.current=true;
  const problems:string[]=[];
  try{
   for(const f of list){
    const mime=fileMime(f.name);
    if(!mime){problems.push(`${f.name}: this type of file can’t be attached.`);continue;}
    if(f.size<1){problems.push(`${f.name}: the file is empty.`);continue;}
    if(f.size>MAX_FILE_BYTES){problems.push(`${f.name}: larger than ${fmtSize(MAX_FILE_BYTES)}.`);continue;}
    if(counts.current.files>=MAX_FILES_PER_NOTE){problems.push(`A note can hold up to ${MAX_FILES_PER_NOTE} files.`);break;}
    setBusy(b=>b+1);
    try{
     const id=await cb.current.ensureNote('Files');if(!id)throw new Error('no note');
     loadedFor.current=id;
     const path=`${me.user_id}/${id}/${crypto.randomUUID()}.${fileExt(f.name)}`;
     const up=await db.storage.from(FILES_BUCKET).upload(path,f,{contentType:mime,upsert:false});
     if(up.error)throw new Error('upload failed');
     const {data,error}=await db.from('zarn_note_files').insert({note_id:id,user_id:me.user_id,path,name:f.name.slice(0,200),mime,size_bytes:f.size}).select(FILE_COLUMNS).single();
     if(error||!data){await db.storage.from(FILES_BUCKET).remove([path]);throw new Error('save failed');}
     const url=(await db.storage.from(FILES_BUCKET).createSignedUrl(path,3600)).data?.signedUrl??'';
     const row=data as NoteFile;
     counts.current.files+=1;setDocs(d=>({...d,[row.id]:{...row,url}}));publish(id);cb.current.onPlaced({kind:'file',id:row.id});
    }catch{problems.push(`${f.name}: could not be added. Check your connection and try again.`);}
    finally{setBusy(b=>b-1);}
   }
  }finally{saving.current=false;}
  if(problems.length)setErr(problems.join(' '));
 }
 const addRef=useRef(addFiles);
 useEffect(()=>{addRef.current=addFiles;});
 useEffect(()=>{const h=(e:Event)=>void addRef.current((e as CustomEvent<File[]>).detail??[]);window.addEventListener('zarn-note-files',h);return()=>window.removeEventListener('zarn-note-files',h);},[]);

 // Removing deletes the row and the stored file. The caller takes the marker out of the text.
 async function removeAtt(a:Att){
  if(a.kind==='voice'){
   const c=clips[a.id];if(!c)return true;
   const {error}=await db.from('zarn_note_audio').delete().eq('id',c.id);if(error){setErr('Could not delete that recording.');return false;}
   void db.storage.from(AUDIO_BUCKET).remove([c.path]);counts.current.audio=Math.max(0,counts.current.audio-1);
   setClips(m=>{const n={...m};delete n[a.id];return n;});publish(c.note_id);return true;
  }
  const d=docs[a.id];if(!d)return true;
  const {error}=await db.from('zarn_note_files').delete().eq('id',d.id);if(error){setErr('Could not remove that file.');return false;}
  void db.storage.from(FILES_BUCKET).remove([d.path]);counts.current.files=Math.max(0,counts.current.files-1);
  setDocs(m=>{const n={...m};delete n[a.id];return n;});publish(d.note_id);return true;
 }

 return {clips,docs,loaded,rec,secs,busy,err,setErr,input,start,keep,cancelRec,reset,removeAtt,addFiles,fileCount:Object.keys(docs).length};
}
export type NoteMedia=ReturnType<typeof useNoteMedia>;

// The two round buttons and the recording bar. Recordings and files then appear inside the note, where the cursor was.
export function MediaBar({media,canEdit}:{media:NoteMedia;canEdit:boolean}){
 if(!canEdit)return null;
 const {rec,secs,busy,err,input,fileCount}=media;
 return <div className="zno-extras">
  {rec
   ?<div className="zno-rec" role="status"><i aria-hidden/>Recording {fmtDuration(secs)}
     <span><button type="button" className="zp-icon-btn" aria-label="Throw away recording" title="Throw away" onClick={media.cancelRec}><X size={16}/></button>
     <button type="button" className="zp-icon-btn is-keep" aria-label="Keep recording" title="Keep" onClick={media.keep}><Check size={16}/></button></span></div>
   :<button type="button" className={`zno-mic${busy>0?' is-busy':''}`} disabled={busy>0} aria-label="Record a voice note" title={busy>0?'Saving…':'Record a voice note'} onMouseDown={e=>e.preventDefault()} onClick={()=>void media.start()}><Mic size={16}/></button>}
  <button type="button" className={`zno-mic${busy>0?' is-busy':''}`} disabled={busy>0||fileCount>=MAX_FILES_PER_NOTE} aria-label="Attach a file" title={fileCount>=MAX_FILES_PER_NOTE?'File limit reached':'Attach a file'} onMouseDown={e=>e.preventDefault()} onClick={()=>input.current?.click()}><FilePlus size={16}/></button>
  <input ref={input} type="file" multiple hidden accept={FILE_ACCEPT} onChange={e=>{const l=Array.from(e.target.files??[]);e.target.value='';void media.addFiles(l);}}/>
  {err&&<p className="zn-error" role="alert">{err}</p>}
 </div>;
}
