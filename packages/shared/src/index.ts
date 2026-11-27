import { z } from 'zod';
import { isAuthRetryableFetchError, type SupabaseClient } from '@supabase/supabase-js';

export const hostedSupabase = {
  url: 'https://mglakrwzlxspphqauerp.supabase.co',
  key: 'sb_publishable_ww56z-qSKQzmpi1JX2Y4Qg_m9WYuCdh',
};

export const statuses = ['submitted', 'quoted', 'accepted', 'declined', 'expired', 'paid'] as const;
export type Status = typeof statuses[number];
export const statusLabels: Record<Status, string> = {
  submitted: 'Submitted', quoted: 'Quoted', accepted: 'Accepted', declined: 'Declined', expired: 'Expired', paid: 'Paid',
};
export const feeTypes = ['application', 'exam', 'credential'] as const;
export const feeLabels = {
  application: 'Postgraduate application', exam: 'Exam registration', credential: 'Credential evaluation',
};
export const currencies = ['USD', 'EUR'] as const;

export const copy = {
  product: 'SurePay',
  demo: 'Demo workspace',
  demoNotice: 'Testing only. Quotes, payments, and receipts are simulated.',
  requests: 'Requests',
  newRequest: 'New request',
  signOut: 'Sign out',
  loading: 'Loading…',
  empty: 'No requests yet.',
  provider: 'Institution or exam provider',
  feeType: 'Fee type',
  amount: 'Fee amount',
  currency: 'Currency',
  deadline: 'Payment deadline',
  paymentUrl: 'Official payment URL (optional)',
  submit: 'Submit request',
  quote: 'ETB quote',
  converted: 'Converted fee',
  service: 'Service fee',
  total: 'Total in ETB',
  expiry: 'Quote expiry',
  history: 'Request history',
  receipt: 'View demo receipt',
  accept: 'Accept quote',
  decline: 'Decline quote',
  submitted: 'Request submitted.',
  accepted: 'Quote accepted.',
  declined: 'Quote declined.',
  expired: 'This quote has expired.',
  retry: 'Try again',
  refresh: 'Refresh',
  signIn: 'Sign in',
  authUnavailable: 'SurePay couldn’t reach the sign-in service. Please try again shortly.',
  email: 'Email',
  password: 'Password',
};

export interface RequestRow {
  id: string;
  applicant_id: string;
  provider: string;
  fee_type: typeof feeTypes[number];
  amount: number;
  currency: typeof currencies[number];
  deadline: string;
  payment_url: string | null;
  status: Status;
  created_at: string;
  quote_fee: number | null;
  service_fee: number | null;
  quote_total: number | null;
  quote_expires_at: string | null;
  accepted_fee: number | null;
  accepted_service_fee: number | null;
  accepted_total: number | null;
  accepted_expires_at: string | null;
  accepted_at: string | null;
  receipt_path: string | null;
}
export interface HistoryEntry { id: number; status: Status; created_at: string }
export interface RequestMessage { id: number; sender_id: string; body: string; created_at: string }
export const messageLimit = 2000;
export const messagePageSize = 40;
export interface RequestDraft {
  provider: string; fee_type: typeof feeTypes[number]; amount: string;
  currency: typeof currencies[number]; deadline: string; payment_url: string;
}
export const emptyDraft: RequestDraft = {
  provider: '', fee_type: 'application', amount: '', currency: 'USD', deadline: '', payment_url: '',
};
export function today() {
  const parts = new Intl.DateTimeFormat('en', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Africa/Addis_Ababa',
  }).formatToParts();
  const get = (type: string) => parts.find(part => part.type === type)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
