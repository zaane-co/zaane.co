import {z} from 'zod';
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {after} from 'next/server';
import {serviceClient} from '@/lib/supabase/server';
import {authority,currencies,money,pains,roles,scoreLead,sizes,startLabel,starts,type Currency} from '@/lib/zarn-site/qualify';
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const t=(max:number)=>z.string().trim().max(max);
const schema=z.object({
 name:t(80).min(1),email:z.email().max(120),company:t(120).min(1),site:t(200).regex(/^(https?:\/\/)?[\w-]+(\.[\w-]+)+/i),
 role:z.enum(roles as [string,...string[]]),authority:z.enum(authority.map(a=>a.v) as [string,...string[]]),size:z.enum(sizes as [string,...string[]]),
 currency:z.enum(currencies.map(c=>c.code) as [Currency,...Currency[]]),amount:z.string().trim().max(20),start:z.enum(starts.map(o=>o.v) as [string,...string[]]),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')),
 pains:z.array(z.enum(pains as [string,...string[]])).max(10).default([]),tools:t(200).default(''),phone:t(40).default(''),message:t(2000).default(''),hp:z.string().max(200).optional(),
});
// A signed handle for the lead a visitor is filling in, so later saves update that same lead and nobody can edit another.
const secret=()=>process.env.RATE_LIMIT_SALT||process.env.SUPABASE_SERVICE_ROLE_KEY!;
const sign=(id:string)=>`${id}.${createHmac('sha256',secret()).update('zarn-lead:'+id).digest('hex').slice(0,32)}`;
function leadFrom(token:unknown){
 if(typeof token!=='string')return null;const [id,mac]=token.split('.');
 if(!id||!mac||!/^[0-9a-f-]{36}$/i.test(id))return null;
 const want=sign(id).split('.')[1]!;return mac.length===want.length&&timingSafeEqual(Buffer.from(mac),Buffer.from(want))?id:null;
}
const loose=z.object({
 step:z.number().int().min(0).max(10).default(0),token:z.string().max(120).optional(),
 name:t(80).default(''),email:z.email().max(120),phone:t(40).default(''),company:t(120).default(''),site:t(200).default(''),
 role:t(60).default(''),authority:t(20).default(''),size:t(40).default(''),currency:t(3).default('NGN'),amount:t(20).default(''),start:t(10).default(''),date:t(10).default(''),
 pains:z.array(t(120)).max(10).default([]),tools:t(200).default(''),message:t(2000).default(''),
});
// Saves a request the visitor hasn't finished yet, as soon as there's a valid email. The CRM gets it even if they leave.
async function savePartial(request:Request,body:unknown){
 const p=loose.safeParse(body);if(!p.success)return Response.json({error:'Invalid request'},{status:400});
 const v=p.data,db=serviceClient(),id=leadFrom(v.token);
 const cur=currencies.find(c=>c.code===v.currency)?.code??'NGN',amount=Number(v.amount.replace(/[^0-9]/g,''));
 const rows:[string,string][]=[['Email',v.email],['Phone',v.phone],['Sounds familiar',v.pains.join('; ')],['Team size',v.size],['Role',v.role],['Signs off',authority.find(a=>a.v===v.authority)?.label??''],['Start',v.start?startLabel(v.start,v.date||undefined):''],['Budget',amount?money(cur,amount):''],['Company',v.company],['Website',v.site],['Tools today',v.tools]].filter((r):r is [string,string]=>!!r[1]);
 const record:Record<string,unknown>={name:v.name||v.email.split('@')[0],email:v.email,company:v.company,phone:v.phone,website:v.site,service_interested:'ZARN licence (unfinished)',budget_range:amount?money(cur,amount):'',
  message:`Unfinished ZARN demo request. They stopped at step ${Math.min(v.step+1,7)} of 7 and haven't sent it yet.\n\n${rows.map(([k,x])=>`${k}: ${x}`).join('\n')}${v.message?`\n\nTheir note:\n${v.message}`:''}`};
 try{
  if(id){
   // Only touch a lead this form made and that hasn't been finished since.
   const {data:row}=await db.from('leads').select('id,service_interested').eq('id',id).maybeSingle();
   if(row?.service_interested!=='ZARN licence (unfinished)')return Response.json({ok:true,token:v.token});
   let {error}=await db.from('leads').update(record).eq('id',id);
   if(error&&error.code==='PGRST204'){for(const c of ['phone','website'])delete record[c];({error}=await db.from('leads').update(record).eq('id',id));}
   if(error)throw error;return Response.json({ok:true,token:v.token});
  }
  const ip=request.headers.get('x-vercel-forwarded-for')||request.headers.get('x-real-ip')||'local';
  for(const tk of [v.email.toLowerCase(),ip]){
   const key=createHash('sha256').update(secret()+tk).digest('hex');
   const {data,error}=await db.rpc('consume_rate_limit',{bucket:key});
   if(error)throw error;if(!data)return Response.json({error:'Too many requests.'},{status:429});
  }
  record.source='website';
  let {data,error}=await db.from('leads').insert(record).select('id').single();
  if(error&&error.code==='PGRST204'){for(const c of ['phone','website','source'])delete record[c];({data,error}=await db.from('leads').insert(record).select('id').single());}
  if(error||!data)throw error;
  return Response.json({ok:true,token:sign(data.id)});
 }catch(e){console.error('ZARN partial save failed',e);return Response.json({error:'Could not save yet.'},{status:503});}
}
// ZARN licence demo requests. Saved as a lead in the Zaane CRM (they show up in ZARN and /admin), then emailed to the team.
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return Response.json({error:'Invalid origin'},{status:403});
 const raw=await request.text();if(raw.length>16000)return Response.json({error:'Your message is too long.'},{status:413});
 let body;try{body=JSON.parse(raw);}catch{return Response.json({error:'Invalid request'},{status:400});}
 if(body?.hp)return Response.json({ok:true});
 if(body?.mode==='partial')return savePartial(request,body);
 const p=schema.safeParse(body);
 if(!p.success){const k=p.error.issues[0]?.path[0];return Response.json({error:k==='site'?'Enter your company website, for example youragency.com.':k==='email'?'Enter a valid work email.':'Please answer every question marked with *.'},{status:400});}
 const v=p.data,amount=Number(v.amount.replace(/[^0-9]/g,''));
 if(!amount)return Response.json({error:'Enter your budget as a number, for example 5,000,000.'},{status:400});
 if(v.start==='date'&&!v.date)return Response.json({error:'Pick the date you want to start.'},{status:400});
 const lead=scoreLead({...v,amount,date:v.date||undefined}),who=authority.find(a=>a.v===v.authority)!.label,budget=money(v.currency,amount),when=startLabel(v.start,v.date||undefined);
 const rows:[string,string][]=[['Fit',`${lead.tag} (${lead.score}/9)`],['Sounds familiar',v.pains.length?v.pains.join('; '):'Not answered'],['Role',v.role],['Signs off',who],['Team size',v.size],['Budget',budget],['Start',when],['Tools today',v.tools||'Not given'],['Website',v.site],['Phone',v.phone||'Not given'],['Email',v.email+(lead.freeMail?' (personal address)':'')]];
 try{
  const db=serviceClient(),started=leadFrom(body?.token);
  const ip=request.headers.get('x-vercel-forwarded-for')||request.headers.get('x-real-ip')||'local';
  // A request saved while they were filling it in already used up its rate-limit check.
  if(!started)for(const token of [v.email.toLowerCase(),ip]){
   const key=createHash('sha256').update((process.env.RATE_LIMIT_SALT||process.env.SUPABASE_SERVICE_ROLE_KEY!)+token).digest('hex');
   const {data,error}=await db.rpc('consume_rate_limit',{bucket:key});
   if(error)throw error;if(!data)return Response.json({error:'Too many requests. Please try again in an hour or email hello@zaane.co.'},{status:429});
  }
  const brief=`ZARN licence request · ${lead.tag} (${lead.score}/9)\n\n${rows.map(([k,x])=>`${k}: ${x}`).join('\n')}${v.message?`\n\nTheir note:\n${v.message}`:''}`;
  const record:Record<string,unknown>={name:v.name,email:v.email,company:v.company,phone:v.phone,website:v.site,service_interested:'ZARN licence',budget_range:budget,message:brief,source:'website'};
  // Finish the lead saved along the way, or make a new one.
  const {data:prev}=started?await db.from('leads').select('id,service_interested').eq('id',started).maybeSingle():{data:null};
  const reuse=prev?.service_interested==='ZARN licence (unfinished)'?prev.id:null;
  if(reuse)delete record.source;
  const save=()=>reuse?db.from('leads').update(record).eq('id',reuse):db.from('leads').insert(record);
  let {error}=await save();
  // Older databases may lack an optional column; keep the lead rather than lose it.
  if(error&&error.code==='PGRST204'){for(const c of ['phone','website','source'])delete record[c];({error}=await save());}
  if(error)throw error;
  if(process.env.RESEND_API_KEY)after(async()=>{
   try{
    const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({
     from:process.env.RESEND_FROM,to:[process.env.LEAD_NOTIFICATION_EMAIL||'hello@zaane.co'],reply_to:v.email,
     subject:`[${lead.tag}] ZARN licence request: ${v.company}`,
     text:`${v.name} <${v.email}>\n${v.company}\n\n${brief}\n\nIt's saved as a lead in ZARN and /admin.`,
     html:`<div style="font-family:system-ui,sans-serif;max-width:560px"><h2 style="margin:0 0 4px">ZARN licence request</h2><p style="margin:0 0 16px;color:#666">${esc(v.name)} at ${esc(v.company)}</p><table style="border-collapse:collapse">${rows.map(([k,x])=>`<tr><td style="padding:6px 16px 6px 0;color:#666;vertical-align:top">${esc(k)}</td><td style="padding:6px 0">${esc(x)}</td></tr>`).join('')}</table>${v.message?`<p style="margin:16px 0 0;white-space:pre-wrap">${esc(v.message)}</p>`:''}<p style="margin:20px 0 0;color:#666;font-size:13px">Saved as a lead in ZARN and /admin.</p></div>`,
    })});
    if(!r.ok)console.error('ZARN lead saved; email failed:',r.status);
    // A copy for the person who asked, so they know what happens next.
    const first=v.name.split(/\s+/)[0]!,team=process.env.LEAD_NOTIFICATION_EMAIL||'hello@zaane.co';
    const next=lead.below?'We’ll read your details and reply within 48 hours with an honest answer on whether ZARN fits your budget right now.':'Someone from our team will email you a meeting link within 48 hours. The demo takes about 30 minutes.';
    const c=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${process.env.RESEND_API_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({
     from:process.env.RESEND_FROM,to:[v.email],reply_to:team,subject:'We got your ZARN demo request',
     text:`Hi ${first},\n\nThanks for asking about ZARN. Your request is in.\n\n${next}\n\nWhat you sent us:\nCompany: ${v.company}\nTeam size: ${v.size}\nBudget: ${budget}\nStart: ${when}\n\nIf anything changes, just reply to this email.\n\nThe Zaane team\nzaane.co/products/zarn`,
     html:`<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;color:#0e0b0a"><div style="display:inline-block;background:#0e0b0a;color:#fff;font:600 14px/1 ui-monospace,monospace;letter-spacing:.12em;padding:8px 10px;border-radius:4px">ZARN</div><h2 style="margin:24px 0 8px;font-weight:500">Thanks, ${esc(first)}. Your request is in.</h2><p style="margin:0 0 16px;line-height:1.6;color:#444">${esc(next)}</p><table style="border-collapse:collapse;margin:8px 0 20px;font-size:14px">${[['Company',v.company],['Team size',v.size],['Budget',budget],['Start',when]].map(([k,x])=>`<tr><td style="padding:5px 16px 5px 0;color:#777">${k}</td><td style="padding:5px 0">${esc(x)}</td></tr>`).join('')}</table><p style="margin:0 0 24px;line-height:1.6;color:#444">If anything changes, just reply to this email and it comes straight to us.</p><p style="margin:0;color:#777;font-size:13px">The Zaane team · <a href="https://zaane.co/products/zarn" style="color:#777">zaane.co/products/zarn</a></p></div>`,
    })});
    if(!c.ok)console.error('ZARN lead saved; confirmation email failed:',c.status);
   }catch{console.error('ZARN lead saved; email service unavailable.');}
  });
  return Response.json({ok:true});
 }catch(e){console.error('ZARN licence request failed',e);return Response.json({error:'We could not send your request. Please try again or email hello@zaane.co.'},{status:503});}
}
