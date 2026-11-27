create type public.request_status as enum ('submitted','quoted','accepted','declined','expired','paid');
create type public.fee_type as enum ('application','exam','credential');
create type public.fee_currency as enum ('USD','EUR');

create table public.admin_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.admin_accounts enable row level security;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists(select 1 from public.admin_accounts where user_id = auth.uid()) $$;

create table public.requests (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references auth.users(id),
  submission_key uuid not null,
  provider text not null check (length(btrim(provider)) between 2 and 160),
  fee_type public.fee_type not null,
  amount numeric(12,2) not null check (amount > 0),
  currency public.fee_currency not null,
  deadline date not null,
  payment_url text check (length(payment_url) <= 2048 and payment_url ~* '^https://[^ /?#]+'),
  status public.request_status not null default 'submitted',
  created_at timestamptz not null default now(),
  quote_fee numeric(12,2) check (quote_fee > 0),
  service_fee numeric(12,2) check (service_fee >= 0),
  quote_total numeric(13,2) generated always as (quote_fee + service_fee) stored,
  quote_expires_at timestamptz,
  accepted_fee numeric(12,2),
  accepted_service_fee numeric(12,2),
  accepted_total numeric(13,2) generated always as (accepted_fee + accepted_service_fee) stored,
  accepted_expires_at timestamptz,
  accepted_at timestamptz,
  receipt_path text,
  paid_at timestamptz,
  unique (applicant_id, submission_key)
);
create index requests_status_deadline_idx on public.requests(status, deadline);

create table public.request_history (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.requests(id) on delete cascade,
  status public.request_status not null,
  created_at timestamptz not null default clock_timestamp()
);
create index request_history_request_idx on public.request_history(request_id, id);

alter table public.requests enable row level security;
alter table public.request_history enable row level security;
revoke all on public.admin_accounts, public.requests, public.request_history from public, anon, authenticated;
grant select on public.requests, public.request_history to authenticated;

create policy request_read on public.requests for select to authenticated
using (applicant_id = (select auth.uid()) or (select public.is_admin()));
create policy history_read on public.request_history for select to authenticated
using (exists(select 1 from public.requests where id = request_id));

create function public.log_request_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.request_history(request_id, status) values (new.id, new.status);
  end if;
  return new;
end $$;
create trigger request_status_history after insert or update of status on public.requests
for each row execute function public.log_request_status();

create function public.submit_request(
  p_submission_key uuid, p_provider text, p_fee_type public.fee_type,
  p_amount numeric, p_currency public.fee_currency, p_deadline date, p_payment_url text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null or public.is_admin() then raise exception 'Applicant access required'; end if;
  select id into v_id from public.requests
  where applicant_id = auth.uid() and submission_key = p_submission_key;
  if found then return v_id; end if;

  if p_amount is null or not (p_amount > 0 and p_amount < 10000000000 and p_amount = round(p_amount, 2))
    or p_deadline is null or not isfinite(p_deadline) or p_deadline < (clock_timestamp() at time zone 'Africa/Addis_Ababa')::date then
    raise exception 'Enter a valid fee and a deadline of today or later';
  end if;

  insert into public.requests(applicant_id, submission_key, provider, fee_type, amount, currency, deadline, payment_url)
  values(auth.uid(), p_submission_key, btrim(p_provider), p_fee_type, p_amount, p_currency, p_deadline, nullif(btrim(p_payment_url),''))
  on conflict (applicant_id, submission_key) do nothing returning id into v_id;

  if v_id is null then
    select id into v_id from public.requests where applicant_id = auth.uid() and submission_key = p_submission_key;
  end if;
  return v_id;
end $$;

create function public.quote_request(p_id uuid, p_fee numeric, p_service numeric, p_expires timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Admin access required'; end if;
  if p_fee is null or not (p_fee > 0 and p_fee < 10000000000 and p_fee = round(p_fee, 2))
    or p_service is null or not (p_service >= 0 and p_service < 10000000000 and p_service = round(p_service, 2))
    or p_expires is null or not isfinite(p_expires) or p_expires <= clock_timestamp() then
    raise exception 'Enter valid ETB amounts and a future expiry';
  end if;
  update public.requests set status = 'quoted', quote_fee = p_fee, service_fee = p_service, quote_expires_at = p_expires
    where id = p_id and status = 'submitted';
  if not found then raise exception 'Only submitted requests can be quoted'; end if;
end $$;

create function public.expire_quotes() returns void
language sql security definer set search_path = '' as $$
  update public.requests set status = 'expired'
  where status = 'quoted' and quote_expires_at <= clock_timestamp()
    and (applicant_id = auth.uid() or public.is_admin());
$$;

create function public.decide_quote(p_id uuid, p_accept boolean) returns public.request_status
language plpgsql security definer set search_path = '' as $$
declare v_request public.requests; v_status public.request_status;
begin
  select * into v_request from public.requests where id = p_id and applicant_id = auth.uid() for update;
  if not found or p_accept is null then raise exception 'Quote unavailable'; end if;
  if v_request.status = 'expired' then return 'expired'; end if;
  if v_request.status <> 'quoted' then raise exception 'Quote already resolved or unavailable'; end if;

  if v_request.quote_expires_at <= clock_timestamp() then
    v_status := 'expired';
  elsif p_accept then
    v_status := 'accepted';
    update public.requests set
      accepted_fee = v_request.quote_fee, accepted_service_fee = v_request.service_fee,
      accepted_expires_at = v_request.quote_expires_at, accepted_at = clock_timestamp()
      where id = p_id;
  else
    v_status := 'declined';
  end if;
  update public.requests set status = v_status where id = p_id;
  return v_status;
end $$;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 2097152, array['application/pdf']);

create policy receipt_read on storage.objects for select to authenticated
using (bucket_id = 'receipts' and (
  (select public.is_admin()) or exists (
    select 1 from public.requests r where r.applicant_id = (select auth.uid())
      and r.status = 'paid' and r.receipt_path = name
  )
));
create policy receipt_upload on storage.objects for insert to authenticated
with check (bucket_id = 'receipts' and (select public.is_admin()) and exists (
  select 1 from public.requests r where r.status = 'accepted'
    and name like r.id::text || '/%.pdf'
));

create function public.record_demo_payment(p_id uuid, p_receipt_path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Admin access required'; end if;
  if p_receipt_path is null or p_receipt_path not like p_id::text || '/%.pdf'
    or not exists (select 1 from storage.objects where bucket_id = 'receipts' and name = p_receipt_path) then
    raise exception 'Upload the demo receipt first';
  end if;
  update public.requests set status = 'paid', receipt_path = p_receipt_path, paid_at = clock_timestamp()
    where id = p_id and status = 'accepted';
  if not found and not exists (
    select 1 from public.requests where id = p_id and status = 'paid' and receipt_path = p_receipt_path
  ) then raise exception 'Only accepted requests can be marked paid'; end if;
end $$;

revoke execute on function public.is_admin(), public.log_request_status(),
  public.submit_request(uuid,text,public.fee_type,numeric,public.fee_currency,date,text),
  public.quote_request(uuid,numeric,numeric,timestamptz), public.expire_quotes(),
  public.decide_quote(uuid,boolean), public.record_demo_payment(uuid,text) from public, anon, authenticated;
grant execute on function public.is_admin(),
  public.submit_request(uuid,text,public.fee_type,numeric,public.fee_currency,date,text),
  public.quote_request(uuid,numeric,numeric,timestamptz), public.expire_quotes(),
  public.decide_quote(uuid,boolean), public.record_demo_payment(uuid,text) to authenticated;
grant select, insert, update, delete on public.admin_accounts to service_role;
