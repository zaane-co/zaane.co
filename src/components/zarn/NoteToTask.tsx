'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {CheckCircle2} from 'lucide-react';
import Dropdown from '@/components/ui/Dropdown';
import {Modal} from './Dialogs';
import AssigneePicker from './AssigneePicker';
import {useZarn} from './ZarnProvider';
import {RoleDropdown,useRolePeople} from './RolePick';
import {splitNote,stripMarkers,type Note} from '@/lib/zarn-notes';

type Priority='low'|'medium'|'high';
const priorities:{key:Priority;label:string}[]=[{key:'low',label:'Low'},{key:'medium',label:'Medium'},{key:'high',label:'High'}];

// Turn a note into a task. The first line becomes the task name and the rest its details, so a checklist carries over as it is.
// A note attached to a project or client starts in that project or client. The note itself stays as it was.
export default function NoteToTask({note,onClose}:{note:Note;onClose:()=>void}){
 const {db,me,members,projects,taskStatuses,refreshDue}=useZarn();
 const clean=stripMarkers(note.body),{title,body}=splitNote(clean),lines=clean.split('\n').map(l=>l.trim()).filter(Boolean);
 const first=(title.trim()||lines[0]||'Task from a note'),rest=title.trim()?body.trim():lines.slice(1).join('\n');
 const [name,setName]=useState(first.length>120?`${first.slice(0,117)}…`:first),[description,setDescription]=useState(rest.slice(0,4000));
 const [status,setStatus]=useState('todo'),[priority,setPriority]=useState<Priority>('medium'),[due,setDue]=useState('');
 const [projectId,setProjectId]=useState(note.project_id??''),[assignees,setAssignees]=useState<string[]>([me.user_id]),[roleId,setRoleId]=useState(''),rolePeople=useRolePeople();
 const [scoped,setScoped]=useState<{key:string;ids:string[]}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[done,setDone]=useState(false);

 // Who can be assigned: the project's members, or the whole team for a task with no project.
 const everyone=members.filter(x=>!x.deactivated_at&&x.account_type==='member').map(x=>x.user_id);
 const candidates=!projectId?everyone:scoped?.key===projectId?scoped.ids.filter(id=>everyone.includes(id)):[];
 useEffect(()=>{
  if(!projectId)return;let live=true;
  void db.from('zarn_project_members').select('user_id').eq('project_id',projectId).then(({data}:{data:{user_id:string}[]|null})=>{if(!live)return;const ids=(data??[]).map(r=>r.user_id);setScoped({key:projectId,ids});setAssignees(a=>a.filter(x=>ids.includes(x)));});
  return()=>{live=false;};
 },[db,projectId]);

 async function save(e:React.FormEvent){
  e.preventDefault();
  if(!name.trim()){setError('Give the task a name.');return;}
  setBusy(true);setError('');
  try{
   const pid=projectId||null;
   const {data,error:err}=await db.from('zarn_tasks').insert({title:name.trim(),description:description.slice(0,4000),status,priority,due_at:due||null,project_id:pid,lead_id:note.lead_id,role_id:roleId||null,created_by:me.user_id,position:Date.now()/1000}).select('id').single();
   if(err||!data)throw err;
   if(assignees.length){const {error:e2}=await db.from('zarn_task_assignees').insert(assignees.map(u=>({task_id:(data as {id:string}).id,user_id:u,project_id:pid})));if(e2)throw e2;}
   void refreshDue();setDone(true);
  }catch{setError('Could not create that task. Try again.');setBusy(false);}
 }

 const where=note.lead_id?`/zarn/clients/${note.lead_id}`:projectId?`/zarn/projects/${projectId}`:'/zarn/todos';
 const statusLabel=taskStatuses.find(s=>s.key===status)?.label??'To-do';
 if(done)return <Modal title="Task created" onClose={onClose}><div className="zn-modal-body">
  <p className="zn-task-done"><CheckCircle2 size={18}/>“{name.trim()}” is in {statusLabel}.</p>
  <div className="zn-modal-foot"><Link href={where} className="zn-btn" onClick={onClose}>Open tasks</Link><button type="button" className="zn-btn is-primary" onClick={onClose}>Done</button></div>
 </div></Modal>;

 return <Modal title="Make a task from this note" onClose={onClose} wide><form className="zn-modal-body" onSubmit={save}>
  <label className="zn-label">Task name<input className="zn-input" autoFocus maxLength={200} value={name} onChange={e=>setName(e.target.value)} placeholder="What needs doing?"/></label>
  <label className="zn-label">Details<textarea className="zn-input" rows={4} maxLength={4000} value={description} onChange={e=>setDescription(e.target.value)}/></label>
  <div className="zn-label">Add to<div className="zn-status-pick" role="radiogroup" aria-label="Status">{taskStatuses.map(s=><button key={s.key} type="button" role="radio" aria-checked={status===s.key} className={status===s.key?'is-on':''} style={status===s.key?{background:s.color,borderColor:s.color}:undefined} onClick={()=>setStatus(s.key)}><i style={{background:s.color}}/>{s.label}</button>)}</div></div>
  {!note.lead_id&&<div className="zn-label">Project<Dropdown label="Project" value={projectId} onChange={setProjectId} options={[{value:'',label:'No project (personal)'},...(projects??[]).map(p=>({value:p.id,label:p.name}))]}/></div>}
  <div className="zn-form-row">
   <div className="zn-label">Priority<Dropdown label="Priority" value={priority} onChange={v=>setPriority(v as Priority)} options={priorities.map(p=>({value:p.key,label:p.label}))}/></div>
   <label className="zn-label">Due date<input type="date" className="zn-input" value={due} onChange={e=>setDue(e.target.value)}/></label>
  </div>
  <div className="zn-label">Role<RoleDropdown value={roleId} onChange={v=>{setRoleId(v);const who=v?rolePeople(v,candidates).filter(u=>candidates.includes(u)):[];if(who.length)setAssignees(who);}}/><small className="zn-sub">The people with this role are added as assignees. You can change them below.</small></div>
  <div className="zn-label">Assign to<AssigneePicker candidates={candidates} value={assignees} onToggle={u=>setAssignees(a=>a.includes(u)?a.filter(x=>x!==u):[...a,u])}/></div>
  {error&&<p className="zn-error" role="alert">{error}</p>}
  <div className="zn-modal-foot"><button type="button" className="zn-btn" onClick={onClose}>Cancel</button><button className="zn-btn is-primary" disabled={busy}>{busy?'Adding…':'Add task'}</button></div>
 </form></Modal>;
}
