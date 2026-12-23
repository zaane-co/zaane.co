'use client';
import {useState} from 'react';
import InquiryForm from '@/components/InquiryForm';

const tabs = [
  ['project', 'Start a project'],
  ['contact', 'Ask a question'],
] as const;

// Project briefs go to Leads in Zaane admin; questions go to Contact submissions.
export default function ContactTabs({booking = ''}: {booking?: string}) {
  const [kind, setKind] = useState<'project' | 'contact'>('project');
  return (
    <div className="ct-form">
      <div className="ct-tabs" role="tablist" aria-label="What is this about">
        {tabs.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={kind === k} className={kind === k ? 'is-on' : ''} onClick={() => setKind(k)}>
            {label}
          </button>
        ))}
      </div>
      <InquiryForm key={kind} kind={kind} booking={booking} />
    </div>
  );
}
