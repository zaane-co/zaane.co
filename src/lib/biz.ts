// ZARN Business: shared shapes and helpers for the money book, receipts and bills.
export const inCategories=['Customer payment','Retainer','Product sales','Refund','Other income'];
export const outCategories=['Salaries','Contractors','Software','Rent & utilities','Internet & phone','Marketing','Equipment','Transport','Taxes & fees','Bank charges','Other'];
export const billRepeats=['none','weekly','monthly','yearly'] as const;
export type BillRepeat=typeof billRepeats[number];
export const repeatName:Record<BillRepeat,string>={none:'One-off',weekly:'Every week',monthly:'Every month',yearly:'Every year'};

export type Entry={id:string;direction:'in'|'out';title:string;amount:number;currency:string;paid_on:string;category:string;vendor:string;note:string;contact_id:string|null;invoice_id:string|null;bill_id:string|null;file_name:string;file_size:number;file_type:string;created_at:string;contact?:string;source?:'entry'|'invoice'};
export type Bill={id:string;title:string;vendor:string;amount:number;currency:string;category:string;due_on:string|null;repeat:BillRepeat;start_on:string|null;note:string;last_paid_on:string|null;created_at:string};

const pad=(n:number)=>String(n).padStart(2,'0');
const iso=(y:number,m:number,d:number)=>{const last=new Date(Date.UTC(y,m+1,0)).getUTCDate();return `${y}-${pad(m+1)}-${pad(Math.min(d,last))}`;};
// The next due date after `from`, keeping the bill's day of month (31st falls back to the month's last day).
export function nextBillDate(due:string,repeat:BillRepeat,start:string|null){
 if(repeat==='none')return null;
 const [y,m,d]=due.split('-').map(Number),day=start?Number(start.slice(8,10)):d;
 if(repeat==='weekly'){const t=new Date(Date.UTC(y,m-1,d+7));return t.toISOString().slice(0,10);}
 if(repeat==='monthly')return iso(m===12?y+1:y,m%12,day);
 return iso(y+1,m-1,day);
}
// Sums per currency so different currencies never get added together.
export function sumBy<T extends {amount:number;currency:string}>(rows:T[]){const m:Record<string,number>={};for(const r of rows)m[r.currency]=(m[r.currency]??0)+Number(r.amount);return m;}
export const monthKey=(d:string)=>d.slice(0,7);
export const monthName=(k:string)=>new Date(`${k}-01T12:00:00Z`).toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});
export function csv(rows:(string|number)[][]){return rows.map(r=>r.map(c=>{const s=String(c);return /[",\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s;}).join(',')).join('\n');}

// Business leads. Contacts are people (leads until a deal is won, then customers); companies are made from the
// company name on a contact; deals move across a board. All separate from Clients.
// Pipeline stages. Admins edit them (Business > Deals > Pipeline settings); these are the defaults until the stage table exists.
export type StageKind='open'|'won'|'lost';
export type Stage={key:string;label:string;color:string;position:number;kind:StageKind;stale_days:number|null};
export const dealStages:Stage[]=[
 {key:'new',label:'Lead',color:'#2563eb',position:0,kind:'open',stale_days:null},
 {key:'contacted',label:'Contacted',color:'#0891b2',position:1,kind:'open',stale_days:7},
 {key:'texted',label:'Texted',color:'#0d9488',position:2,kind:'open',stale_days:7},
 {key:'follow_up',label:'Follow-up',color:'#ca8a04',position:3,kind:'open',stale_days:3},
 {key:'meeting',label:'Meeting booked',color:'#4f46e5',position:4,kind:'open',stale_days:null},
 {key:'proposal',label:'Proposal sent',color:'#7c3aed',position:5,kind:'open',stale_days:5},
 {key:'negotiation',label:'Negotiation',color:'#d97706',position:6,kind:'open',stale_days:7},
 {key:'won',label:'Won',color:'#16a34a',position:7,kind:'won',stale_days:null},
 {key:'lost',label:'Lost',color:'#dc2626',position:8,kind:'lost',stale_days:null},
];
export type DealStage=string;
export const stageOf=(k:string,list:Stage[]=dealStages)=>list.find(s=>s.key===k)??dealStages.find(s=>s.key===k)??{key:k,label:k.replace(/_/g,' '),color:'#52525b',position:99,kind:'open' as StageKind,stale_days:null};
export const isWon=(k:string,list:Stage[]=dealStages)=>stageOf(k,list).kind==='won';
export const isClosed=(k:string,list:Stage[]=dealStages)=>stageOf(k,list).kind!=='open';
export const contactSources=['manual','form','import','referral','social','website','event','other'] as const;
export const sourceName:Record<string,string>={manual:'Added by hand',form:'Lead form',import:'Imported',referral:'Referral',social:'Social media',website:'Website',event:'Event',other:'Other'};
export type Contact={id:string;name:string;email:string;phone:string;company:string;company_id:string|null;job_title:string;website:string;social:string;address:string;city:string;country:string;tags:string[];source:string;note:string;customer:boolean;customer_since:string|null;archived_at:string|null;created_at:string;updated_at:string;whatsapp:string;preferred_channel:string;birthday:string|null;decision_role:string;linkedin:string;instagram:string;x_handle:string;state:string;timezone:string;interests:string[];budget:string;priority:string;owner_id:string|null;referred_by:string;last_activity_at?:string|null;next_follow_up?:string|null};
export type Company={id:string;name:string;website:string;industry:string;size?:string;email:string;phone:string;address:string;note:string;created_at:string};
export type Billing='one_time'|'weekly'|'monthly'|'quarterly'|'yearly';
export type ContractType=''|'retainer'|'project'|'consulting'|'licence'|'other';
export type ContractStatus=''|'active'|'paused'|'ended';
export type Deal={id:string;title:string;contact_id:string|null;company_id:string|null;stage:DealStage;position:number;value:number|null;currency:string;close_on:string|null;note:string;won_at:string|null;created_at:string;updated_at:string;
 services:string[];scope:string;contract_type:ContractType;billing:Billing;start_on:string|null;end_on:string|null;ongoing:boolean;renew_on:string|null;contract_status:ContractStatus;
 owner_id?:string|null;follow_up_on?:string|null;stage_changed_at?:string;last_activity_at?:string|null;auto_invoice?:boolean;next_invoice_on?:string|null};
export const billings:{key:Billing;label:string;per:string}[]=[{key:'one_time',label:'One-time',per:''},{key:'weekly',label:'Weekly',per:'/ week'},{key:'monthly',label:'Monthly',per:'/ month'},{key:'quarterly',label:'Quarterly',per:'/ quarter'},{key:'yearly',label:'Yearly',per:'/ year'}];
export const contractTypes:{key:ContractType;label:string}[]=[{key:'',label:'Not set'},{key:'retainer',label:'Retainer'},{key:'project',label:'Project'},{key:'consulting',label:'Consulting'},{key:'licence',label:'Licence or subscription'},{key:'other',label:'Other'}];
export const contractStatuses:{key:ContractStatus;label:string;color:string}[]=[{key:'',label:'Not started',color:'#52525b'},{key:'active',label:'Active',color:'#16a34a'},{key:'paused',label:'Paused',color:'#d97706'},{key:'ended',label:'Ended',color:'#71717a'}];
export const billingOf=(k:string)=>billings.find(b=>b.key===k)??billings[0];
export const statusOf=(k:string)=>contractStatuses.find(c=>c.key===k)??contractStatuses[0];
// What a recurring contract brings in per month, so different billing periods can be added up.
export const monthly=(d:Pick<Deal,'value'|'billing'>)=>d.value==null?0:d.billing==='weekly'?Number(d.value)*52/12:d.billing==='monthly'?Number(d.value):d.billing==='quarterly'?Number(d.value)/3:d.billing==='yearly'?Number(d.value)/12:0;
export type Activity={id:string;contact_id:string;deal_id:string|null;kind:'note'|'call'|'meeting'|'email'|'whatsapp'|'text'|'stage'|'proposal'|'invoice';body:string;happened_at:string;follow_up_on:string|null;by:string;created_at:string};
export const activityKinds=[{key:'note',label:'Note'},{key:'call',label:'Call'},{key:'whatsapp',label:'WhatsApp'},{key:'text',label:'Text'},{key:'meeting',label:'Meeting'},{key:'email',label:'Email'}] as const;
export const activityLabel:Record<string,string>={note:'Note',call:'Call',whatsapp:'WhatsApp',text:'Text',meeting:'Meeting',email:'Email',stage:'Stage',proposal:'Proposal',invoice:'Invoice'};
export const contactName=(c:Pick<Contact,'name'|'company'>|null|undefined)=>c?(c.company?`${c.company} (${c.name})`:c.name):'';
// Contact fields a sheet can fill, with the column headings we recognise for each.
export const importFields:{key:keyof Contact|'first'|'last';label:string;match:RegExp}[]=[
 {key:'name',label:'Full name',match:/^(full ?name|name|contact( name)?|client( name)?)$/i},
 {key:'first',label:'First name',match:/^(first ?name|given ?name|first)$/i},
 {key:'last',label:'Last name',match:/^(last ?name|surname|family ?name|last)$/i},
 {key:'email',label:'Email',match:/e-?mail/i},
 {key:'phone',label:'Phone',match:/phone|mobile|whatsapp|tel/i},
 {key:'company',label:'Company',match:/company|organi[sz]ation|business|brand|employer/i},
 {key:'job_title',label:'Job title',match:/title|role|position|job/i},
 {key:'website',label:'Website',match:/website|url|site/i},
 {key:'social',label:'LinkedIn or social',match:/linkedin|instagram|twitter|social|handle/i},
 {key:'address',label:'Address',match:/address|street/i},
 {key:'city',label:'City',match:/city|town|state/i},
 {key:'country',label:'Country',match:/country/i},
 {key:'tags',label:'Tags',match:/tags?|labels?|category/i},
 {key:'note',label:'Notes',match:/note|comment|description|remarks?/i},
];
export const channels=[{key:'',label:'No preference'},{key:'email',label:'Email'},{key:'phone',label:'Phone call'},{key:'whatsapp',label:'WhatsApp'},{key:'in_person',label:'In person'}];
export const decisionRoles=[{key:'',label:'Not sure yet'},{key:'decision_maker',label:'Decision maker'},{key:'influencer',label:'Influences the decision'},{key:'user',label:'Will use what we deliver'},{key:'gatekeeper',label:'Gatekeeper or assistant'}];
export const priorities=[{key:'',label:'Not set',color:'#52525b'},{key:'low',label:'Low',color:'#0891b2'},{key:'medium',label:'Medium',color:'#d97706'},{key:'high',label:'High',color:'#dc2626'}];
export const companySizes=['Just them','2 to 10','11 to 50','51 to 200','201 to 1,000','Over 1,000'];
export const budgets=['Under ₦500k','₦500k to ₦2m','₦2m to ₦5m','₦5m to ₦20m','Over ₦20m','Not shared'];

// Message templates: {first_name} {name} {company} {my_name} {meeting_link} {deal}
export type Template={id:string;channel:'whatsapp'|'email';name:string;subject:string;body:string};
export function fillTemplate(t:string,v:{name?:string;company?:string;my_name?:string;meeting_link?:string;deal?:string}){
 const first=(v.name??'').trim().split(/\s+/)[0]??'';
 return t.replace(/\{(first_name|name|company|my_name|meeting_link|deal)\}/g,(_m,k:string)=>k==='first_name'?first:(v as Record<string,string|undefined>)[k]??'');
}
// wa.me needs digits only, with the country code. A Nigerian number written 080... becomes 23480...
export function waNumber(phone:string,defaultCountry='234'){
 let d=phone.replace(/[^\d+]/g,'');
 if(d.startsWith('+'))return d.slice(1);
 if(d.startsWith('00'))return d.slice(2);
 if(d.startsWith('0'))d=defaultCountry+d.slice(1);
 return d;
}
export const waLink=(phone:string,text:string)=>`https://wa.me/${waNumber(phone)}?text=${encodeURIComponent(text)}`;
// The next date a recurring deal is billed, from the last one.
export function nextBilling(from:string,billing:Billing){
 const d=new Date(`${from}T12:00:00Z`);
 if(billing==='weekly')d.setUTCDate(d.getUTCDate()+7);
 else if(billing==='monthly')d.setUTCMonth(d.getUTCMonth()+1);
 else if(billing==='quarterly')d.setUTCMonth(d.getUTCMonth()+3);
 else if(billing==='yearly')d.setUTCFullYear(d.getUTCFullYear()+1);
 else return null;
 return d.toISOString().slice(0,10);
}
export type Proposal={id:string;deal_id:string|null;contact_id:string|null;title:string;content:string;amount:number|null;currency:string;valid_until:string|null;status:'draft'|'sent'|'viewed'|'accepted'|'declined';token:string;sent_at:string|null;first_viewed_at:string|null;last_viewed_at:string|null;views:number;decided_at:string|null;signer_name:string;decline_reason:string;created_at:string;updated_at:string};
export const proposalStatus:Record<Proposal['status'],{label:string;color:string}>={draft:{label:'Draft',color:'#52525b'},sent:{label:'Sent',color:'#2563eb'},viewed:{label:'Viewed',color:'#7c3aed'},accepted:{label:'Accepted',color:'#16a34a'},declined:{label:'Declined',color:'#dc2626'}};
