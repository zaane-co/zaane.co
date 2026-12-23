'use client';
import {useState} from 'react';
import {authority,currencies,floorNote,roles,sizes,starts,type Currency} from '@/lib/zarn-site/qualify';

export default function DemoForm(){
 const [busy,setBusy]=useState(false),[ok,setOk]=useState(''),[err,setErr]=useState(''),[cur,setCur]=useState<Currency>('NGN'),[amount,setAmount]=useState(''),[start,setStart]=useState('');
 const n=Number(amount.replace(/[^0-9]/g,'')),below=n>0&&n<currencies.find(c=>c.code===cur)!.floor;
 const today=new Date().toISOString().slice(0,10);
 async function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setErr('');
  const body=Object.fromEntries(new FormData(e.currentTarget));
  try{
   const r=await fetch('/api/zarn-licence',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
   const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Something went wrong. Try again.');
   setOk(below?'Thanks for being upfront. We’ve emailed you a copy, and we’ll reply within 48 hours with an honest answer on whether ZARN fits right now.':'Thanks, your request is in. We’ve emailed you a copy, and a meeting link will follow within 48 hours.');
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
   <div className="form-q"><span>Your budget for setup and the first year *</span>
    <div className="money"><select name="currency" value={cur} onChange={e=>setCur(e.target.value as Currency)} aria-label="Currency">{currencies.map(c=><option key={c.code} value={c.code}>{c.symbol} {c.code}</option>)}</select>
    <input name="amount" required inputMode="numeric" autoComplete="off" placeholder="e.g. 5,000,000" value={amount} onChange={e=>{const d=e.target.value.replace(/[^0-9]/g,'').slice(0,12);setAmount(d?Number(d).toLocaleString('en-US'):'');}} aria-label="Budget amount"/></div>
   </div>
   {below&&<p className="form-msg note">{floorNote(cur)}</p>}
   <div className="form-q"><span>When do you want to get started? *</span><div className="choice">{starts.map((o,i)=><label key={o.v}><input type="radio" name="start" value={o.v} required={i===0} onChange={()=>setStart(o.v)}/><span>{o.label}</span></label>)}</div></div>
   {start==='date'&&<label>Your start date *<input type="date" name="date" required min={today}/></label>}
   <label><span>What do you use today?<small>optional</small></span><input name="tools" maxLength={200} placeholder="Slack, WhatsApp groups, Google Drive, Trello"/></label>
   <label><span>Anything else we should know?<small>optional</small></span><textarea name="message" maxLength={2000} placeholder="What’s not working today, and what a good result looks like for you"/></label>
  </fieldset>
  <input name="hp" tabIndex={-1} autoComplete="off" style={{display:'none'}} aria-hidden/>
  {err&&<p className="form-msg err" role="alert">{err}</p>}
  <button className="btn btn-dark btn-wide" disabled={busy}>{busy?'Sending…':'Request a demo'}</button>
  <p className="form-legal">We only use these details to arrange your demo. Every request is read by a person.</p>
 </form>;
}
