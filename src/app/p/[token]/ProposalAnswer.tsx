'use client';
import {useState} from 'react';
// Accept by typing your name, or decline with an optional reason.
export default function ProposalAnswer({token,status,signer,decidedAt,expired,preview}:{token:string;status:string;signer:string;decidedAt:string|null;expired:boolean;preview:boolean}){
 const [mode,setMode]=useState<'idle'|'accept'|'decline'>('idle'),[name,setName]=useState(''),[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[err,setErr]=useState(''),[done,setDone]=useState<string|null>(null);
 const when=decidedAt?new Date(decidedAt).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'}):'';
 if(status==='accepted'||done==='accepted')return <section className="zpp-answer is-done"><b>Accepted</b><p>Signed by {signer||name}{when?` on ${when}`:''}. Thank you. We will be in touch with the next steps.</p></section>;
 if(status==='declined'||done==='declined')return <section className="zpp-answer is-done"><b>Declined</b><p>Thanks for letting us know.</p></section>;
 if(expired)return <section className="zpp-answer"><b>This proposal has expired.</b><p>Reply to us and we will send a fresh one.</p></section>;
 async function send(action:'accept'|'decline'){setErr('');setBusy(true);
  const r=await fetch(`/api/p/${token}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(action==='accept'?{action,name}:{action,reason})});
  const j=await r.json().catch(()=>({}));setBusy(false);if(!r.ok)return setErr(j.error||'Something went wrong. Please try again.');setDone(action==='accept'?'accepted':'declined');}
 return <section className="zpp-answer">
  {mode==='idle'&&<><b>Ready to go ahead?</b><div className="zpp-btns"><button type="button" className="is-primary" disabled={preview} onClick={()=>setMode('accept')}>Accept proposal</button><button type="button" disabled={preview} onClick={()=>setMode('decline')}>Decline</button></div>{preview&&<p className="zpp-note">Buttons are off in your preview and for anyone signed in to the team.</p>}</>}
  {mode==='accept'&&<form onSubmit={e=>{e.preventDefault();void send('accept');}}><label>Type your full name to accept<input value={name} onChange={e=>setName(e.target.value)} maxLength={160} autoFocus autoComplete="name" placeholder="Full name"/></label>
   <p className="zpp-note">Typing your name and pressing Accept counts as your signature on this proposal.</p>
   <div className="zpp-btns"><button type="submit" className="is-primary" disabled={busy||name.trim().length<2}>{busy?'Sending…':'Accept'}</button><button type="button" onClick={()=>setMode('idle')}>Back</button></div></form>}
  {mode==='decline'&&<form onSubmit={e=>{e.preventDefault();void send('decline');}}><label>Anything we should know? <small>optional</small><textarea value={reason} onChange={e=>setReason(e.target.value)} maxLength={2000} rows={3}/></label>
   <div className="zpp-btns"><button type="submit" disabled={busy}>{busy?'Sending…':'Decline'}</button><button type="button" onClick={()=>setMode('idle')}>Back</button></div></form>}
  {err&&<p className="zpp-err" role="alert">{err}</p>}
 </section>;
}
