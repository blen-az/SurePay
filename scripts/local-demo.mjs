import { createClient } from '@supabase/supabase-js';
import { readFile } from 'node:fs/promises';

export const demoAccounts = {
  applicant: 'applicant.one@example.test',
  other: 'applicant.two@example.test',
  admin: 'admin@example.test',
};
export const demoPassword = 'NpsLocalDemo!2026';
export const sample = () => readFile(new URL('../apps/web/public/demo-receipt.pdf', import.meta.url));

export function checked({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

export function localClient(admin = false) {
  const url = process.env.SUPABASE_URL || process.env.API_URL || 'http://127.0.0.1:54321';
  if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname)) {
    throw new Error('Use a localhost Supabase URL for demo data.');
  }
  const key = admin
    ? process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SERVICE_ROLE_KEY || process.env.SECRET_KEY
    : process.env.SUPABASE_PUBLISHABLE_KEY || process.env.PUBLISHABLE_KEY || process.env.ANON_KEY;
  if (!key) throw new Error('Load the local Supabase keys as described in README.md.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function login(account) {
  const client = localClient();
  checked(await client.auth.signInWithPassword({ email: demoAccounts[account], password: demoPassword }));
  return client;
}

export function submission(provider, key = crypto.randomUUID(), category = 'application') {
  return {
    p_provider: provider, p_submission_key: key, p_fee_type: category,
    p_amount: '80.50', p_currency: 'USD',
    p_deadline: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
    p_payment_url: 'https://example.test/fees',
  };
}
export const quoteFor = (id, expires = new Date(Date.now() + 2 * 86400000).toISOString()) => ({
  p_id: id, p_fee: '12000.25', p_service: '250.75', p_expires: expires,
});
