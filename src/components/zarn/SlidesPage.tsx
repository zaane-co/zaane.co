'use client';
import {useCallback,useEffect,useLayoutEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {AlignCenter,AlignLeft,AlignRight,ArrowDown,ArrowUp,Bold,BringToFront,ChevronLeft,ChevronRight,Circle,CloudCheck,CloudOff,Copy,Folder,ImagePlus,Italic,List,Loader2,Minus,Play,Plus,Presentation,SendToBack,Share2,Square,Trash2,Type,X} from 'lucide-react';
import {useZarn} from './ZarnProvider';
import ShareDoc from './ShareDoc';
import {uploadEditorImage} from './editor-images';
import {W,H,themes,themeOf,fontFamily,sid,layouts,newSlide,readDeck,fillOf,type Deck,type El,type ElText,type Slide,type Theme,type Layout} from '@/lib/slides';

type Row={id:string;title:string;content:string;owner_id:string;kind:string;drive:'my'|'team'|'client';folder_id:string|null;lead_id:string|null};
type Role='owner'|'edit'|'view';
const swatches=['fg','accent','#ffffff','#18181b','#2563eb','#16a34a','#dc2626','#d97706','#7c3aed','#71717a'];
const snap=(n:number)=>Math.round(n/4)*4;

// One slide drawn at 1600 x 900 and scaled to fit. The editor, the thumbnails and the presenter all use it.
export function SlideArt({slide,theme,scale,editor}:{slide:Slide;theme:Theme;scale:number;editor?:{sel:string|null;editing:string|null;onDown:(e:React.PointerEvent,el:El,mode:'move'|'size')=>void;onEdit:(el:ElText)=>void;onText:(el:ElText,text:string)=>void}}){
 return <div className="zsl-art" style={{width:W,height:H,transform:`scale(${scale})`,background:slide.bg||theme.bg,color:theme.fg,fontFamily:fontFamily(theme.font)}}>
  {slide.els.map(el=>{const on=editor?.sel===el.id,style:React.CSSProperties={left:el.x,top:el.y,width:el.w,height:el.h};
   const handlers=editor?{onPointerDown:(e:React.PointerEvent)=>editor.onDown(e,el,'move'),onDoubleClick:()=>{if(el.t==='text')editor.onEdit(el);}}:{};
   let body:React.ReactNode=null;
   if(el.t==='text'){const ts:React.CSSProperties={fontSize:el.size,fontWeight:el.bold?700:400,fontStyle:el.italic?'italic':'normal',textAlign:el.align??'left',color:el.color?fillOf(el.color,theme):undefined,fontFamily:el.font?fontFamily(el.font):undefined};
    body=editor?.editing===el.id?<div className="zsl-text is-editing" style={ts} contentEditable suppressContentEditableWarning ref={n=>{if(n&&!n.dataset.ready){n.dataset.ready='1';n.innerText=el.text;n.focus();const r=document.createRange();r.selectNodeContents(n);r.collapse(false);const s=getSelection();s?.removeAllRanges();s?.addRange(r);}}}
      onBlur={e=>editor.onText(el,e.currentTarget.innerText.replace(/\n$/,''))} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape')(e.currentTarget as HTMLElement).blur();}} onPointerDown={e=>e.stopPropagation()}/>
     :<div className={`zsl-text${el.list?' is-list':''}`} style={ts}>{el.list?el.text.split('\n').filter(Boolean).map((l,i)=><p key={i}>{l}</p>):el.text||(editor?<span className="zsl-ph">Double-click to type</span>:null)}</div>;}
   else if(el.t==='shape')body=<div className={`zsl-shape is-${el.shape}`} style={{background:fillOf(el.fill,theme)}}/>;
   else body=/* eslint-disable-next-line @next/next/no-img-element -- private pictures come from our own API */<img className="zsl-img" src={el.src} alt="" draggable={false} style={{objectFit:el.fit??'cover'}}/>;
   return <div key={el.id} className={`zsl-el${on?' is-sel':''}`} style={style} {...handlers}>{body}
    {on&&editor?.editing!==el.id&&<span className="zsl-grab" style={{transform:`scale(${1/scale})`}} onPointerDown={e=>{e.stopPropagation();editor.onDown(e,el,'size');}}/>}</div>;})}
 </div>;
}
// Measures its box and scales a slide to fill the width.
export function Fit({children,className}:{children:(scale:number)=>React.ReactNode;className?:string}){
 const ref=useRef<HTMLDivElement>(null),[s,setS]=useState(0);
 useLayoutEffect(()=>{const el=ref.current;if(!el)return;const ro=new ResizeObserver(()=>setS(Math.min(el.clientWidth/W,el.clientHeight?el.clientHeight/H:Infinity)));ro.observe(el);return()=>ro.disconnect();},[]);
 return <div ref={ref} className={className}>{s>0&&<div className="zsl-fit" style={{width:W*s,height:H*s}}>{children(s)}</div>}</div>;
}

// A deck of slides in Drive: edit on a canvas, add speaker notes, and present full screen.
export default function SlidesPage({id}:{id:string}){
 const {db,me,channels,title:chTitle}=useZarn(),router=useRouter();
 const [row,setRow]=useState<Row|null>(null),[role,setRole]=useState<Role|null>(null),[deck,setDeck]=useState<Deck|null>(null),[title,setTitle]=useState('');
 const [cur,setCur]=useState(0),[sel,setSel]=useState<string|null>(null),[editing,setEditing]=useState<string|null>(null),[state,setState]=useState<'saved'|'saving'|'error'>('saved');
 const [present,setPresent]=useState<number|null>(null),[sharing,setSharing]=useState(false),[menu,setMenu]=useState<'layout'|'shape'|null>(null),[crumbs,setCrumbs]=useState<{name:string;href:string}[]>([]),[err,setErr]=useState('');
 const latest=useRef<{deck:Deck|null;title:string}>({deck:null,title:''}),timer=useRef<ReturnType<typeof setTimeout>|null>(null),live=useRef<ReturnType<typeof db.channel>|null>(null),pic=useRef<HTMLInputElement>(null);
 const canEdit=role==='owner'||role==='edit';

 useEffect(()=>{let on=true;void (async()=>{
  const [{data:d},{data:r}]=await Promise.all([db.from('zarn_docs').select('id,title,content,owner_id,kind,drive,folder_id,lead_id').eq('id',id).maybeSingle(),db.rpc('zarn_doc_role',{d:id})]);
  if(!on)return;const x=d as Row|null;
  if(!x){setErr('This presentation doesn’t exist or isn’t shared with you.');return;}
  if(x.kind!=='slides'){router.replace(x.kind==='sheet'?`/zarn/sheets/${id}`:x.kind==='form'?`/zarn/forms/${id}`:`/zarn/docs/${id}`);return;}
  const dk=readDeck(x.content);setRow(x);setRole((r as Role|null)??'view');setDeck(dk);setTitle(x.title);latest.current={deck:dk,title:x.title};
  void db.from('zarn_drive_opens').upsert({user_id:me.user_id,kind:'doc',item_id:id,opened_at:new Date().toISOString()});
 })();return()=>{on=false;};},[db,id,me.user_id,router]);
 useEffect(()=>{if(!row)return;let on=true;void (async()=>{
  const client=channels.find(c=>c.kind==='client'&&c.lead_id===row.lead_id);
  const root=row.drive==='team'?{name:'Team drive',href:'/zarn/drive?v=team'}:row.drive==='client'?{name:client?chTitle(client):'Client drive',href:`/zarn/drive?v=client&l=${row.lead_id}`}:row.owner_id===me.user_id?{name:'My Drive',href:'/zarn/drive?v=my'}:{name:'Shared with me',href:'/zarn/drive?v=shared'};
  const trail:{name:string;href:string}[]=[];let f=row.folder_id,h=0;
  while(f&&h<20){const {data:x}=await db.from('zarn_drive_folders').select('id,name,parent_id').eq('id',f).maybeSingle();if(!x)break;trail.unshift({name:x.name as string,href:`/zarn/drive?f=${x.id}`});f=x.parent_id as string|null;h++;}
  if(on)setCrumbs([root,...trail]);})();return()=>{on=false;};},[row,db,channels,chTitle,me.user_id]);

 const save=useCallback(async()=>{timer.current=null;if(!latest.current.deck)return;setState('saving');
  const {error}=await db.from('zarn_docs').update({title:latest.current.title.trim()||'Untitled presentation',content:JSON.stringify(latest.current.deck),updated_by:me.user_id}).eq('id',id);
  setState(error?'error':'saved');},[db,id,me.user_id]);
 const queue=useCallback(()=>{setState('saving');if(timer.current)clearTimeout(timer.current);timer.current=setTimeout(()=>void save(),700);},[save]);
 useEffect(()=>()=>{if(timer.current){clearTimeout(timer.current);void save();}},[save]);
 // Every change saves itself and goes live to anyone else with the deck open. During a drag only the screen updates.
 const change=useCallback((fn:(d:Deck)=>Deck,commit=true)=>{const c=latest.current.deck;if(!c)return;const n=fn(c);latest.current.deck=n;setDeck(n);
  if(commit){queue();void live.current?.send({type:'broadcast',event:'full',payload:{deck:n,title:latest.current.title}});}},[queue]);
 useEffect(()=>{if(!row)return;const ch=db.channel(`zarn-slides:${id}`);
  ch.on('broadcast',{event:'full'},({payload}:{payload:unknown})=>{const p=payload as {deck:Deck;title:string};latest.current={deck:p.deck,title:p.title};setDeck(p.deck);setTitle(p.title);setCur(c=>Math.min(c,p.deck.slides.length-1));}).subscribe();
  live.current=ch;return()=>{live.current=null;void db.removeChannel(ch);};},[db,id,row]);

 const slide=deck?.slides[Math.min(cur,(deck?.slides.length??1)-1)],theme=themeOf(deck?.theme??'light');
 const selEl=slide?.els.find(e=>e.id===sel)??null;
 const setSlide=(fn:(s:Slide)=>Slide,commit=true)=>change(d=>({...d,slides:d.slides.map((s,i)=>i===cur?fn(s):s)}),commit);
 const setEl=(eid:string,patch:Partial<El>,commit=true)=>setSlide(s=>({...s,els:s.els.map(e=>e.id===eid?{...e,...patch} as El:e)}),commit);
 const addEl=(el:El)=>{setSlide(s=>({...s,els:[...s.els,el]}));setSel(el.id);};
 const removeEl=(eid:string)=>{setSlide(s=>({...s,els:s.els.filter(e=>e.id!==eid)}));setSel(null);};
 const layer=(eid:string,front:boolean)=>setSlide(s=>{const e=s.els.find(x=>x.id===eid);if(!e)return s;const rest=s.els.filter(x=>x.id!==eid);return {...s,els:front?[...rest,e]:[e,...rest]};});
 function addSlide(l:Layout){const n=newSlide(l);change(d=>({...d,slides:[...d.slides.slice(0,cur+1),n,...d.slides.slice(cur+1)]}));setCur(cur+1);setSel(null);setMenu(null);}
 function dupSlide(i:number){change(d=>{const s=d.slides[i];const c={...s,id:sid(),els:s.els.map(e=>({...e,id:sid()}))};return {...d,slides:[...d.slides.slice(0,i+1),c,...d.slides.slice(i+1)]};});setCur(i+1);}
 function delSlide(i:number){if((deck?.slides.length??0)<=1)return;change(d=>({...d,slides:d.slides.filter((_,j)=>j!==i)}));setCur(c=>Math.max(0,Math.min(c,(deck?.slides.length??2)-2)));setSel(null);}
 function moveSlide(i:number,by:number){const j=i+by;if(!deck||j<0||j>=deck.slides.length)return;change(d=>{const s=[...d.slides];[s[i],s[j]]=[s[j],s[i]];return {...d,slides:s};});setCur(j);}
 async function addPicture(files:FileList|null){const f=files?.[0];if(!f)return;setErr('');
  try{const src=await uploadEditorImage(f,'doc',id);const img=await new Promise<{w:number;h:number}>(res=>{const i=new Image();i.onload=()=>res({w:i.naturalWidth,h:i.naturalHeight});i.onerror=()=>res({w:4,h:3});i.src=src;});
   const ratio=img.w/img.h,w=ratio>=W/H?900:Math.round(560*ratio),h=Math.round(w/ratio);addEl({id:sid(),t:'image',x:Math.round((W-w)/2),y:Math.round((H-h)/2),w,h,src,fit:'cover'});}
  catch(e){setErr((e as Error).message);}}

 // Drag to move, drag the corner to resize. Positions snap to a 4 px grid.
 const scaleRef=useRef(1);
 function onDown(e:React.PointerEvent,el:El,mode:'move'|'size'){if(!canEdit)return;e.stopPropagation();setSel(el.id);if(editing&&editing!==el.id)setEditing(null);if(editing===el.id)return;
  const sx=e.clientX,sy=e.clientY,o={x:el.x,y:el.y,w:el.w,h:el.h},sc=scaleRef.current;let moved=false;
  const mv=(ev:PointerEvent)=>{const dx=(ev.clientX-sx)/sc,dy=(ev.clientY-sy)/sc;if(!moved&&Math.abs(dx)+Math.abs(dy)<3)return;moved=true;
   if(mode==='move')setEl(el.id,{x:snap(Math.max(-o.w+40,Math.min(W-40,o.x+dx))),y:snap(Math.max(-o.h+40,Math.min(H-40,o.y+dy)))},false);
   else{const keep=el.t==='image'&&!ev.shiftKey,w=Math.max(40,snap(o.w+dx));setEl(el.id,{w,h:keep?Math.round(w*o.h/o.w):Math.max(el.t==='shape'&&el.shape==='line'?4:30,snap(o.h+dy))},false);}};
  const up=()=>{window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);if(moved)change(d=>d);};
  window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);}

 useEffect(()=>{if(present!==null||!canEdit)return;
  const k=(e:KeyboardEvent)=>{const t=e.target as HTMLElement;if(editing||t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))return;
   if(sel&&(e.key==='Delete'||e.key==='Backspace')){e.preventDefault();removeEl(sel);return;}
   if(sel&&e.key.startsWith('Arrow')&&selEl){e.preventDefault();const n=e.shiftKey?40:4;setEl(sel,{x:selEl.x+(e.key==='ArrowLeft'?-n:e.key==='ArrowRight'?n:0),y:selEl.y+(e.key==='ArrowUp'?-n:e.key==='ArrowDown'?n:0)});return;}
   if(sel&&selEl&&(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='d'){e.preventDefault();addEl({...selEl,id:sid(),x:selEl.x+24,y:selEl.y+24});return;}
   if(e.key==='Escape')setSel(null);
   if(!sel&&(e.key==='PageDown'||e.key==='ArrowDown'))setCur(c=>Math.min(c+1,(deck?.slides.length??1)-1));
   if(!sel&&(e.key==='PageUp'||e.key==='ArrowUp'))setCur(c=>Math.max(c-1,0));};
  window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);});

 if(err&&!deck)return <div className="zn-page"><p className="zn-note zb-pad">{err}</p></div>;
 if(!deck||!slide)return <div className="zn-page"><p className="zn-loading">Loading…</p></div>;
 const tx=selEl?.t==='text'?selEl:null;
 return <div className="zn-page zsl">
  {sharing&&<ShareDoc docId={id} onClose={()=>setSharing(false)}/>}
  <header className="zfe-top zsl-top">
   <Link href={crumbs.at(-1)?.href??'/zarn/drive'} className="zfe-logo zsl-logo" aria-label="Back to Drive" data-tip="Back to Drive"><Presentation size={22}/></Link>
   <div className="zfe-titles">
    <input className="zs2-title" value={title} readOnly={!canEdit} maxLength={200} placeholder="Untitled presentation" aria-label="Presentation name" size={Math.max(6,(title||'Untitled presentation').length)}
     onChange={e=>{setTitle(e.target.value);latest.current.title=e.target.value;queue();void live.current?.send({type:'broadcast',event:'full',payload:{deck:latest.current.deck,title:e.target.value}});}}/>
    <span className="zs2-loc"><span className="zs2-crumbs" title="Location in Drive"><Folder size={13}/>{crumbs.map((c,i)=><span key={c.href}>{i>0&&<ChevronRight size={12}/>}<Link href={c.href}>{c.name}</Link></span>)}</span>
     <span className={`zs2-state${state==='error'?' is-error':''}`}>{!canEdit?'View only':state==='saving'?<><Loader2 size={13} className="zn-spin"/>Saving…</>:state==='error'?<><CloudOff size={14}/>Not saved</>:<><CloudCheck size={14}/>Saved</>}</span></span>
   </div>
   <div className="zfe-right">
    {canEdit&&<button type="button" className="zn-btn zfe-hide-sm" onClick={()=>setSharing(true)}><Share2 size={15}/>Share</button>}
    <button type="button" className="zn-btn is-primary" onClick={()=>{setSel(null);setEditing(null);setPresent(cur);}}><Play size={15}/>Present</button>
   </div>
  </header>

  {canEdit&&<div className="zsl-tools" role="toolbar" aria-label="Slide tools">
   <span className="zsl-wrap"><button type="button" onClick={()=>setMenu(m=>m==='layout'?null:'layout')}><Plus size={16}/>Slide</button>
    {menu==='layout'&&<div className="zn-menu zsl-pop">{layouts.map(l=><button key={l.key} type="button" onClick={()=>addSlide(l.key)}>{l.name}</button>)}</div>}</span>
   <button type="button" onClick={()=>addEl({id:sid(),t:'text',x:500,y:380,w:600,h:120,text:'Text',size:44})}><Type size={16}/>Text</button>
   <span className="zsl-wrap"><button type="button" onClick={()=>setMenu(m=>m==='shape'?null:'shape')}><Square size={16}/>Shape</button>
    {menu==='shape'&&<div className="zn-menu zsl-pop">{([['rect','Rectangle'],['round','Rounded'],['ellipse','Circle'],['line','Line']] as const).map(([k,n])=><button key={k} type="button" onClick={()=>{setMenu(null);addEl({id:sid(),t:'shape',x:600,y:k==='line'?446:300,w:k==='ellipse'?300:400,h:k==='line'?8:300,shape:k,fill:'accent'});}}>{k==='ellipse'?<Circle size={15}/>:k==='line'?<Minus size={15}/>:<Square size={15}/>}{n}</button>)}</div>}</span>
   <button type="button" onClick={()=>pic.current?.click()}><ImagePlus size={16}/>Picture</button>
   <input ref={pic} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={e=>{void addPicture(e.target.files);e.target.value='';}}/>
   <span className="zsl-sep"/>
   <label className="zsl-field">Theme<select value={deck.theme} onChange={e=>change(d=>({...d,theme:e.target.value}))}>{themes.map(t=><option key={t.key} value={t.key}>{t.name}</option>)}</select></label>
   <label className="zsl-field">Background<input type="color" value={slide.bg||theme.bg} onChange={e=>setSlide(s=>({...s,bg:e.target.value}),false)} onBlur={()=>change(d=>d)}/></label>
   {slide.bg&&<button type="button" onClick={()=>setSlide(s=>({...s,bg:undefined}))}>Theme background</button>}
   {selEl&&<><span className="zsl-sep"/>
    {tx&&<>
     <button type="button" aria-label="Smaller text" onClick={()=>setEl(tx.id,{size:Math.max(12,tx.size-4)})}><Minus size={15}/></button><span className="zsl-size">{tx.size}</span><button type="button" aria-label="Bigger text" onClick={()=>setEl(tx.id,{size:Math.min(240,tx.size+4)})}><Plus size={15}/></button>
     <button type="button" aria-label="Bold" aria-pressed={!!tx.bold} className={tx.bold?'is-on':''} onClick={()=>setEl(tx.id,{bold:!tx.bold})}><Bold size={15}/></button>
     <button type="button" aria-label="Italic" aria-pressed={!!tx.italic} className={tx.italic?'is-on':''} onClick={()=>setEl(tx.id,{italic:!tx.italic})}><Italic size={15}/></button>
     <button type="button" aria-label="Bullets" aria-pressed={!!tx.list} className={tx.list?'is-on':''} onClick={()=>setEl(tx.id,{list:!tx.list})}><List size={15}/></button>
     {(['left','center','right'] as const).map(a=><button key={a} type="button" aria-label={`Align ${a}`} className={(tx.align??'left')===a?'is-on':''} onClick={()=>setEl(tx.id,{align:a})}>{a==='left'?<AlignLeft size={15}/>:a==='center'?<AlignCenter size={15}/>:<AlignRight size={15}/>}</button>)}
     <select aria-label="Font" value={tx.font??''} onChange={e=>setEl(tx.id,{font:(e.target.value||undefined) as ElText['font']})}><option value="">Theme font</option><option value="sans">Sans</option><option value="serif">Serif</option><option value="mono">Mono</option></select>
    </>}
    {(tx||selEl.t==='shape')&&<span className="zsl-sw">{swatches.map(c=><button key={c} type="button" aria-label={`Colour ${c}`} style={{background:fillOf(c,theme)}} className={(tx?tx.color??'fg':selEl.t==='shape'?selEl.fill:'')===c?'is-on':''} onClick={()=>tx?setEl(tx.id,{color:c}):setEl(selEl.id,{fill:c})}/>)}</span>}
    {selEl.t==='image'&&<button type="button" onClick={()=>setEl(selEl.id,{fit:selEl.fit==='contain'?'cover':'contain'})}>{selEl.fit==='contain'?'Fill the box':'Fit whole picture'}</button>}
    <button type="button" aria-label="Bring to front" data-tip="Bring to front" onClick={()=>layer(selEl.id,true)}><BringToFront size={15}/></button>
    <button type="button" aria-label="Send to back" data-tip="Send to back" onClick={()=>layer(selEl.id,false)}><SendToBack size={15}/></button>
    <button type="button" aria-label="Duplicate" data-tip="Duplicate" onClick={()=>addEl({...selEl,id:sid(),x:selEl.x+24,y:selEl.y+24})}><Copy size={15}/></button>
    <button type="button" aria-label="Delete" data-tip="Delete" className="zsl-danger" onClick={()=>removeEl(selEl.id)}><Trash2 size={15}/></button>
   </>}
  </div>}
  {err&&<p className="zb-err" role="alert">{err}</p>}

  <div className="zsl-main">
   <ol className="zsl-rail" aria-label="Slides">{deck.slides.map((s,i)=><li key={s.id} className={i===cur?'is-on':''}>
    <span className="zsl-num">{i+1}</span>
    <button type="button" className="zsl-thumb" aria-label={`Slide ${i+1}`} onClick={()=>{setCur(i);setSel(null);setEditing(null);}}><Fit className="zsl-thumb-fit">{sc=><SlideArt slide={s} theme={theme} scale={sc}/>}</Fit></button>
    {canEdit&&i===cur&&<span className="zsl-rail-acts"><button type="button" aria-label="Move up" disabled={i===0} onClick={()=>moveSlide(i,-1)}><ArrowUp size={13}/></button><button type="button" aria-label="Move down" disabled={i===deck.slides.length-1} onClick={()=>moveSlide(i,1)}><ArrowDown size={13}/></button><button type="button" aria-label="Duplicate slide" onClick={()=>dupSlide(i)}><Copy size={13}/></button><button type="button" aria-label="Delete slide" disabled={deck.slides.length<=1} onClick={()=>delSlide(i)}><Trash2 size={13}/></button></span>}
   </li>)}
    {canEdit&&<li className="zsl-rail-add"><button type="button" onClick={()=>addSlide('title_body')}><Plus size={16}/>New slide</button></li>}</ol>
   <div className="zsl-stage" onPointerDown={()=>{setSel(null);setEditing(null);setMenu(null);}}>
    <Fit className="zsl-canvas">{sc=>{scaleRef.current=sc;return <div className="zsl-canvas-in"><SlideArt slide={slide} theme={theme} scale={sc} editor={canEdit?{sel,editing,onDown,onEdit:el=>{setSel(el.id);setEditing(el.id);},onText:(el,t)=>{setEditing(null);if(t!==el.text)setEl(el.id,{text:t});}}:undefined}/></div>;}}</Fit>
    <textarea className="zsl-notes" value={slide.notes} readOnly={!canEdit} placeholder={canEdit?'Speaker notes for this slide':'No speaker notes'} maxLength={5000} onPointerDown={e=>e.stopPropagation()} onChange={e=>setSlide(s=>({...s,notes:e.target.value}))}/>
   </div>
  </div>
  {present!==null&&<Presenter deck={deck} start={present} onClose={i=>{setPresent(null);setCur(i);}}/>}
 </div>;
}

