import {z} from 'zod';
import {serviceClient} from '@/lib/supabase/server';
import {zarnMember} from '@/lib/zarn-server';
// Operational roles (Developer, HR, Operations Manager, CEO ...). Only ZARN admins add, change, delete or hand them out;
// everyone on the team can read them (the app reads the tables directly).
const color=z.string().regex(/^#[0-9a-fA-F]{6}$/);
const name=z.string().trim().min(1).max(40);
const types=z.array(z.string().trim().min(1).max(40)).max(12);
const actions=z.discriminatedUnion('action',[
 z.object({action:z.literal('add'),name,color,task_types:types,oversight:z.boolean()}),
 z.object({action:z.literal('update'),id:z.string().uuid(),name,color,task_types:types,oversight:z.boolean()}),
 z.object({action:z.literal('delete'),id:z.string().uuid()}),
 z.object({action:z.literal('set_members'),id:z.string().uuid(),user_ids:z.array(z.string().uuid()).max(500)}),
]);
const fail=(error:string,status=400)=>Response.json({error},{status});
const clean=(t:string[])=>[...new Set(t.map(x=>x.trim().toLowerCase()).filter(Boolean))];
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return fail('Invalid origin',403);
 const me=await zarnMember();if(!me)return fail('Sign in first.',401);
 if(!me.zarnAdmin)return fail('Only a ZARN admin can manage roles.',403);
 const parsed=actions.safeParse(await request.json().catch(()=>null));if(!parsed.success)return fail('Invalid request');
 const b=parsed.data,db=serviceClient();
 const taken=async(n:string,except?:string)=>{const {data}=await db.from('zarn_roles').select('id').ilike('name',n.replace(/[%_]/g,m=>`\${m}`));return (data??[]).some(r=>r.id!==except);};
 if(b.action==='add'){
  const {data:all}=await db.from('zarn_roles').select('position');
  if((all?.length??0)>=40)return fail('You can have up to 40 roles.');
  if(await taken(b.name))return fail('A role with that name already exists.');
  const position=Math.max(-1,...(all??[]).map(r=>r.position))+1;
  const {data,error}=await db.from('zarn_roles').insert({name:b.name,color:b.color,task_types:clean(b.task_types),oversight:b.oversight,position,created_by:me.user_id}).select('id').single();
  return error||!data?fail('Could not add the role.'):Response.json({ok:true,id:data.id});
 }
 if(b.action==='update'){
  if(await taken(b.name,b.id))return fail('A role with that name already exists.');
  const {error}=await db.from('zarn_roles').update({name:b.name,color:b.color,task_types:clean(b.task_types),oversight:b.oversight}).eq('id',b.id);
  return error?fail('Could not save the role.'):Response.json({ok:true});
 }
 if(b.action==='delete'){
  // Tasks keep working: their role simply clears (the column is set null on delete).
  const {error}=await db.from('zarn_roles').delete().eq('id',b.id);
  return error?fail('Could not delete the role.'):Response.json({ok:true});
 }
 // set_members: make exactly these people hold the role.
 const {data:ok}=await db.from('zarn_members').select('user_id').in('user_id',b.user_ids.length?b.user_ids:['00000000-0000-0000-0000-000000000000']);
 const ids=(ok??[]).map(m=>m.user_id);
 const {data:cur}=await db.from('zarn_member_roles').select('user_id').eq('role_id',b.id);
 const have=new Set((cur??[]).map(r=>r.user_id)),want=new Set(ids);
 const drop=[...have].filter(u=>!want.has(u)),add=ids.filter(u=>!have.has(u));
 if(drop.length){const {error}=await db.from('zarn_member_roles').delete().eq('role_id',b.id).in('user_id',drop);if(error)return fail('Could not update the people.');}
 if(add.length){const {error}=await db.from('zarn_member_roles').insert(add.map(u=>({user_id:u,role_id:b.id})));if(error)return fail('Could not update the people.');}
 return Response.json({ok:true});
}
