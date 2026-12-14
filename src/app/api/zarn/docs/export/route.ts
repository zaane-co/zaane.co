import HTMLtoDOCX from '@turbodocx/html-to-docx';
import {serviceClient,sessionClient} from '@/lib/supabase/server';
import {zarnMember} from '@/lib/zarn-server';
import {FOOT_LINES,letterheadOf} from '@/components/zarn/letterheads';
// Download a doc as a real Word file (.docx). Anyone who can open the doc can download it.
export const runtime='nodejs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail=(error:string,status=400)=>Response.json({error},{status});
export async function GET(request:Request){
 const me=await zarnMember();if(!me)return fail('Sign in first.',401);
 const id=new URL(request.url).searchParams.get('id')??'';if(!uuid.test(id))return fail('Invalid request');
 const ses=await sessionClient();const {data:role}=await ses.rpc('zarn_doc_role',{d:id});if(!role)return fail('Not found.',404);
 const {data:doc}=await serviceClient().from('zarn_docs').select('title,content,kind,letterhead').eq('id',id).maybeSingle();
 if(!doc||doc.kind!=='doc')return fail('Not found.',404);
 const title=(doc.title||'Untitled').replace(/[\\/:*?"<>|\r\n]+/g,' ').trim()||'Untitled';
 // Page breaks inserted in ZARN become real page breaks in Word; images from inside ZARN are left out (Word can't reach them).
 const html=String(doc.content||'<p></p>').replace(/<hr[^>]*data-page-break[^>]*>/gi,'<div class="page-break" style="page-break-after: always;"></div>').replace(/<img[^>]+src=["']\/[^"']*["'][^>]*>/gi,'');
 // A letterhead puts its address in the Word footer on every page (the coloured shapes are pictures, which Word can't reach).
 const lh=letterheadOf(doc.letterhead),foot=lh?`<p style="text-align: right; color: #52525b; font-size: 9pt">${FOOT_LINES[lh].join('<br>')}</p>`:undefined;
 try{
  const out=await HTMLtoDOCX(`<!doctype html><html><body>${html}</body></html>`,null,{title,font:'Arial',fontSize:22,margins:{top:1440,right:1440,bottom:1440,left:1440},pageNumber:!lh,footer:true},foot);
  const body=out instanceof ArrayBuffer?out:Buffer.from(out as unknown as Uint8Array);
  return new Response(new Blob([body as BlobPart]),{headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','Content-Disposition':`attachment; filename*=UTF-8''${encodeURIComponent(title)}.docx`,'Cache-Control':'private, no-store'}});
 }catch{return fail('Could not make the Word file.',500);}
}
