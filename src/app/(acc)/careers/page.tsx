import {Tag} from '@/components/zarn-site/ui';
import {Cta} from '@/components/zaane-acc/ui';
import InquiryForm from '@/components/InquiryForm';
import {Copy} from '@/components/PageParts';
import {records,pageCopy} from '@/lib/content';

export const metadata={title:'Careers | Zaane',description:'Join a studio that values curiosity, craft and collaboration.'};

const why:[string,string][]=[
 ['Own your craft','Work across meaningful challenges and take pride in what you make.'],
 ['Learn together','Share ideas, seek feedback and grow alongside different disciplines.'],
 ['Work with intention','Clear expectations, honest communication and respect for each other’s time.'],
];

export default async function Page({searchParams}:{searchParams:Promise<{role?:string}>}){
 const [jobs,intro,body]=await Promise.all([
  records('jobs'),
  pageCopy('careers','intro','We’re interested in people who care about good work, ask thoughtful questions and enjoy making things with others.'),
  pageCopy('careers','body','We believe good work gets better through conversation. Our studio brings design and development into the same process, with space for different perspectives and a shared responsibility for the result.'),
 ]);
 const {role=''}=await searchParams;
 return <>
  <section className="sec"><div className="wrap hero">
   <Tag>Careers</Tag><h1>Bring your curiosity.{' '}<br/>Make your mark.</h1>
   <p className="lead">{intro}</p>
  </div></section>

  <section className="sec">
   <div className="wrap pj-head"><Tag>Why Zaane</Tag><h2 className="rv">Room to do good work</h2></div>
   <div className="rule"/>
   <ol className="wrap st-row st-3">{why.map(([t,text],i)=><li key={t}><span className="mono st-n">{String(i+1).padStart(2,'0')}</span><h3>{t}</h3><p>{text}</p></li>)}</ol>
  </section>

  <section className="sec">
   <div className="wrap pj-head ab-center"><Tag>Open roles</Tag><h2 className="rv">Current openings</h2></div>
   <div className="wrap ab-jobs">
    {jobs.length>0?jobs.map(j=><details key={String(j.id)} className="cr-job">
     <summary><b>{String(j.title)}</b><span>{[j.location,j.employment_type].filter(Boolean).map(String).join(' · ')}</span><i/></summary>
     <div className="cr-body"><Copy text={String(j.description||'')}/><a className="link-mono" href={`/careers?role=${encodeURIComponent(String(j.title))}#apply`}>Apply for this role</a></div>
    </details>):<p className="cr-none">No open roles right now. You can still introduce yourself below.</p>}
   </div>
  </section>

  <section className="sec gray"><div className="wrap ab-story cr-culture">
   <Tag>Culture</Tag><p className="rv">{body}</p>
  </div></section>

  <section className="sec" id="apply"><div className="wrap contact">
   <div><Tag>Say hello</Tag><h2>We&rsquo;d like to meet you</h2><p className="lead">Share your experience and links to your portfolio or CV. A real person reads every application.</p></div>
   <div><InquiryForm key={role} kind="application" subject={role}/></div>
  </div></section>

  <Cta title={<>Not looking for a job?{' '}<br/>Start a project instead.</>} second={['About us','/about']}/>
 </>;
}
