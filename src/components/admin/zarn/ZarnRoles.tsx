'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {Pencil,Plus,Trash2,Users} from 'lucide-react';
import Flash from '../Flash';
import {zarnApi} from '@/lib/zarn';

export type RoleRow={id:string;name:string;color:string;task_types:string[];oversight:boolean;member_ids:string[]};
type Person={user_id:string;display_name:string;email:string};
const COLORS=['#2563eb','#7c3aed','#ea580c','#db2777','#0891b2','#c40a3a','#16a34a','#52525b'];
// ZARN admin > Roles: the job functions people hold (Developer, HR, Operations Manager, CEO ...). Add your own.
// "Task types" are the types of work this role owns: a new task of that type is tagged with the role automatically.
export default function ZarnRoles({rows,members}:{rows:RoleRow[];members:Person[]}){
 const router=useRouter();
 const [edit,setEdit]=useState<RoleRow|'new'|null>(null),[people,setPeople]=useState<RoleRow|null>(null),[sel,setSel]=useState<string[]>([]);
 const [name,setName]=useState(''),[color,setColor]=useState(COLORS[0]!),[types,setTypes]=useState(''),[oversight,setOversight]=useState(false);
 const [busy,setBusy]=useState(false),[flash,setFlash]=useState(''),[error,setError]=useState('');
 const who=(id:string)=>members.find(m=>m.user_id===id);
 async function run(body:object,msg:string){setBusy(true);setError('');setFlash('');try{await zarnApi('/api/zarn/roles',body);setFlash(msg);router.refresh();return true;}catch(e){setError(e instanceof Error?e.message:'Something went wrong.');return false;}finally{setBusy(false);}}
 const open=(r:RoleRow|'new')=>{setPeople(null);setEdit(r);setError('');setName(r==='new'?'':r.name);setColor(r==='new'?COLORS[rows.length%COLORS.length]!:r.color);setTypes(r==='new'?'':r.task_types.join(', '));setOversight(r==='new'?false:r.oversight);};
 const task_types=types.split(',').map(t=>t.trim()).filter(Boolean);
 async function save(e:React.FormEvent){e.preventDefault();const ok=edit==='new'?await run({action:'add',name,color,task_types,oversight},`${name.trim()} added.`):await run({action:'update',id:(edit as RoleRow).id,name,color,task_types,oversight},'Role saved.');if(ok)setEdit(null);}
 async function remove(r:RoleRow){if(!window.confirm(`Delete the ${r.name} role? People keep their other roles and tasks stay as they are, without this tag.`))return;await run({action:'delete',id:r.id},`${r.name} deleted.`);}
 async function savePeople(){if(!people)return;if(await run({action:'set_members',id:people.id,user_ids:sel},`People updated for ${people.name}.`))setPeople(null);}
 return <div className="za-page">
  <div className="za-page-head"><div><h1>Roles</h1><p>The jobs people do here. A new task gets the right role by itself, and the people who hold it are suggested as assignees.</p></div>
   <button type="button" className="za-btn za-btn-primary" onClick={()=>open('new')}><Plus size={15}/>Add role</button></div>
  {flash&&<Flash>{flash}</Flash>}{error&&<Flash tone="error">{error}</Flash>}
  {edit&&<form className="za-card zr-form" onSubmit={save}>
   <label className="za-field"><span>Role name</span><input value={name} maxLength={40} required autoFocus onChange={e=>setName(e.target.value)} placeholder="e.g. Finance lead"/></label>
   <div className="za-field"><span>Colour</span><div className="zr-swatches">{COLORS.map(c=><button key={c} type="button" aria-label={c} aria-pressed={color===c} className={color===c?'is-on':''} style={{background:c}} onClick={()=>setColor(c)}/>)}</div></div>
   <label className="za-field"><span>Task types it owns (optional)</span><input value={types} onChange={e=>setTypes(e.target.value)} placeholder="e.g. Development, Bug fix"/></label>
   <p className="zr-hint">Separate with commas. A new task whose type matches one of these is tagged with this role automatically.</p>
   <label className="zr-check"><input type="checkbox" checked={oversight} onChange={e=>setOversight(e.target.checked)}/><span><b>Can open Team progress</b><small>A read-only page showing how staff are doing on the projects this person is a member of. They can look, not edit.</small></span></label>
   <div className="zr-actions"><button type="button" className="za-btn za-btn-ghost" onClick={()=>setEdit(null)}>Cancel</button><button className="za-btn za-btn-primary" disabled={busy||!name.trim()}>{busy?'Saving…':edit==='new'?'Add role':'Save'}</button></div>
  </form>}
  <div className="zr-list">
   {rows.map(r=><div key={r.id} className="za-card zr-row">
    <i className="zr-dot" style={{background:r.color}}/>
    <div className="zr-main"><b>{r.name}{r.oversight&&<em className="zr-oversight">Team progress</em>}</b>
     <span>{r.member_ids.length?`${r.member_ids.length} ${r.member_ids.length===1?'person':'people'}: ${r.member_ids.map(id=>who(id)?.display_name??'Former member').slice(0,4).join(', ')}${r.member_ids.length>4?` +${r.member_ids.length-4}`:''}`:'No one has this role yet'}</span>
     {r.task_types.length>0&&<span className="zr-types">{r.task_types.map(t=><em key={t}>{t}</em>)}</span>}</div>
    <div className="zr-btns">
     <button type="button" className="za-btn za-btn-ghost" onClick={()=>{setEdit(null);setPeople(r);setSel(r.member_ids);}}><Users size={14}/>People</button>
     <button type="button" className="za-btn za-btn-ghost" aria-label={`Edit ${r.name}`} onClick={()=>open(r)}><Pencil size={14}/></button>
     <button type="button" className="za-btn za-btn-ghost" aria-label={`Delete ${r.name}`} onClick={()=>void remove(r)}><Trash2 size={14}/></button></div>
    {people?.id===r.id&&<div className="zr-people">
     <p>Who holds <b>{r.name}</b>? One person can hold several roles.</p>
     <div className="zr-pick">{members.map(m=><label key={m.user_id}><input type="checkbox" checked={sel.includes(m.user_id)} onChange={()=>setSel(s=>s.includes(m.user_id)?s.filter(x=>x!==m.user_id):[...s,m.user_id])}/><span>{m.display_name}<small>{m.email}</small></span></label>)}</div>
     <div className="zr-actions"><button type="button" className="za-btn za-btn-ghost" onClick={()=>setPeople(null)}>Cancel</button><button type="button" className="za-btn za-btn-primary" disabled={busy} onClick={()=>void savePeople()}>{busy?'Saving…':'Save people'}</button></div>
    </div>}
   </div>)}
   {!rows.length&&<p className="zr-hint">No roles yet. Add the first one.</p>}
  </div>
 </div>;
}
