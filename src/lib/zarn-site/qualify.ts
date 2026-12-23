// Who the demo form lets through. Edit these to match your real prices.
// `fit` decides how a lead is tagged in the email you receive:
//  'below' = under what a ZARN licence costs, the form tells them kindly before they send.
export const budgets:{label:string;fit:'below'|'ok'|'strong'}[]=[
 {label:'Under ₦3,000,000',fit:'below'},
 {label:'₦3,000,000 to ₦7,000,000',fit:'ok'},
 {label:'₦7,000,000 to ₦15,000,000',fit:'strong'},
 {label:'Above ₦15,000,000',fit:'strong'},
];
// Shown when someone picks a 'below' budget.
export const floorNote='ZARN is a full, done-for-you licence. Most teams invest ₦3,000,000 or more for setup, branding and their first year of updates. You can still send this, and we’ll tell you honestly if it’s a fit.';
export const roles=['Founder or CEO','Operations or COO','Head of a team','IT or engineering','Other'];
export const authority=[
 {v:'decide',label:'I make the decision'},
 {v:'shared',label:'I decide with a partner or board'},
 {v:'recommend',label:'I’m recommending it to someone else'},
];
export const timelines=['In the next 30 days','In 1 to 3 months','In 3 to 6 months','Just exploring for now'];
export const sizes=['1 to 5','6 to 15','16 to 50','51 to 200','More than 200'];
const freeMail=/@(gmail|yahoo|ymail|hotmail|outlook|live|icloud|aol|proton|protonmail)\./i;
// A simple score for the email subject, so the best leads stand out in your inbox.
export function scoreLead(x:{budget:string;authority:string;timeline:string;size:string;email:string}){
 const b=budgets.find(o=>o.label===x.budget)?.fit;
 let s=b==='strong'?3:b==='ok'?2:0;
 if(x.authority==='decide')s+=2;else if(x.authority==='shared')s+=1;
 const t=timelines.indexOf(x.timeline);s+=t===0?2:t===1?1:0;
 if(sizes.indexOf(x.size)>=1)s+=1;
 if(!freeMail.test(x.email))s+=1;
 const tag=b==='below'?'Below budget':s>=7?'Hot':s>=4?'Warm':'Early';
 return {score:s,tag,freeMail:freeMail.test(x.email)};
}
