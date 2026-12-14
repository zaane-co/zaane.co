'use client';
import {letterheadInfo,type Letterhead} from './letterheads';
// Downloads for docs: a real PDF made in the browser (paged at US Letter, 1-inch margins) and a Word file from the server.
const safe=(t:string)=>(t||'Untitled').replace(/[\\/:*?"<>|]+/g,' ').trim()||'Untitled';
type Pdf={internal:{getNumberOfPages:()=>number};setPage:(n:number)=>void;addImage:(d:string,f:string,x:number,y:number,w:number,h:number)=>void};
type Worker={set:(o:object)=>Worker;from:(el:HTMLElement)=>Worker;toPdf:()=>Worker;get:(k:string)=>Worker;then:(f:(v:Pdf)=>void)=>Worker;save:()=>Promise<void>};
// The letterhead foot as a transparent picture the size of a US Letter page (816 x 1056 css px, drawn at 2x).
async function footPicture(src:string){
 const img=new Image();img.src=src;
 await new Promise<void>((ok,no)=>{img.onload=()=>ok();img.onerror=()=>no(new Error('foot'));});
 const c=document.createElement('canvas');c.width=1632;c.height=2112;
 c.getContext('2d')?.drawImage(img,0,0,1632,2160);
 return c.toDataURL('image/png');
}
export async function downloadPdf(title:string,html:string,letterhead?:Letterhead|null){
 const mod=await import('html2pdf.js');const html2pdf=(mod as unknown as {default:typeof mod.default}).default??mod;
 const info=letterheadInfo(letterhead);
 const box=document.createElement('div');
 box.className='zg-export';
 box.innerHTML=html.replace(/<hr[^>]*data-page-break[^>]*>/gi,'<div class="html2pdf__page-break"></div>');
 box.style.cssText='width:624px;font-family:Inter,Arial,sans-serif;font-size:11pt;line-height:1.5;color:#1f1f1f;background:#fff';
 document.body.appendChild(box);
 try{
  const foot=info?await footPicture(info.page):null;
  // With a letterhead the margins match the editor (1 inch, and room at the bottom for the foot) so the text never meets it.
  let w=(html2pdf as unknown as ()=>Worker)().set({
   margin:info?[1,1,info.margin/96,1]:[0.75,0.75,0.75,0.75],filename:`${safe(title)}.pdf`,image:{type:'jpeg',quality:0.95},html2canvas:{scale:2,useCORS:true,backgroundColor:'#ffffff'},
   jsPDF:{unit:'in',format:'letter',orientation:'portrait'},pagebreak:{mode:['css','legacy'],avoid:['img','tr','h1','h2','h3','li','blockquote','pre']}}).from(box);
  if(foot)w=w.toPdf().get('pdf').then(pdf=>{for(let i=1;i<=pdf.internal.getNumberOfPages();i++){pdf.setPage(i);pdf.addImage(foot,'PNG',0,0,8.5,11);}});
  await w.save();
 }finally{box.remove();}
}
export function downloadDocx(id:string){const a=document.createElement('a');a.href=`/api/zarn/docs/export?id=${id}`;a.click();}
