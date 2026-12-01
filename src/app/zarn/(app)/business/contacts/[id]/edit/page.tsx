import {redirect} from 'next/navigation';
import {zarnMember} from '@/lib/zarn-server';
import BizContactForm from '@/components/zarn/BizContactForm';
export const dynamic='force-dynamic';
export default async function Page({params}:{params:Promise<{id:string}>}){
 const me=await zarnMember();if(!me)redirect('/zarn/login');
 if(me.account_type==='guest'||!me.zarnAdmin)redirect('/zarn');
 const {id}=await params;
 return <BizContactForm key={id} id={id}/>;
}
