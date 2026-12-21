import {z} from 'zod';
import {serviceClient} from '@/lib/supabase/server';
import {zarnMember} from '@/lib/zarn-server';
import {deleteFile} from '@/lib/r2';
import {emailBase} from '@/lib/site';
import {settings} from '@/lib/content';
import {billRepeats,contactSources,stageOf} from '@/lib/biz';
import {stagesOf,logStage} from '@/lib/biz-crm-server';
import {currencies,paymentMethods,invoiceTotals,money,fmtDate} from '@/lib/crm';
import {bankColumns,pickAccount,type BankAccount} from '@/lib/bank';
import {bookFor,loadBooks} from '@/lib/fin-server';
// ZARN Business: its own contacts, invoices, money book and bills, separate from Clients. Admin-only.
// Files (receipts) are added through /api/zarn/biz/file.
const id=z.uuid(),day=z.iso.date(),cur=z.string().trim().min(3).max(4);
const str=(n:number)=>z.string().trim().max(n).default('');
const contact={name:z.string().trim().min(1,'Enter a name.').max(160),email:z.union([z.literal(''),z.email('Enter a valid email.').max(254)]).default(''),phone:str(40),company:str(200),job_title:str(120),website:str(300),social:str(300),address:str(500),city:str(120),country:str(120),tags:z.array(z.string().trim().min(1).max(40)).max(20).default([]),source:z.enum(contactSources).default('manual'),note:str(5000),
 whatsapp:str(40),preferred_channel:z.enum(['','email','phone','whatsapp','in_person']).default(''),birthday:day.nullable().optional(),decision_role:z.enum(['','decision_maker','influencer','user','gatekeeper']).default(''),
 linkedin:str(300),instagram:str(300),x_handle:str(300),state:str(120),timezone:str(60),interests:z.array(z.string().trim().min(1).max(80)).max(30).default([]),budget:str(60),
 priority:z.enum(['','low','medium','high']).default(''),owner_id:id.nullable().optional(),referred_by:str(160)};
const contactExtra={company_industry:str(120),company_size:str(40),follow_up_on:day.nullable().optional()};
const company={name:z.string().trim().min(1,'Enter the company name.').max(200),website:str(300),industry:str(120),email:z.union([z.literal(''),z.email('Enter a valid email.').max(254)]).default(''),phone:str(40),address:str(500),note:str(5000)};
const stageKey=z.string().regex(/^[a-z0-9_]{1,40}$/,'Pick a stage.');
const deal={title:z.string().trim().min(1,'Name the deal.').max(200),contact_id:id.nullable(),stage:stageKey,value:z.number().min(0).max(1e12).nullable(),currency:cur,close_on:day.nullable(),note:str(5000),
 services:z.array(z.string().trim().min(1).max(80)).max(30).default([]),scope:str(5000),contract_type:z.enum(['','retainer','project','consulting','licence','other']).default(''),
 billing:z.enum(['one_time','weekly','monthly','quarterly','yearly']).default('one_time'),start_on:day.nullable().default(null),end_on:day.nullable().default(null),ongoing:z.boolean().default(false),
 renew_on:day.nullable().default(null),contract_status:z.enum(['','active','paused','ended']).default(''),
 owner_id:id.nullable().optional(),follow_up_on:day.nullable().optional(),auto_invoice:z.boolean().optional(),next_invoice_on:day.nullable().optional()};
