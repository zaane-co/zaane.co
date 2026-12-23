'use client';
import {useEffect,useState} from 'react';
import {X} from 'lucide-react';

// Tap any case study image (img[data-zoom]) to open it full screen.
// Tap the image again to see it at full size and pan around; pinch zoom works too.
export function ImageZoom(){
 const [src,setSrc]=useState<string|null>(null);
 const [full,setFull]=useState(false);
 useEffect(()=>{
  const onClick=(e:MouseEvent)=>{const t=e.target as HTMLElement;if(t instanceof HTMLImageElement&&t.dataset.zoom!==undefined){setFull(false);setSrc(t.currentSrc||t.src);}};
  document.addEventListener('click',onClick);
  return ()=>document.removeEventListener('click',onClick);
 },[]);
 useEffect(()=>{
  if(!src)return;
  const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')setSrc(null);};
  document.addEventListener('keydown',onKey);
  const prev=document.body.style.overflow;document.body.style.overflow='hidden';
  return ()=>{document.removeEventListener('keydown',onKey);document.body.style.overflow=prev;};
 },[src]);
 if(!src)return null;
 return <div className={`iz${full?' iz-full':''}`} role="dialog" aria-modal="true" aria-label="Image viewer" onClick={e=>{if(e.target===e.currentTarget)setSrc(null);}}>
  <button type="button" className="iz-close" aria-label="Close" onClick={()=>setSrc(null)}><X/></button>
  {/* eslint-disable-next-line @next/next/no-img-element */}
  <img src={src} alt="" onClick={()=>setFull(f=>!f)}/>
 </div>;
}
