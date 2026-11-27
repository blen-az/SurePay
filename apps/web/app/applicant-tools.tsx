import { ArrowRight, CalendarDays, Check, ChevronRight, ClipboardList, FileText, GraduationCap } from 'lucide-react';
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

export function ApplicantDashboard({ rows, today, onOpen, onReceipts }: {
  rows: RequestRow[]; today: string; onOpen: (id: string) => void; onReceipts: () => void;
}) {
  const quotes = rows.filter(row => row.status === 'quoted').sort((a, b) =>
    Date.parse(a.quote_expires_at ?? '') - Date.parse(b.quote_expires_at ?? ''));
  const active = rows.filter(row => row.status === 'submitted' || row.status === 'quoted' || row.status === 'accepted');
  const upcoming = active.filter(row => row.deadline >= today).sort((a, b) => a.deadline.localeCompare(b.deadline));
  const overdue = active.filter(row => row.deadline < today).sort((a, b) => b.deadline.localeCompare(a.deadline));
  const deadlines = [...overdue, ...upcoming];
  const receipts = rows.filter(row => row.receipt_path).length;
  return <div className="applicant-dashboard">
    <section className="panel applicant-widget">
      <div className="applicant-panel-heading"><span className="section-icon"><ClipboardList size={20} /></span>
        <div><h2>Quotes to review</h2><p>{quotes.length ? `${quotes.length} awaiting your decision` : 'You’re caught up on quotes.'}</p></div></div>
      {!!quotes.length && <ul className="applicant-widget-list">{quotes.slice(0, 3).map(row => {
        const quote = requestQuote(row);
        return <li key={row.id}><button onClick={() => onOpen(row.id)}>
          <span><strong>{row.provider}</strong>{quote && <small>Expires {formatTime(quote.expires)}</small>}</span>
          <span className="widget-action">{quote ? formatMoney(quote.total, 'ETB') : 'Review quote'}<ChevronRight size={16} /></span>
        </button></li>;
      })}</ul>}
    </section>
    <section className="panel applicant-widget">
      <div className="applicant-panel-heading"><span className="section-icon deadline-icon"><CalendarDays size={20} /></span>
        <div><h2>Payment deadlines</h2><p>{deadlines.length ? `${upcoming.length} upcoming · ${overdue.length} past due` : 'No deadlines on open requests.'}</p></div></div>
      {!!deadlines.length && <ul className="applicant-widget-list">{deadlines.slice(0, 3).map(row => <li key={row.id}><button onClick={() => onOpen(row.id)}>
        <span><strong>{row.provider}</strong><small>{feeLabels[row.fee_type]}</small></span>
        <span className={row.deadline < today ? 'widget-action overdue' : 'widget-action'}>{row.deadline === today ? 'Today' : formatDate(row.deadline)}<ChevronRight size={16} /></span>
      </button></li>)}</ul>}
    </section>
    <section className="panel applicant-widget receipts-widget">
      <div className="applicant-panel-heading"><span className="section-icon receipt-icon"><FileText size={20} /></span>
        <div><h2>Demo receipts</h2><p>{receipts ? `${receipts} available to view` : 'Receipts appear here after a simulated payment.'}</p></div></div>
      {receipts > 0 && <button className="text-button widget-link" onClick={onReceipts}>Find receipts<ArrowRight size={16} /></button>}
    </section>
  </div>;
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
