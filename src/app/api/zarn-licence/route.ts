import {z} from 'zod';
import {createHash} from 'node:crypto';
import {after} from 'next/server';
import {serviceClient} from '@/lib/supabase/server';
import {authority,budgets,roles,scoreLead,sizes,timelines} from '@/lib/zarn-site/qualify';
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const t=(max:number)=>z.string().trim().max(max);
const schema=z.object({
 name:t(80).min(1),email:z.email().max(120),company:t(120).min(1),site:t(200).regex(/^(https?:\/\/)?[\w-]+(\.[\w-]+)+/i),
 role:z.enum(roles as [string,...string[]]),authority:z.enum(authority.map(a=>a.v) as [string,...string[]]),size:z.enum(sizes as [string,...string[]]),
 budget:z.enum(budgets.map(b=>b.label) as [string,...string[]]),timeline:z.enum(timelines as [string,...string[]]),
 tools:t(200).default(''),phone:t(40).default(''),message:t(2000).default(''),hp:z.string().max(200).optional(),
});
// ZARN licence demo requests. Saved as a lead in the Zaane CRM (they show up in ZARN and /admin), then emailed to the team.
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return Response.json({error:'Invalid origin'},{status:403});
 const raw=await request.text();if(raw.length>16000)return Response.json({error:'Your message is too long.'},{status:413});
 let body;try{body=JSON.parse(raw);}catch{return Response.json({error:'Invalid request'},{status:400});}
 if(body?.hp)return Response.json({ok:true});
 const p=schema.safeParse(body);
 if(!p.success){const k=p.error.issues[0]?.path[0];return Response.json({error:k==='site'?'Enter your company website, for example youragency.com.':k==='email'?'Enter a valid work email.':'Please answer every question marked with *.'},{status:400});}
 const v=p.data,lead=scoreLead(v),who=authority.find(a=>a.v===v.authority)!.label;
 const rows:[string,string][]=[['Fit',`${lead.tag} (${lead.score}/9)`],['Role',v.role],['Signs off',who],['Team size',v.size],['Budget',v.budget],['Timeline',v.timeline],['Tools today',v.tools||'Not given'],['Website',v.site],['Phone',v.phone||'Not given'],['Email',v.email+(lead.freeMail?' (personal address)':'')]];
 try{
  const db=serviceClient();
  const ip=request.headers.get('x-vercel-forwarded-for')||request.headers.get('x-real-ip')||'local';
  for(const token of [v.email.toLowerCase(),ip]){
   const key=createHash('sha256').update((process.env.RATE_LIMIT_SALT||process.env.SUPABASE_SERVICE_ROLE_KEY!)+token).digest('hex');
   const {data,error}=await db.rpc('consume_rate_limit',{bucket:key});
   if(error)throw error;if(!data)return Response.json({error:'Too many requests. Please try again in an hour or email hello@zaane.co.'},{status:429});
  }
  const brief=`ZARN licence request · ${lead.tag} (${lead.score}/9)\n\n${rows.map(([k,x])=>`${k}: ${x}`).join('\n')}${v.message?`\n\nTheir note:\n${v.message}`:''}`;
  const record:Record<string,unknown>={name:v.name,email:v.email,company:v.company,phone:v.phone||null,website:v.site,service_interested:'ZARN licence',budget_range:v.budget,message:brief,source:'website'};
  let {error}=await db.from('leads').insert(record);
  // Older databases may lack an optional column; keep the lead rather than lose it.
  if(error&&error.code==='PGRST204'){for(const c of ['phone','website','source'])delete record[c];({error}=await db.from('leads').insert(record));}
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
   }catch{console.error('ZARN lead saved; email service unavailable.');}
  });
  return Response.json({ok:true});
 }catch(e){console.error('ZARN licence request failed',e);return Response.json({error:'We could not send your request. Please try again or email hello@zaane.co.'},{status:503});}
}
