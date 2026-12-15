'use client';
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import {Check,File as FileIcon,HardDrive,MessageSquare,Share2,StickyNote} from 'lucide-react';
import {useZarn} from './ZarnProvider';
import {channelHref} from '@/lib/zarn';
import {clearShared,readShared,sharedText,uploadToDrive,type SharedItem} from '@/lib/zarn-share';

const size=(n:number)=>n<1024?`${n} B`:n<1048576?`${Math.round(n/1024)} KB`:`${(n/1048576).toFixed(1)} MB`;
// Where something shared from another app (a link, text, photos, files) goes: a note, a chat, or Drive.
export default function ShareIn(){
 const {db,me,channels,title}=useZarn(),params=useSearchParams(),id=params.get('id');
 const [item,setItem]=useState<SharedItem|null|undefined>(undefined),[busy,setBusy]=useState(''),[err,setErr]=useState(''),[done,setDone]=useState<{text:string;href:string}|null>(null),[chat,setChat]=useState('');
 useEffect(()=>{let live=true;void (async()=>{
  const stored=id?await readShared(id):null;
  if(!live)return;
  if(stored){setItem(stored);return;}
  const t={title:params.get('title')??'',text:params.get('text')??'',url:params.get('url')??''};
  setItem(t.title||t.text||t.url?{id:'',...t,files:[],at:Date.now()}:null);
 })();return()=>{live=false;};},[id,params]);
 const text=useMemo(()=>item?sharedText(item):'',[item]);
 const files=item?.files??[];
 const lost=Number(params.get('lost')||0);
 const chats=useMemo(()=>[...channels].filter(c=>!c.archived_at).sort((a,b)=>title(a).localeCompare(title(b))),[channels,title]);
 async function finish(message:string,href:string){if(item?.id)await clearShared(item.id);setDone({text:message,href});}
 async function saveNote(){
  setBusy('note');setErr('');
  const {error}=await db.from('zarn_notes').insert({user_id:me.user_id,body:text.slice(0,20000),visibility:'private'});
  setBusy('');if(error){setErr('Could not save the note. Try again.');return;}
  await finish('Saved as a private note.','/zarn/notes');
 }
 async function sendChat(){
  if(!chat)return;setBusy('chat');setErr('');
  const {error}=await db.from('zarn_messages').insert({channel_id:chat,user_id:me.user_id,body:text.slice(0,4000)});
  setBusy('');if(error){setErr('Could not send that. Try again.');return;}
  const c=channels.find(x=>x.id===chat);
  await finish(`Sent to ${c?title(c):'the chat'}.`,channelHref(c,chat));
 }
 async function saveDrive(){
  setBusy('drive');setErr('');
  const bad:string[]=[];
  for(const f of files){try{await uploadToDrive(new File([f.blob],f.name,{type:f.type}));}catch(e){bad.push(`${f.name}: ${e instanceof Error?e.message:'Upload failed'}`);}}
  setBusy('');
  if(bad.length){setErr(bad.join(' · '));return;}
  await finish(files.length===1?'Saved to My drive.':`${files.length} files saved to My drive.`,'/zarn/drive');
 }
 if(item===undefined)return <div className="zn-page"><p className="zn-loading">Loading…</p></div>;
 return <div className="zn-page zsh">
  <header className="zn-page-head"><div><h1><Share2 size={20}/>Share to ZARN</h1><p>Choose where this goes.</p></div></header>
  {done?<div className="zsh-card zsh-done"><Check size={22}/><b>{done.text}</b><Link href={done.href} className="zn-btn is-primary">Open it</Link></div>
  :!item?<div className="zn-empty-state"><h2>Nothing to save</h2><p>{lost?'The files did not arrive. Open ZARN once as an installed app, then share again.':'Share a link, some text or a file to ZARN from another app and it will show up here.'}</p></div>
  :<>
   {lost>0&&<p className="zn-error" role="alert">{lost} shared file{lost===1?'':'s'} did not arrive. Open ZARN once as an installed app, then share the file again. Only the text and link were kept.</p>}
   <div className="zsh-card">
    {text&&<p className="zsh-text">{text}</p>}
    {files.length>0&&<ul className="zsh-files">{files.map((f,i)=><li key={i}><FileIcon size={15}/><span>{f.name}</span><small>{size(f.blob.size)}</small></li>)}</ul>}
   </div>
   {err&&<p className="zn-error" role="alert">{err}</p>}
   <div className="zsh-acts">
    {text&&<button type="button" className="zsh-act" disabled={!!busy} onClick={()=>void saveNote()}><StickyNote size={18}/><span><b>Save as a note</b><small>Private, only you can see it. You can move or share it later.</small></span></button>}
    {text&&<div className="zsh-act zsh-chat"><MessageSquare size={18}/><span><b>Send to a chat</b>
     <select className="zn-input" value={chat} onChange={e=>setChat(e.target.value)} aria-label="Chat"><option value="">Choose a chat or person…</option>{chats.map(c=><option key={c.id} value={c.id}>{title(c)}</option>)}</select></span>
     <button type="button" className="zn-btn is-primary" disabled={!chat||!!busy} onClick={()=>void sendChat()}>{busy==='chat'?'Sending…':'Send'}</button></div>}
    {files.length>0&&<button type="button" className="zsh-act" disabled={!!busy} onClick={()=>void saveDrive()}><HardDrive size={18}/><span><b>{busy==='drive'?'Saving…':`Save ${files.length===1?'the file':'the files'} to My drive`}</b><small>Goes in the top level of your drive. Move it into a folder from there.</small></span></button>}
   </div>
  </>}
 </div>;
}
