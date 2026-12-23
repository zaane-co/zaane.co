import ProjectEditor from '@/components/admin/ProjectEditor';
import {projectAccess} from '../data';

export default async function Page(){
 const {role,taxonomy}=await projectAccess();
 return <ProjectEditor role={role} taxonomy={taxonomy}/>;
}
