'use client';
import {useEffect,useRef,useState} from 'react';
import {useAdminTheme,writeTheme} from '@/lib/admin-theme';
import TipLayer from '@/components/admin/TipLayer';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {ArrowLeft,BadgeCheck,Building2,Settings2,Hash,MessagesSquare,Bell,BookOpen,Briefcase,ChevronDown,ChevronsLeft,ChevronsRight,ExternalLink,FileText,FolderDown,Images,Inbox,LayoutDashboard,LogOut,Mail,Menu,Moon,PanelsTopLeft,Quote,Receipt,Search,Send,Settings,ShieldCheck,Sun,UserRound,Users,X,type LucideIcon} from 'lucide-react';

type User={name:string;email:string;role:string};
type Item={label:string;href:string;icon:LucideIcon;key?:string;children?:{label:string;href:string;key:string}[]};

const groups:{label:string;items:Item[]}[]=[
 {label:'Overview',items:[{label:'Dashboard',href:'/admin',icon:LayoutDashboard}]},
 {label:'Inbox',items:[
  {label:'Leads',href:'/admin/leads',key:'leads',icon:Inbox},
  {label:'Invoices',href:'/admin/invoices',key:'invoices',icon:Receipt},
  {label:'Contacts',href:'/admin/contacts',key:'contact_submissions',icon:Mail},
  {label:'Newsletter',href:'/admin/subscribers',icon:Send,children:[{label:'Subscribers',href:'/admin/subscribers',key:'subscribers'},{label:'Campaigns',href:'/admin/newsletter',key:'newsletter'},{label:'Templates',href:'/admin/newsletter/templates',key:'newsletter'},{label:'Unsubscribed',href:'/admin/subscribers/unsubscribed',key:'subscribers'}]},
 ]},
 {label:'Content',items:[
  {label:'Projects',href:'/admin/projects',icon:Briefcase,children:[{label:'All projects',href:'/admin/projects',key:'projects'},{label:'Categories',href:'/admin/project-categories',key:'blog_categories'}]},
  {label:'Blog',href:'/admin/blog',icon:BookOpen,children:[{label:'All Posts',href:'/admin/blog',key:'blog_posts'},{label:'New Post',href:'/admin/blog/new',key:'blog_posts'},{label:'Categories',href:'/admin/blog/categories',key:'blog_categories'},{label:'Archives',href:'/admin/blog/archives',key:'blog_posts'},{label:'Post Metrics',href:'/admin/blog/metrics',key:'blog_posts'},{label:'Comments',href:'/admin/blog/comments',key:'blog_posts'},{label:'Curated',href:'/admin/blog/curated',key:'blog_categories'},{label:'Editors',href:'/admin/editors',key:'users'}]},
  {label:'Media',href:'/admin/media',key:'media',icon:Images},
  {label:'Testimonials',href:'/admin/testimonials',key:'testimonials',icon:Quote},
  {label:'Team',href:'/admin/team_members',key:'team_members',icon:UserRound},
  {label:'Resources',href:'/admin/resources',key:'resources',icon:FolderDown},
  {label:'Careers',href:'/admin/jobs',key:'jobs',icon:FileText},
  {label:'Page content',href:'/admin/pages_content',key:'pages_content',icon:PanelsTopLeft},
 ]},
 {label:'Admin',items:[
  {label:'Users & roles',href:'/admin/users',key:'users',icon:ShieldCheck},
  {label:'Settings',href:'/admin/settings',key:'settings',icon:Settings},
 ]},
 // Shown only to people who are on ZARN / are ZARN admins (the layout adds these keys).
 {label:'ZARN',items:[
  {label:'ZARN chat',href:'/zarn',key:'zarn_chat',icon:MessagesSquare},
  {label:'ZARN admin',href:'/zarn/admin',key:'zarn_admin',icon:Settings2},
 ]},
];

