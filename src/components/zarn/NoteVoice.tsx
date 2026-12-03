'use client';
import {useEffect,useRef,useState} from 'react';
import {Check,Mic,Trash2,X} from 'lucide-react';
import {useConfirm} from './ConfirmProvider';
import {useZarn} from './ZarnProvider';
import {AUDIO_BUCKET,AUDIO_COLUMNS,fmtDuration,type NoteAudio} from '@/lib/zarn-notes';

type Clip=NoteAudio&{url:string};
const MAX_SECS=900;
const nowMs=()=>Date.now();

// Voice notes on a note: tap the mic, talk, tap the tick to keep it (or the cross to throw it away). Recordings play back right on the note.
// If the note has not been created yet, `ensureNote` creates it first so the recording has somewhere to live.
export default function NoteVoice({noteId,canEdit,ensureNote,onCount,onRecording}:{noteId:string|null;canEdit:boolean;ensureNote:()=>Promise<string|null>;onCount:(noteId:string,count:number)=>void;onRecording:(on:boolean)=>void}){
 const {db,me}=useZarn(),confirm=useConfirm();
 const [clips,setClips]=useState<Clip[]>([]),[rec,setRec]=useState(false),[secs,setSecs]=useState(0),[busy,setBusy]=useState(false),[err,setErr]=useState('');
 const recorder=useRef<MediaRecorder|null>(null),chunks=useRef<Blob[]>([]),stream=useRef<MediaStream|null>(null),tick=useRef<ReturnType<typeof setInterval>|null>(null),startAt=useRef(0),discard=useRef(false);
 const loadedFor=useRef<string|null>(null),saving=useRef(false);

 // Load this note's recordings once. A note that was just created here already knows its (empty or new) list.
 useEffect(()=>{
  if(!noteId||loadedFor.current===noteId||saving.current)return;loadedFor.current=noteId;let live=true;
  void (async()=>{
   const {data}=await db.from('zarn_note_audio').select(AUDIO_COLUMNS).eq('note_id',noteId).order('created_at');
   const rows=(data??[]) as NoteAudio[];
   const signed=rows.length?await db.storage.from(AUDIO_BUCKET).createSignedUrls(rows.map(r=>r.path),3600):null;
   if(!live)return;
   const urls=new Map<string,string>((signed?.data??[]).map((s:{path:string|null;signedUrl:string})=>[s.path??'',s.signedUrl] as [string,string]));
   setClips(rows.map(r=>({...r,url:urls.get(r.path)??''})));onCount(noteId,rows.length);
  })();
  return()=>{live=false;};
 },[db,noteId]); // eslint-disable-line react-hooks/exhaustive-deps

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
   r.onstop=()=>{const n=Math.max(1,Math.round((nowMs()-startAt.current)/1000));stopTracks();onRecording(false);if(discard.current){setRec(false);return;}void save(new Blob(chunks.current,{type:r.mimeType||mime||'audio/webm'}),n);};
   startAt.current=nowMs();r.start();recorder.current=r;setRec(true);setSecs(0);onRecording(true);
   tick.current=setInterval(()=>{const n=Math.round((nowMs()-startAt.current)/1000);setSecs(n);if(n>=MAX_SECS)keep();},250);
  }catch{stopTracks();setErr('Allow microphone access to record voice notes.');}
 }
 function keep(){if(recorder.current?.state==='recording')recorder.current.stop();}
 function cancel(){discard.current=true;if(recorder.current?.state==='recording')recorder.current.stop();else{stopTracks();setRec(false);onRecording(false);}}
 // Leaving the note while recording throws the recording away (the note window asks first).
 useEffect(()=>()=>{discard.current=true;if(recorder.current?.state==='recording')recorder.current.stop();stopTracks();},[]);

 async function save(blob:Blob,n:number){
  setBusy(true);saving.current=true;
  try{
   if(blob.size<600)throw new Error('That was too short. Hold on a little longer.');
   const id=await ensureNote();if(!id)throw new Error('Could not save the note, so the recording was not kept.');
   loadedFor.current=id;
   const base=blob.type.split(';')[0]||'audio/webm',ext=base.includes('mp4')?'m4a':base.includes('ogg')?'ogg':'webm';
   const path=`${me.user_id}/${id}/${crypto.randomUUID()}.${ext}`;
   const up=await db.storage.from(AUDIO_BUCKET).upload(path,blob,{contentType:base,upsert:false});
   if(up.error)throw new Error('Could not upload the recording. Check your connection and try again.');
   const {data,error}=await db.from('zarn_note_audio').insert({note_id:id,user_id:me.user_id,path,mime:base,size_bytes:blob.size,duration_s:Math.min(n,MAX_SECS)}).select(AUDIO_COLUMNS).single();
   if(error||!data){await db.storage.from(AUDIO_BUCKET).remove([path]);throw new Error('Could not save the recording. Try again.');}
   const url=(await db.storage.from(AUDIO_BUCKET).createSignedUrl(path,3600)).data?.signedUrl??'';
   setClips(c=>{const next=[...c,{...(data as NoteAudio),url}];onCount(id,next.length);return next;});
  }catch(e){setErr(e instanceof Error?e.message:'Could not save the recording.');}
  finally{saving.current=false;setBusy(false);setRec(false);}
 }
 async function remove(c:Clip){
  if(!(await confirm({title:'Delete this recording?',message:'This can’t be undone.',confirm:'Delete',danger:true})))return;
  const {error}=await db.from('zarn_note_audio').delete().eq('id',c.id);
  if(error){setErr('Could not delete that recording.');return;}
  void db.storage.from(AUDIO_BUCKET).remove([c.path]);
  setClips(a=>{const next=a.filter(x=>x.id!==c.id);onCount(c.note_id,next.length);return next;});
 }

 if(!canEdit&&!clips.length)return null;
 return <div className="zno-voice">
  {clips.map(c=><div key={c.id} className="zno-clip">
   <Mic size={14} aria-hidden/>
   {c.url?<audio controls preload="metadata" src={c.url} aria-label={`Voice note, ${fmtDuration(c.duration_s)}`}/>:<span className="zno-clip-miss">Recording unavailable. Reopen the note to load it.</span>}
   <small>{fmtDuration(c.duration_s)}</small>
   {canEdit&&<button type="button" className="zp-icon-btn" aria-label="Delete recording" title="Delete recording" onClick={()=>void remove(c)}><Trash2 size={14}/></button>}
  </div>)}
  {canEdit&&(rec
   ?<div className="zno-rec" role="status"><i aria-hidden/>Recording {fmtDuration(secs)}
     <span><button type="button" className="zp-icon-btn" aria-label="Throw away recording" title="Throw away" onClick={cancel}><X size={16}/></button>
     <button type="button" className="zp-icon-btn is-keep" aria-label="Keep recording" title="Keep" onClick={keep}><Check size={16}/></button></span></div>
   :<button type="button" className={`zno-mic${busy?' is-busy':''}`} disabled={busy} aria-label="Record a voice note" title={busy?'Saving recording…':'Record a voice note'} onClick={()=>void start()}><Mic size={16}/></button>)}
  {err&&<p className="zn-error" role="alert">{err}</p>}
 </div>;
}
