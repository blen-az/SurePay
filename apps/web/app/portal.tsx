'use client';

import { createClient, type Session } from '@supabase/supabase-js';
import {
  ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, CircleHelp, ClipboardList,
  CalendarDays, CreditCard, FileText, GraduationCap, LogOut, Plus, RefreshCw, Search, ShieldCheck,
} from 'lucide-react';
import RequestChat from './request-chat';
import { ApplicantDashboard, ApplicantProgress, RequestChecklist } from './applicant-tools';
import { readDraft, saveDraft } from './request-draft';
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  copy, currencies, emptyDraft, errorMessage, feeLabels, feeTypes, formatDate, formatMoney,
  formatTime, hostedSupabase, requestApi, requestQuote, statusLabels, statuses, today,
  type RequestDraft, type RequestRow, type Status,
} from '@nps/shared';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const config = url || key ? { url, key } : hostedSupabase;
const client = config.url && config.key ? createClient(config.url, config.key) : null;
const api = client ? requestApi(client) : null;
const words = {
  admin: 'Admin queue',
  subtitle: 'Manage your international education fee requests.',
  adminSubtitle: 'Review and manage international education fee requests.',
  start: 'Start a new request',
  hero: 'Pay for your next step.',
  heroBody: 'Request help with international education fees, get a quote in birr, and follow your payment through to a receipt.',
  list: 'All requests',
  allStatuses: 'All statuses',
  anyDeadline: 'Any deadline',
  dueSoon: 'Due in the next 7 days',
  pastDue: 'Past deadline',
  noMatch: 'No requests match these filters.',
  access: 'Your education fee portal',
  loginHelp: 'Sign in to request help with international education payments from Ethiopia.',
  signUp: 'Create account',
  inbox: 'Check your inbox to confirm your email, then sign in.',
  setup: 'Configure the web app’s Supabase URL and publishable key to sign in.',
  details: 'Request details',
  back: 'Back to requests',
  officialUrl: 'Official payment page',
  publish: 'Publish demo quote',
  quotePublished: 'Demo quote published.',
  record: 'Record demo payment',
  recorded: 'Demo payment recorded. The sample receipt is available.',
  sample: 'This records a simulated payment and attaches a fictional PDF receipt.',
  receiptHint: 'Fictional sample for testing.',
  receiptTab: 'Open PDF in a new tab',
  expiryHint: 'Use Ethiopia time (EAT).',
};

function Brand() {
  return <div className="brand"><span className="brand-mark"><GraduationCap size={23} /></span><span>{copy.product}</span></div>;
}
function StatusBadge({ status }: { status: Status }) {
  return <span className={`status ${status}`}><i />{statusLabels[status]}</span>;
}
function Message({ error, children }: { error?: boolean; children: ReactNode }) {
  return <div className={error ? 'message error' : 'message'} role={error ? 'alert' : 'status'}>{children}</div>;
}
function Auth({ adminPortal }: { adminPortal: boolean }) {
  const [signUp, setSignUp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const credentials = { email: String(form.get('email')).trim(), password: String(form.get('password')) };
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (!client) return;
      const result = signUp ? await client.auth.signUp(credentials) : await client.auth.signInWithPassword(credentials);
      if (result.error) throw result.error;
      if (signUp && !result.data.session) setMessage(words.inbox);
    } catch (failure) { setError(errorMessage(failure)); }
    finally { setBusy(false); }
  }
  return <main className="auth-shell">
    <section className="auth-intro"><Brand /><div className="auth-pitch">{adminPortal ? <ShieldCheck size={36} /> : <GraduationCap size={36} />}<h1>{adminPortal ? 'SurePay administration' : words.hero}</h1><p>{adminPortal ? words.adminSubtitle : words.heroBody}</p></div><span className="demo-pill"><i />{copy.demo}</span><div className="orbit" aria-hidden="true" /></section>
    <section className="auth-main"><form className="auth-form" onSubmit={submit}>
      <div className="section-icon"><ShieldCheck size={22} /></div>
      <h2>{adminPortal ? copy.product + " administration" : signUp ? words.signUp : words.access}</h2><p>{adminPortal ? "Sign in with an administrator account." : words.loginHelp}</p>
      {!client && <Message error>{words.setup}</Message>}
      {error && <Message error>{error}</Message>}
      {message && <Message>{message}</Message>}
      <label>{copy.email}<input required type="email" name="email" autoComplete="email" placeholder="you@example.com" /></label>
      <label>{copy.password}<input required type="password" name="password" minLength={6} autoComplete={signUp ? 'new-password' : 'current-password'} /></label>
      <button className="primary" disabled={busy || !client}>{busy ? copy.loading : signUp ? words.signUp : copy.signIn}<ArrowRight size={17} /></button>
      {!adminPortal && <button className="text-button" type="button" onClick={() => { setSignUp(!signUp); setError(''); setMessage(''); }}>{signUp ? copy.signIn : words.signUp}</button>}
      <small>{copy.demoNotice}</small>
    </form></section>
  </main>;
}

