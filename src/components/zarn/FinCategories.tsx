'use client';
import {useCallback,useEffect,useState} from 'react';
import {ArrowDownLeft,ArrowUpRight,Check,Pencil,Plus,Tags,Trash2,X} from 'lucide-react';
import {type Category} from '@/lib/fin';
import {useConfirm} from './ConfirmProvider';
import {finApi} from './BizMoney';

// The categories money is filed under, in and out. Renaming one renames it everywhere it's been used.
export default function FinCategories(){
 const confirm=useConfirm();
 const [cats,setCats]=useState<Category[]|null>(null),[err,setErr]=useState(''),[editing,setEditing]=useState<string|null>(null),[name,setName]=useState(''),[adding,setAdding]=useState<{d:'in'|'out';v:string}|null>(null);
 const load=useCallback(async()=>{try{const d=await finApi<{categories:Category[]}>({action:'categories'});setCats(d.categories);setErr('');}catch(e){setErr((e as Error).message);setCats([]);}},[]);
 useEffect(()=>{void (async()=>{await load();})();},[load]);
 async function save(c:Category){try{await finApi({action:'category_save',id:c.id,direction:c.direction,name});setEditing(null);void load();}catch(e){setErr((e as Error).message);}}
 async function add(){if(!adding)return;try{await finApi({action:'category_save',direction:adding.d,name:adding.v});setAdding(null);void load();}catch(e){setErr((e as Error).message);}}
 async function remove(c:Category){
  if(!await confirm({title:`Delete “${c.name}”?`,message:c.uses?`${c.uses} ${c.uses===1?'entry keeps':'entries keep'} this name; it just won’t be offered any more.`:'It isn’t used anywhere yet.',confirm:'Delete',danger:true}))return;
  try{await finApi({action:'category_delete',id:c.id});void load();}catch(e){setErr((e as Error).message);}}
 const col=(d:'in'|'out')=>{const list=(cats??[]).filter(c=>c.direction===d);
  return <section className="zn-card zb-list-card"><h3>{d==='in'?<><ArrowDownLeft size={16} className="zb-in"/>Money in</>:<><ArrowUpRight size={16} className="zb-out"/>Money out</>}<small className="zf-count">{list.length}</small></h3>
   <ul className="zb-rows">{list.map(c=><li key={c.id}>
    {editing===c.id?<form className="zf-inline zb-main" onSubmit={e=>{e.preventDefault();void save(c);}}><input className="zn-input" value={name} maxLength={60} onChange={e=>setName(e.target.value)} autoFocus/>
     <button type="submit" className="zb-ic" aria-label="Save"><Check size={15}/></button><button type="button" className="zb-ic" aria-label="Cancel" onClick={()=>setEditing(null)}><X size={15}/></button></form>
    :<><span className="zb-main"><b>{c.name}</b><small>{c.uses?`Used ${c.uses} ${c.uses===1?'time':'times'}`:'Not used yet'}</small></span>
     <span className="zb-row-acts"><button type="button" className="zb-ic" aria-label={`Rename ${c.name}`} data-tip="Rename" onClick={()=>{setEditing(c.id);setName(c.name);}}><Pencil size={15}/></button>
      <button type="button" className="zb-ic" aria-label={`Delete ${c.name}`} data-tip="Delete" onClick={()=>void remove(c)}><Trash2 size={15}/></button></span></>}
   </li>)}</ul>
   {adding?.d===d?<form className="zf-inline" onSubmit={e=>{e.preventDefault();void add();}}><input className="zn-input" value={adding.v} maxLength={60} onChange={e=>setAdding({d,v:e.target.value})} placeholder="New category" autoFocus/>
    <button type="submit" className="zn-btn is-primary" disabled={!adding.v.trim()}>Add</button><button type="button" className="zn-btn" onClick={()=>setAdding(null)}>Cancel</button></form>
    :<button type="button" className="zb-linkbtn" onClick={()=>setAdding({d,v:''})}><Plus size={13}/> Add a category</button>}
  </section>;};
 return <div className="zn-page"><div className="zn-scroll" data-lenis-prevent>
  <header className="zn-page-head zb-head"><div><h1><Tags size={20}/>Categories</h1><p>What money in and money out are filed under, for Money, Bills, statement imports and Reports. Renaming one updates every entry that uses it.</p></div></header>
  {err&&<p className="zb-err" role="alert">{err}</p>}
  {cats===null?<p className="zn-note zb-pad">Loading…</p>:<div className="zf-two">{col('in')}{col('out')}</div>}
 </div></div>;
}
