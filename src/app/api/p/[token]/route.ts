import {z} from 'zod';
import {serviceClient} from '@/lib/supabase/server';
import {pushTo} from '@/lib/zarn-push';
import {stagesOf,logStage,draftInvoice} from '@/lib/biz-crm-server';
// The client answers a proposal from its public link: accept with their typed name, or decline with a reason.
// Accepting wins the deal, makes them a customer and drafts the first invoice for the team to check and send.
export const runtime='nodejs';
const tok=/^[0-9a-f]{36}$/;
const body=z.discriminatedUnion('action',[
 z.object({action:z.literal('accept'),name:z.string().trim().min(2,'Type your full name to accept.').max(160)}),
 z.object({action:z.literal('decline'),reason:z.string().trim().max(2000).default('')}),
]);
const fail=(error:string,status=400)=>Response.json({error},{status});
export async function POST(request:Request,{params}:{params:Promise<{token:string}>}){
 if(request.headers.get('origin')!==new URL(request.url).origin)return fail('Invalid origin',403);
 const {token}=await params;if(!tok.test(token))return fail('Not found',404);
 const parsed=body.safeParse(await request.json().catch(()=>null));if(!parsed.success)return fail(parsed.error.issues[0]?.message||'Invalid request');
 const b=parsed.data,db=serviceClient(),now=new Date().toISOString();
 const {data:p}=await db.from('zarn_biz_proposals').select('*').eq('token',token).neq('status','draft').maybeSingle();
 if(!p)return fail('Not found',404);
 if(p.status==='accepted'||p.status==='declined')return fail('This proposal has already been answered.',409);
 if(p.valid_until&&p.valid_until<now.slice(0,10))return fail('This proposal has expired. Ask us for a fresh one.',410);
 const ip=(request.headers.get('x-forwarded-for')??'').split(',')[0].trim().slice(0,64);
 // Only one answer wins, even if they click twice.
 const {data:won,error}=await db.from('zarn_biz_proposals').update(b.action==='accept'?{status:'accepted',signer_name:b.name,signer_ip:ip,decided_at:now,updated_at:now}:{status:'declined',decline_reason:b.reason,decided_at:now,updated_at:now})
  .eq('id',p.id).in('status',['sent','viewed']).select('id').maybeSingle();
 if(error||!won)return fail('This proposal has already been answered.',409);
 const by=p.created_by as string|null;
 if(p.contact_id)await db.from('zarn_biz_activities').insert({contact_id:p.contact_id,deal_id:p.deal_id,kind:'proposal',body:b.action==='accept'?`Accepted the proposal “${p.title}” (signed: ${b.name})`:`Declined the proposal “${p.title}”${b.reason?`: ${b.reason}`:''}`,created_by:by}).then(()=>0,()=>0);
 if(b.action==='accept'&&p.deal_id){
  const stages=await stagesOf(db),wonStage=stages.find(s=>s.kind==='won');
  const {data:d}=await db.from('zarn_biz_deals').select('*').eq('id',p.deal_id).maybeSingle();
  if(d&&wonStage){
   const patch:Record<string,unknown>={stage:wonStage.key,stage_changed_at:now,last_activity_at:now,updated_at:now,follow_up_on:null,...(d.won_at?{}:{won_at:now}),...(d.contract_status?{}:{contract_status:'active'}),...(p.amount!=null&&d.value==null?{value:p.amount,currency:p.currency}:{}),...(d.auto_invoice&&!d.next_invoice_on?{next_invoice_on:d.start_on??now.slice(0,10)}:{})};
   await db.from('zarn_biz_deals').update(patch).eq('id',d.id);
   if(d.stage!==wonStage.key)await logStage(db,by??d.created_by,d,d.stage,wonStage.key,stages);
   const value=d.value??p.amount;
   // Recurring deals that bill themselves get their first invoice from the daily run; others get one now.
   if(d.contact_id&&value!=null&&!d.auto_invoice)await draftInvoice(db,{...d,value,currency:d.value!=null?d.currency:p.currency},now.slice(0,10)).catch(()=>null);
  }
 }
 if(b.action==='accept'&&p.contact_id)await db.from('zarn_biz_contacts').update({customer:true,customer_since:now,archived_at:null}).eq('id',p.contact_id).eq('customer',false).then(()=>0,()=>0);
 if(by)await pushTo([by],{title:b.action==='accept'?'Proposal accepted':'Proposal declined',body:`${p.title}${b.action==='accept'?` · signed by ${b.name}`:''}`,tag:`prop-${p.id}`,url:`/zarn/business/proposals/${p.id}`}).catch(()=>{});
 return Response.json({ok:true});
}
