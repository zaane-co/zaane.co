'use client';
import {useEffect,useState} from 'react';
import {ArrowDown,ArrowUp,MessageCircle,Phone,Plus,Trash2,Mail,MessageSquare,StickyNote} from 'lucide-react';
import {fillTemplate,waLink,type Stage,type StageKind,type Template} from '@/lib/biz';
import {lagosToday} from '@/lib/zarn-care';
import {Modal} from './Dialogs';
import {bizApi} from './BizMoney';

export async function crmApi<T=unknown>(body:Record<string,unknown>):Promise<T>{
 const r=await fetch('/api/zarn/crm',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Something went wrong.');return j as T;
}
export const addDays=(d:string,n:number)=>{const x=new Date(`${d}T12:00:00Z`);x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10);};
export type Person={id:string;name:string;company?:string;phone?:string;whatsapp?:string;email?:string};

// Reach out to a contact: WhatsApp from a template (opens WhatsApp with the message ready), or log a call, text or note.
// Every touch is logged on the contact, can set the next follow-up date, and can move the deal along.
export function OutreachDialog({person,deal,stages,onClose,onDone}:{person:Person;deal?:{id:string;title:string;stage:string}|null;stages?:Stage[];onClose:()=>void;onDone:()=>void}){
 const phone=person.whatsapp||person.phone||'';
 const [mode,setMode]=useState<'whatsapp'|'call'|'text'|'email'|'note'>(phone?'whatsapp':'call');
 const [tpl,setTpl]=useState<Template[]>([]),[link,setLink]=useState(''),[myName,setMyName]=useState('');
 const [body,setBody]=useState(''),[follow,setFollow]=useState(''),[stage,setStage]=useState(deal?.stage??''),[busy,setBusy]=useState(false),[err,setErr]=useState('');
 useEffect(()=>{void crmApi<{templates:Template[];booking_link:string;my_name:string}>({action:'templates'}).then(d=>{setTpl(d.templates);setLink(d.booking_link);setMyName(d.my_name);}).catch(()=>{});},[]);
 const fill=(t:string)=>fillTemplate(t,{name:person.name,company:person.company,my_name:myName,meeting_link:link,deal:deal?.title});
 const today=lagosToday();
 async function save(open:boolean){
  setErr('');const text=body.trim();
  if(!text)return setErr(mode==='whatsapp'?'Write the message or pick a template.':'Write what happened.');
  if(open&&mode==='whatsapp'){if(!phone)return setErr('This contact has no phone number.');window.open(waLink(phone,text),'_blank','noopener');}
  setBusy(true);
  try{
   const logged=mode==='whatsapp'?`Sent on WhatsApp: ${text}`:text;
   await bizApi({action:'activity_add',contact_id:person.id,deal_id:deal?.id??null,kind:mode,body:logged.slice(0,10000),follow_up_on:follow||null});
   if(deal&&stage&&stage!==deal.stage)await bizApi({action:'deal_move',id:deal.id,stage,position:Date.now()});
   onDone();
  }catch(x){setErr((x as Error).message);setBusy(false);}
 }
 const modes=[{k:'whatsapp' as const,l:'WhatsApp',i:<MessageCircle size={14}/>},{k:'call' as const,l:'Call',i:<Phone size={14}/>},{k:'text' as const,l:'Text',i:<MessageSquare size={14}/>},{k:'email' as const,l:'Email',i:<Mail size={14}/>},{k:'note' as const,l:'Note',i:<StickyNote size={14}/>}];
 const wa=tpl.filter(t=>t.channel==='whatsapp');
 return <Modal title={`Reach out to ${person.name}`} onClose={onClose}><div className="zn-modal-body">
  <div className="zb-seg" role="tablist">{modes.map(m=><button key={m.k} type="button" role="tab" aria-selected={mode===m.k} className={mode===m.k?'is-on':''} onClick={()=>setMode(m.k)}>{m.i}{m.l}</button>)}</div>
  {mode==='whatsapp'&&<>
   {!phone&&<p className="zb-err">No phone number on this contact. Add one to send on WhatsApp.</p>}
   {wa.length>0&&<div className="zb-tpls">{wa.map(t=><button key={t.id} type="button" onClick={()=>setBody(fill(t.body))}>{t.name}</button>)}</div>}
   {!link&&<p className="zn-note">Add your meeting link under Business › Templates to drop it into messages.</p>}
  </>}
  {mode==='email'&&<p className="zn-note">To send an email, use Email on the contact’s page. Here you can log one you sent elsewhere.</p>}
  <label className="zn-label">{mode==='whatsapp'?'Message':mode==='note'?'Note':'What happened'}<textarea className="zn-input zb-area" value={body} maxLength={9000} onChange={e=>setBody(e.target.value)} placeholder={mode==='whatsapp'?'Pick a template above or write your own':mode==='call'?'e.g. Spoke to her, wants a proposal by Friday':'e.g. Sent the price list'} autoFocus/></label>
  <div className="zn-label">Follow up <small>we remind you on the day</small>
   <div className="zb-chips">{[{l:'Tomorrow',d:1},{l:'In 3 days',d:3},{l:'In a week',d:7},{l:'In 2 weeks',d:14}].map(c=>{const d=addDays(today,c.d);return <button key={c.l} type="button" className={follow===d?'is-on':''} aria-pressed={follow===d} onClick={()=>setFollow(follow===d?'':d)}>{c.l}</button>;})}
    <input className="zn-input zb-chip-date" type="date" value={follow} min={today} onChange={e=>setFollow(e.target.value)} aria-label="Follow-up date"/></div></div>
  {deal&&stages&&<label className="zn-label">Move the deal to<select className="zn-input" value={stage} onChange={e=>setStage(e.target.value)}>{stages.map(s=><option key={s.key} value={s.key}>{s.label}</option>)}</select></label>}
  {err&&<p className="zb-err" role="alert">{err}</p>}
  <div className="zn-modal-foot"><button type="button" className="zn-btn" onClick={onClose}>Cancel</button>
   {mode==='whatsapp'?<><button type="button" className="zn-btn" disabled={busy} onClick={()=>void save(false)}>Just log it</button><button type="button" className="zn-btn is-primary" disabled={busy||!phone} onClick={()=>void save(true)}><MessageCircle size={15}/>Open WhatsApp</button></>
    :<button type="button" className="zn-btn is-primary" disabled={busy} onClick={()=>void save(false)}>{busy?'Saving…':'Save'}</button>}</div>
 </div></Modal>;
}

