import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { records } from "@/lib/content";
import { safeUrl } from "@/lib/cms";
import { Copy } from "@/components/PageParts";
import "./project.css";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const row = (await records("projects")).find((r) => r.slug === slug);
  return { title: row ? `${row.title} | Zaane` : "Project not found", description: row ? String(row.short_description) : undefined };
}

const text = (v: unknown) => (v == null ? "" : String(v).trim());

// "What was achieved" is written as one point per line (bullets or not). Each line becomes its own row.
function points(v: string) {
  return v
    .split(/\n+/)
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").replace(/\*\*/g, "").trim())
    .filter(Boolean);
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const all = await records("projects");
  const i = all.findIndex((r) => r.slug === slug);
  if (i < 0) notFound();
  const row = all[i]!;
  const next = all.length > 1 ? all[(i + 1) % all.length]! : null;
  const images = (await records("project_images")).filter((r) => r.project_id === row.id && safeUrl(r.image_url));

  const cover = safeUrl(row.cover_image);
  const tools = (Array.isArray(row.tools_used) ? row.tools_used : text(row.tools_used).split(",")).map((t) => String(t).trim()).filter(Boolean);
  const facts = [
    ["Client", text(row.client_name)],
    ["Discipline", text(row.sub_category) || text(row.category)],
    ["Industry", text(row.industry_tag)],
  ].filter(([, v]) => v);
  const achieved = text(row.what_was_achieved);
  const list = points(achieved);
  const goal = text(row.goal);
  const rate = row.satisfaction_rate == null || row.satisfaction_rate === "" ? null : Number(row.satisfaction_rate);

  return (
    <main id="main" className="pd">
      <section className="pd-hero pd-wrap">
        <Link href="/projects" className="pd-back">
          <ArrowRight size={14} strokeWidth={1.8} /> All projects
        </Link>
        <span className="pd-tag">({text(row.category) || "Case study"})</span>
        <h1>{text(row.title)}</h1>
        <div className="pd-hero-foot">
          <dl className="pd-facts">
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {text(row.short_description) && <p>{text(row.short_description)}</p>}
        </div>
      </section>

      {cover && (
        <div className="pd-cover pd-wrap">
          <img src={cover} alt={text(row.title)} />
        </div>
      )}

      {goal && (
        <section className="pd-wrap pd-block">
          <div className="pd-head">
            <span>The brief</span>
            <span className="pd-muted">(01)</span>
          </div>
          <div className="pd-split">
            <span className="pd-label">The goal</span>
            <p className="pd-statement">{goal}</p>
          </div>
        </section>
      )}

      {achieved && (
        <section className="pd-dark">
          <div className="pd-wrap">
            <div className="pd-dark-top">
              <span className="pd-tag">(What we built)</span>
              <h2>
                What we achieved
                <span> for {text(row.client_name) || text(row.title)}.</span>
              </h2>
            </div>
            {list.length > 1 ? (
              <ol className="pd-points">
                {list.map((p, n) => (
                  <li key={n}>
                    <span className="pd-num">{String(n + 1).padStart(2, "0")}</span>
                    <p>{p}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="pd-prose">
                <Copy text={achieved} />
              </div>
            )}
            {(tools.length > 0 || (rate != null && Number.isFinite(rate))) && (
              <div className="pd-extra">
                {tools.length > 0 && (
                  <div>
                    <span className="pd-label">Built with</span>
                    <ul className="pd-chips">
                      {tools.map((t) => (
                        <li key={t}>{t}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {rate != null && Number.isFinite(rate) && (
                  <div className="pd-rate">
                    <strong>{rate}%</strong>
                    <span>Client satisfaction reported for this project</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {images.length > 0 && (
        <section className="pd-wrap pd-block">
          <div className="pd-head">
            <span>In the details</span>
            <span className="pd-muted">({String(images.length).padStart(2, "0")})</span>
          </div>
          <div className="pd-gallery">
            {images.map((r, n) => (
              <img key={String(r.id)} src={safeUrl(r.image_url)} alt={`${text(row.title)}, project visual ${n + 1}`} loading="lazy" />
            ))}
          </div>
        </section>
      )}

      {next && (
        <Link href={`/projects/${next.slug}`} className="pd-next pd-wrap">
          <span className="pd-tag">(Next project)</span>
          <span className="pd-next-row">
            <strong>{text(next.title)}</strong>
            <ArrowRight size={44} strokeWidth={1.4} />
          </span>
        </Link>
      )}

      <section className="pd-cta">
        <div className="pd-wrap">
          <h2>
            Have something in mind?
            <span>Let&rsquo;s build it properly.</span>
          </h2>
          <div className="pd-cta-row">
            <Link href="/contact">
              Start a project <ArrowUpRight size={30} strokeWidth={1.6} />
            </Link>
            <span>Replies within two working days</span>
          </div>
        </div>
      </section>
    </main>
  );
}
