import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { emptyDraft, requestQuote, requestSchema, today } from '../packages/shared/src/index.ts';

test('shared validation enforces scale, valid dates, and HTTPS links', () => {
  const draft = { ...emptyDraft, provider: 'Northstar Graduate Institute', amount: '80.50', deadline: today() };
  assert.equal(requestSchema.safeParse(draft).success, true);
  for (const amount of ['0', '1.005', '-1', 'NaN', '10000000000', '1e3']) {
    assert.equal(requestSchema.safeParse({ ...draft, amount }).success, false, amount);
  }
  assert.equal(requestSchema.safeParse({ ...draft, deadline: '2026-02-30' }).success, false);
  assert.equal(requestSchema.safeParse({ ...draft, payment_url: 'http://example.test' }).success, false);
  assert.equal(requestSchema.safeParse({ ...draft, payment_url: 'https://example.test/fees' }).success, true);
});

test('accepted snapshot takes precedence over quote fields', () => {
  assert.deepEqual(requestQuote({
    accepted_fee: 100, accepted_service_fee: 0, accepted_total: 100, accepted_expires_at: 'accepted',
    quote_fee: 200, service_fee: 3, quote_total: 203, quote_expires_at: 'current',
  }), { fee: 100, service: 0, total: 100, expires: 'accepted' });
});

test('migrations enforce transitions, request isolation, receipt RLS, and private chat', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    create role authenticated;
    create role anon;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create schema storage;
    create table storage.buckets(id text primary key, name text, public bool, file_size_limit int, allowed_mime_types text[]);
    create table storage.objects(bucket_id text, name text, primary key(bucket_id,name));
    alter table storage.objects enable row level security;
    grant usage on schema storage to authenticated;
    grant select, insert on storage.objects to authenticated;
  `);
  await db.exec(await readFile(new URL('../supabase/migrations/20261126000000_requests.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/20261127000000_request_messages.sql', import.meta.url), 'utf8'));
  const [owner, other, admin] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
  await db.query('insert into auth.users values ($1), ($2), ($3)', [owner, other, admin]);
  await db.query('insert into public.admin_accounts values ($1)', [admin]);

  async function as(user) {
    await db.exec('set role authenticated');
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
  }
  const submit = async key => (await db.query(`select public.submit_request($1,'Example University','application',80.10,'USD',current_date + 5,null) as id`, [key])).rows[0].id;
  const quote = id => db.query("select public.quote_request($1,12000.25,250.75,clock_timestamp() + interval '1 hour')", [id]);
  const decision = async (id, accept) => (await db.query('select public.decide_quote($1,$2) as status', [id, accept])).rows[0].status;
  const rows = async (sql, parameters) => (await db.query(sql, parameters)).rows;

  await as(owner);
  const key = crypto.randomUUID();
  const id = await submit(key);
  assert.equal(await submit(key), id);
  await assert.rejects(db.query("update public.requests set status='paid' where id=$1", [id]), /permission denied/);
  await assert.rejects(db.query('insert into public.admin_accounts values ($1)', [owner]), /permission denied/);
  await assert.rejects(quote(id), /Admin access required/);
  const send = (requestId, clientKey, body) => db.query('select public.send_request_message($1,$2,$3)', [requestId, clientKey, body]);
  const messages = requestId => rows('select sender_id, body from public.request_messages where request_id=$1 order by id', [requestId]);
  const messageKey = crypto.randomUUID();
  await send(id, messageKey, '  Can you confirm the fee?  ');
  await send(id, messageKey, 'Can you confirm the fee?');
  assert.deepEqual(await messages(id), [{ sender_id: owner, body: 'Can you confirm the fee?' }]);
  await assert.rejects(send(id, crypto.randomUUID(), ' \n '), /check constraint/);
  await assert.rejects(send(id, crypto.randomUUID(), 'a'.repeat(2001)), /check constraint/);
  await assert.rejects(db.query('insert into public.request_messages (request_id, sender_id, client_key, body) values ($1,$2,$3,$4)', [id, admin, crypto.randomUUID(), 'Pretend admin']), /permission denied/);
  await as(other);
  const second = await submit(crypto.randomUUID());
  assert.deepEqual(await rows('select id from public.requests'), [{ id: second }]);
  assert.deepEqual(await rows('select status from public.request_history where request_id=$1', [id]), []);
  await assert.rejects(decision(id, true), /Quote unavailable/);
  assert.deepEqual(await messages(id), []);
  await assert.rejects(send(id, crypto.randomUUID(), 'Unauthorized'), /row-level security/);

  await as(admin);
  assert.equal((await rows('select id from public.requests')).length, 2);
  await quote(id);
  await send(id, crypto.randomUUID(), 'The quote is ready.');
  await as(owner);
  assert.deepEqual(await messages(id), [
    { sender_id: owner, body: 'Can you confirm the fee?' },
    { sender_id: admin, body: 'The quote is ready.' },
  ]);
  assert.equal(await decision(id, true), 'accepted');
  const path = `${id}/demo-receipt.pdf`;
  const attachment = "insert into storage.objects values ('receipts',$1)";
  const receipt = "select name from storage.objects where bucket_id='receipts' and name=$1";
  await assert.rejects(db.query(attachment, [path]), /row-level security/);
  await as(admin);
  await assert.rejects(quote(id), /Only submitted/);
  await db.query(attachment, [path]);
  await as(owner);
  assert.deepEqual(await rows(receipt, [path]), []);
  await as(admin);
  await db.query('select public.record_demo_payment($1,$2)', [id, path]);
  assert.deepEqual(await rows(receipt, [path]), [{ name: path }]);
  await quote(second);

  await db.exec('reset role');
  await db.query("update public.requests set quote_expires_at=clock_timestamp() - interval '1 second' where id=$1", [second]);
  await as(other);
  assert.equal(await decision(second, true), 'expired');
  assert.deepEqual(await rows(receipt, [path]), []);
  await as(owner);
  assert.deepEqual(await rows(receipt, [path]), [{ name: path }]);
  assert.deepEqual(await rows('select status, accepted_total from public.requests where id=$1', [id]), [{ status: 'paid', accepted_total: '12251.00' }]);
  assert.deepEqual((await rows('select status from public.request_history where request_id=$1 order by id', [id])).map(row => row.status), ['submitted', 'quoted', 'accepted', 'paid']);
});
