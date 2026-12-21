'use client';
import {useCallback,useEffect,useState} from 'react';
import {Mail,MessageCircle,MessageSquareText,Pencil,Plus,Trash2,CalendarClock} from 'lucide-react';
import {fillTemplate,type Template} from '@/lib/biz';
import {Modal} from './Dialogs';
import {useConfirm} from './ConfirmProvider';
import {crmApi} from './BizOutreach';

const tags=['{first_name}','{name}','{company}','{deal}','{my_name}','{meeting_link}'];
// Ready-made messages for WhatsApp and email, plus your own meeting link to drop into them.
export default function BizTemplates(){
 const confirm=useConfirm();
 const [list,setList]=useState<Template[]|null>(null),[link,setLink]=useState(''),[saved,setSaved]=useState(''),[me,setMe]=useState(''),[err,setErr]=useState(''),[edit,setEdit]=useState<Template|'new'|null>(null),[ok,setOk]=useState('');
 const load=useCallback(async()=>{try{const d=await crmApi<{templates:Template[];booking_link:string;my_name:string}>({action:'templates'});setList(d.templates);setLink(d.booking_link);setSaved(d.booking_link);setMe(d.my_name);setErr('');}catch(e){setErr((e as Error).message);setList([]);}},[]);
 useEffect(()=>{void (async()=>{await load();})();},[load]);
 async function saveLink(e:React.FormEvent){e.preventDefault();setErr('');setOk('');try{await crmApi({action:'booking_link_save',link:link.trim()});setSaved(link.trim());setOk('Meeting link saved.');}catch(x){setErr((x as Error).message);}}
 async function remove(t:Template){if(!await confirm({title:`Delete ${t.name}?`,message:'This can’t be undone.',confirm:'Delete',danger:true}))return;await crmApi({action:'template_delete',id:t.id}).catch(()=>{});void load();}
 const group=(ch:'whatsapp'|'email')=>(list??[]).filter(t=>t.channel===ch);
 return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent>
  <header className="zn-page-head zb-head"><div><h1><MessageSquareText size={20}/>Templates</h1><p>Messages you send again and again. Pick one when you reach out and the names fill in.</p></div>
   <div className="zb-acts"><button type="button" className="zn-btn is-primary" onClick={()=>setEdit('new')}><Plus size={15}/>New template</button></div></header>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  <div className="zb-grid is-one">
   <form className="zn-card" onSubmit={saveLink}><h3><CalendarClock size={15}/>My meeting link</h3>
    <p className="zn-note">Your booking page (Calendly, Google Calendar, Zoho Bookings or any link). It goes wherever a template says {'{meeting_link}'}.</p>
    <div className="ztp-link"><input className="zn-input" type="url" value={link} onChange={e=>{setLink(e.target.value);setOk('');}} placeholder="https://calendly.com/you/30min" maxLength={500}/><button type="submit" className="zn-btn" disabled={link.trim()===saved}>Save</button></div>
    {ok&&<p className="zn-note ztp-ok">{ok}</p>}
   </form>
   {list===null?<p className="zn-note">Loading…</p>:(['whatsapp','email'] as const).map(ch=><section key={ch} className="zn-card"><h3>{ch==='whatsapp'?<><MessageCircle size={15}/>WhatsApp</>:<><Mail size={15}/>Email</>}</h3>
    {!group(ch).length?<p className="zn-note">No {ch==='whatsapp'?'WhatsApp':'email'} templates yet.</p>:<ul className="zb-rows">{group(ch).map(t=><li key={t.id}>
     <span className="zb-main"><b>{t.name}</b><small>{fillTemplate(t.body,{name:'Ada Obi',company:'Bola Foods',my_name:me,meeting_link:saved||'(your meeting link)',deal:'Website'}).replace(/\s+/g,' ')}</small></span>
     <span className="zb-row-acts"><button type="button" className="zb-ic" aria-label={`Edit ${t.name}`} onClick={()=>setEdit(t)}><Pencil size={15}/></button><button type="button" className="zb-ic" aria-label={`Delete ${t.name}`} onClick={()=>void remove(t)}><Trash2 size={15}/></button></span>
    </li>)}</ul>}</section>)}
  </div>
  {edit&&<TemplateDialog t={edit==='new'?null:edit} onClose={()=>setEdit(null)} onDone={()=>{setEdit(null);void load();}}/>}
 </div></div>;
}

function TemplateDialog({t,onClose,onDone}:{t:Template|null;onClose:()=>void;onDone:()=>void}){
 const [v,setV]=useState({channel:t?.channel??'whatsapp',name:t?.name??'',subject:t?.subject??'',body:t?.body??''}),[busy,setBusy]=useState(false),[err,setErr]=useState('');
 async function save(e:React.FormEvent){e.preventDefault();setErr('');setBusy(true);
  try{await crmApi({action:'template_save',...(t?{id:t.id}:{}),...v});onDone();}catch(x){setErr((x as Error).message);setBusy(false);}}
 const add=(tag:string)=>setV(x=>({...x,body:`${x.body}${x.body&&!x.body.endsWith(' ')?' ':''}${tag}`}));
 return <Modal title={t?t.name:'New template'} onClose={onClose}><form className="zn-modal-body" onSubmit={save}>
  <div className="zn-form-row"><label className="zn-label">Name<input className="zn-input" value={v.name} maxLength={80} onChange={e=>setV({...v,name:e.target.value})} placeholder="e.g. Check in after a week" autoFocus/></label>
   <label className="zn-label">For<select className="zn-input" value={v.channel} onChange={e=>setV({...v,channel:e.target.value as 'whatsapp'|'email'})}><option value="whatsapp">WhatsApp</option><option value="email">Email</option></select></label></div>
  {v.channel==='email'&&<label className="zn-label">Subject<input className="zn-input" value={v.subject} maxLength={200} onChange={e=>setV({...v,subject:e.target.value})}/></label>}
  <label className="zn-label">Message<textarea className="zn-input zb-area ztp-body" value={v.body} maxLength={10000} onChange={e=>setV({...v,body:e.target.value})} placeholder="Hi {first_name}, ..."/></label>
  <div className="zb-chips">{tags.map(x=><button key={x} type="button" onClick={()=>add(x)}>{x}</button>)}</div>
  {err&&<p className="zb-err is-flush" role="alert">{err}</p>}
  <div className="zn-modal-foot"><button type="button" className="zn-btn" onClick={onClose}>Cancel</button><button type="submit" className="zn-btn is-primary" disabled={busy}>{busy?'Saving…':'Save'}</button></div>
 </form></Modal>;
}
