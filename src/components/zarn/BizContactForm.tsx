'use client';
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {ArrowLeft,Building2,Check,Globe,MapPin,Sparkles,Tag,UserRound,X} from 'lucide-react';
import {contactSources,sourceName,channels,decisionRoles,priorities,companySizes,budgets,type Company,type Contact} from '@/lib/biz';
import {useZarn} from './ZarnProvider';
import {bizApi} from './BizMoney';

const zones=['Africa/Lagos','Africa/Accra','Africa/Nairobi','Africa/Johannesburg','Africa/Cairo','Europe/London','Europe/Paris','America/New_York','America/Chicago','America/Los_Angeles','America/Toronto','Asia/Dubai','Asia/Kolkata','Asia/Singapore','Australia/Sydney'];
type V={name:string;job_title:string;email:string;phone:string;whatsapp:string;preferred_channel:string;birthday:string;company:string;company_industry:string;company_size:string;decision_role:string;website:string;
 linkedin:string;instagram:string;x_handle:string;social:string;address:string;city:string;state:string;country:string;timezone:string;interests:string[];budget:string;priority:string;owner_id:string;follow_up_on:string;
 source:string;referred_by:string;tags:string;note:string};
// What counts towards a complete record, in the order we ask for it.
const checks:{k:keyof V;label:string}[]=[{k:'name',label:'Name'},{k:'job_title',label:'Job title'},{k:'email',label:'Email'},{k:'phone',label:'Phone'},{k:'whatsapp',label:'WhatsApp'},{k:'preferred_channel',label:'Best way to reach'},
 {k:'birthday',label:'Birthday'},{k:'company',label:'Company'},{k:'company_industry',label:'Industry'},{k:'company_size',label:'Company size'},{k:'decision_role',label:'Role in the decision'},{k:'website',label:'Website'},
 {k:'linkedin',label:'LinkedIn'},{k:'instagram',label:'Instagram'},{k:'city',label:'City'},{k:'country',label:'Country'},{k:'interests',label:'Interested in'},{k:'budget',label:'Budget'},{k:'priority',label:'Priority'},
 {k:'owner_id',label:'Owner'},{k:'source',label:'Came from'},{k:'note',label:'Notes'}];
const filled=(v:V,k:keyof V)=>Array.isArray(v[k])?(v[k] as string[]).length>0:!!String(v[k]).trim();