const money = z.string().trim().regex(/^\d{1,10}(\.\d{1,2})?$/, 'Use a number with up to two decimal places.');
const positiveMoney = money.refine(value => Number(value) > 0, 'Enter an amount greater than zero.');
export const requestSchema = z.object({
  provider: z.string().trim().min(2, 'Enter the institution or exam provider.').max(160),
  fee_type: z.enum(feeTypes),
  amount: positiveMoney,
  currency: z.enum(currencies),
  deadline: z.iso.date({ error: 'Enter a valid date in YYYY-MM-DD format.' }).refine(value => value >= today(), 'Choose today or a future date.'),
  payment_url: z.union([z.literal(''), z.url({ protocol: /^https$/, error: 'Enter a valid HTTPS URL.' }).max(2048)]),
});
export const quoteSchema = z.object({
  fee: positiveMoney,
  service: money,
  expires: z.iso.datetime({ offset: true }).refine(value => Date.parse(value) > Date.now(), 'Choose a future expiry.'),
});
export const formatMoney = (value: number, currency: string) =>
  `${currency} ${value.toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const formatDate = (value: string) =>
  new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'Africa/Addis_Ababa' }).format(new Date(value));
export const formatTime = (value: string) =>
  `${new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Addis_Ababa' }).format(new Date(value))} EAT`;
export function requestQuote(row: RequestRow) {
  const fee = row.accepted_fee ?? row.quote_fee;
  const service = row.accepted_service_fee ?? row.service_fee;
  const total = row.accepted_total ?? row.quote_total;
  const expires = row.accepted_expires_at ?? row.quote_expires_at;
  return fee === null || service === null || total === null || !expires ? null : { fee, service, total, expires };
}
export function errorMessage(error: unknown) {
  if (isAuthRetryableFetchError(error)) return copy.authUnavailable;
  return error instanceof Error ? error.message :
    typeof error === 'object' && error !== null && 'message' in error ? String(error.message) :
      'Something went wrong. Please try again.';
}
export function requestApi(client: SupabaseClient) {
  function unwrap<T>(result: { data: T; error: unknown }) {
    if (result.error) throw result.error;
    return result.data;
  }
  async function refreshExpiry() {
    unwrap(await client.rpc('expire_quotes'));
  }
  return {
    async isAdmin(): Promise<boolean> {
      return Boolean(unwrap(await client.rpc('is_admin')));
    },
    async list(applicantId?: string): Promise<RequestRow[]> {
      await refreshExpiry();
      let query = client.from('requests').select('*').order('created_at', { ascending: false });
      if (applicantId) query = query.eq('applicant_id', applicantId);
      return unwrap(await query) ?? [];
    },
    async detail(id: string) {
      await refreshExpiry();
      const [request, history] = await Promise.all([
        client.from('requests').select('*').eq('id', id).single<RequestRow>(),
        client.from('request_history').select('id,status,created_at').eq('request_id', id).order('id', { ascending: false }).returns<HistoryEntry[]>(),
      ]);
      return { row: unwrap(request)!, history: unwrap(history) ?? [] };
    },
    async messages(requestId: string, before?: number): Promise<RequestMessage[]> {
      let query = client.from('request_messages').select('id,sender_id,body,created_at')
        .eq('request_id', requestId).order('id', { ascending: false }).limit(messagePageSize);
      if (before !== undefined) query = query.lt('id', before);
      return unwrap(await query.returns<RequestMessage[]>()) ?? [];
    },
    async sendMessage(requestId: string, key: string, body: string) {
      const message = body.trim();
      if (!message || Array.from(message).length > messageLimit) {
        throw new Error(`Enter a message up to ${messageLimit} characters.`);
      }
      unwrap(await client.rpc('send_request_message', {
        p_request_id: requestId, p_client_key: key, p_body: message,
      }));
    },
    async submit(draft: RequestDraft, key: string): Promise<string> {
      const parsed = requestSchema.safeParse({ ...draft, payment_url: draft.payment_url.trim() });
      if (!parsed.success) throw new Error(parsed.error.issues[0].message);
      const data = parsed.data;
      return unwrap(await client.rpc('submit_request', {
        p_submission_key: key, p_provider: data.provider, p_fee_type: data.fee_type,
        p_amount: data.amount, p_currency: data.currency, p_deadline: data.deadline, p_payment_url: data.payment_url,
      }));
    },
    async quote(id: string, fee: string, service: string, expires: string) {
      const parsed = quoteSchema.safeParse({ fee, service, expires });
      if (!parsed.success) throw new Error(parsed.error.issues[0].message);
      unwrap(await client.rpc('quote_request', { p_id: id, p_fee: parsed.data.fee, p_service: parsed.data.service, p_expires: parsed.data.expires }));
    },
    async decide(id: string, accept: boolean): Promise<Status> {
      return unwrap(await client.rpc('decide_quote', { p_id: id, p_accept: accept }));
    },
    async recordPayment(id: string, sample: Blob) {
      const path = `${id}/demo-receipt.pdf`;
      const bucket = client.storage.from('receipts');
      const existing = await bucket.info(path);
      if (existing.error) {
        const uploaded = await bucket.upload(path, sample, { contentType: 'application/pdf' });
        if (uploaded.error) unwrap(await bucket.info(path));
      }
      unwrap(await client.rpc('record_demo_payment', { p_id: id, p_receipt_path: path }));
    },
    async receipt(path: string) {
      return unwrap(await client.storage.from('receipts').createSignedUrl(path, 60))!.signedUrl;
    },
  };
}