export default function Portal({ adminPortal }: { adminPortal: boolean }) {
  const [session, setSession] = useState<Session | null>();
  useEffect(() => {
    if (!client) return;
    const { data } = client.auth.onAuthStateChange((_event, active) => setSession(active));
    return () => data.subscription.unsubscribe();
  }, []);
  if (!client || session === null) return <Auth adminPortal={adminPortal} />;
  if (!session) return <main className="center" role="status">{copy.loading}</main>;
  return <Workspace key={session.user.id} session={session} adminPortal={adminPortal} />;
}

function Workspace({ session, adminPortal }: { session: Session; adminPortal: boolean }) {
  const [admin, setAdmin] = useState<boolean>();
  const [roleError, setRoleError] = useState('');
  const [nav, setNav] = useState<'list' | 'new' | string>('list');
  const [notice, setNotice] = useState('');
  const loadRole = useCallback(async () => {
    setRoleError('');
    try { setAdmin(await api!.isAdmin()); } catch (failure) { setRoleError(errorMessage(failure)); }
  }, []);
  useEffect(() => { void loadRole(); }, [loadRole]);
  function navigate(next: string, feedback = '') {
    setNotice(feedback);
    setNav(next);
    window.scrollTo(0, 0);
  }
  async function signOut() {
    const result = await client!.auth.signOut();
    if (result.error) setRoleError(result.error.message);
  }
  if (admin !== undefined && admin !== adminPortal) {
    return <main className="center">
      <Message error>{adminPortal ? 'This account does not have administrator access.' : 'Sign in through the SurePay admin portal with this account.'}</Message>
      <button className="secondary" onClick={signOut}>{copy.signOut}</button>
    </main>;
  }
  return <div className="workspace">
    <aside className="sidebar">
      <Brand />
      <div className="sidebar-nav">
        <div className="nav-caption">Workspace</div>
        <button className={nav !== 'new' ? 'nav active' : 'nav'} onClick={() => navigate('list')}><ClipboardList size={18} />{admin ? words.admin : copy.requests}</button>
        {admin === false && <button className={nav === 'new' ? 'nav active' : 'nav'} onClick={() => navigate('new')}><Plus size={18} />{copy.newRequest}</button>}
      </div>
      <div className="sidebar-bottom"><div className="sidebar-note"><CircleHelp size={18} /><div><b>{copy.demo}</b><p>{copy.demoNotice}</p></div></div><button className="nav" onClick={signOut}><LogOut size={17} />{copy.signOut}</button></div>
    </aside>
    <div className="workspace-main">
      <header className="topbar"><span>{admin ? 'Administration' : 'Applicant portal'}</span><div className="top-actions"><span className="demo-pill"><i />{copy.demo}</span><span className="avatar" title={session.user.email}>{session.user.email?.slice(0, 2).toUpperCase() ?? 'NP'}</span></div></header>
      <main className="content">
        {roleError && <><Message error>{roleError}</Message><button className="secondary" onClick={loadRole}>{copy.retry}</button></>}
        {admin === undefined && !roleError && <p role="status">{copy.loading}</p>}
        {notice && <Message>{notice}</Message>}
        {admin !== undefined && (nav === 'new' && !admin ? <NewRequest applicantId={session.user.id} onBack={() => navigate('list')} onCreated={id => navigate(id, copy.submitted)} />
          : nav === 'list' ? <RequestList admin={admin} applicantId={session.user.id} onOpen={navigate} />
            : <RequestDetails key={nav} id={nav} viewerId={session.user.id} admin={admin} onBack={() => navigate('list')} />)}
      </main>
    </div>
  </div>;
}

