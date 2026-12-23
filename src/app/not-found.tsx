import Link from 'next/link';
import Shell from '@/components/zaane-acc/Shell';
import {Tag} from '@/components/zarn-site/ui';

export default function NotFound(){
 return <Shell>
  <section className="sec"><div className="wrap hero nf">
   <Tag>404</Tag>
   <h1>This page took a different direction</h1>
   <p className="lead">The link may be old or mistyped. Let’s get you back to something good.</p>
   <div className="nf-actions">
    <Link className="btn btn-dark" href="/">Back to the studio</Link>
    <Link className="btn btn-light" href="/projects">See our projects</Link>
    <Link className="link-mono" href="/contact">Get in touch</Link>
   </div>
  </div></section>
 </Shell>;
}
