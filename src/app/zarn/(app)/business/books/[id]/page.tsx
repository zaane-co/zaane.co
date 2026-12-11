import {notFound,redirect} from 'next/navigation';
import {zarnMember} from '@/lib/zarn-server';
import {BookLedger} from '@/components/zarn/FinBooks';
export const dynamic='force-dynamic';
export default async function Page({params}:{params:Promise<{id:string}>}){
 const me=await zarnMember();if(!me)redirect('/zarn/login');
 if(me.account_type==='guest'||!me.zarnAdmin)redirect('/zarn');
 const {id}=await params;if(!/^[0-9a-f-]{36}$/i.test(id))notFound();
 return <BookLedger id={id}/>;
}
