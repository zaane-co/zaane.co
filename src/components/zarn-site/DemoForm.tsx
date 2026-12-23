'use client';
import {useState} from 'react';
import {authority,budgets,floorNote,roles,sizes,timelines} from '@/lib/zarn-site/qualify';

export default function DemoForm(){
 const [busy,setBusy]=useState(false),[ok,setOk]=useState(''),[err,setErr]=useState(''),[budget,setBudget]=useState('');
 const below=budgets.find(b=>b.label===budget)?.fit==='below';
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setErr('');
  const body=Object.fromEntries(new FormData(e.currentTarget));
  try{
   const r=await fetch('/api/zarn-licence',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
   const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Something went wrong. Try again.');
   setOk(below?'Thanks for being upfront. We’ll read your details and reply honestly about whether ZARN fits right now.':'Thanks. We’ll review your details and email you within one working day to set a time.');
  }catch(x){setErr(x instanceof Error?x.message:'Something went wrong. Try again.');}finally{setBusy(false);}
 }
 if(ok)return <p className="form-msg ok">{ok}</p>;
 return <form className="form" onSubmit={submit}>
  <fieldset className="form-group"><legend>About you</legend>
   <div className="two">
    <label>Full name *<input name="name" required maxLength={80} autoComplete="name" placeholder="Amara Okonkwo"/></label>
    <label>Work email *<input name="email" type="email" required maxLength={120} autoComplete="email" placeholder="you@youragency.com"/></label>
   </div>
   <div className="two">
    <label>Your role *<select name="role" defaultValue="" required><option value="" disabled>Choose</option>{roles.map(r=><option key={r}>{r}</option>)}</select></label>
    <label><span>Phone or WhatsApp<small>optional</small></span><input name="phone" maxLength={40} autoComplete="tel" placeholder="+234 800 000 0000"/></label>
   </div>
   <div className="form-q"><span>Who signs off on this? *</span><div className="choice">{authority.map((a,i)=><label key={a.v}><input type="radio" name="authority" value={a.v} required={i===0}/><span>{a.label}</span></label>)}</div></div>
  </fieldset>
  <fieldset className="form-group"><legend>Your company</legend>
   <div className="two">
    <label>Company *<input name="company" required maxLength={120} autoComplete="organization" placeholder="Your Agency"/></label>
    <label>Company website *<input name="site" required maxLength={200} autoComplete="url" inputMode="url" placeholder="youragency.com"/></label>
   </div>
   <label>Team size *<select name="size" defaultValue="" required><option value="" disabled>Choose</option>{sizes.map(s=><option key={s}>{s}</option>)}</select></label>
  </fieldset>
  <fieldset className="form-group"><legend>Budget and timing</legend>
   <div className="form-q"><span>Budget for setup and your first year *</span><div className="choice">{budgets.map((b,i)=><label key={b.label}><input type="radio" name="budget" value={b.label} required={i===0} onChange={()=>setBudget(b.label)}/><span>{b.label}</span></label>)}</div></div>
   {below&&<p className="form-msg note">{floorNote}</p>}
   <label>When do you want your team on it? *<select name="timeline" defaultValue="" required><option value="" disabled>Choose</option>{timelines.map(t=><option key={t}>{t}</option>)}</select></label>
   <label><span>What do you use today?<small>optional</small></span><input name="tools" maxLength={200} placeholder="Slack, WhatsApp groups, Google Drive, Trello"/></label>
   <label><span>Anything else we should know?<small>optional</small></span><textarea name="message" maxLength={2000} placeholder="What’s not working today, and what a good result looks like for you"/></label>
  </fieldset>
  <input name="hp" tabIndex={-1} autoComplete="off" style={{display:'none'}} aria-hidden/>
  {err&&<p className="form-msg err" role="alert">{err}</p>}
  <button className="btn btn-dark btn-wide" disabled={busy}>{busy?'Sending…':'Request a demo'}</button>
  <p className="form-legal">We only use these details to arrange your demo. Every request is read by a person.</p>
 </form>;
}
