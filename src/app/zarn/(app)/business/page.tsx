import {redirect} from 'next/navigation';
import {zarnMember} from '@/lib/zarn-server';
import FinOverview from '@/components/zarn/FinOverview';
export const dynamic='force-dynamic';
// Finance home, laid out like Manaa's dashboard.
export default async function Page(){
 const me=await zarnMember();if(!me)redirect('/zarn/login');
 if(me.account_type==='guest'||!me.zarnAdmin)redirect('/zarn');
 return <FinOverview/>;
}
