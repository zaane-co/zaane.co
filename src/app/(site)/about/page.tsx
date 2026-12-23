import Link from "next/link";
import { Instrument_Serif } from "next/font/google";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { pageCopy, records, settings } from "@/lib/content";
import { safeUrl } from "@/lib/cms";
import "./about.css";

const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: "italic", variable: "--font-av-serif" });

export const metadata = {
  title: "About | Zaane",
  description: "Zaane is an independent design and development studio. Who we are, why we exist, who we serve and how we work.",
};

const fallbackHero = "https://images.unsplash.com/photo-1739056238917-d89cd05c48d5?w=2400&q=80&auto=format&fit=max";

const principles = [
  ["Start with the business", "Every project begins with what you are trying to achieve, not the brief. We listen first, so the work answers the right problem."],
  ["Build less, build it well", "We focus on the few decisions that shape a product, then refine them until they feel obvious and simple to use."],
  ["Stay close to the work", "You talk directly to the people designing and building. No layers, no hand-offs, nothing lost along the way."],
];

const steps = [
  ["Discovery", "1-2 weeks", "We get close to your business, your users and what success looks like, and agree the constraints that matter."],
  ["Strategy", "1 week", "Discovery becomes a shared plan: scope, technical approach and a roadmap with milestones you can hold us to."],
  ["Design", "2-3 weeks", "We map the journeys, shape the experience and prototype the details before production code is written."],
  ["Development", "3-5 weeks", "Short cycles, open conversations and working software throughout. You stay involved as it takes shape."],
  ["Launch", "1 week+", "We get you live, support the handover and stay close. It is the start of what comes next, not the end."],
];

const placeholders = ["Design", "Development", "Product", "Client care"];

export default async function Page() {
  const [team, config] = await Promise.all([records("team_members"), settings()]);
  const [intro, mission, vision, serve] = await Promise.all([
    pageCopy("about", "intro", "Zaane is an independent design and development studio. We help founders and growing businesses turn ideas into brands, websites, apps and working products, and we stay with them long after launch."),
    pageCopy("about", "mission", "To give good ideas a fair start, by bringing design, development and product thinking into one small team that builds with you."),
    pageCopy("about", "vision", "A future where any ambitious team, wherever it starts, can ship products that feel world class."),
    pageCopy("about", "serve", "Founders taking an idea to launch, growing businesses that have outgrown their tools, and organisations that need a partner who designs and builds."),
  ]);
  const hero = safeUrl(config.about_hero_image) || fallbackHero;

  return (
    <main id="main" className={`av ${serif.variable}`}>
      <section className="av-hero av-wrap">
        <span className="av-tag">(About)</span>
        <h1>
          Small team,
          <br />
          serious products.
        </h1>
        <p>{intro}</p>
      </section>

      <img className="av-bleed" src={hero} alt="" />

      <section className="av-wrap av-block">
        <div className="av-head">
          <span>How we work</span>
          <span className="av-muted">(Principles)</span>
        </div>
        <div className="av-cols">
          {principles.map(([title, text], i) => (
            <article key={title}>
              <span className="av-num">0{i + 1}</span>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="av-wrap av-block">
        <div className="av-head">
          <span>Why we exist</span>
          <span className="av-muted">(Purpose)</span>
        </div>
        {[
          ["Mission", mission],
          ["Vision", vision],
          ["Who we serve", serve],
        ].map(([label, text]) => (
          <div key={label} className="av-purpose">
            <span>{label}</span>
            <p>{text}</p>
          </div>
        ))}
      </section>

      <section className="av-wrap av-block">
        <div className="av-head">
          <span>The people behind the work</span>
          <Link href="/careers" className="av-link">
            Work with us <ArrowRight size={16} strokeWidth={1.6} />
          </Link>
        </div>
        <div className="av-team">
          {team.length > 0
            ? team.map((m) => (
                <figure key={m.id}>
                  <div className="av-photo">
                    {safeUrl(m.photo_url) ? <img src={safeUrl(m.photo_url)} alt={String(m.name)} loading="lazy" /> : <b>{String(m.name).charAt(0)}</b>}
                  </div>
                  <figcaption>
                    <strong>{String(m.name)}</strong>
                    <span>{String(m.role)}</span>
                  </figcaption>
                </figure>
              ))
            : placeholders.map((role) => (
                <figure key={role}>
                  <div className="av-photo">
                    <b>Z</b>
                  </div>
                  <figcaption>
                    <strong>Profile coming soon</strong>
                    <span>{role}</span>
                  </figcaption>
                </figure>
              ))}
        </div>
      </section>

      <section className="av-dark">
        <div className="av-wrap">
          <div className="av-dark-top">
            <span className="av-tag">(Process)</span>
            <h2>From first call to launch, one conversation, so nothing gets lost between strategy and craft.</h2>
          </div>
          {steps.map(([title, time, text], i) => (
            <div key={title} className="av-step">
              <span className="av-num">0{i + 1}</span>
              <h3>{title}</h3>
              <span className="av-time">{time}</span>
              <p>{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="av-cta">
        <div className="av-wrap">
          <h2>
            Have something in mind?
            <em>Let&rsquo;s give it a fair start.</em>
          </h2>
          <div className="av-cta-row">
            <a href="mailto:hello@zaane.co">
              hello@zaane.co <ArrowUpRight size={34} strokeWidth={1.6} />
            </a>
            <span>Replies within two working days</span>
          </div>
        </div>
      </section>
    </main>
  );
}
