import ZarnRoles,{type RoleRow} from '@/components/admin/zarn/ZarnRoles';
import {zarnAdmin} from '../data';
export default async function Page(){
 const {db}=await zarnAdmin();
 const [{data:roles},{data:links},{data:members}]=await Promise.all([
  db.from('zarn_roles').select('id,name,color,task_types,position,oversight').order('position'),
  db.from('zarn_member_roles').select('user_id,role_id'),
  db.from('zarn_members').select('user_id,display_name,email').is('deactivated_at',null).order('display_name'),
 ]);
 const rows:RoleRow[]=(roles??[]).map(r=>({id:r.id,name:r.name,color:r.color,task_types:r.task_types??[],oversight:!!r.oversight,member_ids:(links??[]).filter(l=>l.role_id===r.id).map(l=>l.user_id)}));
 return <ZarnRoles rows={rows} members={(members??[]) as {user_id:string;display_name:string;email:string}[]}/>;
}
