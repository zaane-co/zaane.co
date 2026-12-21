import 'server-only';
import {serviceClient} from '@/lib/supabase/server';
import {pushTo} from '@/lib/zarn-push';
import {dealStages,stageOf,nextBilling,billingOf,type Billing,type Stage} from '@/lib/biz';
import {invoiceTotals} from '@/lib/crm';
import {lagosToday,fmtDay} from '@/lib/zarn-care';

// The CRM's server side: stages, follow-ups, deals stuck in a stage, automatic invoices for recurring customers and renewals.
type Db=ReturnType<typeof serviceClient>;
const DAY=864e5;
const addDays=(day:string,n:number)=>{const d=new Date(`${day}T12:00:00Z`);d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};

// The pipeline's stages: the admins' own list, or the defaults before the stage table exists.
export async function stagesOf(db:Db):Promise<Stage[]>{
 const {data,error}=await db.from('zarn_biz_stages').select('*').order('position');
 return error||!data?.length?dealStages:data as Stage[];
}
// A deal changing stage is noted on the contact's timeline.
export async function logStage(db:Db,me:string,deal:{id:string;contact_id:string|null;title:string},from:string|null,to:string,stages:Stage[]){
 if(!deal.contact_id||from===to)return;
 await db.from('zarn_biz_activities').insert({contact_id:deal.contact_id,deal_id:deal.id,kind:'stage',body:`${deal.title}: ${from?`${stageOf(from,stages).label} → `:''}${stageOf(to,stages).label}`,created_by:me}).then(()=>0,()=>0);
}
const admins=async(db:Db)=>((await db.from('zarn_members').select('user_id').eq('is_admin',true).eq('account_type','member').is('deactivated_at',null)).data??[]).map(m=>m.user_id as string);

type DealRow={id:string;title:string;stage:string;contact_id:string|null;owner_id:string|null;created_by:string|null;follow_up_on:string|null;follow_up_alerted_on:string|null;
 stage_changed_at:string;last_activity_at:string|null;stale_alerted_on:string|null;value:number|null;currency:string;billing:Billing;contract_status:string;auto_invoice:boolean;
 next_invoice_on:string|null;renew_on:string|null;end_on:string|null;ongoing:boolean;renew_alerted_on:string|null;scope:string;services:string[]};

// What needs attention: follow-ups due (or due within a week) and deals sitting in a stage longer than its limit.
export async function attention(db:Db){
 const today=lagosToday(),stages=await stagesOf(db),open=stages.filter(s=>s.kind==='open').map(s=>s.key);
 const {data}=await db.from('zarn_biz_deals').select('*').in('stage',open).limit(5000);
 const deals=(data??[]) as DealRow[];
 const due=deals.filter(d=>d.follow_up_on&&d.follow_up_on<=addDays(today,7));
 const stuck=deals.map(d=>{const lim=stageOf(d.stage,stages).stale_days;if(!lim)return null;
  const last=Math.max(Date.parse(d.stage_changed_at),d.last_activity_at?Date.parse(d.last_activity_at):0),days=Math.floor((Date.now()-last)/DAY);
  return days>=lim?{deal:d,days,limit:lim}:null;}).filter(Boolean) as {deal:DealRow;days:number;limit:number}[];
 return {today,stages,due,stuck};
}

