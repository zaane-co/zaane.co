'use client';
import {Fragment} from 'react';
import {useEffect,useRef,useState} from 'react';
import {deliverDrop,hasDropTarget,isFileDrag} from './drop';
import Link from 'next/link';
import {usePathname,useRouter} from 'next/navigation';
import {FileSignature,BellRing,Clock,HardDrive,BookUser,StickyNote,Phone,MessageSquareText,PencilLine,Check,ChevronRight,ExternalLink,Smile,FileText,Bookmark,FolderKanban,Hash,AtSign,TrendingUp,Bell,Files,ListChecks,Volume2,VolumeX,Briefcase,ChevronDown,ChevronLeft,Contact,Download,Home,LayoutDashboard,LogOut,MessageSquare,MessageSquarePlus,Moon,Plus,Search,Settings2,Sun,UserPlus,UserRound,Users,X,Inbox,Wallet,Receipt,CalendarClock,Building2,KanbanSquare,Archive,Mail,Landmark,BarChart3,Tags,PieChart,Gauge,Activity,CalendarDays,Palette,ListOrdered} from 'lucide-react';
import {ACCENTS,useAccent,writeAccent} from '@/lib/zarn-accent';
import {useAdminTheme,writeTheme} from '@/lib/admin-theme';
import {useZarn} from './ZarnProvider';
import {Avatar} from './format';
import {NewProject} from './Projects';
import {ManageGroups} from './ProjectExtras';
import Assistant from './Assistant';
import ZBotMark from './ZBotMark';
import {Browse,Invite,Modal,NewChannel,NewDm,Profile,SearchDialog} from './Dialogs';
import AddClient from './AddClient';
import {useInstall} from './ZarnPwa';
import ProfileSheet from './ProfileSheet';
import {tones,useSound,useSoundSettings} from '@/lib/zarn-sound';
import SoundDialog from './SoundDialog';
import Preferences from './Preferences';
import Invites from './Invites';
import NotifyPrompt from './NotifyPrompt';
import InstallPrompt from './InstallPrompt';
import CareAlerts from './CareAlerts';
import {inAppBrowser} from './ZarnPwa';
import ConfirmProvider from './ConfirmProvider';
import NoteWindow from './NoteWindow';
import {usePushState} from '@/lib/zarn-push-client';
import CallProvider from './CallProvider';
import {ClockModals,ClockProvider,ClockRail} from './Clock';
import {useMailWatch} from './MailWatch';
import MeetHost from './MeetHost';
import MeetingNudge from './MeetingNudge';
import {ChannelRow,ShellCtx,useNav,type Dialog} from './nav';

type Area='chat'|'business'|'finance'|'performance'|'clients'|'projects'|'drive'|'mail';
const areaOf=(p:string):Area=>p.startsWith('/zarn/performance')?'performance':p.startsWith('/zarn/mail')?'mail':p.startsWith('/zarn/drive')||p.startsWith('/zarn/docs')||p.startsWith('/zarn/sheets')||p.startsWith('/zarn/forms')||p.startsWith('/zarn/slides')?'drive':p.startsWith('/zarn/projects')?'projects':p.startsWith('/zarn/clients')||p.startsWith('/zarn/crm')||p.startsWith('/zarn/business/clients')?'clients':p==='/zarn/business'||/^\/zarn\/business\/(invoices|money|receipts|bills|books|reports|categories|transactions)(\/|$)/.test(p)?'finance':p.startsWith('/zarn/business')?'business':'chat';
// Phone tab roots (tab bar visible). Inside a conversation the tab bar hides and a back arrow shows instead.
const tabs=['/zarn/home','/zarn/todos','/zarn/drive','/zarn/projects','/zarn/clients'];

