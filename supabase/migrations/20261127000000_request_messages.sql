create table public.request_messages (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.requests(id) on delete cascade,
  sender_id uuid not null default auth.uid() references auth.users(id),
  client_key uuid not null,
  body text not null check (char_length(body) between 1 and 2000 and body ~ '[^[:space:]]'),
  created_at timestamptz not null default now(),
  unique (sender_id, client_key)
);

create index request_messages_thread_idx on public.request_messages (request_id, id desc);

alter table public.request_messages enable row level security;
revoke all on public.request_messages from anon, authenticated;
grant select on public.request_messages to authenticated;
grant insert (request_id, client_key, body) on public.request_messages to authenticated;

-- The requests read policy already grants access to the owner and administrators.
create policy message_read on public.request_messages for select to authenticated
using (exists (select 1 from public.requests where id = request_id));

create policy message_send on public.request_messages for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and exists (select 1 from public.requests where id = request_id)
);

create function public.send_request_message(p_request_id uuid, p_client_key uuid, p_body text)
returns void
language sql security invoker set search_path = ''
as $$
  insert into public.request_messages (request_id, client_key, body)
  values (p_request_id, p_client_key, btrim(p_body))
  on conflict (sender_id, client_key) do nothing;
$$;

revoke all on function public.send_request_message(uuid, uuid, text) from public, anon;
grant execute on function public.send_request_message(uuid, uuid, text) to authenticated;
