import {Geist,Geist_Mono,Inter} from 'next/font/google';
import Header from '@/components/zaane-acc/Header';
import Footer from '@/components/zaane-acc/Footer';
import Guides from '@/components/zarn-site/Guides';
import Reveal from '@/components/zarn-site/Reveal';
import {ChromeDefs} from '@/components/zarn-site/ui';
import '@/app/products/zarn/zarn-site.css';
import '@/app/(acc)/acc.css';

const inter=Inter({subsets:['latin'],variable:'--font-inter',display:'swap'});
const geist=Geist({subsets:['latin'],variable:'--font-geist',display:'swap'});
const mono=Geist_Mono({subsets:['latin'],variable:'--font-mono',display:'swap'});

// The Accrue page frame for Zaane pages (.zl visual system, always light, Zaane red accent).
// Used by the (acc) layout and by the 404 page, which sits outside that group.
export default function Shell({children}:{children:React.ReactNode}){
 return <div className={`zl za ${inter.variable} ${mono.variable} ${geist.variable}`} data-theme="light" data-zui="light">
  <a className="skip-link" href="#main">Skip to content</a>
  <ChromeDefs/>
  <Guides/>
  <Header/>
  <main id="main">{children}</main>
  <Footer/>
  <Reveal/>
 </div>;
}
