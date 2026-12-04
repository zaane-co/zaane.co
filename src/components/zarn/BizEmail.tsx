'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {Mail} from 'lucide-react';
import {Modal} from './Dialogs';
import MailCompose from './MailCompose';
import {bizApi} from './BizMoney';

// Email a contact from the CRM through the sender's own Zoho mailbox. Every email sent is logged on the contact's timeline.
export default function BizEmail({contactId,name,email,onClose,onSent}:{contactId:string;name:string;email:string;onClose:()=>void;onSent?:()=>void}){
 const [st,setSt]=useState<{connected:boolean;email:string|null;ready:boolean}|null>(null),[sig,setSig]=useState('');
 useEffect(()=>{void (async()=>{
  const r=await fetch('/api/zarn/mail',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'status'})}).then(x=>x.json()).catch(()=>({connected:false,ready:false,email:null}));
  setSt(r);
  if(r.connected){const g=await fetch('/api/zarn/mail',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'signature'})}).then(x=>x.json()).catch(()=>({html:''}));setSig(g.html??'');}
 })();},[]);
 if(!st)return null;
 if(!st.connected)return <Modal title={`Email ${name}`} onClose={onClose}><div className="zn-modal-body">
  <p className="zn-note">Connect your Zoho Mail once and you can email contacts from here. Emails go out from your own address and are logged on their timeline.</p>
  <div className="zn-modal-foot"><button type="button" className="zn-btn" onClick={onClose}>Cancel</button>{st.ready?<Link className="zn-btn is-primary" href="/zarn/mail"><Mail size={15}/>Connect Zoho Mail</Link>:<a className="zn-btn is-primary" href={`mailto:${email}`}><Mail size={15}/>Use my email app</a>}</div>
 </div></Modal>;
 return <MailCompose init={{to:[email],cc:[],subject:''}} from={st.email??''} signature={sig} onClose={onClose} onSent={(draft,sent)=>{
  if(!draft&&sent)void bizApi({action:'activity_add',contact_id:contactId,kind:'email',body:`Sent “${sent.subject||'(no subject)'}”${sent.text?`\n\n${sent.text.slice(0,1500)}`:''}`}).catch(()=>{});
  onSent?.();onClose();}}/>;
}
