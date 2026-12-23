// How the ZARN demo form sorts leads. Edit these to match your real prices.
// The lowest budget a ZARN licence makes sense at, per currency. Below it, the form shows a kind note
// and the lead is tagged "Below budget" in your inbox.
export const currencies=[
 {code:'NGN',symbol:'₦',floor:3_000_000},
 {code:'USD',symbol:'$',floor:2_000},
 {code:'GBP',symbol:'£',floor:1_600},
] as const;
export type Currency=typeof currencies[number]['code'];
export const floorNote=(c:Currency)=>{const x=currencies.find(o=>o.code===c)!;return `ZARN is a full, done-for-you licence. Most teams invest ${x.symbol}${x.floor.toLocaleString('en-US')} or more for setup, branding and their first year of updates. You can still send this, and we’ll tell you honestly if it’s a fit.`;};
// "Which of these sound familiar?" Shown first in the demo form, and listed on the lead.
export const noneYet='None of these yet';
export const pains=['Client files and approvals get lost in WhatsApp','We pay for too many separate tools','Passwords and logins get shared in chat','I can’t see who is working on what','Clients keep chasing us for updates','Invoices and money live in spreadsheets',noneYet];
export const roles=['Founder or CEO','Operations or COO','Head of a team','IT or engineering','Other'];
export const authority=[
 {v:'decide',label:'I make the decision'},
 {v:'shared',label:'I decide with a partner or board'},
 {v:'recommend',label:'I’m recommending it to someone else'},
];
// When they want to start. 'date' lets them pick their own day.
export const starts=[
 {v:'now',label:'Immediately'},
 {v:'2w',label:'In the next 2 weeks'},
 {v:'1m',label:'Within a month'},
 {v:'date',label:'Pick a date'},
];
export const sizes=['1 to 5','6 to 15','16 to 50','51 to 200','More than 200'];
export const money=(c:Currency,n:number)=>`${currencies.find(o=>o.code===c)!.symbol}${n.toLocaleString('en-US')}`;
export function startLabel(v:string,date?:string){
 if(v==='date'&&date){const d=new Date(date+'T12:00:00');return isNaN(+d)?date:`From ${d.toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'})}`;}
 return starts.find(s=>s.v===v)?.label??v;
}
const freeMail=/@(gmail|yahoo|ymail|hotmail|outlook|live|icloud|aol|proton|protonmail)\./i;
// A simple score for the email subject, so the best leads stand out in your inbox.
export function scoreLead(x:{currency:Currency;amount:number;authority:string;start:string;date?:string;size:string;email:string}){
 const floor=currencies.find(o=>o.code===x.currency)!.floor,below=x.amount<floor;
 let s=below?0:x.amount>=floor*2.5?3:2;
 if(x.authority==='decide')s+=2;else if(x.authority==='shared')s+=1;
 let days=x.start==='now'?0:x.start==='2w'?14:x.start==='1m'?30:999;
 if(x.start==='date'&&x.date){const d=(new Date(x.date+'T12:00:00').getTime()-Date.now())/864e5;if(!isNaN(d))days=d;}
 s+=days<=14?2:days<=60?1:0;
 if(sizes.indexOf(x.size)>=1)s+=1;
 if(!freeMail.test(x.email))s+=1;
 const tag=below?'Below budget':s>=7?'Hot':s>=4?'Warm':'Early';
 return {score:s,tag,below,freeMail:freeMail.test(x.email)};
}
