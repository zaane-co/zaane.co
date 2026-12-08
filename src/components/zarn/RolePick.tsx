'use client';
import Dropdown from '@/components/ui/Dropdown';
import {useZarn,type ZRole} from './ZarnProvider';

// Roles on tasks: pick one, show it, and work out the right one from a task's type.
export const roleForType=(roles:ZRole[],type:string)=>{const t=type.trim().toLowerCase();return t?roles.find(r=>r.task_types.includes(t))??null:null;};

// The people to suggest when a role is chosen: everyone who holds it and is allowed on the task.
export function useRolePeople(){
 const {roles,roleMembers}=useZarn();
 return (roleId:string,candidates:string[]|null)=>{const held=roleMembers[roleId]??[];return candidates?held.filter(u=>candidates.includes(u)):held;};
}

export function RoleDropdown({value,onChange,label='Role'}:{value:string;onChange:(id:string)=>void;label?:string}){
 const {roles}=useZarn();
 if(!roles.length)return null;
 return <Dropdown label={label} value={value} onChange={onChange} options={[{value:'',label:'No role'},...roles.map(r=>({value:r.id,label:r.name,color:r.color}))]}/>;
}

export function RolePill({id}:{id:string|null|undefined}){
 const {roles}=useZarn();const r=id?roles.find(x=>x.id===id):null;
 return r?<span className="zp-pill zp-role" style={{background:r.color}} title={`Role: ${r.name}`}>{r.name}</span>:null;
}
