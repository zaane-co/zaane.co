import {notFound} from 'next/navigation';
import type {Metadata} from 'next';
import {serviceClient} from '@/lib/supabase/server';
import {zarnMember} from '@/lib/zarn-server';
import {pushTo} from '@/lib/zarn-push';
import {cleanDocHtml} from '@/lib/blog-html';
import {money} from '@/lib/crm';
import {fmtDay,lagosToday} from '@/lib/zarn-care';
import ProposalAnswer from './ProposalAnswer';
import './proposal.css';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Proposal | Zaane',robots:{index:false,follow:false}};
const tok=/^[0-9a-f]{36}$/;
// The client's view of a proposal. The unguessable token is the only key. Drafts are only shown to admins previewing.
export default async function Page({params,searchParams}:{params:Promise<{token:string}>;searchParams:Promise<{preview?:string}>}){
 const [{token},{preview}]=await Promise.all([params,searchParams]);if(!tok.test(token))notFound();
 const db=serviceClient(),me=await zarnMember().catch(()=>null),team=!!me&&me.account_type!=='guest';
 const {data:p}=await db.from('zarn_biz_proposals').select('*').eq('token',token).maybeSingle();
 if(!p||(p.status==='draft'&&!(preview&&team&&me?.zarnAdmin)))notFound();
 const {data:c}=p.contact_id?await db.from('zarn_biz_contacts').select('name,company').eq('id',p.contact_id).maybeSingle():{data:null};
 // Count a view only when it is the client looking, not someone on the team.
 if(!team&&p.status!=='draft'){const now=new Date().toISOString();
  await db.from('zarn_biz_proposals').update({views:(p.views??0)+1,last_viewed_at:now,...(p.first_viewed_at?{}:{first_viewed_at:now}),...(p.status==='sent'?{status:'viewed'}:{})}).eq('id',p.id);
  if(!p.first_viewed_at&&p.created_by){
   await pushTo([p.created_by],{title:'Proposal opened',body:`${c?.name??'They'} opened ${p.title}`,tag:`prop-${p.id}`,url:`/zarn/business/proposals/${p.id}`}).catch(()=>{});
   if(p.contact_id)await db.from('zarn_biz_activities').insert({contact_id:p.contact_id,deal_id:p.deal_id,kind:'proposal',body:`Opened the proposal “${p.title}”`,created_by:p.created_by}).then(()=>0,()=>0);
  }}
 const expired=!!p.valid_until&&p.valid_until<lagosToday();
 return <main className="zpp">
  {p.status==='draft'&&<p className="zpp-banner">Preview. The client can’t see this until you send it.</p>}
  <article className="zpp-doc">
   <header className="zpp-head"><span className="zpp-brand">Zaane</span><span className="zpp-for">{c?<>Prepared for <b>{c.company||c.name}</b></>:'Proposal'}</span></header>
   <div className="zpp-body" dangerouslySetInnerHTML={{__html:cleanDocHtml(p.content)}}/>
   {(p.amount!=null||p.valid_until)&&<dl className="zpp-terms">{p.amount!=null&&<div><dt>Investment</dt><dd>{money(Number(p.amount),p.currency)}</dd></div>}{p.valid_until&&<div><dt>Valid until</dt><dd>{fmtDay(p.valid_until)}</dd></div>}</dl>}
   <ProposalAnswer token={token} status={p.status} signer={p.signer_name} decidedAt={p.decided_at} expired={expired} preview={p.status==='draft'||team}/>
  </article>
 </main>;
}