function RequestList({ admin, applicantId, onOpen }: { admin: boolean; applicantId: string; onOpen: (id: string) => void }) {
  const [rows, setRows] = useState<RequestRow[]>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('');
  const [deadline, setDeadline] = useState('');
  const [search, setSearch] = useState('');
  const [receiptsOnly, setReceiptsOnly] = useState(false);
  const [savedDraft] = useState(() => !admin && Boolean(readDraft(applicantId)));
  const results = useRef<HTMLElement>(null);
  function showReceipts() {
    setReceiptsOnly(true);
    setSearch('');
    setStatus('');
    setDeadline('');
    results.current?.scrollIntoView({ block: 'start' });
    results.current?.focus({ preventScroll: true });
  }
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try { setRows(await api!.list(admin ? undefined : applicantId)); }
    catch (failure) { setError(errorMessage(failure)); }
    finally { setLoading(false); }
  }, [admin, applicantId]);
  useEffect(() => { void load(); }, [load]);
  const date = today();
  const soon = new Date(Date.parse(date) + 7 * 86400000).toISOString().slice(0, 10);
  const searchTerm = search.trim().toLocaleLowerCase();
  const isDueSoon = (row: RequestRow) => row.status !== 'paid' && row.status !== 'declined' && row.deadline >= date && row.deadline <= soon;
  const filtered = rows?.filter(row => (!receiptsOnly || !!row.receipt_path) && (!status || row.status === status)
    && (!searchTerm || `${row.provider} ${feeLabels[row.fee_type]}`.toLocaleLowerCase().includes(searchTerm))
    && (!deadline || (deadline === 'past' ? row.deadline < date : row.deadline >= date && row.deadline <= soon)));
  return <>
    <div className="page-heading"><div><h1>{admin ? words.admin : 'Your requests'}</h1><p>{admin ? words.adminSubtitle : words.subtitle}</p></div>
      {!admin && <button className="primary" onClick={() => onOpen('new')}><Plus size={17} />{savedDraft ? 'Continue draft' : copy.newRequest}</button>}
    </div>
    {!admin && !rows?.length && <section className="hero"><div className="hero-content"><span className="hero-icon"><GraduationCap size={24} /></span><h2>{words.hero}</h2><p>{words.heroBody}</p><button className="hero-link" onClick={() => onOpen('new')}>{savedDraft ? 'Continue your draft' : words.start}<ArrowUpRight size={17} /></button></div><div className="hero-art" aria-hidden="true"><div className="orbit" /><div className="art-card"><CreditCard size={82} strokeWidth={1.1} /></div><ArrowDownRight className="art-arrow" size={26} /></div></section>}
    {rows && <div className="request-summary" aria-label="Request overview">
      <div><span className="section-icon"><ClipboardList size={19} /></span><span>Open requests<strong>{rows.filter(row => ['submitted', 'quoted', 'accepted'].includes(row.status)).length}</strong></span></div>
      <div><span className="section-icon"><CalendarDays size={19} /></span><span>Due in 7 days<strong>{rows.filter(isDueSoon).length}</strong></span></div>
      <div><span className="section-icon"><FileText size={19} /></span><span>Receipts available<strong>{rows.filter(row => row.receipt_path).length}</strong></span></div>
    </div>}
    {!admin && !!rows?.length && <ApplicantDashboard rows={rows} today={date} onOpen={onOpen} onReceipts={showReceipts} />}
    <section className="panel list-panel" ref={results} tabIndex={-1}>
      <div className="panel-head"><div><h2>{receiptsOnly ? 'Requests with receipts' : words.list}</h2><p>{filtered ? `${filtered.length} ${filtered.length === 1 ? 'request' : 'requests'}` : copy.loading}</p></div>
        <button className="secondary compact" disabled={loading} onClick={load}><RefreshCw size={15} />{copy.refresh}</button></div>
      <div className="filters">
        <label className="request-search">Search requests<span><Search size={17} aria-hidden="true" /><input type="search" placeholder="Provider or fee type" value={search} onChange={event => setSearch(event.target.value)} /></span></label>
        <label><span id="queue-status-label">Status</span><select aria-labelledby="queue-status-label" value={status} onChange={event => setStatus(event.target.value)}><option value="">{words.allStatuses}</option>{statuses.map(value => <option key={value} value={value}>{statusLabels[value]}</option>)}</select></label>
        <label><span id="queue-deadline-label">{copy.deadline}</span><select aria-labelledby="queue-deadline-label" value={deadline} onChange={event => setDeadline(event.target.value)}><option value="">{words.anyDeadline}</option><option value="soon">{words.dueSoon}</option><option value="past">{words.pastDue}</option></select></label>
      </div>
      {receiptsOnly && <button className="text-button receipt-filter" onClick={() => setReceiptsOnly(false)}>Show all requests</button>}
      {error && <Message error>{error}</Message>}
      {loading && <p className="empty" role="status">{copy.loading}</p>}
      {!loading && !error && filtered?.length === 0 && <div className="empty"><FileText size={26} /><p>{rows?.length ? words.noMatch : copy.empty}</p>{!admin && !rows?.length && <button className="text-button" onClick={() => onOpen('new')}>{savedDraft ? 'Continue your draft' : words.start}</button>}</div>}
      {!loading && !error && !!filtered?.length && <div className="table-scroll"><table>
        <thead><tr><th>Provider</th><th>Original fee</th><th>Deadline</th><th>Status</th><th aria-label="Open request" /></tr></thead>
        <tbody>{filtered.map(row => <tr key={row.id}><td><button className="row-link" onClick={() => onOpen(row.id)}>{row.provider}</button><small>{feeLabels[row.fee_type]}</small></td><td>{formatMoney(row.amount, row.currency)}</td><td>{formatDate(row.deadline)}</td><td><StatusBadge status={row.status} /></td><td><button className="icon-button" aria-label={`Open ${row.provider}`} onClick={() => onOpen(row.id)}><ArrowRight size={17} /></button></td></tr>)}</tbody>
      </table></div>}
    </section>
  </>;
}

