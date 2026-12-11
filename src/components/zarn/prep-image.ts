'use client';
// Images are uploaded exactly as picked, so whoever downloads them gets the original file (JPG stays JPG, PNG stays PNG).
// Two exceptions, both saved as JPG, which every device opens: iPhone HEIC photos (most browsers can't show them), and an
// image over `maxBytes` when the upload has a size cap.
const isHeic=(f:File)=>/hei[cf]/i.test(f.type)||/\.hei[cf]$/i.test(f.name);
export async function prepImage(raw:File,maxBytes?:number):Promise<File>{
 if(!raw.type.startsWith('image/')&&!isHeic(raw))return raw;
 if(raw.type==='image/gif'||raw.type==='image/svg+xml')return raw;
 const heic=isHeic(raw);
 if(!heic&&(!maxBytes||raw.size<=maxBytes))return raw;
 let bmp:ImageBitmap;try{bmp=await createImageBitmap(raw);}catch{return raw;}
 const name=`${raw.name.replace(/\.[^.]+$/,'')||'image'}.jpg`,limit=maxBytes??Infinity;
 let edge=Math.max(bmp.width,bmp.height),quality=0.92;
 try{
  for(let i=0;i<8;i++){
   const s=Math.min(1,edge/Math.max(bmp.width,bmp.height)),cv=document.createElement('canvas');
   cv.width=Math.round(bmp.width*s);cv.height=Math.round(bmp.height*s);
   const ctx=cv.getContext('2d')!;ctx.fillStyle='#fff';ctx.fillRect(0,0,cv.width,cv.height);ctx.drawImage(bmp,0,0,cv.width,cv.height);
   const blob=await new Promise<Blob|null>(r=>cv.toBlob(r,'image/jpeg',quality));
   if(!blob)break;
   if(blob.size<=limit)return new File([blob],name,{type:'image/jpeg'});
   quality=Math.max(0.7,quality-0.07);edge=Math.round(Math.min(edge,2560)*0.85);
  }
 }finally{bmp.close();}
 throw new Error(`${raw.name} is too large to upload here.`);
}
