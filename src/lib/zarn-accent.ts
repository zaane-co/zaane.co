'use client';
import {useSyncExternalStore} from 'react';
// Colour themes: each person picks the colour used for buttons, the active item, badges and links. Saved on this device, like light/dark.
export const ACCENTS=[
 {id:'red',name:'Red',hex:'#f10c45'},
 {id:'blue',name:'Blue',hex:'#2563eb'},
 {id:'indigo',name:'Indigo',hex:'#4f46e5'},
 {id:'purple',name:'Purple',hex:'#7c3aed'},
 {id:'pink',name:'Pink',hex:'#db2777'},
 {id:'orange',name:'Orange',hex:'#ea580c'},
 {id:'green',name:'Green',hex:'#16a34a'},
 {id:'teal',name:'Teal',hex:'#0d9488'},
] as const;
export type AccentId=typeof ACCENTS[number]['id'];
const KEY='zarn_accent',listeners=new Set<()=>void>();
const read=():AccentId=>{try{const v=localStorage.getItem(KEY);return ACCENTS.some(a=>a.id===v)?v as AccentId:'red';}catch{return 'red';}};
const subscribe=(fn:()=>void)=>{listeners.add(fn);return()=>{listeners.delete(fn);};};
export const writeAccent=(id:AccentId)=>{try{localStorage.setItem(KEY,id);}catch{}listeners.forEach(fn=>fn());};
export function useAccent(){const id=useSyncExternalStore(subscribe,read,()=>'red' as AccentId);return ACCENTS.find(a=>a.id===id)??ACCENTS[0];}
