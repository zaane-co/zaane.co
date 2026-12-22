'use client';
import {useEffect,useState} from 'react';
import {usePathname} from 'next/navigation';
import MeetRoom from './MeetRoom';

const ROUTE=/^\/zarn\/meet\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;
// Keeps a meeting running while you use the rest of ZARN. The room lives here, in the shell that stays on screen, not on its own page:
// on the meeting's page it fills the screen; on any other page, while you are in the meeting, it shrinks to a small bar (mute, camera, leave,
// back to the meeting) and the call carries on. Leaving the meeting, or leaving the page before you have joined, closes it.
export default function MeetHost(){
 const path=usePathname(),routeId=ROUTE.exec(path)?.[1]?.toLowerCase()??null;
 const [id,setId]=useState<string|null>(null),[phase,setPhase]=useState('lobby');
 // eslint-disable-next-line react-hooks/set-state-in-effect -- remembers which meeting this is once its page has been opened
 useEffect(()=>{if(routeId)setId(routeId);},[routeId]);
 const active=routeId??(phase==='in'?id:null);
 if(!active)return null;
 const front=routeId===active;
 return <div className={`zmr-host ${front?'is-front':'is-mini'}`}><MeetRoom key={active} id={active} minimized={!front} onPhase={setPhase}/></div>;
}
