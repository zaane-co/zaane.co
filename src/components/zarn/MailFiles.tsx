'use client';
import {useCallback,useEffect,useState} from 'react';
import {PptxView} from './DocViewer';
import {ChevronLeft,ChevronRight,Download,FileArchive,FileSpreadsheet,FileText,HardDrive,Music,Paperclip,Users,X} from 'lucide-react';

export type MailFile={id:string;name:string;size:number;type:string};
const size=(b:number)=>b<1024*1024?`${Math.max(1,Math.round(b/1024))} KB`:`${(b/1024/1024).toFixed(1)} MB`;
const kind=(t:string)=>/^image\/(png|jpeg|gif|webp)/.test(t)?'image':/^video\/(mp4|webm|quicktime)/.test(t)?'video':t.startsWith('audio/')?'audio':t==='application/pdf'?'pdf':t==='text/plain'?'text':/presentationml/.test(t)?'pptx':'file';
const icon=(t:string)=>/sheet|excel|csv/.test(t)?<FileSpreadsheet size={22}/>:/zip/.test(t)?<FileArchive size={22}/>:t.startsWith('audio/')?<Music size={22}/>:/pdf|word|text|presentation/.test(t)?<FileText size={22}/>:<Paperclip size={22}/>;

// An email's attachments: pictures and videos show as previews, everything opens in the app, and any file can be saved to Drive.
export default function MailFiles({files,folderId,messageId}:{files:MailFile[];folderId:string;messageId:string}){
 const [open,setOpen]=useState<number|null>(null);
 const url=(f:MailFile,view=false)=>`/api/zarn/mail?f=${folderId}&m=${messageId}&a=${f.id}&n=${encodeURIComponent(f.name)}${view?'&view=1':''}`;
 return <>
  <div className="zmf-grid">{files.map((f,i)=>{const k=kind(f.type);return <button key={f.id} type="button" className={`zmf-card is-${k}`} onClick={()=>setOpen(i)} aria-label={`Open ${f.name}`}>
   <span className="zmf-thumb">{k==='image'?<img src={url(f,true)} alt="" loading="lazy" onError={e=>{e.currentTarget.style.display='none';}}/>:k==='video'?<video src={`${url(f,true)}#t=0.5`} preload="metadata" muted playsInline/>:icon(f.type)}</span>
   <span className="zmf-meta"><b>{f.name}</b><small>{size(f.size)}</small></span></button>;})}</div>
  {open!==null&&files[open]&&<Viewer files={files} at={open} url={url} folderId={folderId} messageId={messageId} onMove={setOpen} onClose={()=>setOpen(null)}/>}
 </>;
}

function Viewer({files,at,url,folderId,messageId,onMove,onClose}:{files:MailFile[];at:number;url:(f:MailFile,view?:boolean)=>string;folderId:string;messageId:string;onMove:(i:number)=>void;onClose:()=>void}){
 const f=files[at]!,k=kind(f.type);
 const [busy,setBusy]=useState<''|'my'|'team'>(''),[saved,setSaved]=useState<Record<string,string>>({}),[bad,setBad]=useState('');
 const failed=useCallback(()=>setBad(f.id),[f.id]);
 useEffect(()=>{const h=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();else if(e.key==='ArrowRight'&&at<files.length-1)onMove(at+1);else if(e.key==='ArrowLeft'&&at>0)onMove(at-1);};window.addEventListener('keydown',h);return()=>window.removeEventListener('keydown',h);},[at,files.length,onClose,onMove]);
 async function save(drive:'my'|'team'){setBusy(drive);
  const r=await fetch('/api/zarn/mail',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'save_file',folderId,messageId,attachmentId:f.id,name:f.name,drive})});
  const j=await r.json().catch(()=>({}));setBusy('');
  if(r.ok){setSaved(s=>({...s,[f.id]:drive}));window.dispatchEvent(new CustomEvent('zarn-toast',{detail:drive==='my'?'Saved to My Drive':'Saved to Team Drive'}));}
  else window.dispatchEvent(new CustomEvent('zarn-toast',{detail:j.error??'Couldn’t save it.'}));}
 return <div className="zmf-view" role="dialog" aria-label={f.name} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
  <header><b>{f.name}</b><small>{size(f.size)}{files.length>1?` · ${at+1} of ${files.length}`:''}</small>
   <span className="zmf-acts">
    <button type="button" className="zn-btn" disabled={!!busy||!!saved[f.id]} onClick={()=>void save('my')}><HardDrive size={15}/>{saved[f.id]==='my'?'In My Drive':busy==='my'?'Saving…':'Save to My Drive'}</button>
    <button type="button" className="zn-btn" disabled={!!busy||!!saved[f.id]} onClick={()=>void save('team')}><Users size={15}/>{saved[f.id]==='team'?'In Team Drive':busy==='team'?'Saving…':'Save to Team Drive'}</button>
    <a className="zn-btn" href={url(f)}><Download size={15}/>Download</a>
    <button type="button" className="zmf-close" aria-label="Close" onClick={onClose}><X size={18}/></button></span></header>
  <div className="zmf-stage" onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
   {at>0&&<button type="button" className="zmf-nav is-prev" aria-label="Previous file" onClick={()=>onMove(at-1)}><ChevronLeft size={22}/></button>}
   {k==='image'?<img src={url(f,true)} alt={f.name}/>:k==='video'?<video key={f.id} src={url(f,true)} controls autoPlay playsInline/>:k==='audio'?<audio key={f.id} src={url(f,true)} controls autoPlay/>
    :k==='pptx'&&bad!==f.id?<div className="zmf-pptx"><PptxView key={f.id} src={url(f)} onError={failed}/></div>
    :k==='pdf'||k==='text'?<iframe title={f.name} src={url(f,true)}/>:<div className="zmf-none">{icon(f.type)}<p>No preview for this kind of file.</p><a className="zn-btn is-primary" href={url(f)}><Download size={15}/>Download</a></div>}
   {at<files.length-1&&<button type="button" className="zmf-nav is-next" aria-label="Next file" onClick={()=>onMove(at+1)}><ChevronRight size={22}/></button>}
  </div>
 </div>;
}
