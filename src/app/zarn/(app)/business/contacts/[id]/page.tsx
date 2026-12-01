import {redirect} from 'next/navigation';
import {zarnMember} from '@/lib/zarn-server';
import BizContact from '@/components/zarn/BizContact';
export const dynamic='force-dynamic';
export default async function Page({params}:{params:Promise<{id:string}>}){
 const me=await zarnMember();if(!me)redirect('/zarn/login');
 if(me.account_type==='guest'||!me.zarnAdmin)redirect('/zarn');
 const {id}=await params;
 return <BizContact key={id} id={id}/>;
}
