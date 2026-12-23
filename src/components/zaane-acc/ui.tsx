import Link from 'next/link';

// The dark closing band used at the foot of every Accrue-style Zaane page.
export function Cta({title=<>Have something in mind?{' '}<br/>Let&rsquo;s build it properly.</>,text='Tell us what you want to build. A real person on the team replies within two working days.',second=['See our projects','/projects']}:{title?:React.ReactNode;text?:string;second?:[string,string]}){
 return <section className="sec dark cta" data-dark>
  <div className="wrap">
   <h2 className="rv">{title}</h2>
   <div className="rv"><p>{text}</p><div className="hero-actions"><Link href="/contact" className="btn btn-light">Start a project</Link><Link href={second[1]} className="btn btn-dark">{second[0]}</Link></div></div>
  </div>
 </section>;
}
