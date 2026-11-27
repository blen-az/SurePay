import { Check, ChevronRight, ClipboardList, GraduationCap } from 'lucide-react';
import { feeLabels, formatDate, formatMoney, formatTime, requestQuote, statusLabels, type RequestRow, type Status } from '@nps/shared';

const nextSteps: Record<Status, string> = {
  submitted: 'SurePay is reviewing your request. Use the conversation to share anything the team should know.',
  quoted: 'Review the birr total and choose whether to accept the quote before it expires.',
  accepted: 'You accepted the quote. The SurePay team will record the simulated payment and attach a demo receipt.',
  declined: 'You declined the quote. If you still need help, you can discuss the fee with SurePay in the conversation.',
  expired: 'The quote expired before it was accepted. Ask SurePay in the conversation if you still need help.',
  paid: 'The simulated payment is recorded. You can open your demo receipt below.',
};

const milestones = [
  { label: 'Request submitted', statuses: ['submitted'] },
  { label: 'Quote issued', statuses: ['quoted'] },
  { label: 'Quote accepted', statuses: ['accepted'] },
  { label: 'Payment recorded', statuses: ['paid'] },
] as const;

export function ApplicantProgress({ row }: { row: RequestRow }) {
  const current = row.status === 'declined' || row.status === 'expired' ? 1 : milestones.findIndex(stage => stage.statuses[0] === row.status);
  return <section className="panel applicant-progress">
    <div className="applicant-panel-heading">
      <span className="section-icon"><ClipboardList size={20} /></span>
      <div><h2>Request progress</h2><p>{nextSteps[row.status]}</p></div>
    </div>
    <ol className="milestones">
      {milestones.map((stage, index) => <li key={stage.label} className={index < current || row.status === 'paid' ? 'complete' : index === current ? 'current' : ''} aria-current={index === current ? 'step' : undefined}>
        <span aria-hidden="true">{index < current || row.status === 'paid' ? <Check size={15} /> : index + 1}</span>
        <span>{index === current && (row.status === 'declined' || row.status === 'expired') ? `Quote ${statusLabels[row.status].toLowerCase()}` : stage.label}</span>
      </li>)}
    </ol>
  </section>;
}

export function ApplicantPriorities({ rows, today, onOpen }: {
  rows: RequestRow[]; today: string; onOpen: (id: string) => void;
}) {
  const quotes = rows.filter(row => row.status === 'quoted').sort((a, b) =>
    Date.parse(a.quote_expires_at ?? '') - Date.parse(b.quote_expires_at ?? ''));
  const deadlines = rows.filter(row => ['submitted', 'quoted', 'accepted'].includes(row.status))
    .sort((a, b) => a.deadline.localeCompare(b.deadline));
  return <>
    {!!quotes.length && <section className="app-feed-group">
      <h2>Quotes to review</h2>
      <ul className="app-feed">{quotes.slice(0, 3).map(row => {
        const quote = requestQuote(row);
        return <li key={row.id}><button onClick={() => onOpen(row.id)}>
          <span><strong>{row.provider}</strong>{quote && <small>Expires {formatTime(quote.expires)}</small>}</span>
          <span className="app-feed-value">{quote ? formatMoney(quote.total, 'ETB') : 'Review quote'}<ChevronRight size={17} /></span>
        </button></li>;
      })}</ul>
    </section>}
    {!!deadlines.length && <section className="app-feed-group">
      <h2>Payment deadlines</h2>
      <ul className="app-feed">{deadlines.slice(0, 3).map(row => <li key={row.id}><button onClick={() => onOpen(row.id)}>
        <span><strong>{row.provider}</strong><small>{feeLabels[row.fee_type]}</small></span>
        <span className={row.deadline < today ? 'app-feed-value overdue' : 'app-feed-value'}>
          {row.deadline < today ? 'Past due' : row.deadline === today ? 'Today' : formatDate(row.deadline)}<ChevronRight size={17} />
        </span>
      </button></li>)}</ul>
    </section>}
  </>;
}

export function RequestChecklist() {
  return <aside className="panel applicant-widget checklist">
    <div className="applicant-panel-heading"><span className="section-icon"><GraduationCap size={20} /></span><h2>Before you submit</h2></div>
    <ul>
      <li><strong>Provider</strong><p>Use the institution, exam service, or evaluator named on the fee notice.</p></li>
      <li><strong>Fee and deadline</strong><p>Enter the original amount in USD or EUR and the date shown by the provider.</p></li>
      <li><strong>Payment page</strong><p>If you have a link, use the provider’s official HTTPS page.</p></li>
    </ul>
  </aside>;
}
