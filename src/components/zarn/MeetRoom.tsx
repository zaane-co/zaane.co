'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {Hand,Link2,Mic,UserPlus,MicOff,MonitorUp,MonitorX,PhoneOff,Users,Video,VideoOff,Loader2,CalendarDays,ArrowLeft,ShieldCheck,Check} from 'lucide-react';
import {useZarn} from './ZarnProvider';
import {PeoplePicker} from './Dialogs';
import {Avatar} from './format';

// A team meeting room on Cloudflare Realtime. One connection to the SFU per person: we publish our mic, camera and
// (when sharing) screen, and pull everyone else's tracks. Video is pulled for up to MAX_VIDEO people so phones keep up;
// everyone's audio is always pulled.
const MAX_VIDEO=12,BEAT_MS=2500;
type Track={name:string;kind:'audio'|'video'|'screen'};
type Peer={user_id:string;session_id:string;tracks:Track[];mic:boolean;cam:boolean;hand:boolean;name:string;avatar:string|null};
type Remote={audio?:MediaStream;video?:MediaStream;screen?:MediaStream};
async function api<T>(body:Record<string,unknown>):Promise<T>{
 const r=await fetch('/api/zarn/meet',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),keepalive:body.action==='leave'});
 const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Something went wrong.');return j as T;
}
const initials=(n:string)=>n.trim().split(/\s+/).slice(0,2).map(w=>w[0]?.toUpperCase()??'').join('')||'?';

function Tile({peer,stream,kind,speaking,self,mirror}:{peer:{name:string;avatar:string|null;mic:boolean;hand:boolean;cam:boolean};stream:MediaStream|null;kind:'cam'|'screen';speaking?:boolean;self?:boolean;mirror?:boolean}){
 const v=useRef<HTMLVideoElement>(null);
 useEffect(()=>{if(v.current&&v.current.srcObject!==stream)v.current.srcObject=stream;},[stream]);
 const show=!!stream&&(kind==='screen'||peer.cam);
 return <div className={`zmr-tile${speaking?' is-speaking':''}${kind==='screen'?' is-screen':''}`}>
  {show?<video ref={v} autoPlay playsInline muted className={mirror?'is-mirror':''}/>:<span className="zmr-av">{peer.avatar?/* eslint-disable-next-line @next/next/no-img-element */<img src={peer.avatar} alt=""/>:initials(peer.name)}</span>}
  <span className="zmr-name">{!peer.mic&&kind==='cam'&&<MicOff size={13}/>}{kind==='screen'?`${peer.name}’s screen`:self?`${peer.name} (you)`:peer.name}</span>
  {peer.hand&&kind==='cam'&&<span className="zmr-hand"><Hand size={16}/></span>}
 </div>;
}
function RemoteAudio({stream}:{stream:MediaStream}){
 const a=useRef<HTMLAudioElement>(null);
 useEffect(()=>{if(a.current){a.current.srcObject=stream;void a.current.play().catch(()=>{});}},[stream]);
 return <audio ref={a} autoPlay/>;
}