// ZARN layout. Computers: a rail switches between Chat, Business and Clients, with that area's sidebar.
// Phones: Slack-style bottom tabs (Home, DMs, Clients, Activity, You), full-screen lists, back arrows in conversations.
export default function ZarnShell({children,workspace='ZARN'}:{children:React.ReactNode;workspace?:string}){
 const z=useZarn(),{me,channels}=z,pathname=usePathname(),{light}=useAdminTheme(),accent=useAccent();
 const [colorOpen,setColorOpen]=useState(false);
 // On phones the bottom tab bar sits over the end of the page. While text is being selected it slides away,
 // so dragging the selection handle down keeps scrolling instead of stopping on the bar.
 useEffect(()=>{const root=document.documentElement;
  const on=()=>{const sel=document.getSelection();root.classList.toggle('zn-selecting',!!sel&&!sel.isCollapsed&&sel.toString().length>0);};
  document.addEventListener('selectionchange',on);return()=>{document.removeEventListener('selectionchange',on);root.classList.remove('zn-selecting');};},[]);
 const nav=useNav(),{staffAdmin,guest,canCreate,canBusiness,canAddClient,starred,rooms,dms,clients,archivedClients,badges}=nav;
 const mailUnread=useMailWatch(!guest);
 // Everyone on the team appears under Direct messages, even before you have talked; clicking starts the DM.
 const dmWith=new Set(dms.flatMap(c=>(c.dm_key??"").split(",")));
 const hasSelf=dms.some(c=>c.dm_key===z.me.user_id);
 const newPeople=guest?[]:Object.values(z.people).filter(p=>!p.deactivated_at&&(p.user_id===z.me.user_id?!hasSelf:!dmWith.has(p.user_id))).sort((a,b)=>a.user_id===z.me.user_id?-1:b.user_id===z.me.user_id?1:a.display_name.localeCompare(b.display_name));
 const [menu,setMenu]=useState(false),[dialog,setDialog]=useState<Dialog>(null),[collapsed,setCollapsedRaw]=useState<Record<string,boolean>>({archivedclients:true});
 // Remember which sidebar sections you collapsed or opened, on this device, so they stay that way after a reload or a new visit.
 // eslint-disable-next-line react-hooks/set-state-in-effect -- read once on the client; reading it in the initial state would not match the server-rendered page
 useEffect(()=>{try{const s=JSON.parse(localStorage.getItem('zarn_nav_collapsed')||'null');if(s&&typeof s==='object')setCollapsedRaw(c=>({...c,...s}));}catch{}},[]);
 const setCollapsed=(fn:(c:Record<string,boolean>)=>Record<string,boolean>)=>setCollapsedRaw(c=>{const n=fn(c);try{localStorage.setItem('zarn_nav_collapsed',JSON.stringify(n));}catch{}return n;});
 const [newProject,setNewProject]=useState(false),[managingGroups,setManagingGroups]=useState(false),[clientQ,setClientQ]=useState(''),[profileId,setProfileId]=useState<string|null>(null),[quick,setQuick]=useState(false),[meMenu,setMeMenu]=useState(false),[prefs,setPrefs]=useState<null|'availability'|'notifications'|'appearance'>(null);
 useEffect(()=>{if(!profileId)return;const pop=()=>{if(!(history.state as {znProfile?:number}|null)?.znProfile)setProfileId(null);};window.addEventListener('popstate',pop);return()=>window.removeEventListener('popstate',pop);},[profileId]);
 const router=useRouter();
 const {mode:installMode,install}=useInstall(),sound=useSound(),soundCfg=useSoundSettings(),push=usePushState(),[soundOpen,setSoundOpen]=useState(false),[installDone,setInstallDone]=useState(false);
 const routeArea=areaOf(pathname);
 // Drive remembers where you were (a folder, or an open doc or sheet), so leaving to answer a chat and coming back returns you there.
 const [driveLast,setDriveLast]=useState('/zarn/drive');
 useEffect(()=>{
  const save=()=>{if(areaOf(location.pathname)==='drive')setDriveLast(location.pathname+location.search);};
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the address bar, which only exists after render
  if(routeArea==='drive')save();
  window.addEventListener('zarn-drive-moved',save);return()=>window.removeEventListener('zarn-drive-moved',save);
 },[pathname,routeArea]);
 const [area,setArea]=useState<Area>(routeArea);
 // Follow the route's area whenever the route changes.
 const [seenPath,setSeenPath]=useState(pathname),[fileDrag,setFileDrag]=useState(false);
 if(seenPath!==pathname){setSeenPath(pathname);setArea(routeArea);setMenu(false);setQuick(false);}
 // A file dropped outside a drop area would make the browser open it and leave ZARN. Stop that everywhere and hand the
 // file to the open message box. Drop areas that handle it themselves (the message box, Files, the assistant) never reach here.
 useEffect(()=>{
  let depth=0;
  const enter=(e:DragEvent)=>{if(isFileDrag(e)){depth++;setFileDrag(true);}};
  const over=(e:DragEvent)=>{if(isFileDrag(e))e.preventDefault();};
  const leave=(e:DragEvent)=>{if(isFileDrag(e)){depth=Math.max(0,depth-1);if(!depth)setFileDrag(false);}};
  // Capture phase, so the highlight clears even when a drop area stops the event from bubbling up.
  const done=()=>{depth=0;setFileDrag(false);};
  const drop=(e:DragEvent)=>{
   if(!isFileDrag(e)||e.defaultPrevented)return;
   e.preventDefault();
   if(e.dataTransfer?.files.length)deliverDrop(e.dataTransfer.files);
  };
  window.addEventListener('dragenter',enter);window.addEventListener('dragover',over);window.addEventListener('dragleave',leave);window.addEventListener('drop',drop);
  window.addEventListener('drop',done,true);window.addEventListener('dragend',done,true);
  return()=>{window.removeEventListener('dragenter',enter);window.removeEventListener('dragover',over);window.removeEventListener('dragleave',leave);window.removeEventListener('drop',drop);window.removeEventListener('drop',done,true);window.removeEventListener('dragend',done,true);};
 },[]);
 useEffect(()=>{const k=(e:KeyboardEvent)=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setDialog('search');}if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='j'&&me.account_type!=='guest'){e.preventDefault();setDialog(d=>d==='assistant'?null:'assistant');}};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[]);

 const shownClients=clients.filter(c=>z.title(c).toLowerCase().includes(clientQ.toLowerCase()));
 const isTab=tabs.includes(pathname)||pathname==='/zarn';
 // Where the phone back arrow goes from the current screen.
 // The phone back arrow returns to the screen you actually came from (like a native app). Only when there is no
 // earlier ZARN screen (opened from a notification or a link) does it fall back to the parent screen below.
 const trail=useRef<string[]>([]);
 useEffect(()=>{const t=trail.current;if(t[t.length-1]!==pathname){if(t[t.length-2]===pathname)t.pop();else t.push(pathname);}},[pathname]);
 const goBack=(e:React.MouseEvent)=>{const t=trail.current;if(t.length>1){e.preventDefault();router.back();}};
 const back=(()=>{
  const m=pathname.match(/^\/zarn\/c\/([0-9a-f-]{36})/);
  if(m)return '/zarn/home';
  if(pathname.startsWith('/zarn/clients/'))return '/zarn/clients';
  if(pathname.startsWith('/zarn/people'))return '/zarn/dms';
  return '/zarn/home';
 })();

 const section=(id:string,label:string,children:React.ReactNode,add?:()=>void)=><div className="zn-section">
  <div className="zn-section-head"><button type="button" className="zn-section-toggle" onClick={()=>setCollapsed(c=>({...c,[id]:!c[id]}))}><ChevronDown size={14} className={collapsed[id]?'is-closed':''}/>{label}</button>{add&&<button type="button" className="zn-section-add" aria-label={`Add ${label.toLowerCase()}`} data-tip={`Add ${label.toLowerCase()}`} onClick={add}><Plus size={15}/></button>}</div>
  {!collapsed[id]&&children}
 </div>;
 const link=(href:string,icon:React.ReactNode,label:string,badge?:number,exact=true)=><Link href={href} className={`zn-nav-item is-big-link${(exact?pathname===href:pathname.startsWith(href))?' is-active':''}${badge?' is-unread':''}`}>{icon}<span>{label}</span>{badge?<em className="zn-badge">{badge}</em>:null}</Link>;
 // Home on a computer opens #general (or the first open channel), like it does on sign-in.
 const homeHref=()=>{const c=channels.find(x=>x.name==='general'&&!x.archived_at&&z.membership[x.id])??channels.find(x=>x.kind!=='dm'&&!x.archived_at&&z.membership[x.id]);return c?`/zarn/c/${c.id}`:'/zarn';};
 const railBtn=(a:Area,icon:React.ReactNode,label:string,badge:number)=><button type="button" className={`zn-rail-btn${area===a?' is-on':''}`} aria-pressed={area===a} onClick={()=>{setArea(a);if(routeArea!==a)router.push(a==='chat'?homeHref():a==='business'?'/zarn/business/contacts':a==='finance'?'/zarn/business':`/zarn/${a}`);}}><span className="zn-rail-icon">{icon}{badge>0&&<em>{badge>99?'99+':badge}</em>}</span><small>{label}</small></button>;
 const tab=(href:string,icon:React.ReactNode,label:string,badge:number,go=href)=>{const on=pathname===href||(href==='/zarn/home'&&pathname==='/zarn');return <Link href={go} className={`zn-tab${on?' is-on':''}`} aria-label={label} aria-current={on?'page':undefined}><span className="zn-tab-icon">{icon}{badge>0&&<em>{badge>99?'99+':badge}</em>}</span><small className="zn-tab-label">{label}</small></Link>;};
 const quickAction=(icon:React.ReactNode,label:string,go:()=>void)=><button type="button" role="menuitem" className="zn-quick-item" onClick={()=>{setQuick(false);go();}}><span>{icon}</span><small>{label}</small></button>;

 // A profile is its own step in the back history, so iOS swipe-back (or Android back) closes it instead of leaving the chat.
 const openProfile=(uid:string|null)=>{if(uid&&!profileId){try{history.pushState({...(history.state??{}),znProfile:1},'',location.href);}catch{}}setProfileId(uid);};
 const leaveProfile=()=>{const st=history.state as {znProfile?:number}|null;if(st?.znProfile){const rest={...st};delete rest.znProfile;try{history.replaceState(rest,'',location.href);}catch{}}setProfileId(null);};
 const closeProfile=()=>{if((history.state as {znProfile?:number}|null)?.znProfile)history.back();else setProfileId(null);};
 return <ConfirmProvider><CallProvider><ClockProvider><ShellCtx.Provider value={{open:setDialog,profile:openProfile}}>
 <div className={`zarn${light?' is-light':''}${isTab?' is-tab':' is-deep'}${routeArea==='drive'||routeArea==='mail'?' is-drive':''}${fileDrag&&hasDropTarget()?' is-file-drag':''}`} style={{'--z-accent':accent.hex} as React.CSSProperties} data-lenis-prevent>
 <ClockModals/>{!guest&&<MeetingNudge/>}
  <div className="zn-nav-wrap">
   <nav className="zn-rail" aria-label="Areas">
    <button type="button" className="zn-rail-logo" aria-label="Workspace menu" onClick={()=>setMenu(v=>!v)}><img src="/zarn%20logo2.png" alt="ZARN"/></button>
    {railBtn('chat',<MessageSquare size={20}/>,'Home',badges.home+badges.dms)}
    <button type="button" className={`zn-rail-btn${area==='drive'?' is-on':''}`} aria-pressed={area==='drive'} onClick={()=>{setArea('drive');if(routeArea!=='drive')router.push(driveLast);else if(!pathname.startsWith('/zarn/drive'))router.push('/zarn/drive');}}><span className="zn-rail-icon"><HardDrive size={20}/></span><small>Drive</small></button>
    {!guest&&<button type="button" className={`zn-rail-btn${area==='mail'?' is-on':''}`} aria-pressed={area==='mail'} onClick={()=>{setArea('mail');if(pathname!=='/zarn/mail')router.push('/zarn/mail');}}><span className="zn-rail-icon"><Mail size={20}/>{mailUnread>0&&<em className="zn-rail-dot" aria-label={`${mailUnread} unread emails`}>{mailUnread>99?'99+':mailUnread}</em>}</span><small>Mail</small></button>}
    {!guest&&railBtn('projects',<FolderKanban size={20}/>,'Projects',badges.projects)}
    {canBusiness&&railBtn('business',<TrendingUp size={20}/>,'Business',0)}
    {canBusiness&&railBtn('finance',<Landmark size={20}/>,'Finance',0)}
    {staffAdmin&&!guest&&railBtn('performance',<Gauge size={20}/>,'Performance',0)}
    {!guest&&railBtn('clients',<Briefcase size={20}/>,'Clients',badges.clients)}
    {!guest&&<button type="button" className={`zn-rail-btn${dialog==='assistant'?' is-on':''}`} aria-pressed={dialog==='assistant'} onClick={()=>setDialog('assistant')}><span className="zn-rail-icon zn-rail-zbot"><ZBotMark size={22}/></span><small>Z-BOT</small></button>}
    <div className="zn-rail-foot">
     {!guest&&<ClockRail/>}
     <button type="button" className="zn-rail-round" aria-label="New message" data-tip="New message" onClick={()=>setDialog('dm')}><Plus size={20}/></button>
     <button type="button" className="zn-rail-round" aria-label={light?'Dark mode':'Light mode'} data-tip={light?'Dark mode':'Light mode'} onClick={()=>writeTheme(!light)}>{light?<Moon size={18}/>:<Sun size={18}/>}</button>
     <button type="button" className={`zn-rail-me${z.away?' is-away':''}`} aria-label="Your account" aria-haspopup="menu" aria-expanded={meMenu} onClick={()=>setMeMenu(v=>!v)}><Avatar m={me} size={34} online={!z.away}/></button>
    </div>
    {meMenu&&<><button type="button" className="zn-scrim" aria-label="Close" onClick={()=>setMeMenu(false)}/><div className="zn-me-menu" role="menu">
     <div className="zn-me-head"><Avatar m={me} size={44}/><span><b>{me.display_name}</b><small><i className={z.away?'is-away':''}/>{z.away?'Away':'Active'}</small></span></div>
     <button type="button" className="zn-me-status" onClick={()=>{setMeMenu(false);setDialog('status');}}><Smile size={18}/><span>{me.status_text?`${me.status_emoji??''} ${me.status_text}`.trim():'Update your status'}</span></button>
     <button type="button" role="menuitem" onClick={()=>{z.setAway(!z.away);setMeMenu(false);}}>Set yourself as <b>{z.away?'active':'away'}</b></button>
     <button type="button" role="menuitem" onClick={()=>{setMeMenu(false);setPrefs('notifications');}}>Notifications<em>{push.state==='on'?'On':push.state==='error'?'Fix':'Off'}<ChevronRight size={15}/></em></button>
     <div className="zn-me-sep"/>
     <button type="button" role="menuitem" onClick={()=>{setMeMenu(false);openProfile(me.user_id);}}>Profile</button>
     <button type="button" role="menuitem" onClick={()=>{setMeMenu(false);setPrefs('availability');}}>Preferences</button>
     {me.zarnAdmin&&<Link role="menuitem" href="/zarn/admin" onClick={()=>setMeMenu(false)}>ZARN admin</Link>}
     <Link role="menuitem" href="/zarn/password" onClick={()=>setMeMenu(false)}>Account settings<em><ExternalLink size={15}/></em></Link>
     <div className="zn-me-sep"/>
     <button type="button" role="menuitem" onClick={()=>void signOut()}>Sign out of ZARN</button>
    </div></>}
   </nav>
   <aside className="zn-sidebar">
    <div className="zn-workspace">
     <button type="button" className="zn-ws-btn" onClick={()=>setMenu(v=>!v)} aria-expanded={menu}><b>{area==='chat'?workspace:area==='business'?'Business':area==='finance'?'Finance':area==='performance'?'Performance':area==='projects'?'Projects':guest?'Your space':'Clients'}</b>{guest&&<span className="zn-guest-tag">Client</span>}<ChevronDown size={14}/></button>
     {area==='chat'&&<button type="button" className="zn-icon" aria-label="New message" data-tip="New message" onClick={()=>setDialog('dm')}><MessageSquarePlus size={17}/></button>}
     {area==='clients'&&canAddClient&&<button type="button" className="zn-icon" aria-label="Add client" data-tip="Add client" onClick={()=>setDialog('client')}><Plus size={18}/></button>}
     {menu&&<><button type="button" className="zn-scrim" aria-label="Close" onClick={()=>setMenu(false)}/><div className="zn-menu">
      <div className="zn-menu-me"><Avatar m={me} size={36} online/><span><b>{me.display_name}</b><small>{me.status_text||me.title||me.email}</small></span></div>
      <button type="button" onClick={()=>{setMenu(false);setDialog('profile');}}><UserRound size={15}/>Profile and status</button>
      <button type="button" role="switch" aria-checked={light} className="zn-theme-toggle" onClick={()=>writeTheme(!light)}><Sun size={15}/>Light mode<i className={light?'is-on':''}/></button>
      <button type="button" onClick={()=>{setMenu(false);setColorOpen(true);}}><Palette size={15}/>Colour theme<em><i className="zn-swatch-dot" style={{background:accent.hex}}/>{accent.name}<ChevronRight size={14}/></em></button>
      <button type="button" onClick={()=>{setMenu(false);setSoundOpen(true);}}>{sound?<Volume2 size={15}/>:<VolumeX size={15}/>}Message sounds<em>{sound?(tones.find(t=>t.id===soundCfg.tone)?.label??'On'):'Off'}<ChevronRight size={14}/></em></button>
      <button type="button" onClick={()=>{setMenu(false);setPrefs('notifications');}}><Bell size={15}/>Notifications<em>{push.state==='on'?'On':push.state==='error'?'Fix':'Off'}<ChevronRight size={14}/></em></button>
      {push.state==='error'&&<p className="zn-menu-note">{push.reason}</p>}
      {installMode&&<button type="button" onClick={()=>{setMenu(false);if(installMode==='prompt')void install();else setDialog('install');}}><Download size={15}/>Install ZARN on this device</button>}
      {staffAdmin&&<><div className="zn-menu-sep"/><p className="zn-menu-label">Admin</p>
       <button type="button" onClick={()=>{setMenu(false);setDialog('invite');}}><UserPlus size={15}/>Invite people</button>
       <Link href="/zarn/admin"><Settings2 size={15}/>ZARN admin</Link></>}
      {me.staffRole&&<Link href="/admin"><LayoutDashboard size={15}/>Studio admin</Link>}
      <div className="zn-menu-sep"/>
      <button type="button" className="is-danger" onClick={()=>void signOut()}><LogOut size={15}/>Sign out</button>
     </div></>}
    </div>
    <div className="zn-nav" data-lenis-prevent>
     {area==='chat'&&<>
      <button type="button" className="zn-nav-item zn-search-btn" onClick={()=>setDialog('search')}><Search size={15}/><span>Search</span><kbd>⌘K</kbd></button>
      {section('inbox','Inbox',<>
       {link('/zarn/activity',<Bell size={18} strokeWidth={1.75}/>,'Activity')}
       {link('/zarn/mentions',<AtSign size={18} strokeWidth={1.75}/>,'Mentions',badges.activity)}
       {link('/zarn/threads',<MessageSquareText size={18} strokeWidth={1.75}/>,'Threads')}
       {link('/zarn/calls',<Phone size={18} strokeWidth={1.75}/>,'Calls')}
       {!guest&&link('/zarn/meetings',<CalendarDays size={18} strokeWidth={1.75}/>,'Meetings')}
       {me.account_type!=='guest'&&<span className="zn-mail-phone">{link('/zarn/mail',<Mail size={18} strokeWidth={1.75}/>,'Mail',mailUnread||undefined)}</span>}
       {link('/zarn/drafts',<PencilLine size={18} strokeWidth={1.75}/>,'Drafts')}</>)}
      {section('library','Library',<>
        {link('/zarn/saved',<Bookmark size={18} strokeWidth={1.75}/>,'Saved')}
        {!guest&&link('/zarn/notes',<StickyNote size={18} strokeWidth={1.75}/>,'Notes')}
 {link('/zarn/people',<BookUser size={18} strokeWidth={1.75}/>,'Directories')}</>)}
      {section('tasks','Tasks',<>
       {link('/zarn/todos',<ListChecks size={18} strokeWidth={1.75}/>,'To-dos',z.dueTasks)}
       {!guest&&link('/zarn/time',<Clock size={18} strokeWidth={1.75}/>,'Time')}
       {!guest&&(me.zarnAdmin||z.rolesOf(me.user_id).some(r=>r.auto_assign))&&link('/zarn/team',<Users size={18} strokeWidth={1.75}/>,'Team progress')}</>)}
      {guest&&clients.length>0&&section('guestclients','Your space',clients.map(c=><ChannelRow key={c.id} c={c}/>))}
      {starred.length>0&&section('starred','Starred',starred.map(c=><ChannelRow key={c.id} c={c}/>))}
      <Invites/>
      {section('channels','Channels',<>{rooms.map(c=><ChannelRow key={c.id} c={c}/>)}{!guest&&<button type="button" className="zn-nav-item is-muted" onClick={()=>setDialog('browse')}><Plus size={15}/><span>Browse channels</span></button>}</>,canCreate?()=>setDialog('channel'):undefined)}
      {section('dms','Direct messages',<>{dms.map(c=><ChannelRow key={c.id} c={c}/>)}{newPeople.map(p=><button key={p.user_id} type="button" className="zn-nav-item" onClick={()=>void z.openDm([p.user_id])}><Avatar m={p} size={20} online={z.online.has(p.user_id)}/><span>{p.display_name}{p.user_id===z.me.user_id&&' (you)'}</span></button>)}{staffAdmin&&<button type="button" className="zn-nav-item is-muted" onClick={()=>setDialog('invite')}><UserPlus size={15}/><span>Invite people</span></button>}</>,()=>setDialog('dm'))}
     </>}
     {area==='business'&&<>
      {section('bizleads','Sales',<>
       {link('/zarn/business/contacts',<Users size={15}/>,'Contacts')}
       <div className="zn-nav-sub">{link('/zarn/business/leads',<UserPlus size={14}/>,'Leads')}</div>
       {link('/zarn/business/customers',<UserRound size={15}/>,'Customers')}
       <div className="zn-nav-sub">{link('/zarn/business/customers/archived',<Archive size={14}/>,'Archived')}</div>
       {link('/zarn/business/companies',<Building2 size={15}/>,'Companies')}
       {link('/zarn/business/deals',<KanbanSquare size={15}/>,'Deals')}
       {link('/zarn/business/followups',<BellRing size={15}/>,'Follow-ups')}
       {link('/zarn/business/proposals',<FileSignature size={15}/>,'Proposals')}
       {link('/zarn/business/templates',<MessageSquareText size={15}/>,'Templates')}
      </>)}
      <p className="zn-nav-note">Business runs on its own: its leads and customers are separate from Clients. Invoices and money are under Finance.</p>
     </>}
     {area==='performance'&&<>
      {section('perf','Performance',<>
       {link('/zarn/performance',<Gauge size={15}/>,'Overview')}
       {link('/zarn/performance/tasks',<ListChecks size={15}/>,'Tasks')}
       {link('/zarn/performance/projects',<FolderKanban size={15}/>,'Projects')}
       {link('/zarn/performance/work',<FileText size={15}/>,'Work')}
       {link('/zarn/performance/activity',<Activity size={15}/>,'Activity')}
       {link('/zarn/performance/meetings',<CalendarDays size={15}/>,'Meetings')}
       {link('/zarn/performance/attendance',<Clock size={15}/>,'Attendance')}
      </>)}
      {section('perfpeople','People',Object.values(z.people).filter(p=>p.account_type==='member'&&!p.deactivated_at).sort((a,b)=>a.display_name.localeCompare(b.display_name)).map(p=>
       <Link key={p.user_id} href={`/zarn/performance/p/${p.user_id}`} className={`zn-nav-item${pathname===`/zarn/performance/p/${p.user_id}`?' is-active':''}`}><Avatar m={p} size={20}/><span>{p.display_name}</span></Link>))}
      <p className="zn-nav-note">Only admins can see Performance.</p>
     </>}
     {area==='finance'&&<>
      {section('finbooks','Books',<>
       {link('/zarn/business',<PieChart size={15}/>,'Overview')}
       {link('/zarn/business/books',<Landmark size={15}/>,'Books',0,false)}
       {link('/zarn/business/money',<Wallet size={15}/>,'Money')}
       {link('/zarn/business/transactions',<ListOrdered size={15}/>,'Transactions')}
      </>)}
      {section('finin','Money in',<>
       {link('/zarn/business/invoices',<FileText size={15}/>,'Invoices',0,false)}
      </>)}
      {section('finout','Money out',<>
       {link('/zarn/business/bills',<CalendarClock size={15}/>,'Bills')}
       {link('/zarn/business/receipts',<Receipt size={15}/>,'Receipts')}
      </>)}
      {section('fininsight','Insight',<>
       {link('/zarn/business/reports',<BarChart3 size={15}/>,'Reports')}
       {link('/zarn/business/categories',<Tags size={15}/>,'Categories')}
      </>)}
      <p className="zn-nav-note">Finance covers the Business side: what you invoice, what you spend, and what’s in the bank.</p>
     </>}
     {area==='projects'&&<>
      {link('/zarn/projects',<FolderKanban size={15}/>,'All projects')}
      <button type="button" className="zn-nav-item zn-add-client" onClick={()=>setNewProject(true)}><Plus size={15}/><span>New project</span></button>
      {(me.zarnAdmin||z.projectGroups.some(g=>g.created_by===me.user_id))&&<button type="button" className="zn-nav-item zn-add-client" onClick={()=>setManagingGroups(true)}><Settings2 size={15}/><span>Manage groups</span></button>}
      {(()=>{const own=(z.projects??[]).filter(p=>!p.lead_id),live=own.filter(p=>!p.archived_at),arch=own.filter(p=>p.archived_at),row=(p:typeof own[number])=><Link key={p.id} href={`/zarn/projects/${p.id}`} className={`zn-nav-item${pathname===`/zarn/projects/${p.id}`?' is-active':''}`}><i className="zp-dot" style={{background:p.color}}>{p.name.slice(0,1).toUpperCase()}</i><span>{p.name}</span>{(()=>{const c=z.channels.find(x=>x.kind==='project'&&x.project_id===p.id),n=c&&!z.membership[c.id]?.muted?z.unread[c.id]?.unread??0:0;return n?<em className="zn-badge is-soft">{n>99?'99+':n}</em>:null;})()}</Link>;
       const groups=[...z.projectGroups.map(g=>({id:g.id,name:g.name,list:live.filter(p=>p.group_id===g.id)})),{id:'none',name:'No group',list:live.filter(p=>!p.group_id||!z.projectGroups.some(g=>g.id===p.group_id))}].filter(g=>g.list.length);
       return <>{groups.length?groups.map(g=><Fragment key={g.id}>{section(`pg-${g.id}`,g.name,g.list.map(row))}</Fragment>):<p className="zn-nav-note">No projects yet.</p>}{arch.length>0&&section('pg-archived',`Archived · ${arch.length}`,arch.map(row))}</>;})()}
     </>}
     {area==='clients'&&<>
      {clients.length>6&&<label className="zn-client-search"><Search size={14}/><input placeholder="Find a client" value={clientQ} onChange={e=>setClientQ(e.target.value)}/></label>}
      {canBusiness&&<>
       {link('/zarn/crm',<Briefcase size={15}/>,'Pipeline',0,false)}
       {link('/zarn/business/clients',<Users size={15}/>,'All clients')}
       </>}
      {staffAdmin||me.staffRole==='finance'||me.staffRole==='finance_staff'||me.staffRole==='sales'?<a className="zn-nav-item" href="/admin/invoices" target="_blank" rel="noopener noreferrer"><LayoutDashboard size={15}/><span>Invoices (admin)</span></a>:null}
      {canAddClient&&<button type="button" className="zn-nav-item zn-add-client" onClick={()=>setDialog('client')}><Plus size={15}/><span>Add client</span></button>}
      {section('myclients',guest?'Your space':staffAdmin?'All client spaces':'My clients',shownClients.length?shownClients.map(c=><ChannelRow key={c.id} c={c}/>):<p className="zn-nav-note">{clients.length?'No match.':'No client spaces yet. When you’re added to a client, it shows up here.'}</p>)}
      {archivedClients.length>0&&section('archivedclients',`Archived · ${archivedClients.length}`,archivedClients.map(c=><ChannelRow key={c.id} c={c}/>))}
     </>}
    </div>
   </aside>
  </div>
  <main className="zn-main">
   {!isTab&&<Link href={back} onClick={goBack} className="zn-icon zn-back" aria-label="Back"><ChevronLeft size={22}/>{(badges.home+badges.dms+badges.clients)>0&&<i className="zn-ping"/>}</Link>}
   {children}
   <MeetHost/>
  </main>
  {/* Phone dock (Slack-style): a floating icon bar plus a + button for quick actions. */}
  <div className="zn-dock">
   {quick&&<><button type="button" className="zn-scrim zn-quick-scrim" aria-label="Close" onClick={()=>setQuick(false)}/>
    <div className="zn-quick" role="menu" aria-label="Quick actions">
     {quickAction(<MessageSquarePlus size={24}/>,'Message',()=>setDialog('dm'))}
     {canCreate&&quickAction(<Hash size={24}/>,'Channel',()=>setDialog('channel'))}
     {canAddClient&&quickAction(<Briefcase size={24}/>,'Client',()=>setDialog('client'))}
     {quickAction(<Search size={24}/>,'Search',()=>setDialog('search'))}
     {quickAction(<UserRound size={24}/>,'Status',()=>setDialog('profile'))}
     {quickAction(<Contact size={24}/>,'People',()=>router.push('/zarn/people'))}
     {canBusiness&&quickAction(<TrendingUp size={24}/>,'Business',()=>router.push('/zarn/business'))}
     {staffAdmin&&quickAction(<UserPlus size={24}/>,'Invite',()=>setDialog('invite'))}
    </div></>}
   <nav className="zn-tabbar" aria-label="ZARN">
    {tab('/zarn/home',<Home size={24}/>,'Home',badges.home+badges.dms)}
    {!guest&&tab('/zarn/todos',<ListChecks size={24}/>,'To-do',z.dueTasks)}
    {tab('/zarn/drive',<HardDrive size={24}/>,'Drive',0,routeArea==='drive'?'/zarn/drive':driveLast)}
    {!guest&&tab('/zarn/projects',<FolderKanban size={24}/>,'Projects',badges.projects)}
    {!guest&&tab('/zarn/clients',<Briefcase size={24}/>,'Clients',badges.clients)}
   </nav>
  </div>
  {profileId&&<ProfileSheet userId={profileId} onClose={closeProfile} onLeave={leaveProfile} onEdit={()=>{closeProfile();setDialog('profile');}}/>}
  <InstallPrompt onDone={()=>setInstallDone(true)} onHelp={()=>setDialog('install')}/>
  <CareAlerts/>
  <NotifyPrompt wait={!installDone} installMode={installMode} onInstall={()=>setDialog('install')}/>
  {prefs&&<Preferences initial={prefs} onClose={()=>setPrefs(null)} onStatus={()=>{setPrefs(null);setDialog('profile');}}/>}
  <Toast/>
  <PrefsListener open={()=>setPrefs('availability')}/>
  {soundOpen&&<SoundDialog onClose={()=>setSoundOpen(false)}/>}
  {colorOpen&&<Modal title="Colour theme" onClose={()=>setColorOpen(false)}><div className="zn-modal-body">
   <p className="zn-note">Pick the colour for buttons, the selected item, badges and links. It is saved on this device and works in light and dark mode.</p>
   <div className="zn-swatches" role="radiogroup" aria-label="Colour theme">{ACCENTS.map(a=><button key={a.id} type="button" role="radio" aria-checked={accent.id===a.id} className={`zn-swatch${accent.id===a.id?' is-on':''}`} onClick={()=>writeAccent(a.id)}>
    <i style={{background:a.hex}}>{accent.id===a.id&&<Check size={16}/>}</i><span>{a.name}</span></button>)}</div>
  </div></Modal>}
  {dialog==='channel'&&<NewChannel onClose={()=>setDialog(null)}/>}
  {newProject&&<NewProject onClose={()=>setNewProject(false)}/>}
  {managingGroups&&<ManageGroups onClose={()=>setManagingGroups(false)}/>}
  {dialog==='assistant'&&<Assistant onClose={()=>setDialog(null)}/>}
  {dialog==='dm'&&<NewDm onClose={()=>setDialog(null)}/>}
  {dialog==='browse'&&<Browse onClose={()=>setDialog(null)}/>}
  {dialog==='search'&&<SearchDialog onClose={()=>setDialog(null)}/>}
  {(dialog==='profile'||dialog==='status')&&<Profile initialTab={dialog==='status'?'status':'profile'} onClose={()=>setDialog(null)}/>}
  {dialog==='invite'&&<Invite onClose={()=>setDialog(null)}/>}
  {dialog==='client'&&<AddClient onClose={()=>setDialog(null)}/>}
  {dialog==='install'&&<div className="zn-modal-scrim" onClick={()=>setDialog(null)}><div className="zn-modal" role="dialog" aria-label="Install ZARN" onClick={e=>e.stopPropagation()}>
   <div className="zn-modal-head"><h2>Install ZARN on {installMode==='ios'?'iPhone':'Android'}</h2><button type="button" aria-label="Close" onClick={()=>setDialog(null)}><X size={18}/></button></div>
   {installMode==='ios'
    ?<ol className="zn-steps"><li>Open zaane.co/zarn in <b>Safari</b>.</li><li>Tap the <b>Share</b> button (the square with an arrow).</li><li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol>
    :inAppBrowser()
     ?<ol className="zn-steps"><li>You’re inside another app’s browser, which can’t install ZARN.</li><li>Copy the link below and open it in <b>Chrome</b>.</li><li>Then tap <b>⋮</b> and choose <b>Install app</b>.</li></ol>
     :<ol className="zn-steps"><li>Open zaane.co/zarn in <b>Chrome</b>.</li><li>Tap the <b>⋮</b> menu at the top right.</li><li>Choose <b>Install app</b> (not “Add to Home screen”), then <b>Install</b>.</li></ol>}
   {installMode!=='ios'&&inAppBrowser()&&<button type="button" className="zn-btn is-primary" onClick={()=>{void navigator.clipboard.writeText('https://zaane.co/zarn');}}>Copy link</button>}
   <p className="zn-note">ZARN then opens full-screen from your home screen like any other app. “Add to Home screen” on its own only saves a shortcut that opens in the browser.</p>
  </div></div>}
 {me.account_type!=='guest'&&<NoteWindow/>}
 </div>
 </ShellCtx.Provider></ClockProvider></CallProvider></ConfirmProvider>;
}

export async function signOut(){await fetch('/api/zarn/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'logout'})});window.location.assign('/zarn/login');}

// Small confirmation pill: window.dispatchEvent(new CustomEvent('zarn-toast',{detail:'Saved'})).
function Toast(){
 const [msg,setMsg]=useState('');
 useEffect(()=>{let t:ReturnType<typeof setTimeout>;const h=(e:Event)=>{setMsg((e as CustomEvent<string>).detail);clearTimeout(t);t=setTimeout(()=>setMsg(''),2400);};window.addEventListener('zarn-toast',h);return()=>{window.removeEventListener('zarn-toast',h);clearTimeout(t);};},[]);
 return msg?<div className="zn-toast" role="status"><Check size={15}/>{msg}</div>:null;
}

// Lets other parts of ZARN (e.g. your profile's Settings button) open Preferences.
function PrefsListener({open}:{open:()=>void}){useEffect(()=>{window.addEventListener('zarn-open-prefs',open);return()=>window.removeEventListener('zarn-open-prefs',open);},[open]);return null;}