const item=z.object({description:z.string().trim().min(1,'Every line needs a description.').max(500),qty:z.number().positive('Quantities must be above zero.').max(1e6),unit_price:z.number().min(0).max(1e12)});
const invoice={contact_id:id,currency:z.enum(currencies),issue_date:day,due_date:day,items:z.array(item).max(100),tax_rate:z.number().min(0).max(100),discount:z.number().min(0).max(1e12),notes:z.string().trim().max(5000),bank_account_id:id.nullable()};
const bill={title:z.string().trim().min(1,'Name the bill.').max(160),vendor:z.string().trim().max(160).default(''),amount:z.number().positive('Enter the amount.').max(1e12),currency:cur,category:z.string().trim().max(60).default(''),due_on:day.nullable(),repeat:z.enum(billRepeats),note:z.string().trim().max(2000).default('')};
const actions=z.discriminatedUnion('action',[
 z.object({action:z.literal('contacts')}),
 z.object({action:z.literal('contact_save'),id:id.optional(),...contact,...contactExtra}),
 z.object({action:z.literal('contact_import'),rows:z.array(z.object(contact).partial().extend({name:contact.name})).min(1).max(2000),skip_dupes:z.boolean().default(true)}),
 z.object({action:z.literal('contact_archive'),id,archived:z.boolean()}),
 z.object({action:z.literal('contact_customer'),id,customer:z.boolean()}),
 z.object({action:z.literal('contact_delete'),id}),
 z.object({action:z.literal('company_save'),id:id.optional(),...company}),
 z.object({action:z.literal('company_delete'),id}),
 z.object({action:z.literal('deals')}),
 z.object({action:z.literal('deal_save'),id:id.optional(),...deal}).refine(d=>!d.start_on||!d.end_on||d.ongoing||d.start_on<=d.end_on,'The end date is before the start date.'),
 z.object({action:z.literal('services')}),
 z.object({action:z.literal('service_save'),name:z.string().trim().min(1,'Name the service.').max(80)}),
 z.object({action:z.literal('service_delete'),id}),
 z.object({action:z.literal('contact_detail'),id}),
 z.object({action:z.literal('contacts_bulk'),ids:z.array(id).min(1).max(1000),owner_id:id.nullable().optional(),priority:z.enum(['','low','medium','high']).optional(),add_tag:z.string().trim().min(1).max(40).optional(),customer:z.boolean().optional(),remove:z.boolean().optional()}),
 z.object({action:z.literal('activity_add'),contact_id:id,deal_id:id.nullable().default(null),for_user:id.optional(),kind:z.enum(['note','call','meeting','email','whatsapp','text']),body:z.string().trim().min(1,'Write something.').max(10000),happened_at:z.iso.datetime({offset:true}).optional(),follow_up_on:day.nullable().default(null)}),
 z.object({action:z.literal('activity_delete'),id}),
 z.object({action:z.literal('deal_move'),id,stage:stageKey,position:z.number()}),
 z.object({action:z.literal('deal_delete'),id}),
 z.object({action:z.literal('invoice_save'),id:id.optional(),...invoice}),
 z.object({action:z.literal('invoice_status'),id,to:z.enum(['sent','void','reopen'])}),
 z.object({action:z.literal('invoice_send'),id,message:z.string().trim().max(5000).optional()}),
 z.object({action:z.literal('invoice_duplicate'),id}),
 z.object({action:z.literal('invoice_delete'),id}),
 z.object({action:z.literal('payment_add'),invoice_id:id,amount:z.number().positive('Enter an amount.').max(1e12),paid_on:day,method:z.enum(paymentMethods),note:z.string().trim().max(500).optional(),book_id:id.nullable().optional(),wht_amount:z.number().min(0).max(1e12).default(0)}),
 z.object({action:z.literal('payment_delete'),id}),
 z.object({action:z.literal('money'),from:day}),
 z.object({action:z.literal('entry_update'),id,title:z.string().trim().min(1).max(160),amount:z.number().positive().max(1e12),currency:cur,paid_on:day,category:z.string().trim().max(60),vendor:z.string().trim().max(160),note:z.string().trim().max(2000),book_id:id.nullable().optional(),tax_amount:z.number().min(0).max(1e12).optional()}),
 z.object({action:z.literal('entry_delete'),id}),
 z.object({action:z.literal('bills')}),
 z.object({action:z.literal('bill_detail'),id}),
 z.object({action:z.literal('bill_save'),id:id.optional(),...bill}),
 z.object({action:z.literal('bill_delete'),id}),
]);
const fail=(error:string,status=400)=>Response.json({error},{status});
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const ENTRY='id,direction,title,amount,currency,paid_on,category,vendor,note,contact_id,bill_id,file_name,file_size,file_type,created_at';
// Book, tax and transfer columns arrive with the Finance database update; until then the older columns are read.
const ENTRY_FIN=ENTRY+',book_id,tax_amount,transfer_id,import_ref';
type Db=ReturnType<typeof serviceClient>;
// Finds a company by name (ignoring case and spacing) or makes it, so typing a company on a contact files it under Companies.
async function companyFor(db:Db,name:string,by:string){
 const n=name.trim().replace(/\s+/g,' ');if(!n)return null;
 const like=n.replace(/[%_\\]/g,m=>`\\${m}`);
 const {data:all}=await db.from('zarn_biz_companies').select('id,name').ilike('name',like);
 const hit=(all??[]).find(c=>c.name.trim().toLowerCase()===n.toLowerCase());if(hit)return {id:hit.id,name:hit.name};
 const {data,error}=await db.from('zarn_biz_companies').insert({name:n,created_by:by}).select('id,name').single();
 if(error){const {data:again}=await db.from('zarn_biz_companies').select('id,name').ilike('name',like).limit(1).maybeSingle();return again;}
 return data;
}
// A won deal makes its contact a customer.
async function markCustomer(db:Db,contact:string|null){if(contact)await db.from('zarn_biz_contacts').update({customer:true,customer_since:new Date().toISOString(),archived_at:null}).eq('id',contact).eq('customer',false);}
// Paid amount and status always come from the payments, never from the editor.
async function settle(db:Db,inv:string){
 const [{data:i},{data:p}]=await Promise.all([db.from('zarn_biz_invoices').select('status,total,paid_at').eq('id',inv).single(),db.from('zarn_biz_payments').select('amount,wht_amount').eq('invoice_id',inv).then(async r=>r.error?.code==='42703'?await db.from('zarn_biz_payments').select('amount').eq('invoice_id',inv):r)]);
 // Withholding tax the client kept counts towards the invoice, as if it had been paid.
 if(!i)return;const paid=(p??[]).reduce((t,x)=>t+Number(x.amount)+Number((x as {wht_amount?:number}).wht_amount??0),0),full=paid>=Number(i.total)&&Number(i.total)>0;
 await db.from('zarn_biz_invoices').update({amount_paid:paid,status:i.status==='void'?'void':full?'paid':i.status==='paid'?'sent':i.status,paid_at:full?i.paid_at??new Date().toISOString():null,updated_at:new Date().toISOString()}).eq('id',inv);
}
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return fail('Invalid origin',403);
 const me=await zarnMember();if(!me)return fail('Sign in first.',401);
 if(me.account_type==='guest'||!me.zarnAdmin)return fail('Only admins can use Business.',403);
 const parsed=actions.safeParse(await request.json().catch(()=>null));if(!parsed.success)return fail(parsed.error.issues[0]?.message||'Invalid request');
 const b=parsed.data,db=serviceClient(),now=new Date().toISOString();
 const loadInv=async(i:string)=>(await db.from('zarn_biz_invoices').select('*').eq('id',i).maybeSingle()).data;
 switch(b.action){
  case 'contacts':{
   const [{data,error},{data:companies},{data:deals},{data:acts}]=await Promise.all([db.from('zarn_biz_contacts').select('*').order('created_at',{ascending:false}).limit(5000),db.from('zarn_biz_companies').select('*').order('name'),db.from('zarn_biz_deals').select('id,title,contact_id,company_id,stage,value,currency,billing,services,contract_status,start_on,end_on,ongoing,renew_on'),
    db.from('zarn_biz_activities').select('contact_id,happened_at,follow_up_on,todo:zarn_todos(done_at)').order('happened_at',{ascending:false}).limit(20000)]);
   if(error)return fail('Business isn’t set up yet. The database update still needs to be applied.',503);
   // Last time anything happened with each person, and their next open follow-up.
   const last:Record<string,string>={},next:Record<string,string>={};
   for(const a of (acts??[]) as unknown as {contact_id:string;happened_at:string;follow_up_on:string|null;todo:{done_at:string|null}|null}[]){
    if(!last[a.contact_id])last[a.contact_id]=a.happened_at;
    if(a.follow_up_on&&!a.todo?.done_at&&(!next[a.contact_id]||a.follow_up_on<next[a.contact_id]))next[a.contact_id]=a.follow_up_on;
   }
   return Response.json({contacts:(data??[]).map(c=>({...c,last_activity_at:last[c.id]??null,next_follow_up:next[c.id]??null})),companies:companies??[],deals:deals??[]});
  }
  case 'contact_save':{
   const {id:rowId,company_industry,company_size,follow_up_on,...v}=b;const co=await companyFor(db,v.company,me.user_id);
   const row={...v,email:v.email.toLowerCase(),birthday:v.birthday||null,owner_id:v.owner_id||null,company:co?.name??'',company_id:co?.id??null};
   const res=rowId?await db.from('zarn_biz_contacts').update({...row,updated_at:now}).eq('id',rowId).select('id').single():await db.from('zarn_biz_contacts').insert({...row,created_by:me.user_id}).select('id').single();
   if(res.error)return fail('Could not save the contact.');
   // Company details typed on the contact go on the company.
   if(co&&(company_industry||company_size))await db.from('zarn_biz_companies').update({...(company_industry?{industry:company_industry}:{}),...(company_size?{size:company_size}:{})}).eq('id',co.id);
   // A first follow-up date goes on their timeline and in To-dos.
   if(follow_up_on&&!rowId){const {data:t}=await db.from('zarn_todos').insert({user_id:v.owner_id||me.user_id,body:`Follow up with ${v.name}`.slice(0,500),due_at:follow_up_on}).select('id').single();
    await db.from('zarn_biz_activities').insert({contact_id:res.data.id,kind:'note',body:'Added. First follow-up planned.',follow_up_on,todo_id:t?.id??null,created_by:me.user_id});}
   return Response.json({ok:true,id:res.data.id});
  }
  case 'contact_import':{
   // A sheet of contacts: companies are made once each, and (by default) emails we already have are skipped.
   const {data:have}=await db.from('zarn_biz_contacts').select('email').neq('email','');
   const seen=new Set((have??[]).map(h=>h.email.toLowerCase()));
   const rows=[];let skipped=0;
   const cos=new Map<string,{id:string;name:string}|null>();
   for(const r of b.rows){
    const email=(r.email??'').toLowerCase();
    if(email&&b.skip_dupes&&seen.has(email)){skipped++;continue;}
    if(email)seen.add(email);
    const key=(r.company??'').trim().toLowerCase();
    if(key&&!cos.has(key))cos.set(key,await companyFor(db,r.company!,me.user_id));
    const co=key?cos.get(key):null;
    rows.push({...r,email,company:co?.name??'',company_id:co?.id??null,source:r.source??'import',created_by:me.user_id});
   }
   for(let i=0;i<rows.length;i+=500){const {error}=await db.from('zarn_biz_contacts').insert(rows.slice(i,i+500));if(error)return fail(`Imported ${i} before an error. Check the sheet and try the rest.`);}
   return Response.json({ok:true,added:rows.length,skipped,companies:[...cos.values()].filter(Boolean).length});
  }
  case 'contact_archive':{
   await db.from('zarn_biz_contacts').update({archived_at:b.archived?now:null,updated_at:now}).eq('id',b.id);
   return Response.json({ok:true});
  }
  case 'contact_customer':{
   await db.from('zarn_biz_contacts').update({customer:b.customer,customer_since:b.customer?now:null,archived_at:null,updated_at:now}).eq('id',b.id);
   return Response.json({ok:true});
  }
  case 'company_save':{
   const {id:rowId,action:_action,...v}=b;void _action;const row={...v,name:v.name.replace(/\s+/g,' ')};
   const res=rowId?await db.from('zarn_biz_companies').update(row).eq('id',rowId).select('id').single():await db.from('zarn_biz_companies').insert({...row,created_by:me.user_id}).select('id').single();
   if(res.error)return fail(res.error.code==='23505'?'A company with that name already exists.':'Could not save the company.');
   if(rowId)await db.from('zarn_biz_contacts').update({company:row.name}).eq('company_id',rowId);
   return Response.json({ok:true,id:res.data.id});
  }
  case 'company_delete':{
   await db.from('zarn_biz_contacts').update({company:''}).eq('company_id',b.id);
   await db.from('zarn_biz_companies').delete().eq('id',b.id);
   return Response.json({ok:true});
  }
  case 'deals':{
   const [stages,{data:team},{data,error},{data:contacts},{data:companies},{data:services}]=await Promise.all([stagesOf(db),db.from('zarn_members').select('user_id,display_name').eq('account_type','member').is('deactivated_at',null).order('display_name'),db.from('zarn_biz_deals').select('*').order('position'),db.from('zarn_biz_contacts').select('id,name,company,company_id,email,phone,whatsapp').order('name'),db.from('zarn_biz_companies').select('id,name').order('name'),db.from('zarn_biz_services').select('id,name').order('name')]);
   if(error)return fail('Deals aren’t set up yet. The database update still needs to be applied.',503);
   return Response.json({deals:data,stages,team:team??[],contacts:contacts??[],companies:companies??[],services:services??[]});
  }
  case 'deal_save':{
   const {id:rowId,action:_action,...v}=b;void _action;
   const {data:c}=v.contact_id?await db.from('zarn_biz_contacts').select('company_id').eq('id',v.contact_id).maybeSingle():{data:null};
   // Winning a deal starts its contract; an ongoing contract has no end date.
   const stages=await stagesOf(db),won=stageOf(v.stage,stages).kind==='won';
   const prev=rowId?(await db.from('zarn_biz_deals').select('stage,won_at').eq('id',rowId).maybeSingle()).data:null;
   const moved=!prev||prev.stage!==v.stage;
   const row={...v,end_on:v.ongoing?null:v.end_on,contract_status:won&&!v.contract_status?'active':v.contract_status,company_id:c?.company_id??null,updated_at:now,
    ...(won&&!prev?.won_at?{won_at:now}:{}),...(moved?{stage_changed_at:now}:{}),...(v.follow_up_on!==undefined?{follow_up_alerted_on:null}:{}),
    ...(v.owner_id===undefined&&!rowId?{owner_id:me.user_id}:{})};
   // Services typed on a deal join the services list.
   if(v.services.length){const {data:have}=await db.from('zarn_biz_services').select('name');const known=new Set((have??[]).map(x=>x.name.trim().toLowerCase()));
    const add=[...new Set(v.services.filter(n=>!known.has(n.toLowerCase())))];if(add.length)await db.from('zarn_biz_services').insert(add.map(n=>({name:n,created_by:me.user_id}))).then(()=>0,()=>0);}
   const res=rowId?await db.from('zarn_biz_deals').update(row).eq('id',rowId).select('id').single():await db.from('zarn_biz_deals').insert({...row,position:Date.now(),created_by:me.user_id}).select('id').single();
   if(res.error)return fail('Could not save the deal.');
   if(moved)await logStage(db,me.user_id,{id:res.data.id,contact_id:v.contact_id,title:v.title},prev?.stage??null,v.stage,stages);
   if(won)await markCustomer(db,v.contact_id);
   return Response.json({ok:true,id:res.data.id});
  }
  case 'deal_move':{
   const stages=await stagesOf(db),won=stageOf(b.stage,stages).kind==='won';
   const {data:prev}=await db.from('zarn_biz_deals').select('stage,won_at,contract_status').eq('id',b.id).maybeSingle();if(!prev)return fail('Deal not found.',404);
   const moved=prev.stage!==b.stage;
   const {data:d,error}=await db.from('zarn_biz_deals').update({stage:b.stage,position:b.position,updated_at:now,...(moved?{stage_changed_at:now}:{}),...(won&&!prev.won_at?{won_at:now}:{}),...(won&&!prev.contract_status?{contract_status:'active'}:{})}).eq('id',b.id).select('id,contact_id,title').single();
   if(error)return fail('Could not move the deal.');
   if(moved)await logStage(db,me.user_id,d,prev.stage,b.stage,stages);
   if(won)await markCustomer(db,d.contact_id);
   return Response.json({ok:true});
  }
  case 'services':{
   const {data}=await db.from('zarn_biz_services').select('id,name').order('name');
   return Response.json({services:data??[]});
  }
  case 'service_save':{
   const {data:have}=await db.from('zarn_biz_services').select('id,name').ilike('name',b.name.replace(/[%_\\]/g,m=>`\\${m}`));
   const hit=(have??[]).find(x=>x.name.trim().toLowerCase()===b.name.toLowerCase());if(hit)return Response.json({ok:true,id:hit.id,name:hit.name});
   const {data,error}=await db.from('zarn_biz_services').insert({name:b.name,created_by:me.user_id}).select('id,name').single();
   return error?fail('Could not add the service.'):Response.json({ok:true,...data});
  }
  case 'service_delete':{
   await db.from('zarn_biz_services').delete().eq('id',b.id);
   return Response.json({ok:true});
  }
  case 'contact_detail':{
   // Everything on one person's page: details, their company, every deal and contract, invoices and the timeline.
   const {data:c}=await db.from('zarn_biz_contacts').select('*').eq('id',b.id).maybeSingle();
   if(!c)return fail('Contact not found.',404);
   const [{data:company},{data:deals},{data:acts},{data:invoices},{data:companies},{data:services},{data:who}]=await Promise.all([
    c.company_id?db.from('zarn_biz_companies').select('*').eq('id',c.company_id).maybeSingle():Promise.resolve({data:null}),
    db.from('zarn_biz_deals').select('*').eq('contact_id',b.id).order('created_at',{ascending:false}),
    db.from('zarn_biz_activities').select('*').eq('contact_id',b.id).order('happened_at',{ascending:false}).limit(500),
    db.from('zarn_biz_invoices').select('id,number,status,total,amount_paid,currency,issue_date,due_date').eq('contact_id',b.id).order('issue_date',{ascending:false}).limit(100),
    db.from('zarn_biz_companies').select('*').order('name'),
    db.from('zarn_biz_services').select('id,name').order('name'),
    db.from('zarn_members').select('user_id,display_name'),
   ]);
   const names=Object.fromEntries((who??[]).map(m=>[m.user_id,m.display_name]));
   return Response.json({contact:c,company,deals:deals??[],activities:(acts??[]).map(a=>({...a,by:a.created_by?names[a.created_by]??'':''})),invoices:invoices??[],companies:companies??[],services:services??[]});
  }
  case 'activity_add':{
   const {data:c}=await db.from('zarn_biz_contacts').select('name').eq('id',b.contact_id).maybeSingle();
   if(!c)return fail('Contact not found.',404);
   // A follow-up date puts a reminder in the To-dos of whoever wrote it.
   let todo:string|null=null;
   if(b.follow_up_on){const {data:t}=await db.from('zarn_todos').insert({user_id:b.for_user??me.user_id,body:`Follow up with ${c.name}: ${b.body}`.slice(0,500),due_at:b.follow_up_on}).select('id').single();todo=t?.id??null;}
   const {data,error}=await db.from('zarn_biz_activities').insert({contact_id:b.contact_id,deal_id:b.deal_id,kind:b.kind,body:b.body,happened_at:b.happened_at??now,follow_up_on:b.follow_up_on,todo_id:todo,created_by:me.user_id}).select('id').single();
   if(error)return fail('Could not save that.');
   await db.from('zarn_biz_contacts').update({updated_at:now}).eq('id',b.contact_id);
   // Any touch counts as activity on the deal (or on all their open deals), and a follow-up date becomes the deal's next follow-up.
   const touch={last_activity_at:now,...(b.follow_up_on?{follow_up_on:b.follow_up_on,follow_up_alerted_on:null}:{})};
   if(b.deal_id)await db.from('zarn_biz_deals').update(touch).eq('id',b.deal_id).then(()=>0,()=>0);
   else{const stages=await stagesOf(db),open=stages.filter(x=>x.kind==='open').map(x=>x.key);await db.from('zarn_biz_deals').update(touch).eq('contact_id',b.contact_id).in('stage',open).then(()=>0,()=>0);}
   return Response.json({ok:true,id:data.id});
  }
  case 'contacts_bulk':{
   if(b.remove){await db.from('zarn_biz_contacts').delete().in('id',b.ids);return Response.json({ok:true});}
   const patch:Record<string,unknown>={updated_at:now};
   if(b.owner_id!==undefined)patch.owner_id=b.owner_id;
   if(b.priority!==undefined)patch.priority=b.priority;
   if(b.customer!==undefined){patch.customer=b.customer;patch.customer_since=b.customer?now:null;patch.archived_at=null;}
   if(Object.keys(patch).length>1)await db.from('zarn_biz_contacts').update(patch).in('id',b.ids);
   if(b.add_tag){const {data:rows}=await db.from('zarn_biz_contacts').select('id,tags').in('id',b.ids);
    for(const c of rows??[])if(!(c.tags as string[]).some(t=>t.toLowerCase()===b.add_tag!.toLowerCase()))await db.from('zarn_biz_contacts').update({tags:[...c.tags,b.add_tag].slice(0,20)}).eq('id',c.id);}
   return Response.json({ok:true});
  }
  case 'activity_delete':{
   const {data:a}=await db.from('zarn_biz_activities').select('todo_id').eq('id',b.id).maybeSingle();
   await db.from('zarn_biz_activities').delete().eq('id',b.id);
   if(a?.todo_id)await db.from('zarn_todos').delete().eq('id',a.todo_id).is('done_at',null);
   return Response.json({ok:true});
  }
  case 'deal_delete':{
   await db.from('zarn_biz_deals').delete().eq('id',b.id);
   return Response.json({ok:true});
  }
  case 'contact_delete':{
   const {count}=await db.from('zarn_biz_invoices').select('id',{count:'exact',head:true}).eq('contact_id',b.id);
   if(count)return fail('This contact has invoices. Delete or reassign those first.',409);
   await db.from('zarn_biz_contacts').delete().eq('id',b.id);
   return Response.json({ok:true});
  }
  case 'invoice_save':{
   const {id:rowId,action:_action,...v}=b;void _action;
   if(v.due_date<v.issue_date)return fail('The due date can’t be before the issue date.');
   const t=invoiceTotals(v.items,v.tax_rate,v.discount),row={...v,subtotal:t.subtotal,total:t.total};
   if(rowId){
    const cur=await loadInv(rowId);if(!cur)return fail('Invoice not found.',404);
    if(cur.status==='paid'||cur.status==='void')return fail('This invoice is closed. Reopen it to edit.');
    const {error}=await db.from('zarn_biz_invoices').update({...row,updated_at:now}).eq('id',rowId);if(error)return fail('Could not save the invoice.');
    await settle(db,rowId);return Response.json({ok:true,id:rowId});
   }
   const {data,error}=await db.from('zarn_biz_invoices').insert({...row,created_by:me.user_id}).select('id').single();
   return error?fail('Could not create the invoice.'):Response.json({ok:true,id:data.id});
  }
  case 'invoice_status':{
   const cur=await loadInv(b.id);if(!cur)return fail('Invoice not found.',404);
   const upd=b.to==='sent'?{status:'sent',sent_at:cur.sent_at??now}:b.to==='void'?{status:'void'}:{status:cur.sent_at?'sent':'draft'};
   await db.from('zarn_biz_invoices').update({...upd,updated_at:now}).eq('id',b.id);
   if(b.to==='reopen')await settle(db,b.id);
   return Response.json({ok:true});
  }
  case 'invoice_send':{
   const inv=await loadInv(b.id);if(!inv)return fail('Invoice not found.',404);
   if(inv.status==='void'||inv.status==='paid')return fail('This invoice is closed.');
   if(!inv.items.length||Number(inv.total)<=0)return fail('Add at least one priced line before sending.');
   const {data:c}=await db.from('zarn_biz_contacts').select('name,email').eq('id',inv.contact_id).single();
   if(!c?.email)return fail('This contact has no email address. Add one under Leads first.');
   const key=process.env.RESEND_API_KEY,inbox=process.env.CRM_FROM_EMAIL||process.env.LEAD_NOTIFICATION_EMAIL;
   if(!key||!inbox)return fail('Email isn’t set up. Set RESEND_API_KEY and LEAD_NOTIFICATION_EMAIL.',503);
   const link=`${emailBase()}/invoice/b/${inv.public_token}`,cfg=await settings(),from=cfg.invoice_from?.split('\n')[0]||'Zaane';
   const owed=money(Number(inv.total)-Number(inv.amount_paid),inv.currency);
   const {data:bank}=await db.from('bank_accounts').select(bankColumns);
   const acct=pickAccount((bank??[]) as BankAccount[],inv.currency,inv.bank_account_id);
   const lines=acct?([['Bank',acct.bank],['Account name',acct.account_name],['Account number',acct.account_number],['Other',acct.extra]].filter(([,v])=>v) as [string,string][]):[];
   const intro=b.message||`Hi ${c.name.split(' ')[0]},\n\nPlease find invoice ${inv.number} for ${owed}, due ${fmtDate(inv.due_date)}.`;
   const rows=(inv.items as {description:string;qty:number;unit_price:number}[]).map(i=>`<tr><td style="padding:8px 0;border-bottom:1px solid #eee">${esc(i.description)}</td><td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;white-space:nowrap">${i.qty} × ${esc(money(i.unit_price,inv.currency))}</td></tr>`).join('');
   const bankHtml=lines.length?`<div style="background:#f4f4f5;border-radius:10px;padding:14px 16px;margin:0 0 20px;font-size:14px"><p style="margin:0 0 8px;font-size:12px;font-weight:700;text-transform:uppercase;color:#71717a">Pay to</p>${lines.map(([k,v])=>`<div><span style="color:#71717a">${esc(k)}:</span> <b>${esc(v)}</b></div>`).join('')}<div><span style="color:#71717a">Reference:</span> <b>${esc(inv.number)}</b></div></div>`:'';
   const html=`<div style="font-family:system-ui,-apple-system,sans-serif;font-size:15px;line-height:1.6;color:#111;max-width:560px">${esc(intro).replace(/\n/g,'<br>')}<table style="width:100%;border-collapse:collapse;margin:20px 0;font-size:14px">${rows}<tr><td style="padding:12px 0;font-weight:700">Amount due</td><td style="padding:12px 0;text-align:right;font-weight:700">${esc(owed)}</td></tr></table>${bankHtml}<a href="${link}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600">View invoice</a></div>`;
   const text=`${intro}${lines.length?`\n\nPay to:\n${lines.map(([k,v])=>`${k}: ${v}`).join('\n')}\nReference: ${inv.number}`:''}\n\nView invoice: ${link}`;
   const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({from:`${from} <${inbox}>`,to:[c.email],bcc:[inbox],reply_to:inbox,subject:`Invoice ${inv.number} from ${from}`,text,html})});
   const sent=await r.json().catch(()=>({}));
   if(!r.ok)return fail(sent.message?`Email failed: ${sent.message}`:'Email failed to send.',502);
   await db.from('zarn_biz_invoices').update({status:'sent',sent_at:now,updated_at:now}).eq('id',inv.id);
   return Response.json({ok:true,to:c.email});
  }
  case 'invoice_duplicate':{
   const inv=await loadInv(b.id);if(!inv)return fail('Invoice not found.',404);
   const {data,error}=await db.from('zarn_biz_invoices').insert({contact_id:inv.contact_id,currency:inv.currency,items:inv.items,tax_rate:inv.tax_rate,discount:inv.discount,subtotal:inv.subtotal,total:inv.total,notes:inv.notes,bank_account_id:inv.bank_account_id,created_by:me.user_id}).select('id').single();
   return error?fail('Could not duplicate.'):Response.json({ok:true,id:data.id});
  }
  case 'invoice_delete':{
   const inv=await loadInv(b.id);if(!inv)return fail('Invoice not found.',404);
   if(inv.status!=='draft'&&inv.status!=='void')return fail('Only drafts and void invoices can be deleted.');
   await db.from('zarn_biz_invoices').delete().eq('id',b.id);
   return Response.json({ok:true});
  }
  case 'payment_add':{
   const inv=await loadInv(b.invoice_id);if(!inv)return fail('Invoice not found.',404);
   if(inv.status!=='sent')return fail('Payments can only be added to a sent invoice.');
   let book:string|null=null;try{book=await bookFor(db,inv.currency,b.book_id);}catch(e){return fail((e as Error).message);}
   const row={invoice_id:inv.id,amount:Math.round(b.amount*100)/100,paid_on:b.paid_on,method:b.method,note:b.note??'',created_by:me.user_id};
   let {error}=await db.from('zarn_biz_payments').insert({...row,book_id:book,wht_amount:Math.round(b.wht_amount*100)/100});
   if(error?.code==='42703')({error}=await db.from('zarn_biz_payments').insert(row));
   if(error)return fail('Could not record the payment.');
   await settle(db,inv.id);return Response.json({ok:true});
  }
  case 'payment_delete':{
   const {data:p}=await db.from('zarn_biz_payments').select('invoice_id').eq('id',b.id).maybeSingle();if(!p)return fail('Not found.',404);
   await db.from('zarn_biz_payments').delete().eq('id',b.id);await settle(db,p.invoice_id);
   return Response.json({ok:true});
  }
  case 'money':{
   // Our own entries plus payments recorded on Business invoices.
   const [{data:rows,error},{data:pays},{data:people}]=await Promise.all([
    db.from('zarn_biz_entries').select(ENTRY_FIN).gte('paid_on',b.from).order('paid_on',{ascending:false}).limit(5000).then(async r=>r.error?.code==='42703'?await db.from('zarn_biz_entries').select(ENTRY).gte('paid_on',b.from).order('paid_on',{ascending:false}).limit(5000):r),
    db.from('zarn_biz_payments').select('id,amount,paid_on,method,note,created_at,invoice_id,book_id,wht_amount,zarn_biz_invoices(number,currency,contact_id)').gte('paid_on',b.from).order('paid_on',{ascending:false}).limit(5000).then(async r=>r.error?.code==='42703'?await db.from('zarn_biz_payments').select('id,amount,paid_on,method,note,created_at,invoice_id,zarn_biz_invoices(number,currency,contact_id)').gte('paid_on',b.from).order('paid_on',{ascending:false}).limit(5000):r),
    db.from('zarn_biz_contacts').select('id,name,company').order('name'),
   ]);
   if(error)return fail('Business isn’t set up yet. The database update still needs to be applied.',503);
   const [books,{data:cats}]=await Promise.all([loadBooks(db,true),db.from('zarn_fin_categories').select('id,direction,name').order('name')]);
   const who=new Map((people??[]).map(c=>[c.id,c.company||c.name]));
   const entries=((rows??[]) as unknown as {contact_id:string|null;paid_on:string;created_at:string}[]).map(r=>({...r,invoice_id:null,source:'entry',contact:r.contact_id?who.get(r.contact_id)??'':''}));
   const fromInvoices=(pays??[]).map(p=>{const inv=p.zarn_biz_invoices as unknown as {number:string;currency:string;contact_id:string}|null,px=p as unknown as {book_id?:string|null;wht_amount?:number};
    return {book_id:px.book_id??null,wht_amount:Number(px.wht_amount??0),transfer_id:null,tax_amount:0,id:p.id,direction:'in',title:`Invoice ${inv?.number??''}`.trim(),amount:Number(p.amount),currency:inv?.currency??'NGN',paid_on:p.paid_on,category:'Customer payment',vendor:'',note:[p.method,p.note].filter(Boolean).join(' · '),contact_id:inv?.contact_id??null,invoice_id:p.invoice_id,bill_id:null,file_name:'',file_size:0,file_type:'',created_at:p.created_at,source:'invoice',contact:inv?.contact_id?who.get(inv.contact_id)??'':''};});
   return Response.json({entries:[...entries,...fromInvoices].sort((x,y)=>y.paid_on.localeCompare(x.paid_on)||y.created_at.localeCompare(x.created_at)),contacts:(people??[]).map(c=>({id:c.id,name:c.company||c.name})),books:books??[],categories:cats??[]});
  }
  case 'entry_update':{
   const {id:rowId,book_id,tax_amount,...v}=b;
   const {data:cur}=await db.from('zarn_biz_entries').select('id,transfer_id,import_ref').eq('id',rowId).maybeSingle();
   const fin=cur!==null&&cur!==undefined&&'transfer_id' in cur;
   if(fin&&(cur as {transfer_id:string|null}).transfer_id)return fail('This is a transfer between books. Delete it and record it again to change it.');
   let book:string|null|undefined;
   if(book_id!==undefined){try{book=book_id?await bookFor(db,v.currency,book_id):null;}catch(e){return fail((e as Error).message);}}
   const extra=fin?{...(book!==undefined?{book_id:book}:{}),...(tax_amount!==undefined?{tax_amount:Math.round(tax_amount*100)/100}:{})}:{};
   const {error}=await db.from('zarn_biz_entries').update({...v,...extra,amount:Math.round(v.amount*100)/100}).eq('id',rowId);
   return error?fail('Could not save.'):Response.json({ok:true});
  }
  case 'entry_delete':{
   const {data:row}=await db.from('zarn_biz_entries').select('file_key').eq('id',b.id).maybeSingle();if(!row)return fail('Not found.',404);
   if(row.file_key)await deleteFile(row.file_key).catch(()=>{});
   await db.from('zarn_biz_entries').delete().eq('id',b.id);
   return Response.json({ok:true});
  }
  case 'bills':{
   const {data,error}=await db.from('zarn_bills').select('*').order('due_on',{nullsFirst:false});
   if(error)return fail('Bills aren’t set up yet. The database update still needs to be applied.',503);
   return Response.json({bills:data});
  }
  case 'bill_detail':{
   const [{data:bill},{data:paid}]=await Promise.all([
    db.from('zarn_bills').select('*').eq('id',b.id).maybeSingle(),
    db.from('zarn_biz_entries').select(ENTRY_FIN).eq('bill_id',b.id).order('paid_on',{ascending:false}).limit(500).then(async r=>r.error?.code==='42703'?await db.from('zarn_biz_entries').select(ENTRY).eq('bill_id',b.id).order('paid_on',{ascending:false}).limit(500):r),
   ]);
   if(!bill)return fail('Bill not found.',404);
   const [books,{data:cats}]=await Promise.all([loadBooks(db,true),db.from('zarn_fin_categories').select('id,direction,name').order('name')]);
   return Response.json({bill,payments:paid??[],books:books??[],categories:cats??[]});
  }
  case 'bill_save':{
   const {id:rowId,action:_action,...v}=b;void _action;
   const row={...v,amount:Math.round(v.amount*100)/100,start_on:v.repeat==='none'?null:v.due_on};
   const {error}=rowId?await db.from('zarn_bills').update({...row,reminded_for:null}).eq('id',rowId):await db.from('zarn_bills').insert({...row,created_by:me.user_id});
   return error?fail('Could not save the bill.'):Response.json({ok:true});
  }
  case 'bill_delete':{
   await db.from('zarn_bills').delete().eq('id',b.id);
   return Response.json({ok:true});
  }
 }
}
