'use client';
import {Linkify,hasUrl} from './SmartLink';
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {ArrowDown,ArrowUp,ExternalLink,FileText,GripVertical,Mic,Trash2} from 'lucide-react';
import {fmtDuration,fmtSize,isImage,parseCheck,hasCheck} from '@/lib/zarn-notes';
import {buildBody,moveAtt,parseBody,slotLines,stepAtt,type Att} from '@/lib/zarn-note-blocks';
import type {Clip,Doc} from './note-media';

export type BodyApi={toggleChecklist:()=>void;caret:()=>{slot:number;offset:number};focusEnd:()=>void};
type Ind={kind:'slot';slot:number;line:number;y:number}|{kind:'att';i:number;after:boolean;slot:number;line:number};

// Where, between the logical lines of a text block, a drop at this height would land. The textarea's own line wrapping is measured with a
// hidden copy, so a long wrapped paragraph still counts as one line.
function boundary(el:HTMLTextAreaElement|HTMLElement,clientY:number){
 let tops:number[];
 if(el instanceof HTMLTextAreaElement){
  const lines=slotLines(el.value);if(!lines.length)return {line:0,y:0};
  const cs=getComputedStyle(el),doc=el.ownerDocument,m=doc.createElement('div');
  Object.assign(m.style,{position:'absolute',visibility:'hidden',left:'-9999px',top:'0',whiteSpace:'pre-wrap',overflowWrap:'anywhere',boxSizing:'border-box',width:`${el.clientWidth}px`,fontFamily:cs.fontFamily,fontSize:cs.fontSize,fontWeight:cs.fontWeight,letterSpacing:cs.letterSpacing,lineHeight:cs.lineHeight,padding:cs.padding});
  for(const l of lines){const d=doc.createElement('div');d.textContent=l===''?'​':l;m.appendChild(d);}
  doc.body.appendChild(m);
  tops=Array.from(m.children).map(c=>(c as HTMLElement).offsetTop);tops.push(m.scrollHeight-(parseFloat(cs.paddingBottom)||0));
  m.remove();
 }else{
  const kids=Array.from(el.children) as HTMLElement[];if(!kids.length)return {line:0,y:0};
  tops=kids.map(k=>k.offsetTop);const l=kids[kids.length-1]!;tops.push(l.offsetTop+l.offsetHeight);
 }
 const rel=clientY-el.getBoundingClientRect().top;let best=0;
 for(let k=1;k<tops.length;k++)if(Math.abs(tops[k]!-rel)<Math.abs(tops[best]!-rel))best=k;
 return {line:best,y:tops[best]!};
}

function Slot({value,readOnly,placeholder,preview,last,empty,setRef,onChange,onTrack,onKey,onFocus,onBlur,onPaste,onOpen,onTick,onOver,onDrop}:{value:string;readOnly:boolean;placeholder:string;preview:boolean;last:boolean;empty:boolean;setRef:(el:HTMLTextAreaElement|null)=>void;onChange:(v:string)=>void;onTrack:(el:HTMLTextAreaElement)=>void;onKey:(e:React.KeyboardEvent<HTMLTextAreaElement>)=>void;onFocus:()=>void;onBlur:()=>void;onPaste:(e:React.ClipboardEvent<HTMLTextAreaElement>)=>void;onOpen:()=>void;onTick:(line:number)=>void;onOver:(e:React.DragEvent,el:HTMLElement|null)=>void;onDrop:(e:React.DragEvent,el:HTMLElement|null)=>void}){
 const ta=useRef<HTMLTextAreaElement|null>(null),rd=useRef<HTMLDivElement|null>(null),box=useRef<HTMLDivElement|null>(null);
 // The box grows with its text, so the whole note scrolls as one page.
 useLayoutEffect(()=>{
  const t=ta.current;if(!t)return;
  const fit=()=>{t.style.height='0px';t.style.height=`${t.scrollHeight}px`;};
  fit();const ro=new ResizeObserver(fit);ro.observe(t);return()=>ro.disconnect();
 },[value,preview]);
 const target=()=>preview?rd.current:ta.current;
 return <div ref={box} className={`zno-slot${last?' is-last':''}${empty?' is-empty':''}`} onDragOver={e=>onOver(e,target())} onDrop={e=>onDrop(e,target())}
  onClick={e=>{if(e.target===box.current&&!readOnly)ta.current?.focus();}}>
  {preview&&<div ref={rd} className="zno-render" onClick={e=>{if(!(e.target as HTMLElement).closest('a'))onOpen();}} aria-label="Note">
   {value.split('\n').map((l,i)=>{const c=parseCheck(l);return c
    ?<div key={i} className={`zno-check${c.done?' is-done':''}`}><input type="checkbox" checked={c.done} disabled={readOnly} aria-label={c.text||'Item'} onClick={e=>e.stopPropagation()} onChange={()=>onTick(i)}/><span>{c.text?<Linkify text={c.text}/>:' '}</span></div>
    :<p key={i}>{l?<Linkify text={l}/>:' '}</p>;})}
  </div>}
  <textarea ref={el=>{ta.current=el;setRef(el);}} className={`zno-write${preview?' is-hidden':''}`} rows={1} value={value} maxLength={8000} readOnly={readOnly} placeholder={placeholder} aria-label="Note"
   onChange={e=>{onChange(e.target.value);onTrack(e.currentTarget);}} onSelect={e=>onTrack(e.currentTarget)} onKeyUp={e=>onTrack(e.currentTarget)} onClick={e=>onTrack(e.currentTarget)}
   onFocus={e=>{onTrack(e.currentTarget);onFocus();}} onBlur={onBlur} onKeyDown={onKey} onPaste={onPaste}/>
 </div>;
}

