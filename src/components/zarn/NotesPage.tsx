'use client';
import {StickyNote} from 'lucide-react';
import NotesPanel from './NotesPanel';
// Your notes in one place: jot something down first, attach it to a project, client or task whenever you want.
export default function NotesPage(){
 return <div className="zn-page">
  <header className="zn-page-head"><div><h1><StickyNote size={20}/>Notes</h1><p>Open a page and write. File it under a project, client or task whenever you like.</p></div></header>
  <div className="zno-page" data-lenis-prevent><NotesPanel/></div>
 </div>;
}