const swatches=['#52525b','#2563eb','#0891b2','#7c3aed','#d97706','#db2777','#4f46e5','#0d9488','#16a34a','#dc2626'];
// Edit the pipeline: rename, recolour, reorder, add or remove stages, and say how long a deal can sit in a stage before we flag it.
export function PipelineDialog({stages,onClose,onDone}:{stages:Stage[];onClose:()=>void;onDone:(s:Stage[])=>void}){
 const [list,setList]=useState(stages.map(s=>({...s,stale:s.stale_days!=null?String(s.stale_days):''})));
 const [busy,setBusy]=useState(false),[err,setErr]=useState('');
 const set=(i:number,p:Partial<(typeof list)[number]>)=>setList(l=>l.map((s,j)=>j===i?{...s,...p}:s));
 const moveBy=(i:number,d:number)=>setList(l=>{const n=[...l],j=i+d;if(j<0||j>=n.length)return l;[n[i],n[j]]=[n[j],n[i]];return n;});
 async function save(){setErr('');setBusy(true);
  try{const d=await crmApi<{stages:Stage[]}>({action:'stages_save',stages:list.map(s=>({...(s.key?{key:s.key}:{}),label:s.label,color:s.color,kind:s.kind,stale_days:s.kind==='open'&&s.stale.trim()?Math.max(1,Math.round(Number(s.stale))||1):null}))});onDone(d.stages);}
  catch(x){setErr((x as Error).message);setBusy(false);}}
 return <Modal title="Pipeline stages" onClose={onClose} wide><div className="zn-modal-body">
  <p className="zn-note">Deals move left to right through these stages. Set “Flag after” to be told when a deal sits too long in a stage.</p>
  <div className="zb-stages">{list.map((s,i)=><div key={s.key||`n${i}`} className="zb-stage-row">
   <span className="zb-stage-ord"><button type="button" aria-label="Move up" disabled={i===0} onClick={()=>moveBy(i,-1)}><ArrowUp size={13}/></button><button type="button" aria-label="Move down" disabled={i===list.length-1} onClick={()=>moveBy(i,1)}><ArrowDown size={13}/></button></span>
   <span className="zb-stage-sw">{swatches.map(c=><button key={c} type="button" aria-label={`Colour ${c}`} className={s.color===c?'is-on':''} style={{background:c}} onClick={()=>set(i,{color:c})}/>)}</span>
   <input className="zn-input" value={s.label} maxLength={40} onChange={e=>set(i,{label:e.target.value})} aria-label="Stage name"/>
   <select className="zn-input" value={s.kind} onChange={e=>set(i,{kind:e.target.value as StageKind})} aria-label="Stage type"><option value="open">Open</option><option value="won">Won</option><option value="lost">Lost</option></select>
   {s.kind==='open'?<label className="zb-stage-stale">Flag after<input className="zn-input" inputMode="numeric" value={s.stale} onChange={e=>set(i,{stale:e.target.value.replace(/\D/g,'').slice(0,3)})} placeholder="never"/>days</label>:<span className="zb-stage-stale"/>}
   <button type="button" className="zb-ic" aria-label={`Remove ${s.label}`} onClick={()=>setList(l=>l.filter((_,j)=>j!==i))}><Trash2 size={15}/></button>
  </div>)}</div>
  <button type="button" className="zn-btn" onClick={()=>setList(l=>{const at=l.findIndex(s=>s.kind!=='open');const row={key:'',label:'New stage',color:'#2563eb',position:0,kind:'open' as StageKind,stale_days:null,stale:''};return at<0?[...l,row]:[...l.slice(0,at),row,...l.slice(at)];})}><Plus size={15}/>Add a stage</button>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  <div className="zn-modal-foot"><button type="button" className="zn-btn" onClick={onClose}>Cancel</button><button type="button" className="zn-btn is-primary" disabled={busy} onClick={()=>void save()}>{busy?'Saving…':'Save stages'}</button></div>
 </div></Modal>;
}
