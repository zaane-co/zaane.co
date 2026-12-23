import type {Metadata} from 'next';
import {Check,Database,EyeOff,KeyRound,Lock,MapPin,ShieldCheck,Sparkles,UserCheck,Wallet} from 'lucide-react';
import {Cta,Faq,Tag} from '@/components/zarn-site/ui';
import {pick} from '@/lib/zarn-site/faq';

export const metadata:Metadata={title:'Security',description:'How ZARN keeps your agency’s data safe: your own accounts, database-level access rules, an encrypted Vault and invite-only sign-in.'};

const points=[
 {icon:Database,title:'Your accounts, your data',text:'ZARN runs on a database, storage and hosting owned by your company. After handover nobody outside your company has access.'},
 {icon:ShieldCheck,title:'Rules in the database',text:'Every table has row-level security. Who can read a channel, a client or a file is checked by the database itself.'},
 {icon:Wallet,title:'Money stays with admins',text:'Deal values, invoices, receipts and finance are visible only to the owner and admins, enforced by the same rules.'},
 {icon:Lock,title:'An encrypted Vault',text:'Client logins, API keys and files are encrypted with AES-256-GCM using a key only your company holds. Every view is logged.'},
 {icon:UserCheck,title:'Invite-only sign-in',text:'Nobody can sign up on their own. Admins invite people, set roles, give guests end dates and switch access off.'},
 {icon:KeyRound,title:'A protected owner',text:'The owner account can’t be deleted, demoted or deactivated, so your company never loses control of its workspace.'},
 {icon:Sparkles,title:'An assistant with your permissions',text:'The AI assistant only reads what the person asking can already see, and it only acts after they confirm.'},
 {icon:MapPin,title:'No tracking between clock-ins',text:'Location at clock-in is optional and recorded only at that moment. Nobody is tracked in between.'},
 {icon:EyeOff,title:'Private links that expire',text:'Docs and Vault items shared outside the team use password links with expiry dates, and you can turn them off any time.'},
];
const yours=['Keep the Vault key we give you somewhere safe. Without it, Vault items can’t be read.','Keep the logins for your hosting, database, storage and email accounts safe.','Keep at least two admins so one person is never the only way in.','Choose a database plan with daily backups.'];

export default function Security(){
 return <>
  <section className="sec"><div className="wrap hero">
   <Tag>Security</Tag><h1>Built so your data stays yours, <span className="dim">seen only by the right people</span></h1>
   <p className="lead">An agency holds its clients’ logins, files, plans and money. ZARN keeps all of it on your accounts.</p>
  </div></section>

  <section className="sec dark" data-dark>
   <div className="wrap sh center"><Tag>Security and access</Tag><h2 className="rv">Nine ways ZARN protects your work</h2></div>
   <div className="wrap" style={{padding:0}}><div className="grid3">{points.map(p=><div key={p.title} className="rv"><p.icon className="chrome" color="url(#chrome)" strokeWidth={1.3}/><b>{p.title}</b><p>{p.text}</p></div>)}</div></div>
  </section>

  <section className="sec"><div className="wrap get">
   <div><Tag>Your part</Tag><h2 style={{marginTop:22}} className="rv">What your company looks after <span className="dim">once the accounts are yours.</span></h2></div>
   <div className="get-items">{yours.map(t=><div key={t} className="rv"><span className="ico"><Check/></span><div><p style={{fontSize:15,lineHeight:'24px',color:'var(--ink)',marginTop:8}}>{t}</p></div></div>)}</div>
  </div></section>

  <section className="sec"><div className="wrap"><Faq items={pick('Where does our data live?','Who can see money and invoices?','How do we reset passwords once you’ve handed over?','Can we add clients or freelancers?','What happens if the licence ends?')}/></div></section>
  <Cta/>
 </>;
}
