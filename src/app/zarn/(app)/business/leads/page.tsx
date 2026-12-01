import {Suspense} from 'react';
import {redirect} from 'next/navigation';
import {zarnMember} from '@/lib/zarn-server';
import {BizContacts} from '@/components/zarn/BizCrm';
export const dynamic='force-dynamic';
// Leads: contacts who haven't bought yet. Old lead links (?c=) open that person's page.
export default async function Page({searchParams}:{searchParams:Promise<{c?:string}>}){
 const {c}=await searchParams;if(c)redirect(`/zarn/business/contacts/${encodeURIComponent(c)}`);
 const me=await zarnMember();if(!me)redirect('/zarn/login');
 if(me.account_type==='guest'||!me.zarnAdmin)redirect('/zarn');
 return <Suspense><BizContacts only="leads"/></Suspense>;
}