function NewRequest({ applicantId, onBack, onCreated }: { applicantId: string; onBack: () => void; onCreated: (id: string) => void }) {
  const [saved] = useState(() => readDraft(applicantId));
  const [draft, setDraft] = useState(saved?.draft ?? emptyDraft);
  const [isSaved, setIsSaved] = useState(Boolean(saved));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submissionKey = useRef(saved?.submissionKey ?? '');
  const inFlight = useRef(false);
  function field<K extends keyof RequestDraft>(key: K, value: RequestDraft[K]) {
    submissionKey.current = '';
    const next = { ...draft, [key]: value };
    setDraft(next);
    setIsSaved(saveDraft(applicantId, { draft: next, submissionKey: '' }));
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      // UUID generation also works when testing the web app on a local network.
      if (!submissionKey.current) {
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        bytes[6] = (bytes[6] & 15) | 64;
        bytes[8] = (bytes[8] & 63) | 128;
        const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
        submissionKey.current = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
      }
      saveDraft(applicantId, { draft, submissionKey: submissionKey.current });
      const id = await api!.submit(draft, submissionKey.current);
      saveDraft(applicantId, null);
      onCreated(id);
    } catch (failure) { setError(errorMessage(failure)); }
    finally { inFlight.current = false; setBusy(false); }
  }
  return <><button className="back text-button" onClick={onBack}><ArrowLeft size={16} />{words.back}</button><div className="page-heading"><div><h1>{copy.newRequest}</h1><p>Tell us which education fee you need help paying.</p></div></div>
    <div className="detail-grid applicant-form-layout"><form className="panel form-panel" onSubmit={submit}>
      <div className="section-heading"><h2>Fee details</h2>{isSaved && <small>Draft saved on this device</small>}</div>
      {error && <Message error>{error}</Message>}
      <fieldset disabled={busy}>
        <label>{copy.provider}<input required maxLength={160} value={draft.provider} onChange={event => field('provider', event.target.value)} placeholder="e.g. Northstar Graduate Institute" /></label>
        <label>{copy.feeType}<select value={draft.fee_type} onChange={event => field('fee_type', event.target.value as RequestDraft['fee_type'])}>{feeTypes.map(value => <option key={value} value={value}>{feeLabels[value]}</option>)}</select></label>
        <div className="form-grid"><label>{copy.amount}<input required inputMode="decimal" value={draft.amount} onChange={event => field('amount', event.target.value)} placeholder="0.00" /></label>
          <label>{copy.currency}<select value={draft.currency} onChange={event => field('currency', event.target.value as RequestDraft['currency'])}>{currencies.map(value => <option key={value}>{value}</option>)}</select></label></div>
        <label>{copy.deadline}<input required type="date" min={today()} value={draft.deadline} onChange={event => field('deadline', event.target.value)} /></label>
        <label>{copy.paymentUrl}<input type="url" value={draft.payment_url} onChange={event => field('payment_url', event.target.value)} placeholder="https://" /></label>
        <div className="button-row">
          <button className="primary">{busy ? copy.loading : copy.submit}<ArrowRight size={17} /></button>
          {isSaved && <button type="button" className="text-button" onClick={() => {
            if (!saveDraft(applicantId, null)) { setError('The draft could not be cleared from this device.'); return; }
            submissionKey.current = '';
            setDraft(emptyDraft);
            setIsSaved(false);
            setError('');
          }}>Clear draft</button>}
        </div>
      </fieldset>
    </form><RequestChecklist /></div></>;
}

