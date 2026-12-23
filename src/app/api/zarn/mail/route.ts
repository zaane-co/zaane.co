import {z} from 'zod';
import {serviceClient} from '@/lib/supabase/server';
import {zarnMember} from '@/lib/zarn-server';
import {decrypt} from '@/lib/vault';
import {signPut,putPrivate,deleteFile} from '@/lib/r2';
import {getAccount,zoho,zohoReady,MailError,type MailAccount} from '@/lib/zoho-mail';
// ZARN Mail: each person's own Zoho mailbox. Everything goes through here so Zoho tokens stay on the server.
const fail=(error:string,status=400)=>Response.json({error},{status});
const zid=z.string().regex(/^\d{1,30}$/);
const addrs=z.string().trim().max(2000).default('').refine(s=>!s||s.split(/[,;]/).map(x=>x.trim()).filter(Boolean).every(x=>/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(x)),'Check the email addresses.');
const actions=z.discriminatedUnion('action',[
 z.object({action:z.literal('status')}),
 z.object({action:z.literal('folders')}),
 z.object({action:z.literal('inbox_unread'),folderId:zid.optional()}),
 z.object({action:z.literal('list'),folderId:zid,start:z.number().int().min(1).max(100000).default(1),q:z.string().trim().max(200).default(''),unread:z.boolean().default(false)}),
 z.object({action:z.literal('read'),folderId:zid,messageId:zid}),
 z.object({action:z.literal('search'),q:z.string().trim().min(3).max(254)}),
 z.object({action:z.literal('move'),messageIds:z.array(zid).min(1).max(100),to:z.enum(['archive','trash','inbox'])}),
 z.object({action:z.literal('save_file'),folderId:zid,messageId:zid,attachmentId:zid,name:z.string().trim().min(1).max(200),drive:z.enum(['my','team'])}),
 z.object({action:z.literal('send'),to:addrs,cc:addrs,bcc:addrs,subject:z.string().trim().max(500),html:z.string().max(500000),
  attachments:z.array(z.object({storeName:z.string().max(300),attachmentPath:z.string().max(1000),attachmentName:z.string().max(300)})).max(20).default([]),
  links:z.array(z.object({key:z.string().regex(/^private\/zarn\/mail\/[0-9a-f-]{36}\/[\w.-]{1,200}$/i),name:z.string().max(300),size:z.number().min(0)})).max(20).default([]),
  reply:z.object({folderId:zid,messageId:zid,mode:z.enum(['reply','replyall','forward'])}).optional(),
  fwd:z.array(zid).max(20).default([]),draft:z.boolean().default(false),draftOf:z.object({folderId:zid,messageId:zid}).optional()}),
 z.object({action:z.literal('signature')}),
 z.object({action:z.literal('delete'),folderId:zid,messageId:zid}),
 z.object({action:z.literal('link_sign'),name:z.string().trim().min(1).max(300),type:z.string().max(200).default(''),size:z.number().int().min(1).max(5*1024**3,'Files must be under 5 GB.')}),
 z.object({action:z.literal('flag'),messageIds:z.array(zid).min(1).max(100),mode:z.enum(['markAsRead','markAsUnread'])}),
 z.object({action:z.literal('disconnect')}),
]);
type Msg={messageId:string;folderId:string;subject?:string;summary?:string;sender?:string;fromAddress?:string;toAddress?:string;receivedTime?:string;status?:string;hasAttachment?:string;threadCount?:string};
const esc=(s:string)=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]!));
const clean=(h:string)=>h.replace(/<(script|style|iframe|object|embed|form)[\s\S]*?<\/\1>/gi,'').replace(/<(script|iframe|object|embed|meta|link|base)[^>]*>/gi,'').replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi,'').replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi,'$1="#"');
// Zoho sends names and addresses HTML-escaped (sometimes twice), e.g. &amp;lt;a@b.com&amp;gt;.
const unesc=(v?:string)=>{let x=v??'';for(let i=0;i<2;i++)x=x.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&');return x;};
// File type from its name, so pictures, videos and PDFs can be shown in the app.
const types:Record<string,string>={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',heic:'image/heic',svg:'image/svg+xml',mp4:'video/mp4',mov:'video/quicktime',webm:'video/webm',m4v:'video/mp4',
 mp3:'audio/mpeg',m4a:'audio/mp4',wav:'audio/wav',ogg:'audio/ogg',pdf:'application/pdf',txt:'text/plain',csv:'text/csv',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
 xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',ppt:'application/vnd.ms-powerpoint',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',zip:'application/zip'};
const mimeOf=(n:string)=>types[(n.split('.').pop()??'').toLowerCase()]??'application/octet-stream';
// Shown inside the app; everything else downloads. SVG and HTML never run in our pages.
const viewable=/^(image\/(png|jpeg|gif|webp)|video\/(mp4|webm|quicktime)|audio\/|application\/pdf|text\/plain)/;
const list=(s:string)=>s.split(/[,;]/).map(x=>x.trim()).filter(Boolean).join(',');

export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return fail('Invalid origin',403);
 const me=await zarnMember();if(!me||me.account_type==='guest')return fail('Sign in first.',401);
 const p=actions.safeParse(await request.json().catch(()=>null));
 if(!p.success)return fail(p.error.issues[0]?.message??'Invalid request');
 const b=p.data;
 const a=zohoReady()?await getAccount(me.user_id):null;
 if(b.action==='status')return Response.json({ready:zohoReady(),connected:!!a,email:a?.email??null,name:a?.display_name??null});
 if(!a)return fail('Connect Zoho Mail first.',409);
 try{
  // A light check for the Mail badge and new-mail notices: the inbox's unread count and its newest few unread messages.
  if(b.action==='inbox_unread'){
   let id=b.folderId;
   if(!id){const f=await zoho<{folderId:string;folderType:string}[]>(a,'/folders');id=String(f.find(x=>x.folderType==='Inbox')?.folderId??'');}
   if(!id)return Response.json({count:0,latest:[]});
   const un=await zoho<Msg[]>(a,`/messages/view?${new URLSearchParams({folderId:id,status:'unread',start:'1',limit:'200'})}`).catch(()=>[] as Msg[]);
   const sorted=[...(un??[])].sort((x,y)=>(Number(y.receivedTime)||0)-(Number(x.receivedTime)||0));
   return Response.json({folderId:id,count:sorted.length,latest:sorted.slice(0,8).map(m=>({id:String(m.messageId),from:unesc(m.sender||m.fromAddress),subject:unesc(m.subject),at:Number(m.receivedTime)||0}))});
  }
  if(b.action==='folders'){
   const f=await zoho<{folderId:string;folderName:string;folderType:string;path:string;unreadCount?:number}[]>(a,'/folders');
   // Unread per folder, asked of Zoho directly (its folder list doesn't always carry the count).
   const counts=await Promise.all(f.map(x=>['Sent','Drafts','Outbox','Templates','Trash'].includes(x.folderType)?Promise.resolve(0):
    zoho<Msg[]>(a,`/messages/view?${new URLSearchParams({folderId:String(x.folderId),status:'unread',limit:'200'})}`).then(d=>(d??[]).length).catch(()=>0)));
   return Response.json({folders:f.map((x,i)=>({id:String(x.folderId),name:x.folderName,type:x.folderType,path:x.path,unread:counts[i]}))});
  }
  if(b.action==='search'){
   const msgs=await zoho<Msg[]>(a,`/messages/search?${new URLSearchParams({searchKey:`entire:${b.q}`,limit:'30',includeto:'true'})}`).catch(()=>[] as Msg[]);
   return Response.json({messages:(msgs??[]).map(m=>({id:String(m.messageId),folderId:String(m.folderId),subject:unesc(m.subject),summary:unesc(m.summary),from:unesc(m.sender||m.fromAddress),fromAddress:unesc(m.fromAddress),to:unesc(m.toAddress),at:Number(m.receivedTime)||0}))});
  }
  if(b.action==='list'){
   const qs=new URLSearchParams({start:String(b.start),limit:'50',includeto:'true'});
   const row=(m:Msg,unread:boolean)=>({id:String(m.messageId),folderId:String(m.folderId),subject:unesc(m.subject),summary:unesc(m.summary),from:unesc(m.sender||m.fromAddress),fromAddress:unesc(m.fromAddress),to:unesc(m.toAddress),
    at:Number(m.receivedTime)||0,unread,attach:m.hasAttachment==='1'});
   if(b.q){qs.set('searchKey',`entire:${b.q}`);const msgs=await zoho<Msg[]>(a,`/messages/search?${qs}`);return Response.json({messages:(msgs??[]).map(m=>row(m,false)),more:(msgs??[]).length===50});}
   // Zoho is asked for the unread ones directly, so the unread marks and the folder count are always right.
   qs.set('folderId',b.folderId);
   const uq=new URLSearchParams({folderId:b.folderId,status:'unread',start:'1',limit:'200'});
   const [msgs,un]=await Promise.all([b.unread?Promise.resolve(null):zoho<Msg[]>(a,`/messages/view?${qs}&status=all`),zoho<Msg[]>(a,`/messages/view?${uq}`).catch(()=>[] as Msg[])]);
   const unread=new Set((un??[]).map(m=>String(m.messageId)));
   const list=b.unread?(un??[]).slice(b.start-1,b.start-1+50):(msgs??[]);
   return Response.json({messages:list.map(m=>row(m,unread.has(String(m.messageId)))),more:b.unread?(un??[]).length>b.start-1+50:list.length===50,unreadCount:unread.size});
  }
  if(b.action==='read'){
   const base=`/folders/${b.folderId}/messages/${b.messageId}`;
   const [content,details,att]=await Promise.all([
    zoho<{content:string}>(a,`${base}/content`),
    zoho<{subject?:string;fromAddress?:string;sender?:string;toAddress?:string;ccAddress?:string;receivedTime?:string;replyTo?:string}>(a,`${base}/details`),
    zoho<{attachments?:{attachmentId:string;attachmentName:string;attachmentSize:number}[]}>(a,`${base}/attachmentinfo`).catch(()=>({attachments:[]})),
   ]);
   // Wait for Zoho to mark it read, so the Mail badge recounts correctly straight after.
   await zoho(a,'/updatemessage',{method:'PUT',json:{mode:'markAsRead',messageId:[b.messageId]}}).catch(()=>0);
   // Pictures pasted into an email live behind Zoho's login: fetch them and put them in the email itself.
   let html=content?.content??'';const cids=[...new Set([...html.matchAll(/src=["'](\/mail\/ImageDisplay[^"']*)["']/gi)].map(m=>m[1]))].slice(0,20);let budget=4*1024*1024;
   for(const src of cids){const cid=new URL(src.replace(/&amp;/g,'&'),'https://x').searchParams.get('cid');if(!cid)continue;
    try{const res=await zoho<Response>(a,`${base}/inline?contentId=${encodeURIComponent(cid)}`,{raw:true});const buf=Buffer.from(await res.arrayBuffer());if(buf.length>budget)continue;budget-=buf.length;
     const type=buf[0]===0x89?'image/png':buf[0]===0x47?'image/gif':buf.subarray(8,12).toString()==='WEBP'?'image/webp':'image/jpeg';
     html=html.split(src).join(`data:${type};base64,${buf.toString('base64')}`);}catch{/* leave it */}}
   return Response.json({html,subject:unesc(details?.subject),from:unesc(details?.sender),fromAddress:unesc(details?.fromAddress),to:unesc(details?.toAddress),cc:unesc(details?.ccAddress),replyTo:unesc(details?.replyTo),
    at:Number(details?.receivedTime)||0,files:(att?.attachments??[]).map(x=>({id:String(x.attachmentId),name:x.attachmentName,size:Number(x.attachmentSize)||0,type:mimeOf(x.attachmentName)}))});
  }
  if(b.action==='move'){
   // Archive, delete (to Trash) or back to the Inbox.
   const fs=await zoho<{folderId:string;folderType:string}[]>(a,'/folders');
   const dest=fs.find(x=>x.folderType===(b.to==='archive'?'Archive':b.to==='trash'?'Trash':'Inbox'));
   if(!dest)return fail(b.to==='archive'?'Your mailbox has no Archive folder.':'Folder not found.');
   await zoho(a,'/updatemessage',{method:'PUT',json:{mode:'moveMessage',messageId:b.messageIds,destfolderId:String(dest.folderId)}});
   return Response.json({ok:true});
  }
  if(b.action==='save_file'){
   // Copy an attachment into the person's Drive or the team Drive.
   const res=await zoho<Response>(a,`/folders/${b.folderId}/messages/${b.messageId}/attachments/${b.attachmentId}`,{raw:true});
   const buf=new Uint8Array(await res.arrayBuffer());if(buf.length>200*1024*1024)return fail('That file is too big to copy. Download it instead.');
   const name=b.name.replace(/[^\w.\- ]+/g,'').slice(-120)||'file',type=mimeOf(name);
   const key=await putPrivate(`zarn/personal/${me.user_id}/${crypto.randomUUID()}-${name.replace(/\s+/g,'-')}`,buf,type,name);
   const {error}=await me.db.from('zarn_files').insert({id:crypto.randomUUID(),owner_id:me.user_id,name,size:buf.length,type,key,drive:b.drive,folder_id:null,lead_id:null});
   if(error){await deleteFile(key).catch(()=>{});return fail('Could not save it to Drive.');}
   return Response.json({ok:true});
  }
  if(b.action==='link_sign'){
   const key=`private/zarn/mail/${crypto.randomUUID()}/${b.name.replace(/[^\w.-]+/g,'_').slice(-120)||'file'}`;
   return Response.json({key,url:await signPut(key,b.type||'application/octet-stream')});
  }
  if(b.action==='flag'){await zoho(a,'/updatemessage',{method:'PUT',json:{mode:b.mode,messageId:b.messageIds}});return Response.json({ok:true});}
  if(b.action==='delete'){await zoho(a,`/folders/${b.folderId}/messages/${b.messageId}`,{method:'DELETE'});return Response.json({ok:true});}
  if(b.action==='signature'){
   // The person's Zoho signature, added to new emails. Not every Zoho plan exposes it; then there is simply none.
   const d=await zoho<{content?:string;position?:number}[]|{content?:string}>(a,'/accounts/signature',{root:true}).catch(()=>null);
   const sig=Array.isArray(d)?d.find(x=>x.content)?.content:d?.content;
   return Response.json({html:sig?clean(sig):''});
  }
  if(b.action==='send'){
   if(!b.draft&&!list(b.to))return fail('Add who it’s to.');
   // Forwarding: the original email's files are copied across to Zoho as attachments of the new email.
   const extra:{storeName:string;attachmentPath:string;attachmentName:string}[]=[];
   if(b.reply?.mode==='forward'&&b.fwd.length){
    const base=`/folders/${b.reply.folderId}/messages/${b.reply.messageId}`;
    const info=await zoho<{attachments?:{attachmentId:string;attachmentName:string}[]}>(a,`${base}/attachmentinfo`).catch(()=>null);
    for(const f of (info?.attachments??[]).filter(x=>b.fwd.includes(String(x.attachmentId)))){
     const r=await zoho<Response>(a,`${base}/attachments/${f.attachmentId}`,{raw:true});
     const form=new FormData();form.append('attach',new Blob([await r.arrayBuffer()]),f.attachmentName);
     const d=await zoho<{storeName:string;attachmentName:string;attachmentPath:string}|{storeName:string;attachmentName:string;attachmentPath:string}[]>(a,'/messages/attachments?uploadType=multipart',{method:'POST',form});
     const x=Array.isArray(d)?d[0]:d;if(x?.storeName)extra.push({storeName:x.storeName,attachmentPath:x.attachmentPath,attachmentName:x.attachmentName});
    }
   }
   // The composer's HTML (script and event handlers stripped), big files as download links, then the earlier email quoted.
   let html=`<div style="font-family:Arial,sans-serif;font-size:14px">${clean(b.html)}</div>`;
   if(b.links.length){const o=new URL(request.url).origin;
    html+=`<div style="margin-top:14px;font-family:Arial,sans-serif;font-size:13px">${b.links.map(l=>`<div style="margin:4px 0">&#128206; <a href="${o}/api/zarn/mail/file?k=${encodeURIComponent(l.key)}">${esc(l.name)}</a> <span style="color:#777">(${(l.size/1024/1024).toFixed(1)} MB)</span></div>`).join('')}</div>`;}
   if(b.reply){
    const base=`/folders/${b.reply.folderId}/messages/${b.reply.messageId}`;
    const [c,d]=await Promise.all([zoho<{content:string}>(a,`${base}/content`).catch(()=>null),zoho<{sender?:string;receivedTime?:string}>(a,`${base}/details`).catch(()=>null)]);
    if(c?.content)html+=`<br><div>On ${new Date(Number(d?.receivedTime)||Date.now()).toUTCString()}, ${esc(d?.sender??'')} wrote:</div><blockquote style="margin:0 0 0 8px;padding-left:10px;border-left:2px solid #ccc">${c.content}</blockquote>`;
   }
   const msg={fromAddress:a.email,toAddress:list(b.to),ccAddress:list(b.cc)||undefined,bccAddress:list(b.bcc)||undefined,attachments:b.attachments.length+extra.length?[...b.attachments,...extra]:undefined,subject:b.subject||'(no subject)',content:html,mailFormat:'html',
    ...(b.draft?{mode:'draft'}:b.reply&&b.reply.mode!=='forward'?{action:'reply'}:{})};
   const asReply=!b.draft&&b.reply&&b.reply.mode!=='forward';
   await zoho(a,asReply?`/messages/${b.reply!.messageId}`:'/messages',{method:'POST',json:msg});
   // A draft that was opened again and then sent (or saved again) replaces the old copy in Drafts.
   if(b.draftOf)await zoho(a,`/folders/${b.draftOf.folderId}/messages/${b.draftOf.messageId}`,{method:'DELETE'}).catch(()=>0);
   return Response.json({ok:true});
  }
  // disconnect: forget the mailbox here and cancel the token at Zoho.
  await fetch(`${a.accounts_server}/oauth/v2/token/revoke?token=${encodeURIComponent(decrypt(a.refresh_token))}`,{method:'POST'}).catch(()=>0);
  await serviceClient().from('zarn_mail_accounts').delete().eq('user_id',me.user_id);
  return Response.json({ok:true});
 }catch(e){
  if(e instanceof MailError)return fail(e.message,e.status===401?401:502);
  return fail('Zoho Mail did not respond. Try again.',502);
 }
}

// Attachments stream through here so the Zoho token never reaches the browser.
export async function GET(request:Request){
 const me=await zarnMember();if(!me||me.account_type==='guest')return fail('Sign in first.',401);
 const u=new URL(request.url).searchParams,[f,m,at]=['f','m','a'].map(k=>u.get(k)??'');
 if(![f,m,at].every(x=>/^\d{1,30}$/.test(x)))return fail('Invalid request');
 const a:MailAccount|null=await getAccount(me.user_id);if(!a)return fail('Connect Zoho Mail first.',409);
 try{
  const r=await zoho<Response>(a,`/folders/${f}/messages/${m}/attachments/${at}`,{raw:true});
  const name=(u.get('n')||'attachment').replace(/[\r\n"\\]/g,'').slice(0,200),type=mimeOf(name),view=u.get('view')==='1'&&viewable.test(type);
  return new Response(r.body,{headers:{'Content-Type':view?type:'application/octet-stream','Content-Disposition':`${view?'inline':'attachment'}; filename*=UTF-8''${encodeURIComponent(name)}`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 }catch{return fail('Could not get that file from Zoho.',502);}
}
