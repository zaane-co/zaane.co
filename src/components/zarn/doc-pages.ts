'use client';
import {Extension,Node,mergeAttributes} from '@tiptap/core';
import {Plugin,PluginKey} from '@tiptap/pm/state';
import {Decoration,DecorationSet,type EditorView} from '@tiptap/pm/view';

// Docs laid out as real pages (US Letter at 96 dpi, 1-inch margins). When a block would run past the bottom margin it moves
// to the top of the next page; a block taller than a page (a big table) is left to run on. Pages show in "Pages" view only.
export const PAGE={h:1056,gap:24,m:96};
const key=new PluginKey<DecorationSet>('zarnPages');

// "Insert page break": a line that starts a new page, here, in the PDF and in Word.
export const PageBreak=Node.create({
 name:'pageBreak',group:'block',atom:true,selectable:true,
 parseHTML(){return [{tag:'hr[data-page-break]',priority:60}];},
 renderHTML({HTMLAttributes}){return ['hr',mergeAttributes(HTMLAttributes,{'data-page-break':'','class':'zg-break'})];},
 addKeyboardShortcuts(){return {'Mod-Enter':()=>this.editor.commands.insertContent({type:this.name})};},
});

function layout(view:EditorView){
 const decos:Decoration[]=[],page=view.dom.closest('.zg-page') as HTMLElement|null;
 if(!page?.classList.contains('is-paged')){if(page)page.style.minHeight='';return decos;}
 const step=PAGE.h+PAGE.gap,bottom=PAGE.h-PAGE.m,room=PAGE.h-2*PAGE.m;
 const starts:number[]=[];view.state.doc.forEach((_n,off)=>{starts.push(off);});
 const f=(view.dom.offsetWidth||624)/624;
 let i=0,removed=0,shift=0,end=0,forceNext=false;
 for(const el of Array.from(view.dom.children) as HTMLElement[]){
  if(el.classList.contains('zg-pgap')){removed+=el.offsetHeight/f;continue;}
  const pos=starts[i++];if(pos===undefined)break;
  const top=PAGE.m+el.offsetTop/f-removed+shift,h=el.offsetHeight/f,k=Math.floor(top/step);
  let gap=0;
  if(forceNext&&top>k*step+PAGE.m)gap=(k+1)*step+PAGE.m-top;
  else if(top+h>k*step+bottom&&h<=room)gap=(k+1)*step+PAGE.m-top;
  else if(top%step>bottom)gap=(k+1)*step+PAGE.m-top;
  if(gap>0){const mt=parseFloat(getComputedStyle(el).marginTop)||0;if(gap>mt)gap-=mt;}
  if(gap>0){shift+=gap;const g=Math.round(gap);decos.push(Decoration.widget(pos,()=>{const d=document.createElement('div');d.className='zg-pgap';d.style.height=`${g}px`;d.contentEditable='false';return d;},{side:-1,key:`g${pos}:${g}`}));}
  forceNext=el.matches('hr[data-page-break]');
  end=top+gap+h;
 }
 const pages=Math.max(1,Math.floor(end/step)+1);
 page.style.minHeight=`${pages*step-PAGE.gap}px`;
 return decos;
}

export const Pages=Extension.create({name:'zarnPages',addProseMirrorPlugins(){
 return [new Plugin({key,
  state:{init:()=>DecorationSet.empty,apply(tr,old){const next=tr.getMeta(key) as DecorationSet|undefined;return next??old.map(tr.mapping,tr.doc);}},
  props:{decorations(s){return key.getState(s);}},
  view(view){
   let raf=0,sig='';
   const run=()=>{raf=0;const d=layout(view);const s=d.map(x=>(x.spec as {key:string}).key).join('|');if(s===sig)return;sig=s;view.dispatch(view.state.tr.setMeta(key,DecorationSet.create(view.state.doc,d)).setMeta('addToHistory',false));};
   const later=()=>{if(!raf)raf=requestAnimationFrame(run);};
   const ro=new ResizeObserver(later);ro.observe(view.dom);
   const page=view.dom.closest('.zg-page');const mo=page?new MutationObserver(later):null;mo?.observe(page!,{attributes:true,attributeFilter:['class','style']});
   later();
   return {update:later,destroy(){ro.disconnect();mo?.disconnect();if(raf)cancelAnimationFrame(raf);}};
  }})];
}});
