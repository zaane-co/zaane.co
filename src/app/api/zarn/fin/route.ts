import {z} from 'zod';
import {serviceClient} from '@/lib/supabase/server';
import {zarnMember} from '@/lib/zarn-server';
import {deleteFile} from '@/lib/r2';
import {loadBooks} from '@/lib/fin-server';
import {TRANSFER,type Line} from '@/lib/fin';
// ZARN Finance: books and their ledgers, transfers between books, categories, reports and bank statement imports.
// Admin-only, like the rest of Business. Entries themselves are added through /api/zarn/biz/file (they can carry a receipt).
const id=z.uuid(),day=z.iso.date(),money=z.number().min(0).max(1e12);
const book={name:z.string().trim().min(1,'Name the book.').max(80),kind:z.enum(['bank','cash','wallet','card','pos','other']),bank:z.string().trim().max(80).default(''),account_number:z.string().trim().max(40).default(''),
 currency:z.string().trim().min(3).max(4),opening_balance:z.number().min(-1e12).max(1e12),color:z.string().regex(/^#[0-9a-fA-F]{6}$/),note:z.string().trim().max(1000).default('')};
const importRow=z.object({date:day,description:z.string().trim().max(160),amount:z.number().positive().max(1e12),direction:z.enum(['in','out']),category:z.string().trim().max(60).default(''),ref:z.string().trim().max(200)});
const actions=z.discriminatedUnion('action',[
 z.object({action:z.literal('books')}),
 z.object({action:z.literal('book_save'),id:id.optional(),...book}),
 z.object({action:z.literal('book_archive'),id,archived:z.boolean()}),
 z.object({action:z.literal('book_delete'),id}),
 z.object({action:z.literal('book_order'),ids:z.array(id).max(200)}),
 z.object({action:z.literal('ledger'),id}),
 z.object({action:z.literal('overview')}),
 z.object({action:z.literal('transfer'),from:id,to:id,amount:money.refine(n=>n>0,'Enter the amount.'),to_amount:money.optional(),paid_on:day,note:z.string().trim().max(500).default('')}),
 z.object({action:z.literal('transfer_delete'),transfer_id:id}),
 z.object({action:z.literal('categories')}),
 z.object({action:z.literal('category_save'),id:id.optional(),direction:z.enum(['in','out']),name:z.string().trim().min(1,'Name the category.').max(60)}),
 z.object({action:z.literal('category_delete'),id}),
 z.object({action:z.literal('report'),from:day,to:day}),
 z.object({action:z.literal('import'),book_id:id,rows:z.array(importRow).min(1).max(5000)}),
 z.object({action:z.literal('import_undo'),book_id:id,refs:z.array(z.string().max(200)).min(1).max(5000)}),
]);
const fail=(error:string,status=400)=>Response.json({error},{status});
const r2=(n:number)=>Math.round(n*100)/100;
const notReady=()=>fail('Finance isn’t set up yet. The database update still needs to be applied.',503);
type Db=ReturnType<typeof serviceClient>;

// Every line in a book, oldest first with the running balance, then returned newest first.
async function ledger(db:Db,bookId:string|null){
 const [{data:bk},{data:ent,error},{data:pays},{data:people}]=await Promise.all([
  bookId?db.from('zarn_fin_books').select('id,opening_balance,currency').eq('id',bookId).then(r=>r):db.from('zarn_fin_books').select('id,opening_balance,currency'),
  (bookId?db.from('zarn_biz_entries').select('id,book_id,direction,title,amount,currency,paid_on,category,vendor,note,contact_id,bill_id,transfer_id,import_ref,tax_amount,file_name,created_at').eq('book_id',bookId):db.from('zarn_biz_entries').select('id,book_id,direction,title,amount,currency,paid_on,category,vendor,note,contact_id,bill_id,transfer_id,import_ref,tax_amount,file_name,created_at')).order('paid_on').order('created_at').limit(20000),
  (bookId?db.from('zarn_biz_payments').select('id,book_id,amount,paid_on,method,note,created_at,invoice_id,wht_amount,zarn_biz_invoices(number,currency,contact_id)').eq('book_id',bookId):db.from('zarn_biz_payments').select('id,book_id,amount,paid_on,method,note,created_at,invoice_id,wht_amount,zarn_biz_invoices(number,currency,contact_id)')).limit(20000),
  db.from('zarn_biz_contacts').select('id,name,company'),
 ]);
 const bks=(bk??[]) as {id:string;opening_balance:number;currency:string}[];
 if(error||(bookId&&!bks.length))return null;
 const cur0=bks[0]?.currency??'NGN';
 const who=new Map((people??[]).map(c=>[c.id,c.company||c.name]));
 const lines:Line[]=[
  ...(ent??[]).map(e=>({...e,amount:Number(e.amount),tax_amount:Number(e.tax_amount),wht_amount:0,source:'entry' as const,invoice_id:null,contact:e.contact_id?who.get(e.contact_id)??'':''} as Line)),
  ...(pays??[]).map(p=>{const inv=p.zarn_biz_invoices as unknown as {number:string;currency:string;contact_id:string}|null;
   return {id:p.id,source:'invoice',direction:'in',title:`Invoice ${inv?.number??''}`.trim(),amount:Number(p.amount),currency:inv?.currency??cur0,book_id:p.book_id,paid_on:p.paid_on,category:'Customer payment',vendor:'',note:[p.method,p.note].filter(Boolean).join(' · '),
    contact:inv?.contact_id?who.get(inv.contact_id)??'':'',contact_id:inv?.contact_id??null,invoice_id:p.invoice_id,bill_id:null,transfer_id:null,import_ref:null,tax_amount:0,wht_amount:Number(p.wht_amount??0),file_name:'',created_at:p.created_at} as Line;}),
 ].sort((a,b)=>a.paid_on.localeCompare(b.paid_on)||a.created_at.localeCompare(b.created_at));
 // Each book keeps its own running balance; lines outside any book get none.
 const bal=new Map(bks.map(b=>[b.id,Number(b.opening_balance)]));
 for(const l of lines){if(!l.book_id||!bal.has(l.book_id))continue;const v=bal.get(l.book_id)!+(l.direction==='in'?l.amount:-l.amount);bal.set(l.book_id,v);l.balance=r2(v);}
 return lines.reverse();
}

export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return fail('Invalid origin',403);
 const me=await zarnMember();if(!me)return fail('Sign in first.',401);
 if(me.account_type==='guest'||!me.zarnAdmin)return fail('Only admins can use Finance.',403);
 const parsed=actions.safeParse(await request.json().catch(()=>null));if(!parsed.success)return fail(parsed.error.issues[0]?.message||'Invalid request');
 const b=parsed.data,db=serviceClient();
 switch(b.action){
  case 'books':{
   const books=await loadBooks(db);if(!books)return notReady();
   return Response.json({books});
  }
  case 'book_save':{
   const {id:rowId,...v}=b,row={...v,currency:v.currency.toUpperCase(),opening_balance:r2(v.opening_balance)};
   if(rowId){
    const {data:cur}=await db.from('zarn_fin_books').select('currency').eq('id',rowId).maybeSingle();if(!cur)return fail('Book not found.',404);
    if(cur.currency!==row.currency){
     const [{count:e},{count:p}]=await Promise.all([db.from('zarn_biz_entries').select('id',{count:'exact',head:true}).eq('book_id',rowId),db.from('zarn_biz_payments').select('id',{count:'exact',head:true}).eq('book_id',rowId)]);
     if((e??0)+(p??0)>0)return fail('This book already has money in it, so its currency can’t change. Make a new book instead.');
    }
    const {error}=await db.from('zarn_fin_books').update(row).eq('id',rowId);
    return error?fail('Could not save the book.'):Response.json({ok:true,id:rowId});
   }
   const {count}=await db.from('zarn_fin_books').select('id',{count:'exact',head:true});
   const {data,error}=await db.from('zarn_fin_books').insert({...row,position:count??0,created_by:me.user_id}).select('id').single();
   return error?(error.code==='42P01'?notReady():fail('Could not save the book.')):Response.json({ok:true,id:data.id});
  }
  case 'book_archive':{
   const {error}=await db.from('zarn_fin_books').update({archived_at:b.archived?new Date().toISOString():null}).eq('id',b.id);
   return error?fail('Could not update the book.'):Response.json({ok:true});
  }
  case 'book_delete':{
   const [{count:e},{count:p}]=await Promise.all([db.from('zarn_biz_entries').select('id',{count:'exact',head:true}).eq('book_id',b.id),db.from('zarn_biz_payments').select('id',{count:'exact',head:true}).eq('book_id',b.id)]);
   if((e??0)+(p??0)>0)return fail('This book has entries in it. Archive it instead, or move its entries to another book first.');
   const {error}=await db.from('zarn_fin_books').delete().eq('id',b.id);
   return error?fail('Could not delete the book.'):Response.json({ok:true});
  }
  case 'book_order':{
   await Promise.all(b.ids.map((x,i)=>db.from('zarn_fin_books').update({position:i}).eq('id',x)));
   return Response.json({ok:true});
  }
  case 'ledger':{
   const lines=await ledger(db,b.id);if(!lines)return fail('Book not found.',404);
   const [books,{data:cats},{data:people}]=await Promise.all([loadBooks(db),db.from('zarn_fin_categories').select('id,direction,name').order('name'),db.from('zarn_biz_contacts').select('id,name,company').order('name')]);
   return Response.json({lines,books,categories:cats??[],contacts:(people??[]).map(c=>({id:c.id,name:c.company||c.name}))});
  }
  case 'overview':{
   const lines=await ledger(db,null);if(!lines)return notReady();
   const [books,{data:cats},{data:people}]=await Promise.all([loadBooks(db),db.from('zarn_fin_categories').select('id,direction,name').order('name'),db.from('zarn_biz_contacts').select('id,name,company').order('name')]);
   return Response.json({lines,books,categories:cats??[],contacts:(people??[]).map(c=>({id:c.id,name:c.company||c.name}))});
  }
  case 'transfer':{
   if(b.from===b.to)return fail('Pick two different books.');
   const {data:bks}=await db.from('zarn_fin_books').select('id,name,currency,archived_at').in('id',[b.from,b.to]);
   const from=bks?.find(x=>x.id===b.from),to=bks?.find(x=>x.id===b.to);
   if(!from||!to)return fail('Book not found.',404);if(from.archived_at||to.archived_at)return fail('One of those books is archived.');
   const toAmount=from.currency===to.currency?b.amount:b.to_amount;
   if(!toAmount||toAmount<=0)return fail(`Enter how much arrived in ${to.name} (${to.currency}).`);
   const t=crypto.randomUUID(),base={category:TRANSFER,paid_on:b.paid_on,note:b.note,transfer_id:t,created_by:me.user_id};
   const {error}=await db.from('zarn_biz_entries').insert([
    {...base,direction:'out',title:`To ${to.name}`,amount:r2(b.amount),currency:from.currency,book_id:from.id},
    {...base,direction:'in',title:`From ${from.name}`,amount:r2(toAmount),currency:to.currency,book_id:to.id},
   ]);
   return error?fail('Could not record the transfer.'):Response.json({ok:true});
  }
  case 'transfer_delete':{
   const {error}=await db.from('zarn_biz_entries').delete().eq('transfer_id',b.transfer_id);
   return error?fail('Could not delete the transfer.'):Response.json({ok:true});
  }
  case 'categories':{
   const [{data,error},{data:ent},{data:bills}]=await Promise.all([db.from('zarn_fin_categories').select('id,direction,name').order('name'),db.from('zarn_biz_entries').select('direction,category').is('transfer_id',null).limit(50000),db.from('zarn_bills').select('category')]);
   if(error)return notReady();
   const uses=new Map<string,number>();const k=(d:string,n:string)=>`${d}:${n.trim().toLowerCase()}`;
   for(const e of ent??[])uses.set(k(e.direction,e.category),(uses.get(k(e.direction,e.category))??0)+1);
   for(const x of bills??[])uses.set(k('out',x.category),(uses.get(k('out',x.category))??0)+1);
   return Response.json({categories:(data??[]).map(c=>({...c,uses:uses.get(k(c.direction,c.name))??0}))});
  }
  case 'category_save':{
   if(b.name.toLowerCase()===TRANSFER.toLowerCase())return fail('“Transfer” is kept for moves between books.');
   if(b.id){
    const {data:cur}=await db.from('zarn_fin_categories').select('direction,name').eq('id',b.id).maybeSingle();if(!cur)return fail('Category not found.',404);
    const {error}=await db.from('zarn_fin_categories').update({name:b.name}).eq('id',b.id);
    if(error)return fail(error.code==='23505'?'There’s already a category with that name.':'Could not save.');
    // Renaming carries through to everything filed under the old name.
    if(cur.name!==b.name){await db.from('zarn_biz_entries').update({category:b.name}).eq('direction',cur.direction).eq('category',cur.name);
     if(cur.direction==='out')await db.from('zarn_bills').update({category:b.name}).eq('category',cur.name);}
    return Response.json({ok:true});
   }
   const {error}=await db.from('zarn_fin_categories').insert({direction:b.direction,name:b.name});
   return error?fail(error.code==='23505'?'There’s already a category with that name.':'Could not save.'):Response.json({ok:true});
  }
  case 'category_delete':{
   // Entries keep the name they were filed under; it just stops being offered.
   const {error}=await db.from('zarn_fin_categories').delete().eq('id',b.id);
   return error?fail('Could not delete.'):Response.json({ok:true});
  }
  case 'report':{
   if(b.from>b.to)return fail('The start date is after the end date.');
   const [{data:ent,error},{data:pays},{data:invs},books]=await Promise.all([
    db.from('zarn_biz_entries').select('direction,amount,currency,paid_on,category,book_id,tax_amount,bill_id').is('transfer_id',null).gte('paid_on',b.from).lte('paid_on',b.to).limit(50000),
    db.from('zarn_biz_payments').select('amount,paid_on,book_id,wht_amount,invoice_id,zarn_biz_invoices(currency,subtotal,discount,tax_rate,total,contact_id)').gte('paid_on',b.from).lte('paid_on',b.to).limit(50000),
    db.from('zarn_biz_invoices').select('id,number,status,currency,issue_date,subtotal,discount,tax_rate,total,amount_paid,contact_id,zarn_biz_contacts(name,company)').neq('status','draft').neq('status','void').gte('issue_date',b.from).lte('issue_date',b.to).limit(10000),
    loadBooks(db),
   ]);
   if(error)return notReady();
   type Inv={currency:string;subtotal:number;discount:number;tax_rate:number;total:number;contact_id:string};
   const rows=[
    ...(ent??[]).map(e=>({direction:e.direction as 'in'|'out',amount:Number(e.amount),currency:e.currency,paid_on:e.paid_on,category:e.category||'Uncategorised',book_id:e.book_id,tax:Number(e.tax_amount),wht:0,bill:!!e.bill_id})),
    ...(pays??[]).map(p=>{const i=p.zarn_biz_invoices as unknown as Inv|null,total=Number(i?.total??0);
     // The VAT inside a payment is its share of the invoice's tax.
     const taxPart=total>0?Number(i!.tax_rate)/100*(Number(i!.subtotal)-Number(i!.discount))/total:0;
     return {direction:'in' as const,amount:Number(p.amount),currency:i?.currency??'NGN',paid_on:p.paid_on,category:'Customer payment',book_id:p.book_id,tax:r2((Number(p.amount)+Number(p.wht_amount??0))*taxPart),wht:Number(p.wht_amount??0),bill:false};}),
   ];
   const invoiced=(invs??[]).map(i=>{const c=i.zarn_biz_contacts as unknown as {name:string;company:string}|null;
    return {id:i.id,number:i.number,currency:i.currency,issue_date:i.issue_date,total:Number(i.total),paid:Number(i.amount_paid),tax:r2(Number(i.tax_rate)/100*(Number(i.subtotal)-Number(i.discount))),client:c?.company||c?.name||''};});
   return Response.json({rows,invoiced,books:books??[]});
  }
  case 'import':{
   const {data:bk}=await db.from('zarn_fin_books').select('id,currency,archived_at').eq('id',b.book_id).maybeSingle();
   if(!bk)return fail('Book not found.',404);if(bk.archived_at)return fail('That book is archived.');
   const refs=[...new Set(b.rows.map(r=>r.ref))];
   const seen=new Set<string>();
   for(let i=0;i<refs.length;i+=200){const {data}=await db.from('zarn_biz_entries').select('import_ref').eq('book_id',bk.id).in('import_ref',refs.slice(i,i+200));for(const r of data??[])seen.add(r.import_ref!);}
   const fresh=b.rows.filter(r=>{if(seen.has(r.ref))return false;seen.add(r.ref);return true;});
   for(let i=0;i<fresh.length;i+=500){
    const {error}=await db.from('zarn_biz_entries').insert(fresh.slice(i,i+500).map(r=>({direction:r.direction,title:r.description||(r.direction==='in'?'Money in':'Money out'),amount:r2(r.amount),currency:bk.currency,paid_on:r.date,category:r.category,book_id:bk.id,import_ref:r.ref,note:'From bank statement',created_by:me.user_id})));
    if(error)return fail(`Imported ${i} rows, then stopped: ${error.code==='42703'?'the database update still needs to be applied.':'could not save the rest.'}`,502);
   }
   return Response.json({ok:true,added:fresh.length,skipped:b.rows.length-fresh.length,refs:fresh.map(r=>r.ref)});
  }
  case 'import_undo':{
   // In slices, so the list of references never makes the request too long.
   let removed=0;
   for(let i=0;i<b.refs.length;i+=200){const part=b.refs.slice(i,i+200);
    const {data:rows}=await db.from('zarn_biz_entries').select('id,file_key').eq('book_id',b.book_id).in('import_ref',part);
    for(const r of rows??[])if(r.file_key)await deleteFile(r.file_key).catch(()=>{});
    const {error}=await db.from('zarn_biz_entries').delete().eq('book_id',b.book_id).in('import_ref',part);
    if(error)return fail(`Removed ${removed} rows, then stopped. Try again.`);removed+=rows?.length??0;}
   return Response.json({ok:true,removed});
  }
 }
}
