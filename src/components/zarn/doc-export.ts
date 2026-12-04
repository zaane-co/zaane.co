'use client';
// Downloads for docs: a real PDF made in the browser (paged at US Letter, 1-inch margins) and a Word file from the server.
const safe=(t:string)=>(t||'Untitled').replace(/[\\/:*?"<>|]+/g,' ').trim()||'Untitled';
export async function downloadPdf(title:string,html:string){
 const mod=await import('html2pdf.js');const html2pdf=(mod as unknown as {default:typeof mod.default}).default??mod;
 const box=document.createElement('div');
 box.className='zg-export';
 box.innerHTML=html.replace(/<hr[^>]*data-page-break[^>]*>/gi,'<div class="html2pdf__page-break"></div>');
 box.style.cssText='width:624px;font-family:Inter,Arial,sans-serif;font-size:11pt;line-height:1.5;color:#1f1f1f;background:#fff';
 document.body.appendChild(box);
 try{
  await (html2pdf as unknown as ()=>{set:(o:object)=>{from:(el:HTMLElement)=>{save:()=>Promise<void>}}})().set({
   margin:[0.75,0.75,0.75,0.75],filename:`${safe(title)}.pdf`,image:{type:'jpeg',quality:0.95},html2canvas:{scale:2,useCORS:true,backgroundColor:'#ffffff'},
   jsPDF:{unit:'in',format:'letter',orientation:'portrait'},pagebreak:{mode:['css','legacy'],avoid:['img','tr','h1','h2','h3','li','blockquote','pre']}}).from(box).save();
 }finally{box.remove();}
}
export function downloadDocx(id:string){const a=document.createElement('a');a.href=`/api/zarn/docs/export?id=${id}`;a.click();}
