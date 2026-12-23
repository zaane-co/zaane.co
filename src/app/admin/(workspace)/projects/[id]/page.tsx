import {notFound} from 'next/navigation';
import ProjectEditor from '@/components/admin/ProjectEditor';
import {projectAccess} from '../data';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Page({params}:{params:Promise<{id:string}>}){
 const {id}=await params;if(!uuid.test(id))notFound();
 const {db,role,taxonomy}=await projectAccess();
 const [{data:project},{data:images}]=await Promise.all([
  db.from('projects').select('*').eq('id',id).maybeSingle(),
  db.from('project_images').select('id,image_url,order').eq('project_id',id).order('order').order('created_at'),
 ]);
 if(!project)notFound();
 return <ProjectEditor key={id} role={role} taxonomy={taxonomy} project={project} gallery={images??[]}/>;
}
