import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  copy, currencies, emptyDraft, errorMessage, feeLabels, feeTypes, formatDate, formatMoney,
  requestSchema, today, type RequestDraft,
} from '@nps/shared';
import { readDraft, saveDraft, type DraftStep } from './request-draft';

const steps = ['Provider', 'Fee details', 'Review'] as const;
const providerSchema = requestSchema.pick({ provider: true, fee_type: true });
const feeSchema = requestSchema.pick({ amount: true, currency: true, deadline: true, payment_url: true });
type Field = keyof RequestDraft;
type FieldErrors = Partial<Record<Field, string>>;

export default function NewRequest({ applicantId, onBack, backLabel, onCreated, submitRequest }: {
  applicantId: string; onBack: () => void; backLabel: string; onCreated: (id: string) => void;
  submitRequest: (draft: RequestDraft, key: string) => Promise<string>;
}) {
  const [saved] = useState(() => readDraft(applicantId));
  const [draft, setDraft] = useState(saved?.draft ?? emptyDraft);
  const [step, setStep] = useState<DraftStep>(saved?.step ?? 0);
  const [editingReview, setEditingReview] = useState(false);
  const [isSaved, setIsSaved] = useState(Boolean(saved));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const submissionKey = useRef(saved?.submissionKey ?? '');
  const inFlight = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const errorSummary = useRef<HTMLDivElement>(null);
  useEffect(() => { heading.current?.focus(); }, [step]);
  useEffect(() => {
    if (Object.keys(fieldErrors).length) errorSummary.current?.focus();
  }, [fieldErrors]);

  function persist(nextDraft: RequestDraft, nextStep: DraftStep) {
    setIsSaved(saveDraft(applicantId, { draft: nextDraft, step: nextStep, submissionKey: submissionKey.current }));
  }

  function field<K extends Field>(key: K, value: RequestDraft[K]) {
    submissionKey.current = '';
    const updated = { ...draft, [key]: value };
    setDraft(updated);
    persist(updated, step);
  }

  function go(next: DraftStep) {
    setError('');
    setFieldErrors({});
    setStep(next);
    if (isSaved || Object.keys(draft).some(key => draft[key as Field] !== emptyDraft[key as Field])) persist(draft, next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const validated = (step === 0 ? providerSchema : step === 1 ? feeSchema : requestSchema).safeParse({ ...draft, payment_url: draft.payment_url.trim() });
    if (!validated.success) {
      const errors: FieldErrors = {};
      for (const issue of validated.error.issues) {
        const key = issue.path[0] as Field;
        errors[key] ??= issue.message;
      }
      if (step === 2) {
        go(errors.provider || errors.fee_type ? 0 : 1);
        setEditingReview(true);
      }
      setFieldErrors(errors);
      return;
    }
    if (step < 2) {
      go(editingReview || step === 1 ? 2 : 1);
      setEditingReview(false);
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      if (!submissionKey.current) {
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        bytes[6] = (bytes[6] & 15) | 64;
        bytes[8] = (bytes[8] & 63) | 128;
        const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
        submissionKey.current = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
      }
      persist(draft, step);
      const id = await submitRequest(draft, submissionKey.current);
      saveDraft(applicantId, null);
      onCreated(id);
    } catch (failure) { setError(errorMessage(failure)); }
    finally { inFlight.current = false; setBusy(false); }
  }

  const invalidProps = (key: Field) => ({
    id: `request-${key}`,
    'aria-invalid': fieldErrors[key] ? true : undefined,
    'aria-describedby': fieldErrors[key] ? `error-${key}` : undefined,
  });
  const inlineError = (key: Field) => fieldErrors[key] && <span id={`error-${key}`} className="wizard-field-error">{fieldErrors[key]}</span>;
  function edit(next: 0 | 1) {
    setEditingReview(true);
    go(next);
  }
  function back() {
    if (editingReview) { setEditingReview(false); go(2); }
    else if (step === 0) onBack();
    else go(step === 2 ? 1 : 0);
  }

  return <section className="request-wizard" aria-labelledby="request-step-heading">
    <button className="back text-button" type="button" disabled={busy} onClick={back}>
      <ArrowLeft size={17} />{step === 0 && !editingReview ? backLabel : 'Back'}
    </button>
    <ol className="wizard-steps" aria-label="Request steps">
      {steps.map((label, index) => <li key={label} aria-current={step === index ? 'step' : undefined} className={index < step ? 'done' : ''}>
        <span aria-hidden="true">{index < step ? <Check size={16} /> : index + 1}</span>{label}
      </li>)}
    </ol>
    <h1 ref={heading} tabIndex={-1} id="request-step-heading">{step === 0 ? 'Who is the fee for?' : step === 1 ? 'What fee do you need to pay?' : 'Review your request'}</h1>
    <p className="wizard-intro">{step === 0 ? 'Use the provider’s name as it appears on the fee notice.'
      : step === 1 ? 'Use the original amount and deadline shown by the provider.'
        : 'Check the details before sending them to SurePay.'}</p>
    <form className="panel form-panel wizard-form" noValidate onSubmit={submit}>
      {error && <div className="message error" role="alert">{error}</div>}
      {Object.keys(fieldErrors).length > 0 && <div className="message error wizard-errors" ref={errorSummary} tabIndex={-1}>
        <h2>Check these details</h2>
        <ul>{Object.entries(fieldErrors).map(([key, message]) => <li key={key}><a href={`#request-${key}`} onClick={event => {
          const input = document.getElementById(`request-${key}`);
          if (input) { event.preventDefault(); input.focus(); }
        }}>{message}</a></li>)}</ul>
      </div>}
      <fieldset disabled={busy}>
        {step === 0 && <>
          <label>{copy.provider}{inlineError('provider')}<input {...invalidProps('provider')} required maxLength={160} value={draft.provider} placeholder="e.g. Northstar Graduate Institute" onChange={event => field('provider', event.target.value)} /></label>
          <label>{copy.feeType}{inlineError('fee_type')}<select {...invalidProps('fee_type')} value={draft.fee_type} onChange={event => field('fee_type', event.target.value as RequestDraft['fee_type'])}>{feeTypes.map(value => <option key={value} value={value}>{feeLabels[value]}</option>)}</select></label>
        </>}
        {step === 1 && <>
          <div className="form-grid"><label>{copy.amount}{inlineError('amount')}<input {...invalidProps('amount')} required inputMode="decimal" value={draft.amount} placeholder="0.00" onChange={event => field('amount', event.target.value)} /></label>
            <label>{copy.currency}{inlineError('currency')}<select {...invalidProps('currency')} value={draft.currency} onChange={event => field('currency', event.target.value as RequestDraft['currency'])}>{currencies.map(value => <option key={value}>{value}</option>)}</select></label></div>
          <label>{copy.deadline}{inlineError('deadline')}<input {...invalidProps('deadline')} required type="date" min={today()} value={draft.deadline} onChange={event => field('deadline', event.target.value)} /></label>
          <label>{copy.paymentUrl}{inlineError('payment_url')}<input {...invalidProps('payment_url')} type="url" inputMode="url" value={draft.payment_url} placeholder="https://" onChange={event => field('payment_url', event.target.value)} /></label>
        </>}
        {step === 2 && <>
          <section aria-label="Provider summary"><div className="section-heading"><h2>Provider</h2><button className="text-button" type="button" onClick={() => edit(0)}>Edit provider</button></div>
            <dl><div><dt>{copy.provider}</dt><dd>{draft.provider.trim()}</dd></div><div><dt>{copy.feeType}</dt><dd>{feeLabels[draft.fee_type]}</dd></div></dl>
          </section>
          <section aria-label="Fee summary"><div className="section-heading"><h2>Fee details</h2><button className="text-button" type="button" onClick={() => edit(1)}>Edit fee details</button></div>
            <dl><div><dt>{copy.amount}</dt><dd>{formatMoney(Number(draft.amount), draft.currency)}</dd></div>
              <div><dt>{copy.deadline}</dt><dd>{draft.deadline ? formatDate(draft.deadline) : 'Missing'}</dd></div>
              <div><dt>Payment URL</dt><dd>{draft.payment_url.trim() || 'None provided'}</dd></div></dl>
          </section>
        </>}
        <button className="primary wizard-primary">{busy ? 'Sending…' : step === 2 ? copy.submit : editingReview ? 'Back to review' : 'Continue'}<ArrowRight size={18} /></button>
      </fieldset>
      {isSaved && <div className="wizard-draft"><small>Draft saved on this device</small>
        <button type="button" className="text-button" disabled={busy} onClick={() => {
          if (!saveDraft(applicantId, null)) { setError('The draft could not be cleared from this device.'); return; }
          submissionKey.current = '';
          setDraft(emptyDraft);
          setStep(0);
          setEditingReview(false);
          setFieldErrors({});
          setError('');
          setIsSaved(false);
          heading.current?.focus();
        }}>Clear draft</button>
      </div>}
    </form>
  </section>;
}
