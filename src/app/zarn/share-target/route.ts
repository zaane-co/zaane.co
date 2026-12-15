// Fallback for the Share target: the service worker normally takes the shared files and text before the request gets here.
// If it did not (first visit, or not installed yet), keep the text and link so the Share screen can still offer to save them.
export async function POST(request:Request){
 const form=await request.formData().catch(()=>null);
 const get=(k:string)=>{const v=form?.get(k);return typeof v==='string'?v.slice(0,4000):'';};
 const q=new URLSearchParams({title:get('title'),text:get('text'),url:get('url')});
 const files=form?form.getAll('files').filter(f=>typeof f!=='string').length:0;
 if(files)q.set('lost',String(files));
 return Response.redirect(new URL(`/zarn/share?${q}`,request.url),303);
}
