'use client';
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import Markdown from 'react-markdown';
import {ArrowLeft,ExternalLink,ImagePlus,Trash2,Upload,X} from 'lucide-react';
import Flash from './Flash';
import Dropdown from '@/components/ui/Dropdown';
import MediaPicker from './MediaPicker';
import ProjectGallery from './ProjectGallery';
import {uploadImage} from './blog/shared';
import {safeUrl} from '@/lib/cms';

type Row=Record<string,unknown>;
type Img={id:string;image_url:string;order:number};
type Tax={category:string[];sub_category:string[];work_category:string[]};
const KEYS=['title','slug','category','sub_category','work_category','industry_tag','cover_image','client_name','short_description','goal','what_was_achieved','tools_used','satisfaction_rate','featured','status'] as const;
const STATUS=[{value:'draft',label:'Draft'},{value:'review',label:'In review'},{value:'published',label:'Published'}];
const slugify=(s:string)=>s.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,' and ').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80);

function initial(p?:Row):Row{
 const v:Row={};
 for(const k of KEYS){const x=p?.[k];v[k]=Array.isArray(x)?x.join(', '):x??(k==='status'?'draft':k==='featured'?false:'');}
 return v;
}

// Full-page editor for one project (case study). Saves through the shared admin collection route.
export default function ProjectEditor({project,gallery=[],role,taxonomy}:{project?:Row;gallery?:Img[];role:string;taxonomy:Tax}){
 const router=useRouter();
 const id=project?.id?String(project.id):'';
 const [values,setValues]=useState<Row>(()=>initial(project));
 const [saved,setSaved]=useState(()=>JSON.stringify(initial(project)));
 const [slugTouched,setSlugTouched]=useState(!!project?.slug);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[preview,setPreview]=useState(false),[picker,setPicker]=useState(false),[deleting,setDeleting]=useState(false);
 const [creating,setCreating]=useState<keyof Tax|null>(null),[newName,setNewName]=useState(''),[added,setAdded]=useState<Tax>({category:[],sub_category:[],work_category:[]});
 const dirty=JSON.stringify(values)!==saved;
 const canPublish=role!=='editor';
 const set=(k:string,v:unknown)=>setValues(x=>({...x,[k]:v}));

 // Warn before leaving with unsaved changes.
 useEffect(()=>{if(!dirty)return;const h=(e:BeforeUnloadEvent)=>{e.preventDefault();};window.addEventListener('beforeunload',h);return()=>window.removeEventListener('beforeunload',h);},[dirty]);

 const tools=useMemo(()=>String(values.tools_used||'').split(',').map(s=>s.trim()).filter(Boolean),[values.tools_used]);
 const [tool,setTool]=useState('');
 const addTool=()=>{const t=tool.trim().replace(/,/g,'');if(t&&!tools.includes(t))set('tools_used',[...tools,t].join(', '));setTool('');};
 const removeTool=(t:string)=>set('tools_used',tools.filter(x=>x!==t).join(', '));

 async function save(status?:string){
  const next:Row={...values,...(status?{status}:{})};
  setBusy(true);setMessage('');
  try{
   const r=await fetch('/api/admin/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'save',id:id||undefined,values:next})});
   const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not save.');
   const tidy={...next,slug:String(next.slug||'')||slugify(String(next.title||''))};
   setValues(tidy);setSaved(JSON.stringify(tidy));
   if(!id&&d.id){router.replace(`/admin/projects/${d.id}?created=1`);return;}
   setMessage(status==='published'?'Published. It is live on the site.':'Saved.');router.refresh();
  }catch(e){setMessage(e instanceof Error?e.message:'Could not save.');}
  finally{setBusy(false);}
 }
 async function remove(){
  setBusy(true);setMessage('');
  try{const r=await fetch('/api/admin/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'delete',id})});const d=await r.json();if(!r.ok)throw new Error(d.error);setSaved(JSON.stringify(values));router.push('/admin/projects');}
  catch(e){setMessage(e instanceof Error?e.message:'Could not delete.');setBusy(false);}
 }
 async function uploadCover(file?:File){
  if(!file)return;setBusy(true);setMessage('Uploading…');
  try{set('cover_image',await uploadImage(file));setMessage('Cover uploaded. Save to keep it.');}catch(e){setMessage(e instanceof Error?e.message:'Upload failed.');}
  finally{setBusy(false);}
 }
 const created=typeof window!=='undefined'&&new URLSearchParams(window.location.search).has('created');
 useEffect(()=>{if(created){setMessage('Project created. You can add gallery images now.');window.history.replaceState(null,'',window.location.pathname);}},[created]);

 const tax=(k:keyof Tax,label:string,required=false)=>{
  const list=[...taxonomy[k],...added[k]],cur=String(values[k]||'');
  const opts=[{value:'',label:required?`Select ${label.toLowerCase()}`:'None'},...(cur&&!list.includes(cur)?[cur]:[]).map(v=>({value:v,label:v})),...list.map(v=>({value:v,label:v})),...(canPublish?[{value:'__new__',label:'+ Create new…'}]:[])];
  return <div className="za-field">
   <div className="za-field-label"><label htmlFor={`pf-${k}`}>{label}{required?' *':''}</label></div>
   {creating===k?<div className="za-inline-create"><input id={`pf-${k}`} autoFocus maxLength={80} placeholder={`New ${label.toLowerCase()}`} value={newName} onChange={e=>setNewName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addNew(k);}if(e.key==='Escape')setCreating(null);}}/><button type="button" className="za-btn za-btn-primary" disabled={!newName.trim()} onClick={()=>addNew(k)}>Add</button><button type="button" className="za-btn za-btn-ghost" onClick={()=>setCreating(null)}>Cancel</button></div>
   :<Dropdown id={`pf-${k}`} label={label} value={cur} onChange={x=>{if(x==='__new__'){setCreating(k);setNewName('');}else set(k,x);}} options={opts}/>}
  </div>;
 };
 // New names are added to the managed category list when the project is saved.
 function addNew(k:keyof Tax){const n=newName.trim().replace(/\s+/g,' ');if(!n)return;setAdded(a=>({...a,[k]:[...a[k],n]}));set(k,n);setCreating(null);setNewName('');}

 const text=(k:string,label:string,o:{required?:boolean;hint?:string;placeholder?:string;type?:string}={})=><div className="za-field">
  <div className="za-field-label"><label htmlFor={`pf-${k}`}>{label}{o.required?' *':''}</label>{o.hint&&<span className="pe-hint">{o.hint}</span>}</div>
  <input id={`pf-${k}`} type={o.type||'text'} required={o.required} placeholder={o.placeholder} value={String(values[k]??'')} onChange={e=>set(k,e.target.value)}/>
 </div>;
 const area=(k:string,label:string,rows:number,hint?:string)=><div className="za-field">
  <div className="za-field-label"><label htmlFor={`pf-${k}`}>{label}</label>{hint&&<span className="pe-hint">{hint}</span>}</div>
  <textarea id={`pf-${k}`} rows={rows} value={String(values[k]||'')} onChange={e=>set(k,e.target.value)}/>
 </div>;

 const cover=safeUrl(values.cover_image);
 const live=project?.status==='published'&&project?.slug;
 const status=String(values.status||'draft');

 return <form className="za-page pe" onSubmit={e=>{e.preventDefault();void save();}}>
  <Link href="/admin/projects" className="za-back"><ArrowLeft size={14}/>All projects</Link>
  <div className="za-page-head">
   <div><h1>{id?String(values.title||'Untitled project'):'New project'}</h1><p>{id?'Edit this case study. Changes go live when the project is published.':'Add a case study. Save it once to unlock the gallery.'}</p></div>
   <div className="pe-actions">
    {!!live&&<a className="za-btn za-btn-ghost" href={`/projects/${project?.slug}`} target="_blank" rel="noopener noreferrer"><ExternalLink size={15}/>View case study</a>}
    <span className={`pe-state${dirty?' is-dirty':''}`}>{dirty?'Unsaved changes':id?'All changes saved':'Not saved yet'}</span>
   </div>
  </div>

  <div className="za-lead-grid">
   <div className="za-lead-main">
    <section className="za-card"><div className="za-card-head"><h2>1. Basics</h2></div><div className="za-card-pad za-form-grid">
     <div className="za-field-wide za-field"><div className="za-field-label"><label htmlFor="pf-title">Project title *</label></div><input id="pf-title" required placeholder="Finance With Anne" value={String(values.title||'')} onChange={e=>{const t=e.target.value;setValues(x=>({...x,title:t,...(slugTouched?{}:{slug:slugify(t)})}));}}/></div>
     <div className="za-field-wide za-field"><div className="za-field-label"><label htmlFor="pf-slug">Page address</label><span className="pe-hint">Filled in from the title</span></div>
      <div className="pe-slug"><span>zaane.co/projects/</span><input id="pf-slug" value={String(values.slug||'')} onChange={e=>{setSlugTouched(true);set('slug',e.target.value);}} onBlur={()=>set('slug',slugify(String(values.slug||''))||slugify(String(values.title||'')))}/></div></div>
     {text('client_name','Client name',{placeholder:'Anne Ojugo'})}
     {text('industry_tag','Industry',{required:true,placeholder:'Finance and education'})}
     <div className="za-field-wide">{area('short_description','Short line',3,'Shown on the projects list and under the title')}</div>
    </div></section>

    <section className="za-card"><div className="za-card-head"><h2>2. Images</h2></div><div className="za-card-pad pe-stack">
     <div className="za-field"><div className="za-field-label"><label>Cover image</label><span className="pe-hint">Wide image, shown on the list and the case study banner</span></div>
      {cover?<div className="pe-cover"><img src={cover} alt="Cover preview"/><button type="button" className="pe-cover-x" aria-label="Remove cover" data-tip="Remove cover" onClick={()=>set('cover_image','')}><X size={14}/></button></div>
      :<div className="pe-cover pe-cover-empty"><span>No cover yet</span></div>}
      <div className="za-upload"><label className="za-btn za-btn-ghost"><Upload size={15}/>Upload image<input type="file" accept="image/*" hidden disabled={busy} onChange={e=>{void uploadCover(e.target.files?.[0]);e.target.value='';}}/></label><button type="button" className="za-btn za-btn-ghost" onClick={()=>setPicker(true)}><ImagePlus size={15}/>Choose from library</button></div>
     </div>
     {id?<ProjectGallery projectId={id} initial={gallery}/>:<div className="za-field"><div className="za-field-label"><label>Gallery</label></div><p className="za-notice">Save the project once and the gallery opens here.</p></div>}
    </div></section>

    <section className="za-card"><div className="za-card-head"><h2>3. The story</h2></div><div className="za-card-pad pe-stack">
     {area('goal','The goal',4,'What the client needed')}
     <div className="za-field">
      <div className="za-field-label"><label htmlFor="pf-what_was_achieved">What we built</label><div className="za-md-tools"><button type="button" aria-pressed={preview} className={preview?'is-on':''} onClick={()=>setPreview(!preview)}>{preview?'Write':'Preview'}</button></div></div>
      {preview?<div className="prose za-md-preview"><Markdown>{String(values.what_was_achieved||'Nothing to preview yet.')}</Markdown></div>
      :<textarea id="pf-what_was_achieved" rows={10} placeholder={'One point per line, for example:\nA booking flow with Paystack payments\nA course area with per-student access'} value={String(values.what_was_achieved||'')} onChange={e=>set('what_was_achieved',e.target.value)}/>}
      <span className="pe-hint">Each line becomes a bullet on the case study.</span>
     </div>
    </div></section>

    <section className="za-card"><div className="za-card-head"><h2>4. Details</h2></div><div className="za-card-pad pe-stack">
     <div className="za-field"><div className="za-field-label"><label htmlFor="pf-tool">Built with</label><span className="pe-hint">Press Enter to add</span></div>
      {tools.length>0&&<div className="pe-chips">{tools.map(t=><span key={t}>{t}<button type="button" aria-label={`Remove ${t}`} onClick={()=>removeTool(t)}><X size={12}/></button></span>)}</div>}
      <div className="za-inline-create"><input id="pf-tool" placeholder="Next.js" value={tool} onChange={e=>setTool(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'||e.key===','){e.preventDefault();addTool();}}}/><button type="button" className="za-btn za-btn-ghost" disabled={!tool.trim()} onClick={addTool}>Add</button></div>
     </div>
     <div className="za-grid-2">{text('satisfaction_rate','Satisfaction rate (%)',{type:'number',hint:'Only if verified. Leave empty to hide'})}</div>
    </div></section>
   </div>

   <aside className="za-lead-side pe-side">
    <section className="za-card"><div className="za-card-head"><h2>Publish</h2></div><div className="za-card-pad pe-stack">
     <div className="za-field"><div className="za-field-label"><label htmlFor="pf-status">Status</label></div>
      <Dropdown id="pf-status" label="Status" value={status} onChange={x=>set('status',x)} options={STATUS.filter(o=>canPublish||o.value!=='published')}/></div>
     <label className="za-check-row"><input type="checkbox" checked={!!values.featured} disabled={!canPublish} onChange={e=>set('featured',e.target.checked)}/><span>Feature on homepage<small>Shows in the homepage work section</small></span></label>
     {message&&<Flash>{message}</Flash>}
     <div className="pe-buttons">
      <button type="submit" className="za-btn za-btn-ghost" disabled={busy}>{busy?'Saving…':'Save'}</button>
      {canPublish&&status!=='published'&&<button type="button" className="za-btn za-btn-primary" disabled={busy} onClick={()=>void save('published')}>Publish</button>}
     </div>
    </div></section>

    <section className="za-card"><div className="za-card-head"><h2>Categories</h2></div><div className="za-card-pad pe-stack">
     {tax('category','Category',true)}
     {tax('sub_category','Subcategory')}
     {tax('work_category','Selected work tab')}
    </div></section>

    {id&&canPublish&&<section className="za-card"><div className="za-card-pad">
     {deleting?<div className="za-confirm"><span>Delete this project permanently?</span><button type="button" className="za-btn za-btn-danger" disabled={busy} onClick={()=>void remove()}>Yes, delete</button><button type="button" className="za-btn za-btn-ghost" onClick={()=>setDeleting(false)}>Cancel</button></div>
     :<button type="button" className="za-btn za-btn-ghost za-btn-danger-text" onClick={()=>setDeleting(true)}><Trash2 size={15}/>Delete project</button>}
    </div></section>}
   </aside>
  </div>
  <MediaPicker open={picker} onClose={()=>setPicker(false)} onPick={([url])=>{if(url){set('cover_image',url);setMessage('Cover selected. Save to keep it.');}}}/>
 </form>;
}
