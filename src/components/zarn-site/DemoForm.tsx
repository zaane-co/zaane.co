'use client';
import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,Check} from 'lucide-react';
import {authority,currencies,floorNote,noneYet,pains,roles,sizes,starts,type Currency} from '@/lib/zarn-site/qualify';

// The demo request, one question at a time. Used on the contact page and in the pop-up.
type Data={pains:string[];size:string;role:string;authority:string;start:string;date:string;currency:Currency;amount:string;company:string;site:string;tools:string;name:string;email:string;phone:string;message:string};
const empty:Data={pains:[],size:'',role:'',authority:'',start:'',date:'',currency:'NGN',amount:'',company:'',site:'',tools:'',name:'',email:'',phone:'',message:''};
const STEPS=7;

export default function DemoForm({onDone}:{onDone?:()=>void}){
 const [d,setD]=useState<Data>(empty),[step,setStep]=useState(0),[busy,setBusy]=useState(false),[err,setErr]=useState(''),[ok,setOk]=useState(''),hp=useRef<HTMLInputElement>(null),box=useRef<HTMLDivElement>(null);
 // Saved as an unfinished lead once there's a valid email, then updated as they go, so nothing is lost if they leave.
 const token=useRef(''),queue=useRef<Promise<void>>(Promise.resolve()),last=useRef('');
 const save=(x:Data,at:number)=>{
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.email.trim()))return;
  const snap=JSON.stringify({...x,step:at});
  // One save at a time, so the first one's lead is the one every later save updates.
  queue.current=queue.current.then(async()=>{
   if(snap===last.current)return;last.current=snap;
   try{const r=await fetch('/api/zarn-licence',{method:'POST',headers:{'Content-Type':'application/json'},keepalive:true,body:JSON.stringify({...x,mode:'partial',step:at,token:token.current||undefined})});
    const j=await r.json().catch(()=>({}));if(j.token)token.current=j.token;}catch{}
  });
 };
 useEffect(()=>{if(step!==0)return;const h=setTimeout(()=>save(d,0),700);return()=>clearTimeout(h);},[d.name,d.email,d.phone]); // eslint-disable-line react-hooks/exhaustive-deps
 const set=<K extends keyof Data>(k:K,v:Data[K])=>{setD(x=>({...x,[k]:v}));setErr('');};
 const n=Number(d.amount.replace(/[^0-9]/g,'')),below=n>0&&n<currencies.find(c=>c.code===d.currency)!.floor;
 const today=new Date().toISOString().slice(0,10);
 // Focus the first field of each step so the keyboard flow keeps going.
 const moved=useRef(false);
 useEffect(()=>{if(!moved.current){moved.current=true;return;}box.current?.querySelector<HTMLElement>('input:not([type=radio]):not([type=checkbox]),select,textarea')?.focus({preventScroll:true});},[step]);
 const problem=():string=>{
  if(step===2&&!d.size)return 'Pick your team size.';
  if(step===3&&(!d.role||!d.authority))return 'Tell us your role and who signs off.';
  if(step===4&&(!d.start||(d.start==='date'&&!d.date)))return d.start==='date'?'Pick the date you want to start.':'Pick when you want to start.';
  if(step===5&&!n)return 'Enter your budget as a number, for example 5,000,000.';
  if(step===6&&(!d.company.trim()||!/^(https?:\/\/)?[\w-]+(\.[\w-]+)+/i.test(d.site.trim())))return 'Enter your company name and website, for example youragency.com.';
  if(step===0&&(!d.name.trim()||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())))return 'Enter your name and a valid work email.';
  return '';
 };
 async function next(){
  const p=problem();if(p){setErr(p);return;}
  if(step<STEPS-1){save(d,step+1);setStep(s=>s+1);return;}
  setBusy(true);setErr('');
  try{
   await queue.current;
   const r=await fetch('/api/zarn-licence',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...d,hp:hp.current?.value||'',token:token.current||undefined})});
   const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Something went wrong. Try again.');
   setOk(below?'We’ve emailed you a copy. We’ll reply within 48 hours with an honest answer on whether ZARN fits right now.':'We’ve emailed you a copy. A meeting link will follow within 48 hours.');
  }catch(x){setErr(x instanceof Error?x.message:'Something went wrong. Try again.');}finally{setBusy(false);}
 }
 // Single-choice steps move on by themselves once the answer is given.
 const pick=<K extends keyof Data>(k:K,v:Data[K],auto=true)=>{set(k,v);if(auto){save({...d,[k]:v},step+1);setTimeout(()=>setStep(s=>s+1),220);}};
 if(ok)return <div className="wiz-done"><span><Check/></span><h3>Thanks, {d.name.split(/\s+/)[0]}. Your request is in.</h3><p>{ok}</p>{onDone&&<button type="button" className="btn btn-dark" onClick={onDone}>Close</button>}</div>;
 const opts=(k:'size'|'role'|'authority'|'start',list:{v:string;label:string}[],auto=true)=><div className="wiz-opts">{list.map((o,i)=><button key={o.v} type="button" className={d[k]===o.v?'on':''} onClick={()=>pick(k,o.v,auto)}><kbd>{String.fromCharCode(65+i)}</kbd>{o.label}</button>)}</div>;
 return <div className="wiz" ref={box} onKeyDown={e=>{if(e.key==='Enter'&&!(e.target instanceof HTMLTextAreaElement)&&!(e.target instanceof HTMLButtonElement)){e.preventDefault();void next();}}}>
  <div className="wiz-top"><div className="wiz-bar"><i style={{width:`${((step+1)/STEPS)*100}%`}}/></div><small>{step+1} of {STEPS}</small></div>
  <input ref={hp} name="hp" tabIndex={-1} autoComplete="off" style={{display:'none'}} aria-hidden/>
  <div className="wiz-step" key={step}>
   {step===0&&<><h3>First, who are we talking to?</h3><p>We’ll send your demo details to this email.</p>
    <label className="wiz-field">Full name<input value={d.name} maxLength={80} autoComplete="name" placeholder="Amara Okonkwo" onChange={e=>set('name',e.target.value)}/></label>
    <label className="wiz-field">Work email<input type="email" value={d.email} maxLength={120} autoComplete="email" placeholder="you@youragency.com" onChange={e=>set('email',e.target.value)}/></label>
    <label className="wiz-field"><span>Phone or WhatsApp<small>optional</small></span><input value={d.phone} maxLength={40} autoComplete="tel" placeholder="+234 800 000 0000" onChange={e=>set('phone',e.target.value)}/></label>
</>}
   {step===1&&<><h3>Which of these sound familiar?</h3><p>Pick any that happen at your agency today.</p>
    <div className="wiz-opts multi">{pains.map((p,i)=>{const on=d.pains.includes(p);return <button key={p} type="button" className={on?'on':''} aria-pressed={on} onClick={()=>set('pains',on?d.pains.filter(x=>x!==p):p===noneYet?[p]:[...d.pains.filter(x=>x!==noneYet),p])}><kbd>{on?<Check/>:String.fromCharCode(65+i)}</kbd>{p}</button>;})}</div></>}
   {step===2&&<><h3>How big is your team?</h3><p>Everyone who would use ZARN, including freelancers.</p>{opts('size',sizes.map(s=>({v:s,label:s})))}</>}
   {step===3&&<><h3>What’s your role?</h3>{opts('role',roles.map(r=>({v:r,label:r})),false)}
    <h3 className="wiz-sub">Who signs off on this?</h3>{opts('authority',authority,false)}</>}
   {step===4&&<><h3>When do you want to get started?</h3>{opts('start',starts,false)}
    {d.start==='date'&&<label className="wiz-field">Your start date<input type="date" min={today} value={d.date} onChange={e=>set('date',e.target.value)}/></label>}</>}
   {step===5&&<><h3>What budget have you set aside?</h3><p>For setup, branding and the first year. A rough figure is fine.</p>
    <div className="wiz-money"><select value={d.currency} onChange={e=>set('currency',e.target.value as Currency)} aria-label="Currency">{currencies.map(c=><option key={c.code} value={c.code}>{c.symbol} {c.code}</option>)}</select>
     <input inputMode="numeric" autoComplete="off" placeholder="e.g. 5,000,000" aria-label="Budget amount" value={d.amount} onChange={e=>{const x=e.target.value.replace(/[^0-9]/g,'').slice(0,12);set('amount',x?Number(x).toLocaleString('en-US'):'');}}/></div>
    {below&&<p className="form-msg note">{floorNote(d.currency)}</p>}</>}
   {step===6&&<><h3>Last step: your company</h3>
    <label className="wiz-field">Company name<input value={d.company} maxLength={120} autoComplete="organization" placeholder="Your Agency" onChange={e=>set('company',e.target.value)}/></label>
    <label className="wiz-field">Website<input value={d.site} maxLength={200} autoComplete="url" inputMode="url" placeholder="youragency.com" onChange={e=>set('site',e.target.value)}/></label>
    <label className="wiz-field"><span>What do you use today?<small>optional</small></span><input value={d.tools} maxLength={200} placeholder="Slack, WhatsApp groups, Google Drive, Trello" onChange={e=>set('tools',e.target.value)}/></label>
    <label className="wiz-field"><span>Anything else we should know?<small>optional</small></span><textarea value={d.message} maxLength={2000} rows={3} placeholder="What’s not working today, and what a good result looks like" onChange={e=>set('message',e.target.value)}/></label></>}
  </div>
  {err&&<p className="form-msg err" role="alert">{err}</p>}
  <div className="wiz-nav">
   {step>0?<button type="button" className="wiz-back" onClick={()=>{setErr('');setStep(s=>s-1);}}><ArrowLeft/>Back</button>:<span/>}
   <button type="button" className="btn btn-dark" disabled={busy} onClick={()=>void next()}>{step===STEPS-1?(busy?'Sending…':'Request a demo'):step===1&&!d.pains.length?'Skip':'Continue'}{step<STEPS-1&&<ArrowRight/>}</button>
  </div>
  {step===0&&<p className="form-legal">We only use these details to arrange your demo. Every request is read by a person.</p>}
 </div>;
}
