import type {Metadata} from 'next';
import {Check} from 'lucide-react';
import {Tag} from '@/components/zarn-site/ui';
import DemoForm from '@/components/zarn-site/DemoForm';

export const metadata:Metadata={title:'Book a demo',description:'Book a 30-minute ZARN demo for your agency.'};

export default function Contact(){
 return <section className="sec"><div className="wrap contact">
  <div>
   <Tag>Book a demo</Tag>
   <h1>Talk to our team</h1>
   <p className="lead">Get a 30-minute demo. See ZARN with your agency in mind, and how the install and handover work.</p>
   <div className="contact-note"><b>In the demo</b><ul>
    {['A walk through chat, projects and client spaces','The parts your team would use most','How the install and handover work','What it costs to run each month'].map(t=><li key={t}><Check/>{t}</li>)}
   </ul></div>
  </div>
  <div><DemoForm/></div>
 </div></section>;
}
