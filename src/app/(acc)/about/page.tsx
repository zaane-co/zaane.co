import Link from 'next/link';
import {ArrowRight,Compass,Eye,HeartHandshake,Users} from 'lucide-react';
import {Tag} from '@/components/zarn-site/ui';
import {Cta} from '@/components/zaane-acc/ui';
import {pageCopy,records,settings} from '@/lib/content';
import {safeUrl} from '@/lib/cms';

export const metadata={
 title:'About | Zaane',
 description:'Zaane is an independent design and development studio. Who we are, why we exist, who we serve and how we work.',
};

const fallbackHero='https://images.unsplash.com/photo-1739056238917-d89cd05c48d5?w=2400&q=80&auto=format&fit=max';
const principles:[string,string][]=[
 ['Start with the business','Every project begins with what you are trying to achieve, not the brief. We listen first, so the work answers the right problem.'],
 ['Build less, build it well','We focus on the few decisions that shape a product, then refine them until they feel obvious and simple to use.'],
 ['Stay close to the work','You talk directly to the people designing and building. No layers, no hand-offs, nothing lost along the way.'],
];
const steps:[string,string,string][]=[
 ['Discovery','1-2 weeks','We get close to your business, your users and what success looks like.'],
 ['Strategy','1 week','A shared plan: scope, approach and milestones you can hold us to.'],
 ['Design','2-3 weeks','Journeys, experience and prototypes before production code.'],
 ['Development','3-5 weeks','Short cycles and working software throughout.'],
 ['Launch','1 week+','We get you live, hand over with care and stay close.'],
];
const roles=['Design','Development','Product','Client care'];

export default async function Page(){
 const [team,jobs,config]=await Promise.all([records('team_members'),records('jobs').catch(()=>[]),settings()]);
 const [intro,story,mission,vision,serve]=await Promise.all([
  pageCopy('about','intro','Zaane is an independent design and development studio. We help founders and growing businesses turn ideas into brands, websites, apps and working products, and we stay with them long after launch.'),
  pageCopy('about','story','Too many good ideas stall between the pitch and the product. We set out to build something different: a studio that brings design, development and product thinking together, so founders can move from idea to launch with confidence.'),
  pageCopy('about','mission','To give good ideas a fair start, by bringing design, development and product thinking into one small team that builds with you.'),
  pageCopy('about','vision','A future where any ambitious team, wherever it starts, can ship products that feel world class.'),
  pageCopy('about','serve','Founders taking an idea to launch, growing businesses that have outgrown their tools, and organisations that need a partner who designs and builds.'),
 ]);
 const hero=safeUrl(config.about_hero_image)||fallbackHero;
 const values:[React.ReactNode,string,string][]=[
  [<Compass key="m" stroke="url(#chrome)"/>,'Our mission',mission],
  [<Eye key="v" stroke="url(#chrome)"/>,'Our vision',vision],
  [<Users key="s" stroke="url(#chrome)"/>,'Who we serve',serve],
  [<HeartHandshake key="p" stroke="url(#chrome)"/>,'What we promise','Clear scope, honest timelines and real people on the other end of every message, from the first call to long after launch.'],
 ];

 return <>
  <section className="sec dark ab-hero" data-dark>
   <img src={hero} alt="" className="ab-hero-bg"/>
   <div className="wrap ab-hero-in">
    <Tag>About us</Tag>
    <h1>Small team,{' '}<br/>serious products</h1>
    <Link href="/contact" className="btn btn-light">Start a project</Link>
   </div>
  </section>

  <section className="sec dark" data-dark><div className="wrap ab-story">
   <Tag>Our story</Tag>
   <p className="rv">{intro}</p>
   <p className="rv">{story}</p>
  </div></section>

  <section className="sec">
   <div className="wrap pj-head"><Tag>How we work</Tag><h2 className="rv">Three things we{' '}<br/>never skip</h2></div>
   <div className="rule"/>
   <ol className="wrap st-row st-3">
    {principles.map(([t,text],i)=><li key={t}><span className="mono st-n">{String(i+1).padStart(2,'0')}</span><h3>{t}</h3><p>{text}</p></li>)}
   </ol>
  </section>

  <section className="sec gray">
   <div className="wrap pj-head"><Tag>Why we exist</Tag><h2 className="rv">What we hold to. In the work,{' '}<br/>and with each other</h2></div>
   <div className="wrap"><div className="ab-values">
    {values.map(([icon,t,text])=><div key={t} className="ab-value"><span className="ab-ico">{icon}</span><div><h3>{t}</h3><p>{text}</p></div></div>)}
   </div></div>
  </section>

  <section className="sec dark" data-dark>
   <div className="wrap pj-head"><Tag>The team</Tag><h2 className="rv">The people behind the work</h2></div>
   <div className="wrap ab-team">
    {team.length>0?team.map(m=><figure key={String(m.id)}>
     <div className="ab-photo">{safeUrl(m.photo_url)?<img src={safeUrl(m.photo_url)} alt={String(m.name)} loading="lazy"/>:<b>{String(m.name).charAt(0)}</b>}</div>
     <figcaption><b>{String(m.name)}</b><small>{String(m.role||'')}</small></figcaption>
    </figure>):roles.map(r=><figure key={r}>
     <div className="ab-photo"><b>Z</b></div>
     <figcaption><b>Profile coming soon</b><small>{r}</small></figcaption>
    </figure>)}
   </div>
  </section>

  <section className="sec">
   <div className="wrap pj-head"><Tag>Process</Tag><h2 className="rv">From first call to launch,{' '}<br/>one conversation</h2></div>
   <div className="rule"/>
   <ol className="wrap st-row">
    {steps.map(([t,time,text],i)=><li key={t}><span className="mono st-n">{String(i+1).padStart(2,'0')}</span><h3>{t}</h3><p>{text}</p><span className="pill">{time}</span></li>)}
   </ol>
  </section>

  <section className="sec">
   <div className="wrap pj-head ab-center"><Tag>Careers</Tag><h2 className="rv">Current openings</h2></div>
   <div className="wrap ab-jobs">
    {jobs.length>0?jobs.map(j=><Link key={String(j.id)} href={`/careers?role=${encodeURIComponent(String(j.title))}#apply`} className="ab-job">
     <b>{String(j.title)}</b><span>{[j.location,j.employment_type].filter(Boolean).map(String).join(' · ')}</span><ArrowRight/>
    </Link>):<Link href="/careers#apply" className="ab-job"><b>No open roles right now</b><span>Introduce yourself anyway</span><ArrowRight/></Link>}
   </div>
  </section>

  <Cta second={['Meet the work','/projects']}/>
 </>;
}
