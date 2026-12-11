import 'server-only';
import type {serviceClient} from '@/lib/supabase/server';
import type {Book} from './fin';
type Db=ReturnType<typeof serviceClient>;

const BOOK='id,name,kind,bank,account_number,currency,opening_balance,color,note,position,archived_at,created_at';
// Every book with what went in and out of it and its balance now.
export async function loadBooks(db:Db,withArchived=true):Promise<Book[]|null>{
 let q=db.from('zarn_fin_books').select(BOOK).order('position').order('created_at');
 if(!withArchived)q=q.is('archived_at',null);
 const [{data,error},{data:totals}]=await Promise.all([q,db.from('zarn_fin_book_totals').select('*')]);
 if(error)return null;
 const t=new Map((totals??[]).map(r=>[r.book_id as string,r]));
 return (data??[]).map(b=>{const x=t.get(b.id),i=Number(x?.money_in??0),o=Number(x?.money_out??0);
  return {...b,opening_balance:Number(b.opening_balance),money_in:i,money_out:o,balance:Number(b.opening_balance)+i-o,entries:Number(x?.entries??0),last_on:(x?.last_on as string|null)??null} as Book;});
}
// The book money lands in when none was picked: the first open one in that currency.
export async function bookFor(db:Db,currency:string,chosen?:string|null):Promise<string|null>{
 if(chosen){const {data}=await db.from('zarn_fin_books').select('id,currency,archived_at').eq('id',chosen).maybeSingle();
  if(data&&data.currency===currency&&!data.archived_at)return data.id;
  if(data)throw new Error(data.archived_at?'That book is archived.':`That book is in ${data.currency}, not ${currency}.`);}
 const {data}=await db.from('zarn_fin_books').select('id').eq('currency',currency).is('archived_at',null).order('position').order('created_at').limit(1).maybeSingle();
 return data?.id??null;
}
