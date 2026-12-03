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
// Pinned notes first, then newest first.
export const sortNotes=(list:Note[])=>[...list].sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.created_at.localeCompare(a.created_at));
