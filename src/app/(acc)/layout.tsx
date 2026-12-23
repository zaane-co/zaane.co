import {Geist,Geist_Mono,Inter} from 'next/font/google';
import Header from '@/components/zaane-acc/Header';
import Footer from '@/components/zaane-acc/Footer';
import Guides from '@/components/zarn-site/Guides';
import Reveal from '@/components/zarn-site/Reveal';
import {ChromeDefs} from '@/components/zarn-site/ui';
import '../products/zarn/zarn-site.css';
import './acc.css';

const inter=Inter({subsets:['latin'],variable:'--font-inter',display:'swap'});
const geist=Geist({subsets:['latin'],variable:'--font-geist',display:'swap'});
const mono=Geist_Mono({subsets:['latin'],variable:'--font-mono',display:'swap'});

// Zaane pages in the Accrue look. Pages move into this group one at a time; the rest stay in (site) until converted.
// Same visual system as the ZARN pages (.zl), always light, with Zaane red as the accent.
export default function Layout({children}:{children:React.ReactNode}){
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
