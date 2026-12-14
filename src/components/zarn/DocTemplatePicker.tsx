'use client';
import {Modal} from './Dialogs';
import {DOC_TEMPLATES,type DocTemplate} from './doc-templates';
// "Start a document": a blank page or one of the Zaane letterheads. Used by Docs and by Drive's New doc.
export default function DocTemplatePicker({busy,onPick,onClose}:{busy:boolean;onPick:(tpl?:DocTemplate)=>void;onClose:()=>void}){
 return <Modal title="Start a document" wide onClose={onClose}><div className="zn-modal-body">
  <div className="zdt-grid">
   <button type="button" className="zdt-card" disabled={busy} onClick={()=>onPick()}><span className="zdt-page is-blank"><i/></span><b>Blank</b><small>Start with an empty page.</small></button>
   {DOC_TEMPLATES.map(t=><button key={t.id} type="button" className="zdt-card" disabled={busy} onClick={()=>onPick(t)}>
    <span className={`zdt-page is-${t.id==='letterhead-bold'?'bold':'classic'}`} aria-hidden>
     {t.id==='letterhead-bold'&&<><img src="/letterhead/bold-top.svg" alt=""/><img src="/zaane-logo.svg" alt="" className="zdt-logo"/></>}
     {t.id!=='letterhead-bold'&&<img src="/zaane-logo.svg" alt="" className="zdt-logo"/>}
     <u/><u/><u/><u className="is-short"/>
     <img src={t.id==='letterhead-bold'?'/letterhead/bold-bottom.svg':'/letterhead/classic-bar.svg'} alt="" className="zdt-foot"/>
    </span><b>{t.name}</b><small>{t.description}</small></button>)}
  </div>
 </div></Modal>;
}