// ZARN admin (behind the Studio/ZARN switcher).
const zarnGroups:{label:string;items:Item[]}[]=[
 {label:'ZARN',items:[{label:'Members',href:'/zarn/admin',icon:Users},{label:'Channels',href:'/zarn/admin/channels',icon:Hash},{label:'Roles',href:'/zarn/admin/roles',icon:BadgeCheck},{label:'Workspace',href:'/zarn/admin/workspace',icon:Building2}]},
];

async function signOut(){const to=window.location.pathname.startsWith('/zarn')?'/zarn/login':'/admin/login';try{await fetch('/api/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'logout'})});}finally{window.location.assign(to);}}

function useOutside<T extends HTMLElement>(open:boolean,close:()=>void){
 const ref=useRef<T>(null);
 useEffect(()=>{if(!open)return;const h=(e:MouseEvent)=>{if(ref.current&&!ref.current.contains(e.target as Node))close();};document.addEventListener('mousedown',h);return()=>document.removeEventListener('mousedown',h);},[open,close]);
 return ref;
}

// mode 'zarn' is the ZARN admin at /zarn/admin: same shell, ZARN nav and branding.
export default function AdminShell({user,allowedKeys,newLeads,children,mode='studio'}:{user:User;allowedKeys:string[];newLeads:number;children:React.ReactNode;mode?:'studio'|'zarn'}){
 const pathname=usePathname();
 const {light}=useAdminTheme();
 const [collapsed,setCollapsed]=useState(false);
 const [mobileOpen,setMobileOpen]=useState(false);
 const [search,setSearch]=useState('');
 const [profileOpen,setProfileOpen]=useState(false);
 const [userOpen,setUserOpen]=useState(false);
 const profileRef=useOutside<HTMLDivElement>(profileOpen,()=>setProfileOpen(false));
 const userRef=useOutside<HTMLDivElement>(userOpen,()=>setUserOpen(false));
 const searchRef=useRef<HTMLInputElement>(null);

 useEffect(()=>{const h=(e:KeyboardEvent)=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setCollapsed(false);setTimeout(()=>searchRef.current?.focus(),0);}};window.addEventListener('keydown',h);return()=>window.removeEventListener('keydown',h);},[]);
 const toggleTheme=()=>writeTheme(!light);

 const can=(key?:string)=>!key||allowedKeys.includes(key);
 const zarnMode=mode==='zarn';
 // Sidebar sections (Inbox, Content, Admin, ZARN) fold away; remembered on this device.
 const [closed,setClosed]=useState<string[]>([]);
 // eslint-disable-next-line react-hooks/set-state-in-effect -- device preference is read after hydration to avoid a mismatch
 useEffect(()=>{try{setClosed(JSON.parse(localStorage.getItem('za-nav-closed')||'[]'));}catch{}},[]);
 const toggleGroup=(l:string)=>setClosed(c=>{const n=c.includes(l)?c.filter(x=>x!==l):[...c,l];try{localStorage.setItem('za-nav-closed',JSON.stringify(n));}catch{}return n;});
 const visible=(zarnMode?zarnGroups:groups).map(g=>({...g,items:g.items.map(i=>({...i,children:i.children?.filter(c=>can(c.key))})).filter(i=>i.children?i.children.length>0:can(i.key))})).filter(g=>g.items.length);
 const isActive=(href:string)=>href==='/admin'||href==='/zarn/admin'||href==='/admin/subscribers'?pathname===href:href==='/admin/newsletter'?pathname===href||(pathname.startsWith(href+'/')&&!pathname.startsWith('/admin/newsletter/templates')):pathname===href||pathname.startsWith(href+'/');
 const subActive=(href:string)=>pathname===href||(href==='/admin/blog'&&/^\/admin\/blog\/[0-9a-f-]{36}$/.test(pathname));
 const groupActive=(i:Item)=>i.children?i.children.some(c=>isActive(c.href)):isActive(i.href);
 const [expanded,setExpanded]=useState<string|null>(()=>visible.flatMap(g=>g.items).find(i=>i.children&&groupActive(i))?.label??null);

 const flat=visible.flatMap(g=>g.items.flatMap(i=>i.children?i.children.map(c=>({label:c.label==='All Posts'?'Blog posts':c.label==='New Post'?'New blog post':c.label==='Archives'?'Blog archives':c.label==='Comments'?'Blog comments':c.label==='Curated'?'Curated links':c.label==='Editors'?'Blog editors':c.label==='All projects'?'Projects':c.label==='Categories'?(c.href==='/admin/project-categories'?'Project categories':'Blog categories'):c.label==='Gallery'?'Project gallery':c.label,href:c.href,icon:i.icon})):[{label:i.label,href:i.href,icon:i.icon}]));
 const results=search?flat.filter(i=>i.label.toLowerCase().includes(search.toLowerCase())):null;

 const first=(user.name||user.email).split(/[\s@]/)[0];
 const initial=(user.name||user.email).charAt(0).toUpperCase();
 const role=user.role.replace('_',' ');

 return <div className={`za-admin${light?' is-light':''}${collapsed?' is-collapsed':''}`}>
  {mobileOpen&&<button className="za-scrim" aria-label="Close menu" onClick={()=>setMobileOpen(false)}/>}
  <aside className={`za-sidebar${mobileOpen?' is-open':''}`} onClick={e=>{if((e.target as HTMLElement).closest('a'))setMobileOpen(false);}}>
   <div className="za-sidebar-top">
    {zarnMode?<Link href="/zarn/admin" className="za-brand" title="ZARN admin">
     <img src="/zarn%20logo2.png" alt="" className="za-brand-mark za-brand-zarn"/>
     <span className="za-brand-text">ZARN <small>Admin</small></span>
    </Link>:<Link href="/admin" className="za-brand" title="Zaane admin">
     <img src="/zaane-mark.svg" alt="" className="za-brand-mark"/>
     <span className="za-brand-text">Zaane <small>Studio</small></span>
    </Link>}
    <button className="za-icon-btn za-collapse" onClick={()=>setCollapsed(v=>!v)} aria-label={collapsed?'Expand sidebar':'Collapse sidebar'}>{collapsed?<ChevronsRight size={16}/>:<ChevronsLeft size={16}/>}</button>
    <button className="za-icon-btn za-mobile-close" onClick={()=>setMobileOpen(false)} aria-label="Close menu"><X size={16}/></button>
   </div>
   <nav className="za-nav" aria-label="Admin navigation" data-lenis-prevent>
    <div className="za-search">
     <Search size={14}/>
     <input ref={searchRef} value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search menu…" aria-label="Search menu"/>
     <kbd>⌘K</kbd>
    </div>
    {results?(results.length?results.map(i=><NavLink key={i.href+i.label} href={i.href} label={i.label} Icon={i.icon} active={isActive(i.href)}/>):<p className="za-nav-empty">No results</p>):
    visible.map((g,gi)=><div key={g.label} className="za-nav-group">
     {gi>0&&<button type="button" className="za-nav-label" aria-expanded={!closed.includes(g.label)} onClick={()=>toggleGroup(g.label)}>{g.label}<ChevronDown size={12} className={`za-nav-label-chev${closed.includes(g.label)?' is-closed':''}`}/></button>}
     {(gi===0||collapsed||!closed.includes(g.label))&&g.items.map(i=>i.children?<div key={i.label}>
      <button className={`za-nav-item${groupActive(i)?' is-active':''}`} title={i.label} onClick={()=>{if(collapsed){setCollapsed(false);setExpanded(i.label);}else setExpanded(e=>e===i.label?null:i.label);}}>
       <i.icon size={17} strokeWidth={1.8}/><span className="za-nav-text">{i.label}</span>
       <ChevronDown size={13} className={`za-nav-chev${expanded===i.label?' is-open':''}`}/>
       {i.key==='leads'&&newLeads>0&&<span className="za-count">{newLeads}</span>}
      </button>
      {expanded===i.label&&!collapsed&&<div className="za-subnav">{i.children.map(c=><Link key={c.href+c.label} href={c.href} className={`za-subnav-item${subActive(c.href)?' is-active':''}`}><span className="za-dot"/>{c.label}</Link>)}</div>}
     </div>:<NavLink key={i.href} href={i.href} label={i.label} Icon={i.icon} active={isActive(i.href)} badge={i.key==='leads'?newLeads:0}/>)}
    </div>)}
   </nav>
   <div className="za-sidebar-foot" ref={userRef}>
    {zarnMode&&<a href="/zarn" className="za-nav-item za-nav-muted" title="Back to ZARN"><ArrowLeft size={16} strokeWidth={1.8}/><span className="za-nav-text">Back to ZARN</span></a>}
    <Link href="/" target="_blank" className="za-nav-item za-nav-muted" title="View website"><ExternalLink size={16} strokeWidth={1.8}/><span className="za-nav-text">View website</span></Link>
    <button className="za-user" onClick={()=>setUserOpen(v=>!v)}>
     <span className="za-avatar">{initial}</span>
     <span className="za-user-text"><strong>{user.name||'Zaane Studio'}</strong><small>{user.email}</small></span>
     <ChevronDown size={13} className={`za-nav-chev${userOpen?' is-open':''}`}/>
    </button>
    {userOpen&&<div className="za-menu za-menu-up"><MenuBody user={user} initial={initial} role={role} canSettings={can('settings')} close={()=>setUserOpen(false)}/></div>}
   </div>
  </aside>

  <div className="za-body">
   <header className="za-header">
    <div className="za-header-left">
     <button className="za-icon-btn za-menu-btn" onClick={()=>setMobileOpen(true)} aria-label="Open menu"><Menu size={18}/></button>
     <p>Welcome back, <span>{first}</span></p>
    </div>
    <div className="za-header-right">
     <button className="za-icon-btn" onClick={toggleTheme} aria-label={light?'Switch to dark mode':'Switch to light mode'} data-tip={light?'Dark mode':'Light mode'}>{light?<Moon size={17}/>:<Sun size={17}/>}</button>
     {can('leads')&&<Link href="/admin/leads" className="za-icon-btn" aria-label={newLeads?`${newLeads} new leads`:'Leads'} data-tip={newLeads?`${newLeads} new lead${newLeads>1?'s':''}`:'No new leads'}><Bell size={17}/>{newLeads>0&&<span className="za-ping"/>}</Link>}
     <span className="za-header-divider"/>
     <div className="za-profile" ref={profileRef}>
      <button className="za-profile-btn" onClick={()=>setProfileOpen(v=>!v)} aria-label="Account menu"><span className="za-avatar">{initial}</span><ChevronDown size={13} className={`za-nav-chev${profileOpen?' is-open':''}`}/></button>
      {profileOpen&&<div className="za-menu za-menu-down"><MenuBody user={user} initial={initial} role={role} canSettings={can('settings')} close={()=>setProfileOpen(false)}/></div>}
     </div>
    </div>
   </header>
   <main className="za-main" data-lenis-prevent>{children}</main>
   <TipLayer/>
  </div>
 </div>;
}

function NavLink({href,label,Icon,active,badge=0}:{href:string;label:string;Icon:LucideIcon;active:boolean;badge?:number}){
 return <Link href={href} title={label} className={`za-nav-item${active?' is-active':''}`}><Icon size={17} strokeWidth={1.8}/><span className="za-nav-text">{label}</span>{badge>0&&<span className="za-count">{badge}</span>}</Link>;
}

function MenuBody({user,initial,role,canSettings,close}:{user:User;initial:string;role:string;canSettings:boolean;close:()=>void}){
 return <>
  <div className="za-menu-head"><span className="za-avatar za-avatar-lg">{initial}</span><div><strong>{user.name||'Zaane Studio'}</strong><small>{user.email}</small><em>{role}</em></div></div>
  <Link href="/" target="_blank" onClick={close} className="za-menu-item"><ExternalLink size={16}/>View website</Link>
  {canSettings&&<Link href="/admin/settings" onClick={close} className="za-menu-item"><Settings size={16}/>Settings</Link>}
  <div className="za-menu-sep"/>
  <button onClick={()=>void signOut()} className="za-menu-item za-menu-danger"><LogOut size={16}/>Sign out</button>
 </>;
}
