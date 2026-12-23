import Link from 'next/link';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import SiteHeader from '@/components/SiteHeader';
import InquiryForm from '@/components/InquiryForm';
import ServicesGrid, { type ServiceCard } from '@/components/ServicesGrid';
import { faqs, pageCopy, records, settings } from '@/lib/content';
import { safeUrl } from '@/lib/cms';
import './services.css';

export const metadata = {
  title: 'Projects | Zaane',
  description: 'Brand design, UI/UX, websites, apps and MVP development. Tell us what you want to build.',
};

// Each service, plus the project category whose covers can show it.
const catalog: (Omit<ServiceCard, 'image'> & { from: string[] })[] = [
  { name: 'Graphics & Brand Design', group: 'Design', line: 'Visual identities, graphic systems and brand assets that make you recognisable.', tags: ['Identity', 'Brand systems'], time: '2-3 WEEKS', from: ['Graphics & Brand Design'] },
  { name: 'UI/UX Design', group: 'Design', line: 'Research, user journeys, interfaces and prototypes built around the people using them.', tags: ['Research', 'Interfaces', 'Prototypes'], time: '2-4 WEEKS', from: ['UI/UX Design'] },
  { name: 'Web Development', group: 'Development', line: 'Responsive websites and web platforms with considered design and reliable foundations.', tags: ['Websites', 'Web platforms'], time: '3-6 WEEKS', from: ['Web Design'] },
  { name: 'App Development', group: 'Development', line: 'Mobile experiences designed and developed for the way your customers move.', tags: ['iOS', 'Android'], time: '6-10 WEEKS', from: ['App Design'] },
  { name: 'MVP Development', group: 'Product', line: 'A focused first product: the essential journey, a clear scope and a foundation to build on.', tags: ['Scope', 'Design', 'Build'], time: '6-8 WEEKS', from: ['UI/UX Design', 'App Design', 'Web Design'] },
  { name: 'Brand Partnerships', group: 'Partnership', line: 'An ongoing creative and technical partnership for brands ready to keep moving.', tags: ['Retainer', 'Ongoing'], time: 'ONGOING', from: ['Graphics & Brand Design', 'Web Design'] },
];

const steps = [
  ['Discovery', '1-2 WEEKS', 'Define the problem, the audience and what success looks like.'],
  ['Design', '2-3 WEEKS', 'Explore the direction and validate the experience before code.'],
  ['Build', '3-5 WEEKS', 'Bring the approved design to life, one milestone at a time.'],
  ['Launch', '1 WEEK', 'Test, refine and get ready for real users.'],
  ['Support', 'ONGOING', 'Hand over with care and plan what comes next.'],
];

export default async function Page() {
  const [config, projects, intro] = await Promise.all([
    settings(),
    records('projects').catch(() => []),
    pageCopy('services', 'intro', 'One studio for design, development and the first version of your next big thing.'),
  ]);

  // Give each service a real project cover from its category, never the same one twice.
  const used = new Set<string>();
  const items: ServiceCard[] = catalog.map(({ from, ...s }) => {
    const hit = projects.find((p) => from.includes(String(p.sub_category)) && safeUrl(p.cover_image) && !used.has(String(p.id)));
    if (hit) used.add(String(hit.id));
    return { ...s, image: hit ? safeUrl(hit.cover_image) : undefined };
  });

  return (
    <main id="main" className="sv">
      <section className="sv-panel sv-light sv-hero">
        <SiteHeader variant="inset" />
        <span className="sv-eyebrow"><i /> Projects</span>
        <h1>
          Good ideas,
          <br />
          <em>built properly.</em>
        </h1>
        <p>{intro}</p>
        <ServicesGrid items={items} />
      </section>

      <section className="sv-panel sv-dark">
        <div className="sv-split">
          <span className="sv-eyebrow sv-eyebrow-dark"><i /> How we work</span>
          <h2>
            One team from first call to launch,
            <em> so nothing gets lost in between.</em>
          </h2>
        </div>
        <ol className="sv-steps">
          {steps.map(([title, time, text], i) => (
            <li key={title}>
              <span className="sv-num">{String(i + 1).padStart(3, '0')}</span>
              <h3>{title}</h3>
              <p>{text}</p>
              <span className="sv-time">{time}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="sv-panel sv-light sv-faq">
        <div className="sv-faq-side">
          <span className="sv-eyebrow"><i /> FAQ</span>
          <h2>
            Got a question?
            <br />
            <em>We&rsquo;ve got answers.</em>
          </h2>
          <div className="sv-ask">
            <h3>Still have a question?</h3>
            <p>Send it over and a real person on the team will reply.</p>
            <Link href="/contact" className="sv-btn">Contact us <span><ArrowRight size={15} strokeWidth={1.8} /></span></Link>
          </div>
        </div>
        <div className="sv-faq-list">
          {faqs.slice(0, 6).map((f) => (
            <details key={f.q}>
              <summary>
                {f.q}
                <b aria-hidden="true" />
              </summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section id="inquiry" className="sv-panel sv-dark inquiry-panel sv-inquiry">
        <div>
          <span className="sv-eyebrow sv-eyebrow-dark"><i /> Let&rsquo;s make it happen</span>
          <h2>
            What are you
            <br />
            <em>working on?</em>
          </h2>
          <p>Share a little context. After submitting, you can choose a time for a discovery call.</p>
          <a href="mailto:hello@zaane.co" className="sv-mail">hello@zaane.co <ArrowUpRight size={16} strokeWidth={1.8} /></a>
        </div>
        <InquiryForm booking={config.calendly_url || process.env.NEXT_PUBLIC_CALENDLY_URL} />
      </section>

    </main>
  );
}