function AttBlock({att,index,clip,doc,loaded,canEdit,dragging,ind,canUp,canDown,onGrab,onEnd,onOver,onDrop,onStep,onRemove}:{att:Att;index:number;clip?:Clip;doc?:Doc;loaded:boolean;canEdit:boolean;dragging:boolean;ind:'before'|'after'|null;canUp:boolean;canDown:boolean;onGrab:(e:React.DragEvent,el:HTMLElement|null)=>void;onEnd:()=>void;onOver:(e:React.DragEvent,el:HTMLElement|null)=>void;onDrop:(e:React.DragEvent)=>void;onStep:(d:-1|1)=>void;onRemove:()=>void}){
 const box=useRef<HTMLDivElement|null>(null);
 const missing=loaded&&!clip&&!doc;
 return <div ref={box} className={`zno-att${dragging?' is-dragging':''}${ind?` drop-${ind}`:''}`} data-att={index} onDragOver={e=>onOver(e,box.current)} onDrop={onDrop}>
  {canEdit&&<span className="zno-grip" draggable title="Drag to move" aria-label="Drag to move" onDragStart={e=>onGrab(e,box.current)} onDragEnd={onEnd}><GripVertical size={16}/></span>}
  {att.kind==='voice'
   ?<>{<Mic size={15} className="zno-att-icon" aria-hidden/>}
     {clip?(clip.url?<audio controls preload="metadata" src={clip.url} aria-label={`Voice note, ${fmtDuration(clip.duration_s)}`}/>:<span className="zno-clip-miss">Reopen the note to play this.</span>):<span className="zno-clip-miss">{missing?'This recording is unavailable.':'Loading recording…'}</span>}
     {clip&&<small>{fmtDuration(clip.duration_s)}</small>}</>
   :doc
    ?<>{doc.url&&isImage(doc.mime)
      ?<a href={doc.url} target="_blank" rel="noopener noreferrer" className="zno-file-thumb" aria-label={`Open ${doc.name}`}>
       {/* eslint-disable-next-line @next/next/no-img-element */}
       <img src={doc.url} alt="" loading="lazy"/></a>
      :<span className="zno-file-icon" aria-hidden><FileText size={18}/></span>}
      <span className="zno-file-name"><b title={doc.name}>{doc.name}</b><small>{fmtSize(doc.size_bytes)}</small></span>
      {doc.url&&<a className="zp-icon-btn" href={doc.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${doc.name}`} title="Open"><ExternalLink size={15}/></a>}</>
    :<span className="zno-clip-miss">{missing?'This file is unavailable.':'Loading file…'}</span>}
  {canEdit&&<span className="zno-att-ctl">
   <button type="button" className="zp-icon-btn" aria-label="Move up" title="Move up" disabled={!canUp} onClick={()=>onStep(-1)}><ArrowUp size={14}/></button>
   <button type="button" className="zp-icon-btn" aria-label="Move down" title="Move down" disabled={!canDown} onClick={()=>onStep(1)}><ArrowDown size={14}/></button>
   <button type="button" className="zp-icon-btn" aria-label="Remove" title="Remove" onClick={onRemove}><Trash2 size={14}/></button>
  </span>}
 </div>;
}

// The body of a note: text, with recordings and files sitting between the lines. Drag one by its grip, or use the arrows, to move it up or down.
export default function NoteBody({body,readOnly,clips,docs,loaded,onBody,onRemove,onFiles,apiRef}:{body:string;readOnly:boolean;clips:Record<string,Clip>;docs:Record<string,Doc>;loaded:boolean;onBody:(b:string)=>void;onRemove:(a:Att)=>void;onFiles:(f:File[])=>void;apiRef:React.MutableRefObject<BodyApi|null>}){
 const model=useMemo(()=>parseBody(body),[body]);
 const refs=useRef<(HTMLTextAreaElement|null)[]>([]),caret=useRef<{slot:number;offset:number}|null>(null);
 const [editing,setEditing]=useState<number|null>(null),[from,setFrom]=useState<number|null>(null),[ind,setInd]=useState<Ind|null>(null);
 const lastIdx=model.texts.length-1;
 const setText=(i:number,v:string)=>onBody(buildBody({...model,texts:model.texts.map((t,k)=>k===i?v:t)}));
 const track=(i:number)=>(el:HTMLTextAreaElement)=>{caret.current={slot:i,offset:el.selectionStart};};
 const caretTo=(el:HTMLTextAreaElement,at:number)=>setTimeout(()=>{el.focus();el.setSelectionRange(at,at);},0);
 const lineAt=(v:string,s:number)=>{const ls=s===0?0:v.lastIndexOf('\n',s-1)+1,e=v.indexOf('\n',s);return {ls,le:e<0?v.length:e};};

 useEffect(()=>{
  apiRef.current={
   toggleChecklist(){
    if(readOnly)return;
    const slot=Math.min(caret.current?.slot??lastIdx,lastIdx),el=refs.current[slot];if(!el)return;
    const v=model.texts[slot]!,s=Math.min(el.selectionStart??v.length,v.length),{ls,le}=lineAt(v,s),line=v.slice(ls,le),c=parseCheck(line),nl=c?c.text:`- [ ] ${line}`;
    setText(slot,v.slice(0,ls)+nl+v.slice(le));setEditing(slot);caretTo(el,ls+nl.length);
   },
   caret(){const s=Math.min(caret.current?.slot??lastIdx,lastIdx);return {slot:s,offset:caret.current?caret.current.offset:model.texts[s]!.length};},
   focusEnd(){const el=refs.current[lastIdx];if(el){el.focus();el.setSelectionRange(el.value.length,el.value.length);}},
  };
 });

 // Checklists: Enter on a "- [ ]" line starts the next item, Enter on an empty item ends the list.
 const keyFor=(i:number)=>(e:React.KeyboardEvent<HTMLTextAreaElement>)=>{
  if(e.key!=='Enter'||e.shiftKey||e.nativeEvent.isComposing)return;
  const el=e.currentTarget,v=el.value,s=el.selectionStart;if(s!==el.selectionEnd)return;
  const {ls,le}=lineAt(v,s),c=parseCheck(v.slice(ls,le));if(!c)return;
  e.preventDefault();
  if(!c.text.trim()){setText(i,v.slice(0,ls)+v.slice(le));caretTo(el,ls);}
  else{const ins='\n- [ ] ';setText(i,v.slice(0,s)+ins+v.slice(s));caretTo(el,s+ins.length);}
 };
 const tick=(i:number)=>(line:number)=>{if(readOnly)return;const ls=model.texts[i]!.split('\n'),c=parseCheck(ls[line]??'');if(!c)return;ls[line]=`- [${c.done?' ':'x'}] ${c.text}`;setText(i,ls.join('\n'));};
 const openEdit=(i:number)=>()=>{if(readOnly)return;setEditing(i);setTimeout(()=>{const el=refs.current[i];if(el){el.focus();el.setSelectionRange(el.value.length,el.value.length);}},0);};
 const paste=(e:React.ClipboardEvent<HTMLTextAreaElement>)=>{const fs=Array.from(e.clipboardData.files);if(!fs.length||readOnly)return;e.preventDefault();onFiles(fs);};

 // Dragging an attachment to a new place.
 const clear=()=>{setFrom(null);setInd(null);};
 const overSlot=(i:number)=>(e:React.DragEvent,el:HTMLElement|null)=>{
  if(from===null||!el)return;e.preventDefault();e.stopPropagation();
  const b=boundary(el,e.clientY);setInd(p=>p&&p.kind==='slot'&&p.slot===i&&p.line===b.line&&p.y===b.y?p:{kind:'slot',slot:i,line:b.line,y:b.y});
 };
 const dropSlot=(i:number)=>(e:React.DragEvent,el:HTMLElement|null)=>{
  if(from===null||!el)return;e.preventDefault();e.stopPropagation();
  const b=boundary(el,e.clientY);onBody(buildBody(moveAtt(model,from,i,b.line)));clear();
 };
 const overAtt=(k:number)=>(e:React.DragEvent,el:HTMLElement|null)=>{
  if(from===null||!el)return;e.preventDefault();e.stopPropagation();
  const r=el.getBoundingClientRect(),after=e.clientY>r.top+r.height/2;
  const slot=after?k+1:k,line=after?0:slotLines(model.texts[k]!).length;
  setInd(p=>p&&p.kind==='att'&&p.i===k&&p.after===after?p:{kind:'att',i:k,after,slot,line});
 };
 const dropAtt=(k:number)=>(e:React.DragEvent)=>{
  if(from===null)return;e.preventDefault();e.stopPropagation();
  const r=(e.currentTarget as HTMLElement).getBoundingClientRect(),after=e.clientY>r.top+r.height/2;
  onBody(buildBody(moveAtt(model,from,after?k+1:k,after?0:slotLines(model.texts[k]!).length)));clear();
 };
 const grab=(k:number)=>(e:React.DragEvent,el:HTMLElement|null)=>{
  e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('application/x-zarn-att',String(k));
  if(el)e.dataTransfer.setDragImage(el,16,16);
  setFrom(k);
 };
 const step=(k:number)=>(d:-1|1)=>{const m=stepAtt(model,k,d);if(m)onBody(buildBody(m));};

 const placed=new Set(model.atts.map(a=>a.id));
 const loose:Att[]=[...Object.keys(clips).filter(id=>!placed.has(id)).map(id=>({kind:'voice' as const,id})),...Object.keys(docs).filter(id=>!placed.has(id)).map(id=>({kind:'file' as const,id}))];
 const nothing=model.atts.length===0&&model.texts[0]==='';
 const block=(a:Att,k:number,loosely=false)=><AttBlock key={a.id} att={a} index={k} clip={clips[a.id]} doc={docs[a.id]} loaded={loaded} canEdit={!readOnly&&!loosely} dragging={from===k&&!loosely}
  ind={!loosely&&ind?.kind==='att'&&ind.i===k?(ind.after?'after':'before'):null} canUp={!loosely&&!!stepAtt(model,k,-1)} canDown={!loosely&&!!stepAtt(model,k,1)}
  onGrab={grab(k)} onEnd={clear} onOver={overAtt(k)} onDrop={dropAtt(k)} onStep={step(k)} onRemove={()=>onRemove(a)}/>;

 return <div className="zno-body" onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setInd(null);}}>
  {model.texts.map((t,i)=>{
   const last=i===lastIdx,hidden=readOnly&&t==='';
   return <div key={`s${i}`} className={`zno-slotwrap${last?" is-last":""}`}>
    {!hidden&&<Slot value={t} readOnly={readOnly} placeholder={last&&nothing&&!readOnly?'Start writing…':''} preview={(hasCheck(t)||hasUrl(t))&&(readOnly||editing!==i)} last={last} empty={t===''}
     setRef={el=>{refs.current[i]=el;}} onChange={v=>setText(i,v)} onTrack={track(i)} onKey={keyFor(i)} onFocus={()=>setEditing(i)} onBlur={()=>setEditing(c=>c===i?null:c)} onPaste={paste}
     onOpen={openEdit(i)} onTick={tick(i)} onOver={overSlot(i)} onDrop={dropSlot(i)}/>}
    {ind?.kind==='slot'&&ind.slot===i&&<div className="zno-dropline" style={{top:ind.y}} aria-hidden/>}
    {model.atts[i]&&block(model.atts[i]!,i)}
   </div>;
  })}
  {loose.length>0&&<div className="zno-loose-atts">{loose.map(a=>block(a,-1,true))}</div>}
 </div>;
}