function RequestDetails({ id, viewerId, admin, onBack }: { id: string; viewerId: string; admin: boolean; onBack: () => void }) {
  const [detail, setDetail] = useState<Awaited<ReturnType<NonNullable<typeof api>['detail']>>>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    try { setDetail(await api!.detail(id)); }
    catch (failure) { setError(errorMessage(failure)); }
    finally { setLoading(false); }
  }, [id]);
  useEffect(() => { void load(); }, [load]);
  async function act(action: () => Promise<string>) {
    setBusy(true); setError(''); setNotice(''); setReceiptUrl('');
    try { setNotice(await action()); await load(); }
    catch (failure) { setError(errorMessage(failure)); }
    finally { setBusy(false); }
  }
  async function sendQuote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await act(async () => {
      await api!.quote(id, String(form.get('fee')), String(form.get('service')), new Date(`${form.get('expires')}+03:00`).toISOString());
      return words.quotePublished;
    });
  }
  const row = detail?.row;
  const quote = row ? requestQuote(row) : null;
  const decide = (accept: boolean) => act(async () => {
    const status = await api!.decide(id, accept);
    return status === 'expired' ? copy.expired : accept ? copy.accepted : copy.declined;
  });
  return <>
    <button className="back text-button" onClick={onBack}><ArrowLeft size={16} />{words.back}</button>
    {error && <Message error>{error}</Message>}
    {notice && <Message>{notice}</Message>}
    {loading && !row && <p role="status">{copy.loading}</p>}
    {!row && error && <button className="secondary" onClick={() => { setError(''); void load(); }}>{copy.retry}</button>}
    {row && <>
      <div className="page-heading"><div><h1>{row.provider}</h1><p>{feeLabels[row.fee_type]}</p></div><button className="secondary" disabled={loading || busy} onClick={() => { setError(''); void load(); }}><RefreshCw size={15} />{copy.refresh}</button></div>
      {!admin && <ApplicantProgress row={row} />}
      <div className="detail-grid">
        <div className="detail-stack">
          <section className="panel form-panel"><div className="section-heading"><h2>{words.details}</h2><StatusBadge status={row.status} /></div><dl>
            <div><dt>{copy.amount}</dt><dd>{formatMoney(row.amount, row.currency)}</dd></div>
            <div><dt>{copy.deadline}</dt><dd>{formatDate(row.deadline)}</dd></div>
            {!admin && <div><dt>Submitted</dt><dd>{formatTime(row.created_at)}</dd></div>}
            {admin && <div><dt>Applicant ID</dt><dd className="wrap">{row.applicant_id}</dd></div>}
          </dl>
            {row.payment_url && /^https:\/\//i.test(row.payment_url) && <a className="text-button" href={row.payment_url} target="_blank" rel="noreferrer">{words.officialUrl}<ArrowUpRight size={15} /></a>}
          </section>
          {quote && <section className="panel form-panel"><div className="section-heading"><h2>{copy.quote}</h2><span className="demo-pill"><i />Demo quote</span></div><dl>
            <div><dt>{copy.converted}</dt><dd>{formatMoney(quote.fee, 'ETB')}</dd></div><div><dt>{copy.service}</dt><dd>{formatMoney(quote.service, 'ETB')}</dd></div><div className="total-line"><dt>{copy.total}</dt><dd>{formatMoney(quote.total, 'ETB')}</dd></div><div><dt>{copy.expiry}</dt><dd>{formatTime(quote.expires)}</dd></div>
          </dl>{!admin && row.status === 'quoted' && <div className="button-row"><button className="primary" disabled={busy || loading} onClick={() => decide(true)}>{copy.accept}</button><button className="secondary" disabled={busy || loading} onClick={() => decide(false)}>{copy.decline}</button></div>}</section>}
          {admin && row.status === 'submitted' && <form className="panel form-panel" onSubmit={sendQuote}><h2>{copy.quote}</h2><fieldset disabled={busy || loading}><div className="form-grid"><label>{copy.converted} (ETB)<input name="fee" inputMode="decimal" required /></label><label>{copy.service} (ETB)<input name="service" inputMode="decimal" defaultValue="0" required /></label></div><label>{copy.expiry}<input type="datetime-local" name="expires" required /><small>{words.expiryHint}</small></label><button className="primary">{words.publish}</button></fieldset></form>}
          {admin && row.status === 'accepted' && <section className="panel form-panel"><h2>{words.record}</h2><p>{words.sample}</p><button className="primary" disabled={busy || loading} onClick={() => act(async () => {
            const response = await fetch('/demo-receipt.pdf');
            if (!response.ok) throw new Error('The sample receipt could not be loaded.');
            await api!.recordPayment(id, await response.blob());
            return words.recorded;
          })}>{words.record}</button></section>}
          {row.receipt_path && <section className="panel form-panel"><h2>Demo receipt</h2><p>{words.receiptHint}</p><button className="primary" disabled={busy} onClick={async () => {
            setBusy(true); setError('');
            try { setReceiptUrl(await api!.receipt(row.receipt_path!)); }
            catch (failure) { setError(errorMessage(failure)); }
            finally { setBusy(false); }
          }}><FileText size={17} />{copy.receipt}</button>{receiptUrl && <div className="receipt-preview"><a className="text-button" href={receiptUrl} target="_blank" rel="noreferrer">{words.receiptTab}<ArrowUpRight size={15} /></a><iframe className="receipt-frame" title="Demo receipt PDF" src={receiptUrl} /></div>}
          </section>}
        </div>
        <div className="detail-stack">
        <RequestChat api={api!} requestId={id} applicantId={row.applicant_id} viewerId={viewerId} />
        <section className="panel form-panel history"><h2>{copy.history}</h2><ol>{detail.history.map(entry => <li key={entry.id}><span className={`history-dot ${entry.status}`} /><b>{statusLabels[entry.status]}</b><small>{formatTime(entry.created_at)}</small></li>)}</ol></section>
        </div>
      </div>
    </>}
    {busy && <p role="status">{copy.loading}</p>}
  </>;
}