// Full screen. Arrow keys, space, a click or a swipe move between slides; Escape ends. Notes show under the slide on request.
function Presenter({deck,start,onClose}:{deck:Deck;start:number;onClose:(i:number)=>void}){
 const [i,setI]=useState(start),[notes,setNotes]=useState(false),box=useRef<HTMLDivElement>(null),touch=useRef<number|null>(null);
 const n=deck.slides.length,theme=themeOf(deck.theme);
 const go=useCallback((by:number)=>setI(x=>Math.max(0,Math.min(n-1,x+by))),[n]);
 useEffect(()=>{const el=box.current;void el?.requestFullscreen?.().catch(()=>{});
  const k=(e:KeyboardEvent)=>{if(['ArrowRight','ArrowDown','PageDown',' ','Enter'].includes(e.key)){e.preventDefault();go(1);}else if(['ArrowLeft','ArrowUp','PageUp','Backspace'].includes(e.key)){e.preventDefault();go(-1);}else if(e.key==='Home')setI(0);else if(e.key==='End')setI(n-1);else if(e.key.toLowerCase()==='n')setNotes(v=>!v);};
  window.addEventListener('keydown',k);return()=>{window.removeEventListener('keydown',k);if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});};},[go,n]);
 useEffect(()=>{const f=()=>{if(!document.fullscreenElement&&box.current&&!('ontouchstart' in window))onClose(i);};document.addEventListener('fullscreenchange',f);return()=>document.removeEventListener('fullscreenchange',f);},[i,onClose]);
 const s=deck.slides[i];
 return <div ref={box} className="zsl-present" onClick={e=>{const r=(e.currentTarget as HTMLElement).getBoundingClientRect();go(e.clientX-r.left<r.width/3?-1:1);}}
  onTouchStart={e=>{touch.current=e.touches[0].clientX;}} onTouchEnd={e=>{const x=touch.current;touch.current=null;if(x==null)return;const dx=e.changedTouches[0].clientX-x;if(Math.abs(dx)>40)go(dx<0?1:-1);}}>
  <Fit className="zsl-present-fit">{sc=><SlideArt slide={s} theme={theme} scale={sc}/>}</Fit>
  {notes&&s.notes&&<p className="zsl-present-notes">{s.notes}</p>}
  <div className="zsl-present-bar" onClick={e=>e.stopPropagation()}>
   <button type="button" aria-label="Previous" disabled={i===0} onClick={()=>go(-1)}><ChevronLeft size={18}/></button><span>{i+1} / {n}</span><button type="button" aria-label="Next" disabled={i===n-1} onClick={()=>go(1)}><ChevronRight size={18}/></button>
   <button type="button" className={notes?'is-on':''} onClick={()=>setNotes(v=>!v)}>Notes</button>
   <button type="button" aria-label="End the presentation" onClick={()=>onClose(i)}><X size={18}/></button>
  </div>
 </div>;
}
