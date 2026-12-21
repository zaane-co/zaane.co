import {redirect} from 'next/navigation';
import {zarnMember} from '@/lib/zarn-server';
import BizProposals from '@/components/zarn/BizProposals';
export const dynamic='force-dynamic';
export default async function Page({params}:{params:Promise<{id:string}>}){
 const me=await zarnMember();if(!me)redirect('/zarn/login');
 if(me.account_type==='guest'||!me.zarnAdmin)redirect('/zarn');
 const {id}=await params;
 return <BizProposals id={id}/>;
}