export default function MeetRoom({id,minimized,onPhase}:{id:string;minimized?:boolean;onPhase?:(p:string)=>void}){
 const router=useRouter();
 const {me,people:byId}=useZarn();
 const [phase,setPhase]=useState<'lobby'|'joining'|'in'|'left'>('lobby'),[title,setTitle]=useState(''),[err,setErr]=useState(''),[missing,setMissing]=useState(false);
 const [mic,setMic]=useState(true),[cam,setCam]=useState(true),[hand,setHand]=useState(false),[sharing,setSharing]=useState(false),[people,setPeople]=useState(false),[copied,setCopied]=useState(false);
 const [mySid,setMySid]=useState(''),[adding,setAdding]=useState(false),[invited,setInvited]=useState<string[]>([]),[host,setHost]=useState(false),[open,setOpen]=useState(false),[inviters,setInviters]=useState<string[]>([]),[permOpen,setPermOpen]=useState(false);
 const invite=async(ids:string[])=>{const r=await api<{invited:number}>({action:'invite',id,user_ids:ids});setAdding(false);setInvited(v=>[...new Set([...v,...ids])]);window.dispatchEvent(new CustomEvent('zarn-toast',{detail:r.invited===1?'Invited 1 person':`Invited ${r.invited} people`}));};
 // Who was asked to this meeting, as a stack of faces (a green dot on the ones who are in it right now).
 const [peers,setPeers]=useState<Peer[]>([]),[remotes,setRemotes]=useState<Record<string,Remote>>({}),[speaking,setSpeaking]=useState<Set<string>>(new Set()),[local,setLocal]=useState<MediaStream|null>(null);
 const inNow=new Set(peers.map(p=>p.user_id)),shownInv=invited.filter(u=>byId[u]).slice(0,5);
 const invitedUi=shownInv.length?<div className="zmr-invited" title={invited.map(u=>byId[u]?.display_name).filter(Boolean).join(', ')}><span className="zmr-stack">{shownInv.map(u=><Avatar key={u} m={byId[u]} size={28} online={inNow.has(u)}/>)}{invited.length>shownInv.length&&<i className="zmr-more">+{invited.length-shownInv.length}</i>}</span><small>{invited.length} invited</small></div>:null;
 // Only the host can add people, unless they switched on "Let others add people" (and then only once you are in the meeting).
 const hostRef=useRef(false);useEffect(()=>{hostRef.current=host;},[host]);
 const canAdd=host||(phase==='in'&&(open||inviters.includes(me.user_id)));
 // Host only: who may add people. Both switches take effect at once for the host and within a few seconds for everyone else.
 const saveFail=(e:unknown)=>window.dispatchEvent(new CustomEvent('zarn-toast',{detail:(e as Error).message}));
 const setPolicy=()=>{const next=!open;setOpen(next);void api({action:'settings',id,members_can_invite:next}).catch(e=>{setOpen(!next);saveFail(e);});};
 const toggleInviter=(u:string)=>{const was=inviters,next=was.includes(u)?was.filter(x=>x!==u):[...was,u];setInviters(next);void api({action:'settings',id,inviters:next}).catch(e=>{setInviters(was);saveFail(e);});};
 const permPeople=peers.filter(p=>p.user_id!==me.user_id);
 const policyUi=host?<span className="zmr-permwrap"><button type="button" className={`zn-btn zmr-ic${open||inviters.length?' is-on':''}`} aria-label="Who can add people" title="Who can add people" onClick={()=>setPermOpen(v=>!v)}><ShieldCheck size={16}/></button>
  {permOpen&&<><div className="zmr-perm-back" onClick={()=>setPermOpen(false)}/><div className="zmr-perm" role="dialog" aria-label="Who can add people">
   <b>Who can add people</b>
   <label className="zmr-policy"><input type="checkbox" checked={open} onChange={setPolicy}/>Everyone in the meeting</label>
   <small>{open?'Anyone in the meeting can add people.':'Only you, plus anyone you pick below.'}</small>
   {!open&&<ul>{permPeople.map(p=><li key={p.user_id}><label className="zmr-policy"><input type="checkbox" checked={inviters.includes(p.user_id)} onChange={()=>toggleInviter(p.user_id)}/>{p.name}</label></li>)}
    {!permPeople.length&&<li><small>People appear here once they join.</small></li>}</ul>}
  </div></>}</span>:null;
 const addUi=adding?<PeoplePicker title="Add people to this meeting" confirm="Invite" onClose={()=>setAdding(false)} onPick={invite}/>:null;
 const pc=useRef<RTCPeerConnection|null>(null),session=useRef(''),chain=useRef<Promise<unknown>>(Promise.resolve());
 const mids=useRef(new Map<string,{sessionId:string;name:string}>()),pulled=useRef(new Set<string>()),trackOwner=useRef(new Map<string,string>());
 const screenTx=useRef<RTCRtpTransceiver|null>(null),screenName=useRef(''),flags=useRef({mic:true,cam:true,hand:false}),drop=useRef<string[]>([]);
 const localRef=useRef<MediaStream|null>(null),isCall=useRef(false);
 // A channel call held in this room: keep the call's own record (who's in, ringing, the line in the chat) in step.
 const callApi=useCallback((action:string,keep=false)=>{if(!isCall.current)return;void fetch('/api/zarn/calls',{method:'POST',keepalive:keep,headers:{'Content-Type':'application/json'},body:JSON.stringify({action,call_id:id})}).catch(()=>{});},[id]);
 useEffect(()=>{localRef.current=local;},[local]);
 const phaseRef=useRef('lobby');
 useEffect(()=>{phaseRef.current=phase;onPhase?.(phase);},[phase,onPhase]);
 // Closed while still in the meeting (for example by opening a different meeting): say so, so others don't wait for the timeout.
 useEffect(()=>()=>{if(phaseRef.current==='in')void fetch('/api/zarn/meet',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'leave',id})}).catch(()=>{});},[id]);
 useEffect(()=>()=>{localRef.current?.getTracks().forEach(t=>t.stop());},[]);
 const run=useCallback(<T,>(fn:()=>Promise<T>)=>{const p=chain.current.then(fn,fn);chain.current=p.catch(()=>{});return p;},[]);

 useEffect(()=>{void api<{room:{title:string;call:boolean;invited?:string[];host?:boolean;open?:boolean;inviters?:string[]}}>({action:'room',id}).then(d=>{setTitle(d.room.title);isCall.current=d.room.call;setInvited(d.room.invited??[]);setHost(!!d.room.host);setOpen(!!d.room.open);setInviters(d.room.inviters??[]);}).catch(e=>{setErr((e as Error).message);setMissing(true);});},[id]);
 // Camera and mic preview in the lobby.
 useEffect(()=>{if(phase!=='lobby')return;let stream:MediaStream|null=null,on=true;
  void navigator.mediaDevices?.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:{width:{ideal:640},height:{ideal:360},frameRate:{ideal:20,max:24}}})
   .catch(()=>navigator.mediaDevices.getUserMedia({audio:true}).then(s=>{setCam(false);return s;})).then(s=>{if(!on){s.getTracks().forEach(t=>t.stop());return;}stream=s;setLocal(s);})
   .catch(()=>setErr('Allow the microphone (and camera) in your browser to join.'));
  return()=>{on=false;void stream;};},[phase]);
 useEffect(()=>{if(!local)return;local.getAudioTracks().forEach(t=>{t.enabled=mic;});local.getVideoTracks().forEach(t=>{t.enabled=cam;});flags.current={mic,cam,hand};},[local,mic,cam,hand]);

 const pull=useCallback((list:Peer[])=>run(async()=>{
  const c=pc.current;if(!c)return;
  let video=0;const want:{sessionId:string;name:string}[]=[];
  for(const p of list){if(p.session_id===session.current)continue;
   for(const t of p.tracks){const key=`${p.session_id}:${t.name}`;if(pulled.current.has(key))continue;
    if(t.kind==='video'&&video>=MAX_VIDEO)continue;want.push({sessionId:p.session_id,name:t.name});}
   if(p.tracks.some(t=>t.kind==='video'))video++;}
  if(!want.length)return;
  const r=await api<{tracks:{mid:string|null;name:string;sessionId:string;error:string|null}[];sdp:string|null}>({action:'pull',id,tracks:want});
  for(const t of r.tracks)if(t.mid&&!t.error){mids.current.set(t.mid,{sessionId:t.sessionId,name:t.name});pulled.current.add(`${t.sessionId}:${t.name}`);}
  if(r.sdp){await c.setRemoteDescription({type:'offer',sdp:r.sdp});const a=await c.createAnswer();await c.setLocalDescription(a);await api({action:'renegotiate',id,sdp:a.sdp});}
 }),[id,run]);

 async function join(){
  if(!local){setErr('Allow the microphone to join.');return;}
  setErr('');setPhase('joining');
  try{
   const j=await api<{sessionId:string;iceServers:RTCIceServer[];room:{title:string}}>({action:'join',id,mic,cam});
   session.current=j.sessionId;setMySid(j.sessionId);setTitle(j.room.title);
   const c=new RTCPeerConnection({iceServers:j.iceServers,bundlePolicy:'max-bundle'});pc.current=c;
   c.ontrack=e=>{const m=e.transceiver.mid;const who=m?mids.current.get(m):undefined;if(!who)return;
    const kind=e.track.kind==='audio'?'audio':who.name.endsWith('-screen')||who.name.includes('-screen-')?'screen':'video';
    trackOwner.current.set(e.track.id,who.sessionId);
    const st=new MediaStream([e.track]);setRemotes(r=>({...r,[who.sessionId]:{...r[who.sessionId],[kind]:st}}));};
   const tracks:{mid:string;name:string;kind:'audio'|'video'}[]=[],txs:{tx:RTCRtpTransceiver;name:string;kind:'audio'|'video'}[]=[];
   for(const t of local.getTracks()){const kind=t.kind==='audio'?'audio':'video';
    const tx=c.addTransceiver(t,{direction:'sendonly',streams:[local],...(kind==='video'?{sendEncodings:[{maxBitrate:400_000,maxFramerate:20}]}:{})});
    txs.push({tx,name:`${me.user_id.slice(0,8)}-${kind}-${Date.now().toString(36)}`,kind});}
   await run(async()=>{const o=await c.createOffer();await c.setLocalDescription(o);
    for(const x of txs)if(x.tx.mid)tracks.push({mid:x.tx.mid,name:x.name,kind:x.kind});
    const r=await api<{sdp:string}>({action:'push',id,sdp:o.sdp,tracks});await c.setRemoteDescription({type:'answer',sdp:r.sdp});});
   setPhase('in');callApi('join');
  }catch(e){setErr((e as Error).message);setPhase('lobby');pc.current?.close();pc.current=null;}
 }

 // Heartbeat: say we're here, read who else is, and pull anything new.
 useEffect(()=>{if(phase!=='in')return;let on=true;
  const beat=async()=>{callApi('beat');try{const d=drop.current;drop.current=[];
    const r=await api<{peers:Peer[];open?:boolean;inviters?:string[]}>({action:'beat',id,...flags.current,...(d.length?{drop:d}:{})});if(!on)return;setPeers(r.peers);if(!hostRef.current){setOpen(!!r.open);setInviters(r.inviters??[]);} // the host's own changes show at once; everyone else picks them up on the next check-in
    void pull(r.peers);
    const live=new Set(r.peers.map(p=>p.session_id));setRemotes(x=>Object.fromEntries(Object.entries(x).filter(([k])=>live.has(k))));}catch{}};
  void beat();const t=window.setInterval(()=>void beat(),BEAT_MS);
  // Browsers slow timers in a background tab: check in the moment the tab (or the connection) comes back.
  const wake=()=>{if(document.visibilityState==='visible')void beat();};document.addEventListener('visibilitychange',wake);window.addEventListener('online',wake);
  // Who is talking: each incoming audio track's level from the connection stats, read about once a second.
  const lv=window.setInterval(()=>{const c=pc.current;if(!c)return;void c.getStats().then(st=>{const now=new Set<string>();
   st.forEach((x:{type:string;kind?:string;trackIdentifier?:string;audioLevel?:number})=>{if(x.type!=='inbound-rtp'||x.kind!=='audio'||!x.trackIdentifier)return;const who=trackOwner.current.get(x.trackIdentifier);if(who&&(x.audioLevel??0)>0.04)now.add(who);});
   setSpeaking(s=>s.size===now.size&&[...now].every(x=>s.has(x))?s:now);}).catch(()=>{});},800);
  return()=>{on=false;window.clearInterval(t);window.clearInterval(lv);document.removeEventListener('visibilitychange',wake);window.removeEventListener('online',wake);};},[phase,id,pull,callApi]);
 // Send changes to mic, camera and hand straight away instead of waiting for the next beat.
 useEffect(()=>{if(phase==='in')void api({action:'beat',id,mic,cam,hand}).catch(()=>{});},[mic,cam,hand,phase,id]);

 const leave=useCallback(()=>{void api({action:'leave',id}).catch(()=>{});callApi('leave');pc.current?.close();pc.current=null;local?.getTracks().forEach(t=>t.stop());screenTx.current?.sender.track?.stop();setPhase('left');},[id,local,callApi]);
 useEffect(()=>{if(phase!=='in')return;const f=()=>{void fetch('/api/zarn/meet',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'leave',id})});callApi('leave',true);};
  window.addEventListener('pagehide',f);return()=>window.removeEventListener('pagehide',f);},[phase,id,callApi]);
 useEffect(()=>()=>{pc.current?.close();},[]);

 async function share(){
  const c=pc.current;if(!c)return;
  if(sharing){const t=screenTx.current?.sender.track;t?.stop();await screenTx.current?.sender.replaceTrack(null);drop.current.push(screenName.current);setSharing(false);return;}
  try{const s=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:{ideal:12,max:15}},audio:false});const track=s.getVideoTracks()[0];
   const nm=`${me.user_id.slice(0,8)}-screen-${Date.now().toString(36)}`;screenName.current=nm;
   track.onended=()=>{void screenTx.current?.sender.replaceTrack(null);drop.current.push(nm);setSharing(false);};
   await run(async()=>{const tx=c.addTransceiver(track,{direction:'sendonly',sendEncodings:[{maxBitrate:1_200_000}]});screenTx.current=tx;
    const o=await c.createOffer();await c.setLocalDescription(o);
    const r=await api<{sdp:string}>({action:'push',id,sdp:o.sdp,tracks:[{mid:tx.mid!,name:nm,kind:'screen'}]});await c.setRemoteDescription({type:'answer',sdp:r.sdp});});
   setSharing(true);
  }catch(e){if((e as Error).name!=='NotAllowedError')setErr((e as Error).message);}
 }

 // Away from the meeting's page but still in it: just the small bar, with everyone's sound still playing.
 const meP={name:me.display_name,avatar:me.avatar_url||null,mic,cam,hand};
 if(minimized&&phase==='in'){
  // Away from the meeting's page: a small floating window with one person's video (a shared screen first), plus the controls.
  const rest=peers.filter(p=>p.session_id!==mySid);
  const sharer=rest.find(p=>remotes[p.session_id]?.screen&&p.tracks.some(t=>t.kind==='screen'));
  const feat=sharer??rest.find(p=>p.tracks.some(t=>t.kind==='video'))??rest[0];
  const tile=sharer?<Tile peer={sharer} stream={remotes[sharer.session_id]?.screen??null} kind="screen"/>
   :feat?<Tile peer={feat} stream={feat.tracks.some(t=>t.kind==='video')?remotes[feat.session_id]?.video??null:null} kind="cam" speaking={speaking.has(feat.session_id)}/>
   :<Tile peer={meP} stream={local} kind="cam" self mirror/>;
  return <div className="zmr-mini" role="region" aria-label="Meeting in progress">
   <Link href={`/zarn/meet/${id}`} className="zmr-mini-view" aria-label="Back to the meeting">{tile}</Link>
   <div className="zmr-mini-row">
    <Link href={`/zarn/meet/${id}`} className="zmr-mini-title"><i className="zmr-mini-dot"/><span>{title||'Meeting'}</span><small>{rest.length+1} in</small></Link>
    <button type="button" className={`zmr-btn${mic?'':' is-off'}`} aria-label={mic?'Mute':'Unmute'} onClick={()=>setMic(v=>!v)}>{mic?<Mic size={16}/>:<MicOff size={16}/>}</button>
    <button type="button" className={`zmr-btn${cam?'':' is-off'}`} aria-label={cam?'Camera off':'Camera on'} disabled={!local?.getVideoTracks().length} onClick={()=>setCam(v=>!v)}>{cam?<Video size={16}/>:<VideoOff size={16}/>}</button>
    <button type="button" className="zmr-btn is-leave" aria-label="Leave the meeting" onClick={leave}><PhoneOff size={16}/></button>
   </div>
   {rest.map(p=>remotes[p.session_id]?.audio?<RemoteAudio key={`a-${p.session_id}`} stream={remotes[p.session_id]!.audio!}/>:null)}
  </div>;
 }
 if(missing)return <div className="zn-page"><div className="zmr-center"><CalendarDays size={30}/><h2>This meeting isn’t available</h2><p>{err}</p><Link className="zn-btn" href="/zarn/meetings">Back to Meetings</Link></div></div>;
 if(phase==='left')return <div className="zn-page"><div className="zmr-center"><h2>You left {title||'the meeting'}</h2><div className="zmr-row"><button type="button" className="zn-btn is-primary" onClick={()=>{setPeers([]);setRemotes({});pulled.current.clear();mids.current.clear();setPhase('lobby');}}>Rejoin</button><Link className="zn-btn" href="/zarn/meetings">Meetings</Link></div></div></div>;
 if(phase!=='in')return <div className="zn-page"><div className="zmr-lobby-bar"><button type="button" className="zn-btn zmr-back" onClick={()=>{if(window.history.length>1)router.back();else router.push('/zarn/meetings');}}><ArrowLeft size={15}/>Back</button></div><div className="zmr-lobby">
  <div className="zmr-preview"><Tile peer={meP} stream={local} kind="cam" self mirror/></div>
  <div className="zmr-lobby-side"><h1>{title||'Meeting'}</h1><p>Check your camera and mic, then join.</p>
   {invitedUi}
   <div className="zmr-row"><button type="button" className={`zmr-btn${mic?'':' is-off'}`} aria-label={mic?'Mute':'Unmute'} onClick={()=>setMic(v=>!v)}>{mic?<Mic size={20}/>:<MicOff size={20}/>}</button>
    <button type="button" className={`zmr-btn${cam?'':' is-off'}`} aria-label={cam?'Camera off':'Camera on'} disabled={!local?.getVideoTracks().length} onClick={()=>setCam(v=>!v)}>{cam?<Video size={20}/>:<VideoOff size={20}/>}</button></div>
   {err&&<p className="zb-err is-flush" role="alert">{err}</p>}
   <button type="button" className="zn-btn is-primary zmr-join" disabled={phase==='joining'||!local} onClick={()=>void join()}>{phase==='joining'?<><Loader2 size={16} className="zn-spin"/>Joining…</>:'Join now'}</button>
   {(canAdd||policyUi)&&<div className="zmr-actions">{canAdd&&<button type="button" className="zn-btn" onClick={()=>setAdding(true)}><UserPlus size={15}/>Add people</button>}{policyUi}</div>}
  </div>{addUi}</div></div>;

 const others=peers.filter(p=>p.session_id!==mySid);
 const screens=others.filter(p=>remotes[p.session_id]?.screen&&p.tracks.some(t=>t.kind==='screen'));
 const n=others.length+1,cols=n<=1?1:n<=4?2:n<=9?3:n<=16?4:5;
 const tiles=[<Tile key="me" peer={meP} stream={local} kind="cam" self mirror/>,...others.map(p=><Tile key={p.session_id} peer={p} stream={p.tracks.some(t=>t.kind==='video')?remotes[p.session_id]?.video??null:null} kind="cam" speaking={speaking.has(p.session_id)}/>)];
 return <div className="zn-page zmr">
  <header className="zmr-top"><div><b>{title}</b><small>{n} in the meeting</small></div>
   {invitedUi}
   <div className="zmr-top-acts">{policyUi}{canAdd&&<button type="button" className="zn-btn zmr-ic" aria-label="Add people" title="Add people" onClick={()=>setAdding(true)}><UserPlus size={16}/></button>}<button type="button" className="zn-btn zmr-ic" aria-label={copied?'Link copied':'Copy link'} title={copied?'Link copied':'Copy link'} onClick={()=>{void navigator.clipboard.writeText(`${location.origin}/zarn/m/${id.slice(0,8)}`);setCopied(true);setTimeout(()=>setCopied(false),1800);}}>{copied?<Check size={16}/>:<Link2 size={16}/>}</button></div></header>
  {addUi}
  <div className={`zmr-stage${screens.length?' has-screen':''}`}>
   {screens.length>0&&<div className="zmr-screen"><Tile peer={screens[0]} stream={remotes[screens[0].session_id]?.screen??null} kind="screen"/></div>}
   <div className="zmr-grid" style={{'--cols':screens.length?1:cols} as React.CSSProperties}>{tiles}</div>
   {people&&<aside className="zmr-people"><h3>People <small>{n}</small></h3><ul>{[{...meP,user_id:me.user_id,session_id:mySid},...others].map(p=><li key={p.session_id}><span>{p.name}{p.user_id===me.user_id?' (you)':''}</span>{p.hand&&<Hand size={14}/>}{p.mic?<Mic size={14}/>:<MicOff size={14} className="is-off"/>}</li>)}</ul></aside>}
  </div>
  {others.map(p=>remotes[p.session_id]?.audio?<RemoteAudio key={`a-${p.session_id}`} stream={remotes[p.session_id]!.audio!}/>:null)}
  {err&&<p className="zb-err" role="alert">{err}</p>}
  <nav className="zmr-bar" aria-label="Meeting controls">
   <button type="button" className={`zmr-btn${mic?'':' is-off'}`} aria-label={mic?'Mute':'Unmute'} onClick={()=>setMic(v=>!v)}>{mic?<Mic size={20}/>:<MicOff size={20}/>}</button>
   <button type="button" className={`zmr-btn${cam?'':' is-off'}`} aria-label={cam?'Camera off':'Camera on'} disabled={!local?.getVideoTracks().length} onClick={()=>setCam(v=>!v)}>{cam?<Video size={20}/>:<VideoOff size={20}/>}</button>
   {typeof navigator!=='undefined'&&'getDisplayMedia' in (navigator.mediaDevices??{})&&<button type="button" className={`zmr-btn${sharing?' is-on':''}`} aria-label={sharing?'Stop sharing':'Share screen'} onClick={()=>void share()}>{sharing?<MonitorX size={20}/>:<MonitorUp size={20}/>}</button>}
   <button type="button" className={`zmr-btn${hand?' is-on':''}`} aria-label={hand?'Lower hand':'Raise hand'} onClick={()=>setHand(v=>!v)}><Hand size={20}/></button>
   <button type="button" className={`zmr-btn${people?' is-on':''}`} aria-label="People" onClick={()=>setPeople(v=>!v)}><Users size={20}/></button>
   <button type="button" className="zmr-btn is-leave" aria-label="Leave" onClick={leave}><PhoneOff size={20}/></button>
  </nav>
 </div>;
}
