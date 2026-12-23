import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import ContactTabs from "@/components/contact/ContactTabs";
import { settings, pageCopy } from "@/lib/content";
import { safeUrl } from "@/lib/cms";
import "./contact.css";

export const metadata = {
  title: "Contact | Zaane",
  description: "Start a project or ask a question. Talk to the Zaane studio.",
};

const next = [
  ["We read it", "A real person on the team reads every message and replies within two working days."],
  ["We talk", "For projects, a short call to understand the goal, the timeline and what success looks like."],
  ["We plan", "You get a clear scope, approach and price, so you can decide with everything in front of you."],
];

const routes = [
  ["Brand partnerships", "Collaborations and co-branded work.", "/brand-partnerships"],
  ["Careers", "Want to build with us? See open roles.", "/careers"],
  ["ZARN", "Our team workspace for agencies. Book a demo.", "/products/zarn"],
  ["Questions", "Answers to what people usually ask first.", "/faq"],
];

export default async function Page() {
  const s = await settings();
  const email = s.contact_email || "hello@zaane.co";
  const intro = await pageCopy("contact", "intro", "Tell us about the product you want to build, the problem you are stuck on, or just say hello. Every message reaches the team directly.");
  const socials = ["whatsapp", "instagram", "linkedin"].map((k) => [k, safeUrl(s[`${k}_url`])] as const).filter(([, url]) => url);

  return (
    <main id="main" className="ct">
      <section className="ct-hero ct-wrap">
        <span className="ct-tag">(Contact)</span>
        <h1>
          Let&rsquo;s talk about
          <br />
          <span>what you&rsquo;re building.</span>
        </h1>
        <p>{intro}</p>
      </section>

      <div className="studio-sections">
        <section className="studio-panel contact-panel ct-panel">
          <div className="ct-direct">
            <span className="eyebrow">Get in touch</span>
            <h2>
              Prefer email?
              <br />
              <span>Write to us directly.</span>
            </h2>
            <a href={`mailto:${email}`} className="contact-email">
              {email}
              <span className="contact-email-icon" aria-hidden="true">
                <ArrowUpRight size={18} strokeWidth={2.2} />
              </span>
            </a>
            <dl className="ct-facts">
              {s.phone && (
                <div>
                  <dt>Phone</dt>
                  <dd>
                    <a href={`tel:${s.phone.replace(/[^+\d]/g, "")}`}>{s.phone}</a>
                  </dd>
                </div>
              )}
              <div>
                <dt>Replies</dt>
                <dd>Within two working days</dd>
              </div>
              {socials.length > 0 && (
                <div>
                  <dt>Follow</dt>
                  <dd className="ct-socials">
                    {socials.map(([k, url]) => (
                      <a key={k} href={url} target="_blank" rel="noreferrer">
                        {k} <ArrowUpRight size={13} />
                      </a>
                    ))}
                  </dd>
                </div>
              )}
            </dl>
          </div>
          <ContactTabs booking={s.calendly_url || process.env.NEXT_PUBLIC_CALENDLY_URL || ""} />
        </section>
      </div>

      <section className="ct-wrap ct-block">
        <div className="ct-head">
          <span>What happens next</span>
          <span className="ct-muted">(After you send)</span>
        </div>
        <div className="ct-cols">
          {next.map(([title, text], i) => (
            <article key={title}>
              <span className="ct-num">0{i + 1}</span>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="ct-wrap ct-block ct-last">
        <div className="ct-head">
          <span>Looking for something else?</span>
          <span className="ct-muted">(Elsewhere)</span>
        </div>
        <div className="ct-routes">
          {routes.map(([title, text, href]) => (
            <Link key={href} href={href}>
              <div>
                <strong>{title}</strong>
                <span>{text}</span>
              </div>
              <ArrowRight size={20} strokeWidth={1.6} />
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
