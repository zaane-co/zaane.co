import {Bell,Headphones,Phone,Pin,Users} from 'lucide-react';
import {Av,C,CheckCheck,Composer,FileCard,Msg,Rail,Sidebar,Voice} from './ZarnUI';

// The hero screen: licensed ZARN in dark mode, #general open with a thread on the right.
export default function AppMock(){
 return <div className="band-glass" aria-hidden><div className="zui app-z" style={{height:640}}><div className="z-app">
  <Rail/><Sidebar/>
  <div className="z-main">
   <div className="z-head"><h1># general</h1><span className="z-topic">Company news and the day’s plan</span><span className="z-acts"><i><Headphones/></i><i><Phone/></i><i><Pin/></i><i><Users/></i><i><Bell/></i></span></div>
   <div className="z-msgs">
    <div className="z-day"><span>Today</span></div>
    <Msg who="Ada Okafor" ini="AO" c={C.ada} time="9:02 AM" extra={<><div className="z-reacts"><span className="mine">🎉<b>4</b></span><span>👏<b>2</b></span></div><div className="z-thread-link">3 replies<span>Last reply 9:20 AM</span></div></>}>Northwind signed off the homepage. <span className="z-ment">@Tobi</span> can you move it to build today?</Msg>
    <Msg who="Tobi Kalu" ini="TK" c={C.tobi} time="9:10 AM" extra={<><Voice len="1:24"/><div className="z-ticks"><CheckCheck/>Seen by 9</div></>}>Recorded the walkthrough for the client.</Msg>
    <Msg who="Sola Martins" ini="SM" c={C.sola} time="9:14 AM" extra={<FileCard name="Bluefin-invoice-014.pdf" meta="PDF · 184 KB" kind="PDF" color="#dc2626"/>}>Bluefin invoice is out. Their hosting logins are in the Vault.</Msg>
   </div>
   <Composer to="#general"/>
  </div>
 </div></div></div>;
}
