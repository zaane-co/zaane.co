// ZARN notes: quick notes that stand alone or are attached to ONE project, client or task, and can be moved or detached later.
// private = only the author · team = every team member · attached = whoever can see the thing the note is attached to.
export type NoteVisibility='private'|'team'|'attached';
export type NoteKind='project'|'lead'|'task';
export type NoteScope={kind:NoteKind;id:string};
export type Note={id:string;user_id:string;body:string;visibility:NoteVisibility;pinned:boolean;project_id:string|null;lead_id:string|null;task_id:string|null;created_at:string;updated_at:string};

export const NOTE_COLUMNS='id,user_id,body,visibility,pinned,project_id,lead_id,task_id,created_at,updated_at';
// The note column that holds each kind of attachment. A client is a "lead" in the database.
export const scopeColumn:Record<NoteKind,'project_id'|'lead_id'|'task_id'>={project:'project_id',lead:'lead_id',task:'task_id'};
export const kindNoun:Record<NoteKind,string>={project:'project',lead:'client',task:'task'};
// Who "attached" means, depending on what the note is attached to.
export const audienceName:Record<NoteKind,string>={project:'Project members',lead:'Client team',task:'People on the task'};

// Every column is set each time, so moving a note can never leave it attached to two things.
export const attachPatch=(s:NoteScope|null)=>({project_id:s?.kind==='project'?s.id:null,lead_id:s?.kind==='lead'?s.id:null,task_id:s?.kind==='task'?s.id:null});
export function scopeOf(n:Pick<Note,'project_id'|'lead_id'|'task_id'>):NoteScope|null{
 if(n.project_id)return {kind:'project',id:n.project_id};
 if(n.lead_id)return {kind:'lead',id:n.lead_id};
 if(n.task_id)return {kind:'task',id:n.task_id};
 return null;
}
// A steady colour for things that have none of their own (clients, tasks outside a project): the same id always gets the same one.
// These match the colours people can pick for a project.
const ACCENTS=['#c40a3a','#2563eb','#16a34a','#7c3aed','#ea580c','#0891b2','#db2777','#52525b'];
export function accentFor(id:string){let h=0;for(let i=0;i<id.length;i++)h=(h*31+id.charCodeAt(i))>>>0;return ACCENTS[h%ACCENTS.length]!;}
// The project you opened last, kept in this browser, so a loose note can be filed there in one tap.
const LAST_PROJECT='zarn-notes-last-project';
export function rememberProject(id:string){try{localStorage.setItem(LAST_PROJECT,id);}catch{}}
export function lastProject():string|null{try{return localStorage.getItem(LAST_PROJECT);}catch{return null;}}

// A note is one piece of text: its first line is the title and the rest is the body, so no extra column is needed.
export function splitNote(text:string){const i=text.indexOf('\n');return i<0?{title:text,body:''}:{title:text.slice(0,i),body:text.slice(i+1)};}
export const joinNote=(title:string,body:string)=>body?`${title}\n${body}`:title;

// Pinned notes first, then newest first.
export const sortNotes=(list:Note[])=>[...list].sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.created_at.localeCompare(a.created_at));

// Checklists live in the note text as "- [ ] item" and "- [x] item" lines, so they need no extra storage.
export function parseCheck(line:string){const m=/^- \[( |x|X)\] ?(.*)$/.exec(line);return m?{done:m[1]!==' ',text:m[2]??''}:null;}
export const hasCheck=(body:string)=>body.split('\n').some(l=>parseCheck(l));
export function checkProgress(body:string){let done=0,total=0;for(const l of body.split('\n')){const c=parseCheck(l);if(c){total++;if(c.done)done++;}}return {done,total};}
// A recording or file sits in the text as a line like [[voice:<id>]] or [[file:<id>]] (see zarn-note-blocks); cards and tasks leave those lines out.
export const stripMarkers=(body:string)=>body.split('\n').filter(l=>!/^\[\[(voice|file):[0-9a-f-]{36}\]\]$/.test(l.trim())).join('\n');
// How a note's text reads on a card: tick boxes as ☐ and ☑.
export const previewText=(body:string)=>stripMarkers(body).trim().split('\n').map(l=>{const c=parseCheck(l);return c?`${c.done?'☑':'☐'} ${c.text}`:l;}).join('\n');

// Voice notes: recordings attached to a note, kept in a private storage bucket and played through signed links.
export const AUDIO_BUCKET='zarn-note-audio';
export const AUDIO_COLUMNS='id,note_id,user_id,path,mime,duration_s,created_at';
export type NoteAudio={id:string;note_id:string;user_id:string;path:string;mime:string;duration_s:number;created_at:string};
export const fmtDuration=(s:number)=>`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;

// Files on notes: documents and images, kept in a private storage bucket. The type is worked out from the file name, so the allowed
// list below matches the bucket's and a file the browser cannot name still uploads.
export const FILES_BUCKET='zarn-note-files';
export const FILE_COLUMNS='id,note_id,user_id,path,name,mime,size_bytes,created_at';
export type NoteFile={id:string;note_id:string;user_id:string;path:string;name:string;mime:string;size_bytes:number;created_at:string};
export const MAX_FILE_BYTES=25*1024*1024;
export const MAX_FILES_PER_NOTE=10;
const FILE_MIME:Record<string,string>={pdf:'application/pdf',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',ppt:'application/vnd.ms-powerpoint',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',odt:'application/vnd.oasis.opendocument.text',ods:'application/vnd.oasis.opendocument.spreadsheet',odp:'application/vnd.oasis.opendocument.presentation',rtf:'application/rtf',txt:'text/plain',md:'text/markdown',csv:'text/csv',json:'application/json',zip:'application/zip',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp',avif:'image/avif',heic:'image/heic'};
export const fileExt=(name:string)=>{const i=name.lastIndexOf('.');return i<0?'':name.slice(i+1).toLowerCase();};
export const fileMime=(name:string)=>FILE_MIME[fileExt(name)]??null;
export const FILE_ACCEPT=Object.keys(FILE_MIME).map(e=>`.${e}`).join(',');
export const isImage=(mime:string)=>mime.startsWith('image/')&&mime!=='image/heic';
export const fmtSize=(b:number)=>b<1024?`${b} B`:b<1048576?`${Math.round(b/1024)} KB`:`${(b/1048576).toFixed(1)} MB`;
