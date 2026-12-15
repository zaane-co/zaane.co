// Share to ZARN: what another app sends to ZARN's Share target. The service worker keeps it in this browser (IndexedDB) so files of any size
// survive the redirect to the Share screen; nothing leaves the device until the person picks where it goes.
export type SharedItem={id:string;title:string;text:string;url:string;files:{name:string;type:string;blob:Blob}[];at:number};
const DB='zarn-share',STORE='items';
function open():Promise<IDBDatabase>{
 return new Promise((ok,no)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE,{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
}
export async function readShared(id:string):Promise<SharedItem|null>{
 try{const db=await open();return await new Promise(ok=>{const q=db.transaction(STORE,'readonly').objectStore(STORE).get(id);q.onsuccess=()=>ok((q.result as SharedItem|undefined)??null);q.onerror=()=>ok(null);});}catch{return null;}
}
export async function clearShared(id:string){
 try{const db=await open();await new Promise<void>(ok=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).delete(id);tx.oncomplete=()=>ok();tx.onerror=()=>ok();});}catch{}
}
// The shared text as one piece: a title line (if the app sent one), the text, and the link if it is not already in the text.
export function sharedText(s:Pick<SharedItem,'title'|'text'|'url'>){
 const text=s.text.trim(),url=s.url.trim(),title=s.title.trim();
 const body=[text,url&&!text.includes(url)?url:''].filter(Boolean).join('\n');
 return title&&!body.startsWith(title)?(body?`${title}\n${body}`:title):body;
}
// Put one file in My drive: small files through ZARN's server, bigger ones straight to storage (same as the Drive page).
export async function uploadToDrive(file:File){
 const to={drive:'my',folder_id:null,lead_id:null};
 if(file.size<=4*1024*1024){
  const form=new FormData();form.set('file',file,file.name);form.set('scope','drive');form.set('drive','my');
  const r=await fetch('/api/zarn/files',{method:'POST',body:form});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Upload failed');return;
 }
 const post=async(body:object)=>{const r=await fetch('/api/zarn/files',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...to,...body})});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Upload failed');return d;};
 const s=await post({action:'sign',name:file.name,type:file.type||'application/octet-stream',size:file.size});
 let put:Response;
 try{put=await fetch(s.url,{method:'PUT',headers:{'Content-Type':s.type},body:file});}
 catch{throw new Error('Files over 4 MB can’t upload yet: storage needs its CORS setting turned on.');}
 if(!put.ok)throw new Error('Upload failed');
 await post({action:'save',key:s.key,name:file.name});
}
