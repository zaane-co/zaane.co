// ZARN Finance: books (where money sits), categories, and the sums the reports are built from.
import {inCategories,outCategories} from './biz';

export const bookKinds=[
 {key:'bank',label:'Bank account'},{key:'cash',label:'Cash'},{key:'wallet',label:'Wallet or fintech'},
 {key:'card',label:'Card'},{key:'pos',label:'POS terminal'},{key:'other',label:'Other'},
] as const;
export type BookKind=typeof bookKinds[number]['key'];
export const kindName=(k:string)=>bookKinds.find(b=>b.key===k)?.label??'Other';
export const bookColors=['#2563eb','#16a34a','#dc2626','#d97706','#7c3aed','#0891b2','#db2777','#52525b'];

export type Book={id:string;name:string;kind:BookKind;bank:string;account_number:string;currency:string;opening_balance:number;color:string;note:string;position:number;archived_at:string|null;created_at:string;
 money_in:number;money_out:number;balance:number;entries:number;last_on:string|null};
export type Category={id:string;direction:'in'|'out';name:string;uses?:number};

// One line in a book: an entry, or a payment on an invoice. `balance` is the book's balance after it.
export type Line={id:string;book_id?:string|null;source:'entry'|'invoice';direction:'in'|'out';title:string;amount:number;currency:string;paid_on:string;category:string;vendor:string;note:string;
 contact:string;contact_id:string|null;invoice_id:string|null;bill_id:string|null;transfer_id:string|null;import_ref:string|null;tax_amount:number;wht_amount:number;
 file_name:string;created_at:string;balance?:number};

export const TRANSFER='Transfer';
// Category names for a direction, falling back to the built-in lists before the database is updated.
export const catNames=(cats:Category[]|undefined,d:'in'|'out')=>{const l=(cats??[]).filter(c=>c.direction===d).map(c=>c.name);return l.length?l:(d==='in'?inCategories:outCategories);};

// Report periods, as [from, to] date strings (inclusive).
export type Period='month'|'last_month'|'quarter'|'year'|'last_year'|'12m'|'custom';
export const periods:{key:Period;label:string}[]=[{key:'month',label:'This month'},{key:'last_month',label:'Last month'},{key:'quarter',label:'This quarter'},{key:'year',label:'This year'},{key:'last_year',label:'Last year'},{key:'12m',label:'Last 12 months'},{key:'custom',label:'Custom'}];
const ymd=(y:number,m:number,d:number)=>new Date(Date.UTC(y,m,d)).toISOString().slice(0,10);
export function periodRange(p:Period,today:string):[string,string]{
 const [y,m]=today.split('-').map(Number),mi=m-1;
 switch(p){
  case 'month':return [ymd(y,mi,1),ymd(y,mi+1,0)];
  case 'last_month':return [ymd(y,mi-1,1),ymd(y,mi,0)];
  case 'quarter':{const q=Math.floor(mi/3)*3;return [ymd(y,q,1),ymd(y,q+3,0)];}
  case 'year':return [ymd(y,0,1),ymd(y,11,31)];
  case 'last_year':return [ymd(y-1,0,1),ymd(y-1,11,31)];
  default:return [ymd(y,mi-11,1),ymd(y,mi+1,0)];
 }
}
// Every month key (YYYY-MM) from `from` to `to`.
export function monthsBetween(from:string,to:string){const out:string[]=[];let [y,m]=from.split('-').map(Number);const [ty,tm]=to.split('-').map(Number);
 while(y<ty||(y===ty&&m<=tm)){out.push(`${y}-${String(m).padStart(2,'0')}`);m++;if(m>12){m=1;y++;}if(out.length>120)break;}return out;}
export const shortMonth=(k:string)=>new Date(`${k}-01T12:00:00Z`).toLocaleDateString('en-GB',{month:'short',timeZone:'UTC'});
