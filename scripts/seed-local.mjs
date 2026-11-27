import { checked, demoAccounts, demoPassword, localClient, login, quoteFor, sample, submission } from './local-demo.mjs';

const service = localClient(true);
const people = [];
for (let page = 1; ; page++) {
  const { users } = checked(await service.auth.admin.listUsers({ page, perPage: 100 }));
  people.push(...users);
  if (users.length < 100) break;
}
const accounts = {};
for (const [role, email] of Object.entries(demoAccounts)) {
  accounts[role] = people.find(user => user.email === email) ??
    checked(await service.auth.admin.createUser({ email, password: demoPassword, email_confirm: true })).user;
}
checked(await service.from('admin_accounts').upsert({ user_id: accounts.admin.id }, { ignoreDuplicates: true }));

const [applicant, other, admin] = await Promise.all([login('applicant'), login('other'), login('admin')]);
const fixtures = [
  { client: applicant, provider: 'Northstar Graduate Institute', category: 'application', target: 'paid' },
  { client: applicant, provider: 'Cedarbridge Exam Board', category: 'exam', target: 'quoted' },
  { client: other, provider: 'Atlas Credential Review', category: 'credential', target: 'submitted' },
];
for (const [index, { client, provider, category, target }] of fixtures.entries()) {
  const key = `e6ac548e-6a6d-44bb-b73c-00000000000${index + 1}`;
  const id = checked(await client.rpc('submit_request', submission(provider, key, category)));
  const { status } = checked(await client.from('requests').select('status').eq('id', id).single());
  if (target === 'submitted') continue;
  if (status === 'submitted') checked(await admin.rpc('quote_request', quoteFor(id)));
  if (target === 'paid' && ['submitted', 'quoted'].includes(status)) {
    checked(await client.rpc('decide_quote', { p_id: id, p_accept: true }));
  }
  if (target === 'paid' && ['submitted', 'quoted', 'accepted'].includes(status)) {
    const path = `${id}/demo-receipt.pdf`;
    const bucket = admin.storage.from('receipts');
    if ((await bucket.info(path)).error) checked(await bucket.upload(path, await sample(), { contentType: 'application/pdf' }));
    checked(await admin.rpc('record_demo_payment', { p_id: id, p_receipt_path: path }));
  }
}
console.log('Local demo accounts and fictional requests are ready.');
