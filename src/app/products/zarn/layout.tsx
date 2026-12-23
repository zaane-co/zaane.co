import type {Metadata} from 'next';
import {Geist,Geist_Mono,Inter} from 'next/font/google';
import Header from '@/components/zarn-site/Header';
import Footer from '@/components/zarn-site/Footer';
import Guides from '@/components/zarn-site/Guides';
import Reveal from '@/components/zarn-site/Reveal';
import DemoModal from '@/components/zarn-site/DemoModal';
import {ChromeDefs} from '@/components/zarn-site/ui';
import './zarn-site.css';

const inter=Inter({subsets:['latin'],variable:'--font-inter',display:'swap'});
const geist=Geist({subsets:['latin'],variable:'--font-geist',display:'swap'});
const mono=Geist_Mono({subsets:['latin'],variable:'--font-mono',display:'swap'});

export const metadata:Metadata={
 title:{default:'ZARN by Zaane | The workspace your agency owns',template:'%s | ZARN by Zaane'},
 description:'Team chat, calls, projects, client spaces, docs, CRM and finance in one app, installed on your own accounts under your own name. A Zaane product.',
 icons:{icon:'/zarn-site/icon.svg'},
 openGraph:{type:'website',siteName:'ZARN by Zaane'},
};

// ZARN, Zaane's licensed workspace product. Its pages keep their own look: every style is scoped to .zl.
// Dark by default; a visitor who switches to light keeps that choice.
export default function Layout({children}:{children:React.ReactNode}){
 return <div className={`zl ${inter.variable} ${mono.variable} ${geist.variable}`} data-theme="dark" data-zui="dark" suppressHydrationWarning>
  <script dangerouslySetInnerHTML={{__html:`try{if(localStorage.getItem('zarn-theme')==='light'){var h=document.currentScript.parentElement;h.dataset.theme='light';h.dataset.zui='light';}}catch(e){}`}}/>
  <ChromeDefs/>
  <Guides/>
  <Header/>
  <main>{children}</main>
  <Footer/>
  <Reveal/>
  <DemoModal/>
 </div>;
}
