import {sessionClient,staff} from '@/lib/supabase/server';
import {allowed} from '@/lib/cms';
import {notFound} from 'next/navigation';

export async function projectAccess(){
 const user=await staff();if(!user||!allowed('projects',user.role))notFound();
 const db=await sessionClient();
 const {data}=await db.from('project_categories').select('kind,name').order('name');
 const tax=(kind:string)=>(data||[]).filter(r=>r.kind===kind).map(r=>String(r.name));
 return {db,role:user.role as string,taxonomy:{category:tax('category'),sub_category:tax('sub_category'),work_category:tax('work_category')}};
}