// Add or edit a contact on its own page, with room for every detail worth keeping for years.
export default function BizContactForm({id}:{id?:string}){
 const router=useRouter(),{people,me}=useZarn();
 const [v,setV]=useState<V|null>(null),[companies,setCompanies]=useState<Company[]>([]),[services,setServices]=useState<string[]>([]),[err,setErr]=useState(''),[busy,setBusy]=useState(false),[svc,setSvc]=useState('');
 useEffect(()=>{let live=true;void (async()=>{try{
  if(id){const d=await bizApi<{contact:Contact;company:Company|null;companies:Company[];services:{name:string}[]}>({action:'contact_detail',id});if(!live)return;const c=d.contact;
   setCompanies(d.companies);setServices(d.services.map(s=>s.name));
   setV({name:c.name,job_title:c.job_title,email:c.email,phone:c.phone,whatsapp:c.whatsapp??'',preferred_channel:c.preferred_channel??'',birthday:c.birthday??'',company:c.company,company_industry:d.company?.industry??'',company_size:d.company?.size??'',
    decision_role:c.decision_role??'',website:c.website,linkedin:c.linkedin??'',instagram:c.instagram??'',x_handle:c.x_handle??'',social:c.social,address:c.address,city:c.city,state:c.state??'',country:c.country,timezone:c.timezone??'',
    interests:c.interests??[],budget:c.budget??'',priority:c.priority??'',owner_id:c.owner_id??'',follow_up_on:'',source:c.source,referred_by:c.referred_by??'',tags:c.tags.join(', '),note:c.note});
  }else{const [d,s]=await Promise.all([bizApi<{companies:Company[]}>({action:'contacts'}),bizApi<{services:{name:string}[]}>({action:'services'})]);if(!live)return;
   setCompanies(d.companies);setServices(s.services.map(x=>x.name));
   setV({name:'',job_title:'',email:'',phone:'',whatsapp:'',preferred_channel:'',birthday:'',company:'',company_industry:'',company_size:'',decision_role:'',website:'',linkedin:'',instagram:'',x_handle:'',social:'',address:'',city:'',state:'',country:'Nigeria',
    timezone:'Africa/Lagos',interests:[],budget:'',priority:'',owner_id:me.user_id,follow_up_on:'',source:'manual',referred_by:'',tags:'',note:''});}
 }catch(e){setErr((e as Error).message);}})();return()=>{live=false;};},[id,me.user_id]);
 const team=useMemo(()=>Object.values(people).filter(p=>p.account_type==='member'&&!p.deactivated_at).sort((a,b)=>a.display_name.localeCompare(b.display_name)),[people]);
 if(!v)return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent><header className="zn-page-head"><h1>{id?'Edit contact':'Add a contact'}</h1></header>{err?<p className="zb-err" role="alert">{err}</p>:<p className="zn-note zbc-pad">Loading…</p>}</div></div>;

 const set=(k:keyof V)=>(e:React.ChangeEvent<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>)=>setV(x=>x&&{...x,[k]:e.target.value});
 const pick=(k:keyof V,val:string)=>setV(x=>x&&{...x,[k]:val});
 const done=checks.filter(c=>filled(v,c.k)),missing=checks.filter(c=>!filled(v,c.k)),pct=Math.round(done.length/checks.length*100);
 const knownCo=companies.find(c=>c.name.toLowerCase()===v.company.trim().toLowerCase());
 const allSvcs=[...new Set([...services,...v.interests])];
 const toggleSvc=(n:string)=>setV(x=>x&&{...x,interests:x.interests.includes(n)?x.interests.filter(s=>s!==n):[...x.interests,n]});
 const addSvc=()=>{const n=svc.trim();if(n&&!v.interests.some(s=>s.toLowerCase()===n.toLowerCase()))setV(x=>x&&{...x,interests:[...x.interests,n]});setSvc('');};
 const jump=(k:keyof V)=>{const el=document.getElementById(`zcf-${k}`);el?.scrollIntoView({behavior:'smooth',block:'center'});setTimeout(()=>(el as HTMLElement|null)?.focus(),300);};

 async function save(e?:React.FormEvent){e?.preventDefault();if(!v)return;setErr('');
  if(!v.name.trim()){setErr('Enter their name.');jump('name');return;}
  if(v.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())){setErr('Check the email address.');jump('email');return;}
  setBusy(true);
  try{const {tags,follow_up_on,...rest}=v;
   const r=await bizApi<{id:string}>({action:'contact_save',...(id?{id}:{}),...rest,email:rest.email.trim(),birthday:rest.birthday||null,owner_id:rest.owner_id||null,follow_up_on:follow_up_on||null,
    tags:[...new Set(tags.split(/[,;]/).map(t=>t.trim()).filter(Boolean))].slice(0,20)});
   window.dispatchEvent(new CustomEvent('zarn-toast',{detail:id?'Contact saved':'Contact added'}));
   router.push(`/zarn/business/contacts/${id??r.id}`);
  }catch(x){setErr((x as Error).message);setBusy(false);}}

 const F=({k,label,children,hint}:{k:keyof V;label:string;children?:React.ReactNode;hint?:string})=><label className="zn-label" htmlFor={`zcf-${k}`}>
  <span className="zcf-lbl">{label}{filled(v,k)&&<Check size={12}/>}{hint&&<small>{hint}</small>}</span>{children??<input id={`zcf-${k}`} className="zn-input" value={String(v[k])} onChange={set(k)}/>}</label>;
 return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent><form onSubmit={save}>
  <header className="zn-page-head zbc-head"><div className="zbc-headl"><Link href={id?`/zarn/business/contacts/${id}`:'/zarn/business/contacts'} className="zn-btn zbc-back" aria-label="Back"><ArrowLeft size={15}/></Link>
   <div><h1>{id?`Edit ${v.name||'contact'}`:'Add a contact'}</h1><p>The more you capture now, the easier it is to follow up for years.</p></div></div>
   <div className="zb-acts"><Link className="zn-btn" href={id?`/zarn/business/contacts/${id}`:'/zarn/business/contacts'}>Cancel</Link><button type="submit" className="zn-btn is-primary" disabled={busy}>{busy?'Saving…':'Save contact'}</button></div></header>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  <div className="zcf-grid">
   <div className="zcf-main">
    <section className="zbc-card"><header><h2><UserRound size={16}/>Person</h2></header>
     <div className="zn-form-row">{F({k:'name',label:'Full name',children:<input id="zcf-name" className="zn-input" value={v.name} maxLength={160} onChange={set('name')} autoFocus={!id}/>})}{F({k:'job_title',label:'Job title',children:<input id="zcf-job_title" className="zn-input" value={v.job_title} maxLength={120} onChange={set('job_title')} placeholder="e.g. Marketing lead"/>})}</div>
     <div className="zn-form-row">{F({k:'email',label:'Email',children:<input id="zcf-email" className="zn-input" type="email" value={v.email} maxLength={254} onChange={set('email')}/>})}{F({k:'phone',label:'Phone',children:<input id="zcf-phone" className="zn-input" type="tel" value={v.phone} maxLength={40} onChange={set('phone')} placeholder="+234…"/>})}</div>
     <div className="zn-form-row">{F({k:'whatsapp',label:'WhatsApp',children:<span className="zcf-inline"><input id="zcf-whatsapp" className="zn-input" type="tel" value={v.whatsapp} maxLength={40} onChange={set('whatsapp')}/>{v.phone&&v.whatsapp!==v.phone&&<button type="button" className="zn-btn" onClick={()=>pick('whatsapp',v.phone)}>Same as phone</button>}</span>})}
      {F({k:'birthday',label:'Birthday',hint:'for a yearly hello',children:<input id="zcf-birthday" className="zn-input" type="date" value={v.birthday} onChange={set('birthday')}/>})}</div>
     <div className="zn-label"><span className="zcf-lbl">Best way to reach them{filled(v,'preferred_channel')&&<Check size={12}/>}</span>
      <div className="zcf-seg" id="zcf-preferred_channel" tabIndex={-1}>{channels.filter(c=>c.key).map(c=><button key={c.key} type="button" className={v.preferred_channel===c.key?'is-on':''} onClick={()=>pick('preferred_channel',v.preferred_channel===c.key?'':c.key)}>{c.label}</button>)}</div></div>
    </section>
    <section className="zbc-card"><header><h2><Building2 size={16}/>Company</h2></header>
     {F({k:'company',label:'Company',hint:v.company.trim()&&!knownCo?'new, saved to Companies':knownCo?'already in Companies':'',children:<><input id="zcf-company" className="zn-input" list="zcf-companies" value={v.company} maxLength={200} onChange={e=>{const n=e.target.value,co=companies.find(c=>c.name.toLowerCase()===n.trim().toLowerCase());setV(x=>x&&{...x,company:n,...(co?{company_industry:x.company_industry||co.industry,company_size:x.company_size||co.size||'',website:x.website||co.website}:{})});}} placeholder="Start typing to pick one, or type a new one"/>
      <datalist id="zcf-companies">{companies.map(c=><option key={c.id} value={c.name}/>)}</datalist></>})}
     <div className="zn-form-row">{F({k:'company_industry',label:'Industry',children:<input id="zcf-company_industry" className="zn-input" value={v.company_industry} maxLength={120} onChange={set('company_industry')} placeholder="e.g. Food and drink"/>})}
      {F({k:'company_size',label:'Company size',children:<select id="zcf-company_size" className="zn-input" value={v.company_size} onChange={set('company_size')}><option value="">Not sure</option>{companySizes.map(s=><option key={s}>{s}</option>)}</select>})}</div>
     <div className="zn-form-row">{F({k:'decision_role',label:'Their role in the decision',children:<select id="zcf-decision_role" className="zn-input" value={v.decision_role} onChange={set('decision_role')}>{decisionRoles.map(r=><option key={r.key} value={r.key}>{r.label}</option>)}</select>})}
      {F({k:'website',label:'Website',children:<input id="zcf-website" className="zn-input" value={v.website} maxLength={300} onChange={set('website')} placeholder="company.com"/>})}</div>
    </section>
    <section className="zbc-card"><header><h2><Globe size={16}/>Online</h2></header>
     <div className="zn-form-row">{F({k:'linkedin',label:'LinkedIn',children:<input id="zcf-linkedin" className="zn-input" value={v.linkedin} maxLength={300} onChange={set('linkedin')} placeholder="linkedin.com/in/…"/>})}{F({k:'instagram',label:'Instagram',children:<input id="zcf-instagram" className="zn-input" value={v.instagram} maxLength={300} onChange={set('instagram')} placeholder="@handle"/>})}</div>
     <div className="zn-form-row">{F({k:'x_handle',label:'X (Twitter)',children:<input id="zcf-x_handle" className="zn-input" value={v.x_handle} maxLength={300} onChange={set('x_handle')} placeholder="@handle"/>})}{F({k:'social',label:'Other',children:<input id="zcf-social" className="zn-input" value={v.social} maxLength={300} onChange={set('social')} placeholder="TikTok, Facebook, portfolio…"/>})}</div>
    </section>
    <section className="zbc-card"><header><h2><MapPin size={16}/>Location</h2></header>
     {F({k:'address',label:'Address',children:<input id="zcf-address" className="zn-input" value={v.address} maxLength={500} onChange={set('address')}/>})}
     <div className="zn-form-row is-3">{F({k:'city',label:'City',children:<input id="zcf-city" className="zn-input" value={v.city} maxLength={120} onChange={set('city')}/>})}{F({k:'state',label:'State',children:<input id="zcf-state" className="zn-input" value={v.state} maxLength={120} onChange={set('state')}/>})}{F({k:'country',label:'Country',children:<input id="zcf-country" className="zn-input" value={v.country} maxLength={120} onChange={set('country')}/>})}</div>
     {F({k:'timezone',label:'Time zone',hint:'so you call at a sensible hour',children:<><input id="zcf-timezone" className="zn-input" list="zcf-zones" value={v.timezone} maxLength={60} onChange={set('timezone')}/><datalist id="zcf-zones">{zones.map(z=><option key={z} value={z}/>)}</datalist></>})}
    </section>
    <section className="zbc-card"><header><h2><Sparkles size={16}/>What they want</h2></header>
     <div className="zn-label"><span className="zcf-lbl">Interested in{filled(v,'interests')&&<Check size={12}/>}</span>
      <div className="zb-svcs" id="zcf-interests" tabIndex={-1}>{allSvcs.map(n=><button key={n} type="button" className={v.interests.includes(n)?'is-on':''} aria-pressed={v.interests.includes(n)} onClick={()=>toggleSvc(n)}>{n}{v.interests.includes(n)&&<X size={12}/>}</button>)}
       <span className="zb-svc-add"><input value={svc} onChange={e=>setSvc(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addSvc();}}} placeholder="+ Something else" maxLength={80}/>{svc.trim()&&<button type="button" onClick={addSvc}>Add</button>}</span></div></div>
     <div className="zn-form-row">{F({k:'budget',label:'Budget',children:<><input id="zcf-budget" className="zn-input" list="zcf-budgets" value={v.budget} maxLength={60} onChange={set('budget')} placeholder="Pick or type"/><datalist id="zcf-budgets">{budgets.map(b=><option key={b} value={b}/>)}</datalist></>})}
      {F({k:'owner_id',label:'Owner',hint:'who looks after them',children:<select id="zcf-owner_id" className="zn-input" value={v.owner_id} onChange={set('owner_id')}><option value="">Nobody yet</option>{team.map(p=><option key={p.user_id} value={p.user_id}>{p.display_name}{p.user_id===me.user_id?' (you)':''}</option>)}</select>})}</div>
     <div className="zn-label"><span className="zcf-lbl">Priority{filled(v,'priority')&&<Check size={12}/>}</span>
      <div className="zcf-seg" id="zcf-priority" tabIndex={-1}>{priorities.filter(p=>p.key).map(p=><button key={p.key} type="button" className={v.priority===p.key?'is-on':''} style={v.priority===p.key?{background:p.color,borderColor:p.color}:undefined} onClick={()=>pick('priority',v.priority===p.key?'':p.key)}>{p.label}</button>)}</div></div>
     {!id&&F({k:'follow_up_on',label:'First follow-up',hint:'adds a reminder to the owner’s To-dos',children:<input id="zcf-follow_up_on" className="zn-input zcf-date" type="date" value={v.follow_up_on} onChange={set('follow_up_on')}/>})}
    </section>
    <section className="zbc-card"><header><h2><Tag size={16}/>Source and notes</h2></header>
     <div className="zn-form-row">{F({k:'source',label:'Came from',children:<select id="zcf-source" className="zn-input" value={v.source} onChange={set('source')}>{contactSources.map(s=><option key={s} value={s}>{sourceName[s]}</option>)}</select>})}
      {F({k:'referred_by',label:'Referred by',hint:v.source==='referral'?'':'if someone sent them',children:<input id="zcf-referred_by" className="zn-input" value={v.referred_by} maxLength={160} onChange={set('referred_by')}/>})}</div>
     {F({k:'tags',label:'Tags',hint:'comma separated',children:<input id="zcf-tags" className="zn-input" value={v.tags} onChange={set('tags')} placeholder="e.g. VIP, Lagos, Event 2026"/>})}
     {F({k:'note',label:'Notes',children:<textarea id="zcf-note" className="zn-input zb-area" rows={5} value={v.note} maxLength={5000} onChange={set('note')} placeholder="What they need, what was said, what matters to them"/>})}
    </section>
    <div className="zcf-foot"><Link className="zn-btn" href={id?`/zarn/business/contacts/${id}`:'/zarn/business/contacts'}>Cancel</Link><button type="submit" className="zn-btn is-primary" disabled={busy}>{busy?'Saving…':'Save contact'}</button></div>
   </div>
   <aside className="zcf-side"><div className="zbc-card zcf-meter">
    <header><h2>Profile {pct}% complete</h2></header>
    <div className="zpf-bar"><i style={{width:`${pct}%`,background:pct>=80?'#16a34a':pct>=50?'#d97706':'#dc2626'}}/></div>
    <p className="zn-note">{done.length} of {checks.length} details captured.</p>
    {missing.length>0&&<><h3>Still missing</h3><div className="zcf-missing">{missing.map(m=><button key={m.k} type="button" onClick={()=>jump(m.k)}>{m.label}</button>)}</div></>}
   </div></aside>
  </div>
 </form></div></div>;
}
