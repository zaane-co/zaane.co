// The floating note window and the notes board live in different parts of the app, so they talk through browser events:
// the board asks the window to open a note, and the window tells every board what it saved or deleted.
import type {Note,NoteScope} from './zarn-notes';

export type NoteEvent={type:'upsert';note:Note}|{type:'delete';id:string}|{type:'audio';noteId:string;count:number}|{type:'files';noteId:string;count:number};
export type OpenNote={note?:Note;siblings?:Note[];initial?:string;attach?:NoteScope|null};

export const emitNote=(d:NoteEvent)=>window.dispatchEvent(new CustomEvent<NoteEvent>('zarn-note',{detail:d}));
export function onNote(fn:(d:NoteEvent)=>void){const h=(e:Event)=>fn((e as CustomEvent<NoteEvent>).detail);window.addEventListener('zarn-note',h);return()=>window.removeEventListener('zarn-note',h);}
export const openNoteWindow=(d:OpenNote={})=>window.dispatchEvent(new CustomEvent<OpenNote>('zarn-note-open',{detail:d}));
