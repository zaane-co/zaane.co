import {z} from 'zod';
import {serviceClient} from '@/lib/supabase/server';
import {zarnMember} from '@/lib/zarn-server';
import {siteUrl} from '@/lib/newsletter';
import {attention,stagesOf,logStage,draftInvoice} from '@/lib/biz-crm-server';
import {money} from '@/lib/crm';
import {fmtDay} from '@/lib/zarn-care';
import {cleanDocHtml} from '@/lib/blog-html';
// The CRM around Business: pipeline stages, follow-ups, message templates and meeting links, proposals. Admin-only, like Business.
export const runtime='nodejs';
const id=z.uuid(),day=z.iso.date();
const fail=(error:string,status=400)=>Response.json({error},{status});
const stage=z.object({key:z.string().regex(/^[a-z0-9_]{1,40}$/).optional(),label:z.string().trim().min(1,'Name every stage.').max(40),color:z.string().regex(/^#[0-9a-fA-F]{6}$/),kind:z.enum(['open','won','lost']),stale_days:z.number().int().min(1).max(365).nullable()});
const proposal={deal_id:id.nullable(),contact_id:id.nullable(),title:z.string().trim().min(1,'Name the proposal.').max(200),content:z.string().max(400000),amount:z.number().min(0).max(1e12).nullable(),currency:z.string().trim().min(3).max(4),valid_until:day.nullable()};
const actions=z.discriminatedUnion('action',[
 z.object({action:z.literal('attention')}),
 z.object({action:z.literal('stages')}),
 z.object({action:z.literal('stages_save'),stages:z.array(stage).min(2).max(20)}),
 z.object({action:z.literal('templates')}),
 z.object({action:z.literal('template_save'),id:id.optional(),channel:z.enum(['whatsapp','email']),name:z.string().trim().min(1,'Name the template.').max(80),subject:z.string().trim().max(200).default(''),body:z.string().trim().min(1,'Write the message.').max(10000)}),
 z.object({action:z.literal('template_delete'),id}),
 z.object({action:z.literal('booking_link_save'),link:z.union([z.literal(''),z.url('Enter a full link, starting with https://').max(500)])}),
 z.object({action:z.literal('proposals')}),
 z.object({action:z.literal('proposal_get'),id}),
 z.object({action:z.literal('proposal_save'),id:id.optional(),...proposal}),
 z.object({action:z.literal('proposal_delete'),id}),
 z.object({action:z.literal('proposal_send'),id,email:z.boolean().default(false),message:z.string().trim().max(5000).default('')}),
 z.object({action:z.literal('deal_invoice_now'),id}),
 z.object({action:z.literal('deal_follow_up'),id,on:day.nullable()}),
]);
const esc=(s:string)=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]!));