// Daily: push follow-ups due today, stuck deals, draft the invoices for recurring customers, warn about renewals.
export async function fireCrm(){
 const db=serviceClient(),{today,stages,due,stuck}=await attention(db);
 const who=(d:DealRow)=>[d.owner_id??d.created_by].filter(Boolean) as string[];
 let followUps=0,stuckN=0,invoices=0,renewals=0;
 for(const d of due.filter(x=>x.follow_up_on!<=today&&x.follow_up_alerted_on!==today)){
  await pushTo(who(d),{title:'Follow up today',body:d.title,tag:`fu-${d.id}`,url:'/zarn/business/followups'}).catch(()=>{});
  await db.from('zarn_biz_deals').update({follow_up_alerted_on:today}).eq('id',d.id);followUps++;
 }
 for(const s of stuck.filter(x=>!x.deal.stale_alerted_on||x.deal.stale_alerted_on<=addDays(today,-x.limit))){
  await pushTo(who(s.deal),{title:`Stuck in ${stageOf(s.deal.stage,stages).label}`,body:`${s.deal.title}: no activity for ${s.days} days`,tag:`stuck-${s.deal.id}`,url:'/zarn/business/followups'}).catch(()=>{});
  await db.from('zarn_biz_deals').update({stale_alerted_on:today}).eq('id',s.deal.id);stuckN++;
 }
 // Recurring customers: on the billing date a draft invoice is made for an admin to check and send.
 const won=stages.filter(s=>s.kind==='won').map(s=>s.key);
 const {data:bill}=await db.from('zarn_biz_deals').select('*').in('stage',won).eq('auto_invoice',true).eq('contract_status','active').lte('next_invoice_on',today).limit(500);
 const made:string[]=[];
 for(const d of (bill??[]) as DealRow[]){
  if(!d.contact_id||d.value==null||!d.next_invoice_on)continue;
  if(d.end_on&&!d.ongoing&&d.next_invoice_on>d.end_on){await db.from('zarn_biz_deals').update({auto_invoice:false}).eq('id',d.id);continue;}
  const id=await draftInvoice(db,d,d.next_invoice_on);
  if(id){made.push(`${d.title} (${fmtDay(d.next_invoice_on)})`);invoices++;}
  await db.from('zarn_biz_deals').update({next_invoice_on:nextBilling(d.next_invoice_on,d.billing)}).eq('id',d.id);
 }
 if(made.length)await pushTo(await admins(db),{title:`${made.length} invoice${made.length===1?'':'s'} ready to send`,body:made.slice(0,3).join(', '),tag:'crm-invoices',url:'/zarn/business/invoices'}).catch(()=>{});
 // Contracts renewing or ending in the next 14 days: one alert each.
 const {data:ren}=await db.from('zarn_biz_deals').select('*').in('stage',won).eq('contract_status','active').is('renew_alerted_on',null).limit(500);
 for(const d of (ren??[]) as DealRow[]){
  const when=d.renew_on??(!d.ongoing?d.end_on:null);if(!when||when>addDays(today,14))continue;
  await pushTo(await admins(db),{title:d.renew_on?'Contract renewing soon':'Contract ending soon',body:`${d.title}: ${fmtDay(when)}`,tag:`renew-${d.id}`,url:d.contact_id?`/zarn/business/contacts/${d.contact_id}`:'/zarn/business/deals'}).catch(()=>{});
  await db.from('zarn_biz_deals').update({renew_alerted_on:today}).eq('id',d.id);renewals++;
 }
 return {followUps,stuck:stuckN,invoices,renewals};
}

// A draft invoice for one billing period of a recurring deal. Returns its id.
export async function draftInvoice(db:Db,d:Pick<DealRow,'id'|'title'|'contact_id'|'value'|'currency'|'billing'|'created_by'|'services'|'scope'>,period:string){
 if(!d.contact_id||d.value==null)return null;
 const per=billingOf(d.billing).per.replace('/ ','');
 const items=[{description:`${d.title}${d.services?.length?` (${d.services.join(', ')})`:''}${per?`, ${per} from ${fmtDay(period)}`:''}`.slice(0,500),qty:1,unit_price:Number(d.value)}];
 const t=invoiceTotals(items,0,0);
 const {data,error}=await db.from('zarn_biz_invoices').insert({contact_id:d.contact_id,currency:d.currency,issue_date:period,due_date:addDays(period,7),items,tax_rate:0,discount:0,notes:'',bank_account_id:null,subtotal:t.subtotal,total:t.total,created_by:d.created_by}).select('id').single();
 if(error||!data)return null;
 await db.from('zarn_biz_activities').insert({contact_id:d.contact_id,deal_id:d.id,kind:'invoice',body:`Draft invoice made for ${d.title}, ${fmtDay(period)}`,created_by:d.created_by}).then(()=>0,()=>0);
 return data.id as string;
}
