import {AtSign,Bell,Briefcase,CalendarDays,Check,CheckCheck,ChevronDown,FileText,FolderKanban,Hash,Headphones,Landmark,Mail,MessageSquare,MessageSquareText,Mic,Paperclip,Phone,Play,Plus,Search,SendHorizontal,Smile,Sparkles,TrendingUp,HardDrive,Users,Star} from 'lucide-react';

// Pieces of licensed ZARN's real dark interface, rebuilt from its own markup and styles. Demo names only.
export const C={ada:'#7c3aed',tobi:'#0891b2',sola:'#ea580c',kemi:'#16a34a',dayo:'#db2777'};

export function Rail({on='chat'}:{on?:string}){
 const b=(k:string,I:typeof Bell,l:string,n?:number)=><div className={`z-rail-btn${on===k?' on':''}`}><span className="z-rail-icon"><I/>{n?<em>{n}</em>:null}</span><small>{l}</small></div>;
 return <nav className="z-rail"><span className="z-rail-logo">Z</span>
  {b('chat',MessageSquare,'Home',4)}{b('drive',HardDrive,'Drive')}{b('mail',Mail,'Mail')}{b('projects',FolderKanban,'Projects',2)}{b('business',TrendingUp,'Business')}{b('finance',Landmark,'Finance')}{b('clients',Briefcase,'Clients',1)}{b('ai',Sparkles,'Assistant')}
 </nav>;
}
export function Sidebar({active='general',title='Your Agency',mode='chat'}:{active?:string;title?:string;mode?:'chat'|'clients'}){
 const it=(I:typeof Bell|null,l:string,o:{on?:boolean;unread?:boolean;n?:number;dot?:string}={})=><div className={`z-item${o.on?' on':''}${o.unread?' unread':''}`}>{o.dot?<i className="z-cdot" style={{background:o.dot}}/>:I?<I/>:null}<span>{l}</span>{o.n?<em className="z-badge">{o.n}</em>:null}</div>;
 return <aside className="z-side"><div className="z-ws"><b>{mode==='clients'?'Clients':title}</b><Plus/></div>
  <div className="z-nav">
   <div className="z-item z-search"><Search/><span>Search</span><kbd>⌘K</kbd></div>
   {mode==='chat'?<>
    <div className="z-sec"><ChevronDown/>Inbox</div>
    {it(Bell,'Activity')}{it(AtSign,'Mentions',{n:2,unread:true})}{it(MessageSquareText,'Threads')}{it(Phone,'Calls')}{it(CalendarDays,'Meetings')}
    <div className="z-sec"><ChevronDown/>Channels</div>
    {it(Hash,'general',{on:active==='general'})}{it(Hash,'design',{unread:true,n:3})}{it(Hash,'dev')}{it(Hash,'sales')}
    <div className="z-sec"><ChevronDown/>Direct messages</div>
    {it(null,'Ada Okafor',{dot:C.ada})}{it(null,'Tobi Kalu',{dot:C.tobi,unread:true,n:1})}
   </>:<>
    <div className="z-sec"><ChevronDown/>Your clients</div>
    {it(null,'Northwind Foods',{dot:'#16a34a',on:true})}{it(null,'Bluefin Travel',{dot:'#0891b2',n:2})}{it(null,'Kora Studio',{dot:'#d97706'})}{it(null,'Lumen Health',{dot:'#7c3aed'})}
    <div className="z-sec"><ChevronDown/>Starred</div>{it(Star,'Website rebuild')}
   </>}
  </div></aside>;
}
export const Av=({n,c,on,sm}:{n:string;c:string;on?:boolean;sm?:boolean})=><span className={`z-av${sm?' sm':''}`} style={{background:c}}>{n}{on&&<i/>}</span>;
export function Msg({who,ini,c,time,children,extra}:{who:string;ini:string;c:string;time:string;children:React.ReactNode;extra?:React.ReactNode}){
 return <div className="z-msg"><Av n={ini} c={c} on/><div className="z-msg-main"><div className="z-msg-head"><b>{who}</b><time>{time}</time></div><p>{children}</p>{extra}</div></div>;
}
export function Composer({to}:{to:string}){
 return <div className="z-composer"><p>Message {to}</p><div className="z-bar"><i><Plus/></i><i><Paperclip/></i><i><Smile/></i><i><AtSign/></i><i><Mic/></i><i className="z-send"><SendHorizontal/></i></div></div>;
}
const bars=[5,9,13,8,15,11,6,12,14,7,10,13,6,9,12,8,5,10];
export const Voice=({len}:{len:string})=><span className="z-voice"><i><Play/></i><span>{bars.map((h,i)=><u key={i} style={{height:h}}/>)}</span><small>{len}</small></span>;
export const FileCard=({name,meta,kind,color}:{name:string;meta:string;kind:string;color:string})=><span className="z-file"><span className="z-file-ico" style={{background:color}}>{kind}</span><span><b>{name}</b><small>{meta}</small></span></span>;
export {Check,CheckCheck,FileText,Headphones,Users};