export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return fail('Invalid origin',403);
 const me=await zarnMember();if(!me)return fail('Sign in first.',401);
 if(me.account_type==='guest'||!me.zarnAdmin)return fail('Only admins can use Business.',403);
 const parsed=actions.safeParse(await request.json().catch(()=>null));if(!parsed.success)return fail(parsed.error.issues[0]?.message||'Invalid request');
 const b=parsed.data,db=serviceClient(),now=new Date().toISOString();

 switch(b.action){
  case 'attention':{
   const {today,stages,due,stuck}=await attention(db);
   const ids=[...new Set([...due,...stuck.map(s=>s.deal)].map(d=>d.contact_id).filter(Boolean) as string[])];
   const {data:people}=ids.length?await db.from('zarn_biz_contacts').select('id,name,company,phone,whatsapp,email').in('id',ids):{data:[]};
   return Response.json({today,stages,due,stuck,contacts:people??[]});
  }
  case 'stages':return Response.json({stages:await stagesOf(db)});
  case 'stages_save':{
   const list=b.stages;
   if(list.filter(s=>s.kind==='won').length!==1||list.filter(s=>s.kind==='lost').length!==1)return fail('Keep exactly one Won stage and one Lost stage.');
   if(!list.some(s=>s.kind==='open'))return fail('Add at least one open stage.');
   const slug=(l:string)=>l.toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'').slice(0,30)||'stage';
   const used=new Set(list.map(s=>s.key).filter(Boolean));
   const rows=list.map((s,i)=>{let key=s.key;if(!key){key=slug(s.label);while(used.has(key))key=`${slug(s.label).slice(0,30)}_${Math.random().toString(36).slice(2,6)}`;used.add(key);}
    return {key,label:s.label,color:s.color,kind:s.kind,stale_days:s.kind==='open'?s.stale_days:null,position:i};});
   const keep=new Set(rows.map(r=>r.key)),{data:had}=await db.from('zarn_biz_stages').select('key,label');
   for(const gone of (had??[]).filter(h=>!keep.has(h.key))){
    const {count}=await db.from('zarn_biz_deals').select('id',{count:'exact',head:true}).eq('stage',gone.key);
    if(count)return fail(`Move the ${count} deal${count===1?'':'s'} out of ${gone.label} before removing it.`);
   }
   const {error}=await db.from('zarn_biz_stages').upsert(rows,{onConflict:'key'});
   if(error)return fail('Could not save the stages. The database update may still need to be applied.');
   const drop=(had??[]).filter(h=>!keep.has(h.key)).map(h=>h.key);
   if(drop.length)await db.from('zarn_biz_stages').delete().in('key',drop);
   return Response.json({stages:await stagesOf(db)});
  }
  case 'templates':{
   const [{data,error},{data:m}]=await Promise.all([db.from('zarn_biz_templates').select('id,channel,name,subject,body').order('name'),db.from('zarn_members').select('booking_link,display_name').eq('user_id',me.user_id).maybeSingle()]);
   if(error)return fail('Templates aren’t set up yet. The database update still needs to be applied.',503);
   return Response.json({templates:data??[],booking_link:(m as {booking_link?:string}|null)?.booking_link??'',my_name:m?.display_name??''});
  }
  case 'template_save':{
   const {id:rowId,action:_a,...v}=b;void _a;
   const {error}=rowId?await db.from('zarn_biz_templates').update(v).eq('id',rowId):await db.from('zarn_biz_templates').insert({...v,created_by:me.user_id});
   return error?fail('Could not save the template.'):Response.json({ok:true});
  }
  case 'template_delete':{await db.from('zarn_biz_templates').delete().eq('id',b.id);return Response.json({ok:true});}
  case 'booking_link_save':{
   const {error}=await db.from('zarn_members').update({booking_link:b.link}).eq('user_id',me.user_id);
   return error?fail('Could not save your link.'):Response.json({ok:true});
  }
  case 'proposals':{
   const [{data,error},{data:contacts},{data:deals}]=await Promise.all([
    db.from('zarn_biz_proposals').select('id,deal_id,contact_id,title,amount,currency,valid_until,status,token,sent_at,first_viewed_at,last_viewed_at,views,decided_at,signer_name,decline_reason,created_at,updated_at').order('updated_at',{ascending:false}).limit(1000),
    db.from('zarn_biz_contacts').select('id,name,company,email').order('name'),
    db.from('zarn_biz_deals').select('id,title,contact_id,value,currency,stage').order('updated_at',{ascending:false}).limit(2000),
   ]);
   if(error)return fail('Proposals aren’t set up yet. The database update still needs to be applied.',503);
   return Response.json({proposals:data??[],contacts:contacts??[],deals:deals??[]});
  }
  case 'proposal_get':{
   const {data}=await db.from('zarn_biz_proposals').select('*').eq('id',b.id).maybeSingle();
   return data?Response.json({proposal:data}):fail('Proposal not found.',404);
  }
  case 'proposal_save':{
   const {id:rowId,action:_a,...v}=b;void _a;
   let contact=v.contact_id;
   if(v.deal_id&&!contact)contact=((await db.from('zarn_biz_deals').select('contact_id').eq('id',v.deal_id).maybeSingle()).data?.contact_id as string|null)??null;
   const row={...v,contact_id:contact,content:cleanDocHtml(v.content),updated_at:now};
   if(rowId){
    const {data:cur}=await db.from('zarn_biz_proposals').select('status').eq('id',rowId).maybeSingle();
    if(!cur)return fail('Proposal not found.',404);
    if(cur.status==='accepted')return fail('This proposal was accepted, so it can’t be changed. Duplicate it to make a new version.');
    const {error}=await db.from('zarn_biz_proposals').update(row).eq('id',rowId);
    return error?fail('Could not save the proposal.'):Response.json({ok:true,id:rowId});
   }
   const {data,error}=await db.from('zarn_biz_proposals').insert({...row,created_by:me.user_id}).select('id').single();
   return error?fail('Could not save the proposal.'):Response.json({ok:true,id:data.id});
  }
  case 'proposal_delete':{await db.from('zarn_biz_proposals').delete().eq('id',b.id);return Response.json({ok:true});}
  case 'proposal_send':{
   const {data:p}=await db.from('zarn_biz_proposals').select('*').eq('id',b.id).maybeSingle();if(!p)return fail('Proposal not found.',404);
   if(p.status==='accepted'||p.status==='declined')return fail('This proposal has already been answered.');
   const link=`${siteUrl()}/p/${p.token}`;
   const {data:c}=p.contact_id?await db.from('zarn_biz_contacts').select('name,email').eq('id',p.contact_id).maybeSingle():{data:null};
   if(b.email){
    const key=process.env.RESEND_API_KEY,from=process.env.RESEND_FROM;
    if(!key||!from)return fail('Email isn’t set up (RESEND_API_KEY and RESEND_FROM).',503);
    if(!c?.email)return fail('This contact has no email address. Copy the link and send it another way.');
    const {data:m}=await db.from('zarn_members').select('display_name,email,work_email').eq('user_id',me.user_id).maybeSingle();
    const first=(c.name??'').trim().split(/\s+/)[0]||'there',msg=b.message||`Please find our proposal for ${p.title} below.`;
    const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({from,to:[c.email],reply_to:m?.work_email||m?.email||undefined,subject:`Proposal: ${p.title}`,
     text:`Hi ${first},\n\n${msg}\n\nView the proposal: ${link}\n\n${m?.display_name??''}`,
     html:`<div style="font-family:system-ui,sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#111"><p style="font-size:16px">Hi ${esc(first)},</p><p style="font-size:15px;line-height:1.6;white-space:pre-wrap">${esc(msg)}</p>${p.amount!=null?`<p style="font-size:15px"><b>${esc(money(Number(p.amount),p.currency))}</b>${p.valid_until?` · valid until ${esc(fmtDay(p.valid_until))}`:''}</p>`:''}<p style="margin:28px 0"><a href="${link}" style="background:#111;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">View the proposal</a></p><p style="font-size:14px;color:#555">${esc(m?.display_name??'')}</p></div>`})});
    if(!r.ok)return fail('The email could not be sent. Try again, or copy the link.',502);
   }
   await db.from('zarn_biz_proposals').update({status:p.status==='draft'?'sent':p.status,sent_at:p.sent_at??now,updated_at:now}).eq('id',p.id);
   if(p.contact_id)await db.from('zarn_biz_activities').insert({contact_id:p.contact_id,deal_id:p.deal_id,kind:'proposal',body:`Proposal ${b.email?'emailed':'shared'}: ${p.title}`,created_by:me.user_id}).then(()=>0,()=>0);
   // A sent proposal moves its deal to the Proposal stage, if that stage exists and the deal is still earlier in the pipeline.
   if(p.deal_id){const stages=await stagesOf(db),ps=stages.find(s=>s.key==='proposal');
    const {data:d}=await db.from('zarn_biz_deals').select('id,stage,title,contact_id').eq('id',p.deal_id).maybeSingle();
    const cur=stages.find(s=>s.key===d?.stage);
    if(d&&ps&&cur&&cur.kind==='open'&&cur.position<ps.position){await db.from('zarn_biz_deals').update({stage:'proposal',stage_changed_at:now,last_activity_at:now}).eq('id',d.id);await logStage(db,me.user_id,d,d.stage,'proposal',stages);}
    else if(d)await db.from('zarn_biz_deals').update({last_activity_at:now}).eq('id',d.id);}
   return Response.json({ok:true,link});
  }
  case 'deal_follow_up':{
   const {error}=await db.from('zarn_biz_deals').update({follow_up_on:b.on,follow_up_alerted_on:null}).eq('id',b.id);
   return error?fail('Could not change the follow-up.'):Response.json({ok:true});
  }
  case 'deal_invoice_now':{
   const {data:d}=await db.from('zarn_biz_deals').select('*').eq('id',b.id).maybeSingle();if(!d)return fail('Deal not found.',404);
   if(!d.contact_id||d.value==null)return fail('The deal needs a contact and an amount first.');
   const inv=await draftInvoice(db,{...d,created_by:me.user_id},new Date().toISOString().slice(0,10));
   return inv?Response.json({ok:true,id:inv}):fail('Could not make the invoice.');
  }
 }
}
