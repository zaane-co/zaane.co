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
export const dealStages=[{key:'new',label:'New',color:'#2563eb'},{key:'contacted',label:'Contacted',color:'#0891b2'},{key:'proposal',label:'Proposal sent',color:'#7c3aed'},{key:'negotiation',label:'Negotiation',color:'#d97706'},{key:'won',label:'Won',color:'#16a34a'},{key:'lost',label:'Lost',color:'#52525b'}] as const;
export type DealStage=typeof dealStages[number]['key'];
export const stageOf=(k:string)=>dealStages.find(s=>s.key===k)??dealStages[0];
export const contactSources=['manual','form','import','referral','social','website','event','other'] as const;
export const sourceName:Record<string,string>={manual:'Added by hand',form:'Lead form',import:'Imported',referral:'Referral',social:'Social media',website:'Website',event:'Event',other:'Other'};
export type Contact={id:string;name:string;email:string;phone:string;company:string;company_id:string|null;job_title:string;website:string;social:string;address:string;city:string;country:string;tags:string[];source:string;note:string;customer:boolean;customer_since:string|null;archived_at:string|null;created_at:string;updated_at:string;whatsapp:string;preferred_channel:string;birthday:string|null;decision_role:string;linkedin:string;instagram:string;x_handle:string;state:string;timezone:string;interests:string[];budget:string;priority:string;owner_id:string|null;referred_by:string;last_activity_at?:string|null;next_follow_up?:string|null};
export type Company={id:string;name:string;website:string;industry:string;size?:string;email:string;phone:string;address:string;note:string;created_at:string};
export type Billing='one_time'|'monthly'|'quarterly'|'yearly';
export type ContractType=''|'retainer'|'project'|'consulting'|'licence'|'other';
export type ContractStatus=''|'active'|'paused'|'ended';
export type Deal={id:string;title:string;contact_id:string|null;company_id:string|null;stage:DealStage;position:number;value:number|null;currency:string;close_on:string|null;note:string;won_at:string|null;created_at:string;updated_at:string;
 services:string[];scope:string;contract_type:ContractType;billing:Billing;start_on:string|null;end_on:string|null;ongoing:boolean;renew_on:string|null;contract_status:ContractStatus};
export const billings:{key:Billing;label:string;per:string}[]=[{key:'one_time',label:'One-time',per:''},{key:'monthly',label:'Monthly',per:'/ month'},{key:'quarterly',label:'Quarterly',per:'/ quarter'},{key:'yearly',label:'Yearly',per:'/ year'}];
export const contractTypes:{key:ContractType;label:string}[]=[{key:'',label:'Not set'},{key:'retainer',label:'Retainer'},{key:'project',label:'Project'},{key:'consulting',label:'Consulting'},{key:'licence',label:'Licence or subscription'},{key:'other',label:'Other'}];
export const contractStatuses:{key:ContractStatus;label:string;color:string}[]=[{key:'',label:'Not started',color:'#52525b'},{key:'active',label:'Active',color:'#16a34a'},{key:'paused',label:'Paused',color:'#d97706'},{key:'ended',label:'Ended',color:'#71717a'}];
export const billingOf=(k:string)=>billings.find(b=>b.key===k)??billings[0];
export const statusOf=(k:string)=>contractStatuses.find(c=>c.key===k)??contractStatuses[0];
// What a recurring contract brings in per month, so different billing periods can be added up.
export const monthly=(d:Pick<Deal,'value'|'billing'>)=>d.value==null?0:d.billing==='monthly'?Number(d.value):d.billing==='quarterly'?Number(d.value)/3:d.billing==='yearly'?Number(d.value)/12:0;
export type Activity={id:string;contact_id:string;deal_id:string|null;kind:'note'|'call'|'meeting'|'email';body:string;happened_at:string;follow_up_on:string|null;by:string;created_at:string};
export const activityKinds=[{key:'note',label:'Note'},{key:'call',label:'Call'},{key:'meeting',label:'Meeting'},{key:'email',label:'Email'}] as const;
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
