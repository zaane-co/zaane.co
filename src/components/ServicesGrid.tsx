'use client';
import { useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';

export type ServiceCard = {
  name: string;
  group: string;
  line: string;
  tags: string[];
  time: string;
  image?: string;
};

// Picks the service in the inquiry form below, then scrolls to it.
function start(name: string) {
  const select = document.querySelector<HTMLSelectElement>('#inquiry select[name="service"]');
  if (select) {
    select.value = name;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }
  document.getElementById('inquiry')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export default function ServicesGrid({ items }: { items: ServiceCard[] }) {
  const [group, setGroup] = useState('All');
  const [query, setQuery] = useState('');
  const groups = useMemo(() => ['All', ...new Set(items.map((i) => i.group))], [items]);
  const q = query.trim().toLowerCase();
  const shown = items.filter(
    (i) =>
      (group === 'All' || i.group === group) &&
      (!q || [i.name, i.line, ...i.tags].join(' ').toLowerCase().includes(q)),
  );

  return (
    <>
      <div className="sv-tools">
        <label className="sv-search">
          <Search size={18} strokeWidth={1.7} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search projects…"
            aria-label="Search projects"
          />
        </label>
        <div className="sv-chips" role="group" aria-label="Filter projects">
          {groups.map((g) => (
            <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)}>
              {g}
            </button>
          ))}
        </div>
      </div>

      <div className="sv-grid">
        {shown.map((s) => {
          const n = items.indexOf(s) + 1;
          return (
            <article key={s.name} className="sv-card">
              <header>
                <div>
                  <h3>{s.name}</h3>
                  <ul className="sv-tags">
                    {s.tags.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
                <button type="button" className="sv-go" onClick={() => start(s.name)} aria-label={`Start a ${s.name} project`}>
                  Start <span><ArrowRight size={15} strokeWidth={1.8} /></span>
                </button>
              </header>
              <div className="sv-frame">
                <div className={`sv-visual${s.image ? '' : ' sv-visual-blank'}`}>
                  {s.image ? <img src={s.image} alt="" loading="lazy" /> : <b aria-hidden="true">{String(n).padStart(2, '0')}</b>}
                  <div className="sv-over">
                    <span className="sv-num">{String(n).padStart(3, '0')}</span>
                    <p>{s.line}</p>
                    <span className="sv-time">{s.time}</span>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
        {shown.length === 0 && (
          <p className="sv-empty">
            Nothing matches that yet. <button type="button" onClick={() => { setQuery(''); setGroup('All'); }}>Show all projects</button>
          </p>
        )}
      </div>
    </>
  );
}
