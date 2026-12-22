
create type public.app_role as enum ('super_admin', 'admin', 'support');

create or replace function public.set_updated_at() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;

create or replace function public.prevent_mutation() returns trigger language plpgsql set search_path = public as $$
begin raise exception '% on % is not allowed: financial and audit records are permanent', tg_op, tg_table_name using errcode = '42501'; end $$;

-- ============ TABLES ============
create table public.profiles (
  id uuid primary key,
  full_name text not null default '' check (char_length(full_name) <= 80),
  handle text not null unique check (handle ~ '^[a-z0-9_.]{3,30}$'),
  email text,
  phone text check (phone is null or phone ~ '^\+?[0-9]{7,15}$'),
  avatar_path text,
  status text not null default 'active' check (status in ('active', 'suspended')),
  status_reason text,
  hide_balance boolean not null default false,
  notify_transactions boolean not null default true,
  notify_announcements boolean not null default true,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_status_idx on public.profiles (status);
create index profiles_created_at_idx on public.profiles (created_at desc);
create index profiles_email_idx on public.profiles (lower(email));
create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();

create table public.admin_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  role public.app_role not null,
  granted_by uuid,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

create table public.admin_invites (
  email text primary key check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role public.app_role not null,
  invited_by uuid,
  created_at timestamptz not null default now()
);

create table public.wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id),
  balance_paise bigint not null default 0 check (balance_paise >= 0),
  currency text not null default 'INR' check (currency = 'INR'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger wallets_updated_at before update on public.wallets for each row execute function public.set_updated_at();
create trigger wallets_no_delete before delete on public.wallets for each row execute function public.prevent_mutation();

create table public.payment_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  amount_paise bigint not null check (amount_paise > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  provider text not null check (provider in ('demo', 'razorpay')),
  mode text not null check (mode in ('demo', 'live')),
  provider_order_id text unique,
  provider_payment_id text,
  status text not null default 'created' check (status in ('created', 'paid', 'failed', 'refund_requested', 'refunded')),
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 80),
  transaction_id uuid,
  failure_reason text,
  refund_reason text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, idempotency_key)
);
create index payment_orders_user_idx on public.payment_orders (user_id, created_at desc);
create index payment_orders_status_idx on public.payment_orders (status, created_at desc);
create trigger payment_orders_updated_at before update on public.payment_orders for each row execute function public.set_updated_at();
create trigger payment_orders_no_delete before delete on public.payment_orders for each row execute function public.prevent_mutation();

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default ('MW' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 14))),
  type text not null check (type in ('transfer', 'add_money', 'adjustment', 'refund')),
  status text not null check (status in ('pending', 'success', 'failed', 'reversed')),
  amount_paise bigint not null check (amount_paise > 0),
  fee_paise bigint not null default 0 check (fee_paise >= 0),
  initiated_by uuid not null,
  sender_id uuid references public.profiles(id),
  receiver_id uuid references public.profiles(id),
  sender_name text not null default '',
  sender_handle text,
  receiver_name text not null default '',
  receiver_handle text,
  note text check (note is null or char_length(note) <= 140),
  category text check (category is null or category in ('needs', 'wants')),
  is_demo boolean not null default false,
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 80),
  payment_order_id uuid references public.payment_orders(id),
  failure_reason text,
  flagged boolean not null default false,
  flag_reason text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (initiated_by, idempotency_key),
  check (sender_id is not null or receiver_id is not null),
  check (sender_id is distinct from receiver_id)
);
create index transactions_sender_idx on public.transactions (sender_id, created_at desc);
create index transactions_receiver_idx on public.transactions (receiver_id, created_at desc);
create index transactions_created_idx on public.transactions (created_at desc, id);
create index transactions_status_idx on public.transactions (status, created_at desc);
create index transactions_flagged_idx on public.transactions (created_at desc) where flagged and reviewed_at is null;
create index transactions_order_idx on public.transactions (payment_order_id);
create trigger transactions_no_delete before delete on public.transactions for each row execute function public.prevent_mutation();
alter table public.payment_orders add constraint payment_orders_transaction_fk foreign key (transaction_id) references public.transactions(id);
create index payment_orders_transaction_idx on public.payment_orders (transaction_id);

create table public.wallet_ledger (
  id uuid primary key default gen_random_uuid(),
  wallet_id uuid not null references public.wallets(id),
  user_id uuid not null references public.profiles(id),
  transaction_id uuid not null references public.transactions(id),
  direction text not null check (direction in ('credit', 'debit')),
  entry_type text not null check (entry_type in ('transfer', 'fee', 'add_money', 'adjustment', 'refund')),
  amount_paise bigint not null check (amount_paise > 0),
  balance_after_paise bigint not null check (balance_after_paise >= 0),
  description text not null default '',
  created_at timestamptz not null default now()
);
create index wallet_ledger_user_idx on public.wallet_ledger (user_id, created_at desc);
create index wallet_ledger_wallet_idx on public.wallet_ledger (wallet_id, created_at desc);
create index wallet_ledger_txn_idx on public.wallet_ledger (transaction_id);
create index wallet_ledger_created_idx on public.wallet_ledger (created_at desc, id);
create trigger wallet_ledger_immutable before update or delete on public.wallet_ledger for each row execute function public.prevent_mutation();

create table public.payment_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text not null,
  event_type text not null,
  payment_order_id uuid references public.payment_orders(id),
  payload jsonb not null default '{}'::jsonb,
  signature_valid boolean not null default false,
  processed boolean not null default false,
  note text,
  created_at timestamptz not null default now(),
  unique (provider, event_id)
);
create index payment_events_created_idx on public.payment_events (created_at desc);
create index payment_events_order_idx on public.payment_events (payment_order_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  kind text not null default 'info' check (kind in ('info', 'credit', 'debit', 'security', 'support', 'announcement')),
  title text not null check (char_length(title) <= 120),
  body text not null default '' check (char_length(body) <= 1000),
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  category text not null default 'general' check (category in ('general', 'payment', 'dispute', 'account')),
  subject text not null check (char_length(subject) between 3 and 120),
  message text not null check (char_length(message) between 10 and 2000),
  transaction_id uuid references public.transactions(id),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'closed')),
  admin_reply text check (admin_reply is null or char_length(admin_reply) <= 2000),
  replied_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index support_tickets_user_idx on public.support_tickets (user_id, created_at desc);
create index support_tickets_status_idx on public.support_tickets (status, created_at desc);
create index support_tickets_txn_idx on public.support_tickets (transaction_id);
create trigger support_tickets_updated_at before update on public.support_tickets for each row execute function public.set_updated_at();

create table public.adjustment_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  direction text not null check (direction in ('credit', 'debit')),
  amount_paise bigint not null check (amount_paise > 0),
  reason text not null check (char_length(reason) between 5 and 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_by uuid not null,
  reviewed_by uuid,
  review_note text,
  transaction_id uuid references public.transactions(id),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index adjustment_requests_user_idx on public.adjustment_requests (user_id, created_at desc);
create index adjustment_requests_status_idx on public.adjustment_requests (status, created_at desc);
create index adjustment_requests_txn_idx on public.adjustment_requests (transaction_id);

create table public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid,
  action text not null,
  target_type text,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index admin_audit_logs_created_idx on public.admin_audit_logs (created_at desc);
create index admin_audit_logs_admin_idx on public.admin_audit_logs (admin_id, created_at desc);
create trigger admin_audit_logs_immutable before update or delete on public.admin_audit_logs for each row execute function public.prevent_mutation();

create table public.login_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  user_agent text check (user_agent is null or char_length(user_agent) <= 300),
  created_at timestamptz not null default now()
);
create index login_events_user_idx on public.login_events (user_id, created_at desc);
create index login_events_created_idx on public.login_events (created_at desc);

create table public.app_settings (
  key text primary key,
  value jsonb not null,
  description text not null default '',
  updated_by uuid,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (key, value, description) values
  ('transfer_fee_bps', '200', 'Fee on money sent, in basis points (200 = 2%)'),
  ('min_transfer_paise', '100', 'Smallest amount that can be sent'),
  ('max_transfer_paise', '1000000', 'Largest amount per transfer'),
  ('daily_transfer_limit_paise', '5000000', 'Total a person can send per day'),
  ('min_add_paise', '100', 'Smallest Add Money amount'),
  ('max_add_paise', '10000000', 'Largest Add Money amount'),
  ('suspicious_threshold_paise', '800000', 'Transfers at or above this are flagged for review'),
  ('demo_mode', 'true', 'Add Money gives demo credits instead of charging real money'),
  ('live_payments_enabled', 'false', 'Real-money payments switch (needs an authorised payment provider)');

-- ============ ROLE HELPERS ============
create or replace function public.has_role(_user_id uuid, _role public.app_role) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_roles where user_id = _user_id and role = _role)
$$;

create or replace function public.is_staff(_user_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_roles where user_id = _user_id)
$$;

create or replace function public._require_role(_roles public.app_role[]) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not exists (select 1 from public.admin_roles where user_id = auth.uid() and role = any(_roles)) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
end $$;

create or replace function public._setting_int(_key text, _default bigint) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::bigint from public.app_settings where key = _key), _default)
$$;

create or replace function public._setting_bool(_key text, _default boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::boolean from public.app_settings where key = _key), _default)
$$;

create or replace function public._audit(_action text, _target_type text, _target_id text, _details jsonb) returns void
language sql security definer set search_path = public as $$
  insert into public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  values (auth.uid(), _action, _target_type, _target_id, coalesce(_details, '{}'::jsonb))
$$;

create or replace function public._notify(_user uuid, _kind text, _title text, _body text, _link text) returns void
language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, kind, title, body, link) values (_user, _kind, _title, _body, _link)
$$;

create or replace function public._rupees(_paise bigint) returns text language sql immutable set search_path = public as $$
  select '₹' || trim(to_char(_paise / 100.0, 'FM99,99,99,99,990.00'))
$$;

-- ============ GRANTS + RLS ============
grant select on public.profiles to authenticated;
grant update (full_name, phone, avatar_path, hide_balance, notify_transactions, notify_announcements) on public.profiles to authenticated;
grant select on public.admin_roles, public.admin_invites, public.wallets, public.payment_orders, public.transactions,
  public.wallet_ledger, public.payment_events, public.support_tickets, public.adjustment_requests,
  public.admin_audit_logs, public.login_events, public.app_settings, public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant insert (user_id, category, subject, message, transaction_id) on public.support_tickets to authenticated;
grant all on public.profiles, public.admin_roles, public.admin_invites, public.wallets, public.payment_orders, public.transactions,
  public.wallet_ledger, public.payment_events, public.support_tickets, public.adjustment_requests,
  public.admin_audit_logs, public.login_events, public.app_settings, public.notifications to service_role;

alter table public.profiles enable row level security;
alter table public.admin_roles enable row level security;
alter table public.admin_invites enable row level security;
alter table public.wallets enable row level security;
alter table public.payment_orders enable row level security;
alter table public.transactions enable row level security;
alter table public.wallet_ledger enable row level security;
alter table public.payment_events enable row level security;
alter table public.notifications enable row level security;
alter table public.support_tickets enable row level security;
alter table public.adjustment_requests enable row level security;
alter table public.admin_audit_logs enable row level security;
alter table public.login_events enable row level security;
alter table public.app_settings enable row level security;

create policy "Own profile or staff can read" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_staff((select auth.uid()))));
create policy "Own profile can be edited" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "Own roles or staff can read" on public.admin_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff((select auth.uid()))));
create policy "Staff can read invites" on public.admin_invites for select to authenticated
  using ((select public.is_staff((select auth.uid()))));
create policy "Own wallet or staff can read" on public.wallets for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff((select auth.uid()))));
create policy "Own orders or staff can read" on public.payment_orders for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff((select auth.uid()))));
create policy "Parties or staff can read transactions" on public.transactions for select to authenticated
  using (sender_id = (select auth.uid())
    or (receiver_id = (select auth.uid()) and status in ('success', 'reversed'))
    or (select public.is_staff((select auth.uid()))));
create policy "Own ledger or staff can read" on public.wallet_ledger for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff((select auth.uid()))));
create policy "Staff can read payment events" on public.payment_events for select to authenticated
  using ((select public.is_staff((select auth.uid()))));
create policy "Own notifications can be read" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Own notifications can be marked read" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Own tickets or staff can read" on public.support_tickets for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff((select auth.uid()))));
create policy "People can open their own tickets" on public.support_tickets for insert to authenticated
  with check (user_id = (select auth.uid()) and (transaction_id is null or exists (
    select 1 from public.transactions t where t.id = transaction_id
      and (t.sender_id = (select auth.uid()) or t.receiver_id = (select auth.uid())))));
create policy "Staff can read adjustments" on public.adjustment_requests for select to authenticated
  using ((select public.is_staff((select auth.uid()))));
create policy "Staff can read audit logs" on public.admin_audit_logs for select to authenticated
  using ((select public.is_staff((select auth.uid()))));
create policy "Own logins or staff can read" on public.login_events for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff((select auth.uid()))));
create policy "Signed-in people can read settings" on public.app_settings for select to authenticated using (true);

-- ============ SIGNUP ============
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_base text;
  v_handle text;
  v_name text;
begin
  v_base := left(regexp_replace(lower(split_part(coalesce(new.email, 'user'), '@', 1)), '[^a-z0-9_.]', '', 'g'), 20);
  if char_length(v_base) < 3 then v_base := 'user' || v_base; end if;
  v_handle := v_base;
  while exists (select 1 from public.profiles where handle = v_handle) loop
    v_handle := v_base || (floor(random() * 9000) + 1000)::int::text;
  end loop;
  v_name := left(coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), nullif(new.raw_user_meta_data ->> 'name', ''), v_base), 80);
  insert into public.profiles (id, full_name, handle, email) values (new.id, v_name, v_handle, lower(new.email))
    on conflict (id) do nothing;
  insert into public.wallets (user_id) values (new.id) on conflict (user_id) do nothing;
  insert into public.notifications (user_id, kind, title, body, link)
    values (new.id, 'info', 'Welcome to Mini Wallet', 'Your wallet is ready. Your Pay ID is @' || v_handle || '.', '/receive');
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============ USER OPERATIONS ============
create or replace function public.lookup_recipient(_handle text)
returns table (id uuid, full_name text, handle text)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.handle from public.profiles p
  where auth.uid() is not null
    and p.handle = lower(ltrim(trim(coalesce(_handle, '')), '@'))
    and p.status = 'active' and p.id <> auth.uid()
$$;

create or replace function public.record_login(_user_agent text) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then return; end if;
  update public.profiles set last_seen_at = now() where id = v_uid;
  if not exists (select 1 from public.login_events where user_id = v_uid and created_at > now() - interval '10 minutes') then
    insert into public.login_events (user_id, user_agent) values (v_uid, left(_user_agent, 300));
  end if;
end $$;

create or replace function public.transfer_money(_receiver_handle text, _amount_paise bigint, _note text, _category text, _idempotency_key text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_sender public.profiles;
  v_receiver public.profiles;
  v_sw public.wallets;
  v_rw public.wallets;
  v_txn public.transactions;
  v_fee bigint;
  v_total bigint;
  v_sent_today bigint;
  v_fail text;
  v_flag boolean;
  v_note text := nullif(trim(coalesce(_note, '')), '');
begin
  if v_uid is null then raise exception 'Please sign in again' using errcode = '28000'; end if;
  if _idempotency_key is null or char_length(_idempotency_key) not between 8 and 80 then raise exception 'Invalid request'; end if;
  if _amount_paise is null or _amount_paise <= 0 then raise exception 'Enter a valid amount'; end if;
  if _category is not null and _category not in ('needs', 'wants') then raise exception 'Invalid category'; end if;
  if v_note is not null and char_length(v_note) > 140 then raise exception 'Note is too long'; end if;

  select * into v_sender from public.profiles where id = v_uid;
  if not found then raise exception 'Profile not found'; end if;
  if v_sender.status <> 'active' then raise exception 'Your account is suspended. Contact support.'; end if;
  select * into v_receiver from public.profiles where handle = lower(ltrim(trim(coalesce(_receiver_handle, '')), '@'));
  if not found then raise exception 'No one found with that Pay ID'; end if;
  if v_receiver.id = v_uid then raise exception 'You cannot send money to yourself'; end if;
  if v_receiver.status <> 'active' then raise exception 'This person cannot receive money right now'; end if;
  if _amount_paise < public._setting_int('min_transfer_paise', 100) then
    raise exception 'Minimum amount is %', public._rupees(public._setting_int('min_transfer_paise', 100)); end if;
  if _amount_paise > public._setting_int('max_transfer_paise', 1000000) then
    raise exception 'Maximum per transfer is %', public._rupees(public._setting_int('max_transfer_paise', 1000000)); end if;

  -- lock both wallets in a fixed order so concurrent transfers cannot deadlock or double spend
  perform 1 from public.wallets where user_id in (v_uid, v_receiver.id) order by id for update;
  select * into v_sw from public.wallets where user_id = v_uid;
  select * into v_rw from public.wallets where user_id = v_receiver.id;
  if v_sw.id is null or v_rw.id is null then raise exception 'Wallet not found'; end if;

  select * into v_txn from public.transactions where initiated_by = v_uid and idempotency_key = _idempotency_key;
  if found then
    return jsonb_build_object('ok', v_txn.status = 'success', 'duplicate', true, 'transaction_id', v_txn.id,
      'reference', v_txn.reference, 'status', v_txn.status, 'message', coalesce(v_txn.failure_reason, 'Already processed'));
  end if;

  v_fee := round(_amount_paise * public._setting_int('transfer_fee_bps', 0) / 10000.0)::bigint;
  v_total := _amount_paise + v_fee;
  select coalesce(sum(amount_paise), 0)::bigint into v_sent_today from public.transactions
    where sender_id = v_uid and type = 'transfer' and status = 'success'
      and created_at >= (date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata');

  if v_sent_today + _amount_paise > public._setting_int('daily_transfer_limit_paise', 5000000) then
    v_fail := 'Daily sending limit reached';
  elsif v_sw.balance_paise < v_total then
    v_fail := 'Insufficient balance';
  end if;

  if v_fail is not null then
    insert into public.transactions (type, status, amount_paise, fee_paise, initiated_by, sender_id, receiver_id,
      sender_name, sender_handle, receiver_name, receiver_handle, note, category, idempotency_key, failure_reason, completed_at)
    values ('transfer', 'failed', _amount_paise, v_fee, v_uid, v_uid, v_receiver.id, v_sender.full_name, v_sender.handle,
      v_receiver.full_name, v_receiver.handle, v_note, _category, _idempotency_key, v_fail, now())
    returning * into v_txn;
    return jsonb_build_object('ok', false, 'duplicate', false, 'transaction_id', v_txn.id, 'reference', v_txn.reference,
      'status', 'failed', 'message', v_fail);
  end if;

  v_flag := _amount_paise >= public._setting_int('suspicious_threshold_paise', 800000);
  insert into public.transactions (type, status, amount_paise, fee_paise, initiated_by, sender_id, receiver_id,
    sender_name, sender_handle, receiver_name, receiver_handle, note, category, idempotency_key, flagged, flag_reason, completed_at)
  values ('transfer', 'success', _amount_paise, v_fee, v_uid, v_uid, v_receiver.id, v_sender.full_name, v_sender.handle,
    v_receiver.full_name, v_receiver.handle, v_note, _category, _idempotency_key, v_flag,
    case when v_flag then 'Large transfer' end, now())
  returning * into v_txn;

  update public.wallets set balance_paise = balance_paise - v_total where id = v_sw.id;
  update public.wallets set balance_paise = balance_paise + _amount_paise where id = v_rw.id;

  insert into public.wallet_ledger (wallet_id, user_id, transaction_id, direction, entry_type, amount_paise, balance_after_paise, description)
  values (v_sw.id, v_uid, v_txn.id, 'debit', 'transfer', _amount_paise, v_sw.balance_paise - _amount_paise, 'Sent to @' || v_receiver.handle);
  if v_fee > 0 then
    insert into public.wallet_ledger (wallet_id, user_id, transaction_id, direction, entry_type, amount_paise, balance_after_paise, description)
    values (v_sw.id, v_uid, v_txn.id, 'debit', 'fee', v_fee, v_sw.balance_paise - v_total, 'Transfer fee');
  end if;
  insert into public.wallet_ledger (wallet_id, user_id, transaction_id, direction, entry_type, amount_paise, balance_after_paise, description)
  values (v_rw.id, v_receiver.id, v_txn.id, 'credit', 'transfer', _amount_paise, v_rw.balance_paise + _amount_paise, 'Received from @' || v_sender.handle);

  perform public._notify(v_uid, 'debit', 'You sent ' || public._rupees(_amount_paise), 'To ' || v_receiver.full_name || ' (@' || v_receiver.handle || ')', '/transactions');
  perform public._notify(v_receiver.id, 'credit', 'You received ' || public._rupees(_amount_paise), 'From ' || v_sender.full_name || ' (@' || v_sender.handle || ')', '/transactions');

  return jsonb_build_object('ok', true, 'duplicate', false, 'transaction_id', v_txn.id, 'reference', v_txn.reference,
    'status', 'success', 'message', 'Money sent', 'fee_paise', v_fee, 'balance_paise', v_sw.balance_paise - v_total);
end $$;

create or replace function public.set_transaction_category(_transaction_id uuid, _category text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if _category is not null and _category not in ('needs', 'wants') then raise exception 'Invalid category'; end if;
  update public.transactions set category = _category where id = _transaction_id and sender_id = auth.uid();
  if not found then raise exception 'Transaction not found'; end if;
end $$;

create or replace function public.my_monthly_summary(_months int default 6)
returns table (month date, spent_paise bigint, received_paise bigint, needs_paise bigint, wants_paise bigint, other_paise bigint, txn_count bigint)
language sql stable security definer set search_path = public as $$
  with m as (
    select generate_series(
      date_trunc('month', now() at time zone 'Asia/Kolkata') - make_interval(months => greatest(least(_months, 24), 1) - 1),
      date_trunc('month', now() at time zone 'Asia/Kolkata'), interval '1 month') as month_start
  ), t as (
    select date_trunc('month', created_at at time zone 'Asia/Kolkata') as month_start,
      case when sender_id = auth.uid() then amount_paise + fee_paise else 0 end as spent,
      case when receiver_id = auth.uid() then amount_paise else 0 end as received,
      case when sender_id = auth.uid() then category end as cat
    from public.transactions
    where status = 'success' and (sender_id = auth.uid() or receiver_id = auth.uid())
  )
  select m.month_start::date, coalesce(sum(t.spent), 0)::bigint, coalesce(sum(t.received), 0)::bigint,
    coalesce(sum(t.spent) filter (where t.cat = 'needs'), 0)::bigint,
    coalesce(sum(t.spent) filter (where t.cat = 'wants'), 0)::bigint,
    coalesce(sum(t.spent) filter (where t.cat is null), 0)::bigint,
    count(t.month_start)::bigint
  from m left join t on t.month_start = m.month_start
  group by m.month_start order by m.month_start
$$;

create or replace function public.my_lifetime_stats() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'sent_paise', coalesce(sum(amount_paise) filter (where sender_id = auth.uid() and type = 'transfer'), 0),
    'sent_count', count(*) filter (where sender_id = auth.uid() and type = 'transfer'),
    'received_paise', coalesce(sum(amount_paise) filter (where receiver_id = auth.uid() and type = 'transfer'), 0),
    'received_count', count(*) filter (where receiver_id = auth.uid() and type = 'transfer'),
    'people_paid', count(distinct receiver_id) filter (where sender_id = auth.uid() and type = 'transfer'),
    'categorised_count', count(*) filter (where sender_id = auth.uid() and category is not null))
  from public.transactions where status = 'success' and (sender_id = auth.uid() or receiver_id = auth.uid())
$$;

-- ============ PAYMENTS ============
create or replace function public._credit_order(_order_id uuid, _provider_payment_id text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_o public.payment_orders;
  v_w public.wallets;
  v_p public.profiles;
  v_txn public.transactions;
begin
  select * into v_o from public.payment_orders where id = _order_id for update;
  if not found then raise exception 'Payment order not found'; end if;
  if v_o.status = 'paid' then
    return jsonb_build_object('ok', true, 'duplicate', true, 'transaction_id', v_o.transaction_id, 'status', 'paid');
  end if;
  if v_o.status <> 'created' then raise exception 'This payment can no longer be completed'; end if;
  select * into v_p from public.profiles where id = v_o.user_id;
  select * into v_w from public.wallets where user_id = v_o.user_id for update;
  if v_w.id is null then raise exception 'Wallet not found'; end if;

  insert into public.transactions (type, status, amount_paise, initiated_by, receiver_id, sender_name, receiver_name, receiver_handle,
    is_demo, idempotency_key, payment_order_id, completed_at)
  values ('add_money', 'success', v_o.amount_paise, v_o.user_id, v_o.user_id,
    case when v_o.mode = 'demo' then 'Demo top-up' else 'Added money' end, v_p.full_name, v_p.handle,
    v_o.mode = 'demo', 'order-' || v_o.id::text, v_o.id, now())
  returning * into v_txn;
  update public.wallets set balance_paise = balance_paise + v_o.amount_paise where id = v_w.id;
  insert into public.wallet_ledger (wallet_id, user_id, transaction_id, direction, entry_type, amount_paise, balance_after_paise, description)
  values (v_w.id, v_o.user_id, v_txn.id, 'credit', 'add_money', v_o.amount_paise, v_w.balance_paise + v_o.amount_paise,
    case when v_o.mode = 'demo' then 'Demo credits added' else 'Money added' end);
  update public.payment_orders set status = 'paid', paid_at = now(), transaction_id = v_txn.id,
    provider_payment_id = coalesce(_provider_payment_id, provider_payment_id) where id = v_o.id;
  perform public._notify(v_o.user_id, 'credit', public._rupees(v_o.amount_paise) || ' added to your wallet',
    case when v_o.mode = 'demo' then 'Demo credits. Not real money.' else 'Payment verified.' end, '/transactions');
  return jsonb_build_object('ok', true, 'duplicate', false, 'transaction_id', v_txn.id, 'reference', v_txn.reference, 'status', 'paid');
end $$;

create or replace function public.create_payment_order(_amount_paise bigint, _idempotency_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_o public.payment_orders;
  v_demo boolean := public._setting_bool('demo_mode', true);
begin
  if v_uid is null then raise exception 'Please sign in again' using errcode = '28000'; end if;
  if _idempotency_key is null or char_length(_idempotency_key) not between 8 and 80 then raise exception 'Invalid request'; end if;
  if not exists (select 1 from public.profiles where id = v_uid and status = 'active') then
    raise exception 'Your account is suspended. Contact support.'; end if;
  if _amount_paise is null or _amount_paise < public._setting_int('min_add_paise', 100) then
    raise exception 'Minimum amount is %', public._rupees(public._setting_int('min_add_paise', 100)); end if;
  if _amount_paise > public._setting_int('max_add_paise', 10000000) then
    raise exception 'Maximum amount is %', public._rupees(public._setting_int('max_add_paise', 10000000)); end if;
  if not v_demo and not public._setting_bool('live_payments_enabled', false) then
    raise exception 'Adding real money is not available yet'; end if;
  select * into v_o from public.payment_orders where user_id = v_uid and idempotency_key = _idempotency_key;
  if not found then
    insert into public.payment_orders (user_id, amount_paise, provider, mode, idempotency_key)
    values (v_uid, _amount_paise, case when v_demo then 'demo' else 'razorpay' end, case when v_demo then 'demo' else 'live' end, _idempotency_key)
    on conflict (user_id, idempotency_key) do nothing returning * into v_o;
    if v_o.id is null then
      select * into v_o from public.payment_orders where user_id = v_uid and idempotency_key = _idempotency_key;
    end if;
  end if;
  return jsonb_build_object('order_id', v_o.id, 'amount_paise', v_o.amount_paise, 'mode', v_o.mode, 'provider', v_o.provider, 'status', v_o.status);
end $$;

create or replace function public.confirm_demo_payment(_order_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_o public.payment_orders;
begin
  if auth.uid() is null then raise exception 'Please sign in again' using errcode = '28000'; end if;
  select * into v_o from public.payment_orders where id = _order_id and user_id = auth.uid();
  if not found then raise exception 'Payment order not found'; end if;
  if v_o.mode <> 'demo' then raise exception 'This payment must be verified by the payment provider'; end if;
  if v_o.status <> 'paid' and not public._setting_bool('demo_mode', true) then raise exception 'Demo mode is turned off'; end if;
  return public._credit_order(_order_id, null);
end $$;

create or replace function public.cancel_payment_order(_order_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.payment_orders set status = 'failed', failure_reason = 'Cancelled'
    where id = _order_id and user_id = auth.uid() and status = 'created';
end $$;

-- ============ ADMIN OPERATIONS ============
create or replace function public.claim_admin_invite() returns boolean
language plpgsql security definer set search_path = public as $$
declare v_email text; v_inv public.admin_invites;
begin
  if auth.uid() is null then return false; end if;
  select lower(email) into v_email from auth.users where id = auth.uid() and email_confirmed_at is not null;
  if v_email is null then return false; end if;
  select * into v_inv from public.admin_invites where email = v_email for update;
  if not found then return false; end if;
  insert into public.admin_roles (user_id, role, granted_by) values (auth.uid(), v_inv.role, v_inv.invited_by)
    on conflict (user_id, role) do nothing;
  delete from public.admin_invites where email = v_email;
  perform public._audit('admin.invite_claimed', 'user', auth.uid()::text, jsonb_build_object('role', v_inv.role, 'email', v_email));
  return true;
end $$;

create or replace function public.admin_set_user_status(_user_id uuid, _status text, _reason text) returns void
language plpgsql security definer set search_path = public as $$
declare v_old text;
begin
  perform public._require_role(array['admin', 'super_admin']::public.app_role[]);
  if _status not in ('active', 'suspended') then raise exception 'Invalid status'; end if;
  if _user_id = auth.uid() then raise exception 'You cannot change your own account status'; end if;
  if char_length(trim(coalesce(_reason, ''))) < 5 then raise exception 'A reason is required'; end if;
  select status into v_old from public.profiles where id = _user_id for update;
  if not found then raise exception 'User not found'; end if;
  update public.profiles set status = _status, status_reason = trim(_reason) where id = _user_id;
  perform public._audit('user.' || _status, 'user', _user_id::text, jsonb_build_object('from', v_old, 'reason', trim(_reason)));
  perform public._notify(_user_id, 'security',
    case when _status = 'suspended' then 'Your account has been suspended' else 'Your account is active again' end,
    'Reason: ' || trim(_reason), '/support');
end $$;

create or replace function public.admin_request_adjustment(_user_id uuid, _direction text, _amount_paise bigint, _reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform public._require_role(array['admin', 'super_admin']::public.app_role[]);
  if not exists (select 1 from public.profiles where id = _user_id) then raise exception 'User not found'; end if;
  insert into public.adjustment_requests (user_id, direction, amount_paise, reason, requested_by)
  values (_user_id, _direction, _amount_paise, trim(_reason), auth.uid()) returning id into v_id;
  perform public._audit('adjustment.requested', 'adjustment', v_id::text,
    jsonb_build_object('user_id', _user_id, 'direction', _direction, 'amount_paise', _amount_paise, 'reason', trim(_reason)));
  return v_id;
end $$;

create or replace function public.admin_review_adjustment(_id uuid, _approve boolean, _note text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_r public.adjustment_requests;
  v_w public.wallets;
  v_p public.profiles;
  v_txn public.transactions;
  v_new bigint;
begin
  perform public._require_role(array['admin', 'super_admin']::public.app_role[]);
  select * into v_r from public.adjustment_requests where id = _id for update;
  if not found then raise exception 'Adjustment not found'; end if;
  if v_r.status <> 'pending' then raise exception 'This adjustment was already reviewed'; end if;
  if v_r.requested_by = auth.uid() and not public.has_role(auth.uid(), 'super_admin') then
    raise exception 'A different admin must review this adjustment'; end if;
  if not _approve then
    update public.adjustment_requests set status = 'rejected', reviewed_by = auth.uid(), review_note = _note, reviewed_at = now() where id = _id;
    perform public._audit('adjustment.rejected', 'adjustment', _id::text, jsonb_build_object('note', _note));
    return;
  end if;
  select * into v_p from public.profiles where id = v_r.user_id;
  select * into v_w from public.wallets where user_id = v_r.user_id for update;
  if v_r.direction = 'debit' and v_w.balance_paise < v_r.amount_paise then raise exception 'Wallet balance is too low for this debit'; end if;
  v_new := case when v_r.direction = 'credit' then v_w.balance_paise + v_r.amount_paise else v_w.balance_paise - v_r.amount_paise end;
  insert into public.transactions (type, status, amount_paise, initiated_by, sender_id, receiver_id, sender_name, sender_handle,
    receiver_name, receiver_handle, note, idempotency_key, completed_at)
  values ('adjustment', 'success', v_r.amount_paise, auth.uid(),
    case when v_r.direction = 'debit' then v_r.user_id end, case when v_r.direction = 'credit' then v_r.user_id end,
    case when v_r.direction = 'debit' then v_p.full_name else 'Mini Wallet adjustment' end,
    case when v_r.direction = 'debit' then v_p.handle end,
    case when v_r.direction = 'credit' then v_p.full_name else 'Mini Wallet adjustment' end,
    case when v_r.direction = 'credit' then v_p.handle end,
    left(v_r.reason, 140), 'adjustment-' || _id::text, now())
  returning * into v_txn;
  update public.wallets set balance_paise = v_new where id = v_w.id;
  insert into public.wallet_ledger (wallet_id, user_id, transaction_id, direction, entry_type, amount_paise, balance_after_paise, description)
  values (v_w.id, v_r.user_id, v_txn.id, v_r.direction, 'adjustment', v_r.amount_paise, v_new, 'Adjustment: ' || left(v_r.reason, 200));
  update public.adjustment_requests set status = 'approved', reviewed_by = auth.uid(), review_note = _note, reviewed_at = now(), transaction_id = v_txn.id where id = _id;
  perform public._audit('adjustment.approved', 'adjustment', _id::text,
    jsonb_build_object('user_id', v_r.user_id, 'direction', v_r.direction, 'amount_paise', v_r.amount_paise, 'transaction_id', v_txn.id, 'note', _note));
  perform public._notify(v_r.user_id, case when v_r.direction = 'credit' then 'credit' else 'debit' end,
    'Wallet adjustment: ' || case when v_r.direction = 'credit' then '+' else '-' end || public._rupees(v_r.amount_paise),
    'Reason: ' || v_r.reason, '/transactions');
end $$;

create or replace function public.admin_refund_order(_order_id uuid, _reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_o public.payment_orders;
  v_w public.wallets;
  v_p public.profiles;
  v_txn public.transactions;
begin
  perform public._require_role(array['admin', 'super_admin']::public.app_role[]);
  if char_length(trim(coalesce(_reason, ''))) < 5 then raise exception 'A reason is required'; end if;
  select * into v_o from public.payment_orders where id = _order_id for update;
  if not found then raise exception 'Payment order not found'; end if;
  if v_o.status <> 'paid' then raise exception 'Only paid orders can be refunded'; end if;
  if v_o.mode = 'live' then
    update public.payment_orders set status = 'refund_requested', refund_reason = trim(_reason) where id = _order_id;
    perform public._audit('payment.refund_requested', 'payment_order', _order_id::text, jsonb_build_object('reason', trim(_reason)));
    return;
  end if;
  select * into v_p from public.profiles where id = v_o.user_id;
  select * into v_w from public.wallets where user_id = v_o.user_id for update;
  if v_w.balance_paise < v_o.amount_paise then raise exception 'Wallet balance is lower than the refund amount'; end if;
  insert into public.transactions (type, status, amount_paise, initiated_by, sender_id, sender_name, sender_handle, receiver_name,
    note, is_demo, idempotency_key, payment_order_id, completed_at)
  values ('refund', 'success', v_o.amount_paise, auth.uid(), v_o.user_id, v_p.full_name, v_p.handle, 'Demo top-up reversed',
    left(trim(_reason), 140), true, 'refund-' || _order_id::text, _order_id, now())
  returning * into v_txn;
  update public.wallets set balance_paise = balance_paise - v_o.amount_paise where id = v_w.id;
  insert into public.wallet_ledger (wallet_id, user_id, transaction_id, direction, entry_type, amount_paise, balance_after_paise, description)
  values (v_w.id, v_o.user_id, v_txn.id, 'debit', 'refund', v_o.amount_paise, v_w.balance_paise - v_o.amount_paise, 'Top-up reversed');
  update public.payment_orders set status = 'refunded', refund_reason = trim(_reason) where id = _order_id;
  perform public._audit('payment.refunded', 'payment_order', _order_id::text, jsonb_build_object('reason', trim(_reason), 'amount_paise', v_o.amount_paise));
  perform public._notify(v_o.user_id, 'debit', 'Top-up of ' || public._rupees(v_o.amount_paise) || ' was reversed', 'Reason: ' || trim(_reason), '/transactions');
end $$;

create or replace function public.admin_fail_order(_order_id uuid, _reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._require_role(array['admin', 'super_admin']::public.app_role[]);
  update public.payment_orders set status = 'failed', failure_reason = coalesce(nullif(trim(_reason), ''), 'Marked failed by admin')
    where id = _order_id and status = 'created';
  if not found then raise exception 'Only pending orders can be marked failed'; end if;
  perform public._audit('payment.marked_failed', 'payment_order', _order_id::text, jsonb_build_object('reason', _reason));
end $$;

create or replace function public.admin_update_setting(_key text, _value jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v_old jsonb;
begin
  perform public._require_role(array['admin', 'super_admin']::public.app_role[]);
  select value into v_old from public.app_settings where key = _key for update;
  if not found then raise exception 'Unknown setting'; end if;
  if jsonb_typeof(_value) <> jsonb_typeof(v_old) then raise exception 'Invalid value'; end if;
  if jsonb_typeof(_value) = 'number' and ((_value #>> '{}')::numeric < 0 or (_value #>> '{}')::numeric <> trunc((_value #>> '{}')::numeric)) then
    raise exception 'Value must be a whole number, zero or more'; end if;
  if _key = 'transfer_fee_bps' and (_value #>> '{}')::numeric > 1000 then raise exception 'Fee cannot exceed 10%%'; end if;
  if _key = 'live_payments_enabled' then perform public._require_role(array['super_admin']::public.app_role[]); end if;
  update public.app_settings set value = _value, updated_by = auth.uid(), updated_at = now() where key = _key;
  perform public._audit('setting.updated', 'setting', _key, jsonb_build_object('from', v_old, 'to', _value));
end $$;

create or replace function public.admin_grant_role(_user_id uuid, _role public.app_role) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._require_role(array['super_admin']::public.app_role[]);
  if not exists (select 1 from public.profiles where id = _user_id) then raise exception 'User not found'; end if;
  insert into public.admin_roles (user_id, role, granted_by) values (_user_id, _role, auth.uid()) on conflict (user_id, role) do nothing;
  perform public._audit('role.granted', 'user', _user_id::text, jsonb_build_object('role', _role));
end $$;

create or replace function public.admin_revoke_role(_user_id uuid, _role public.app_role) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._require_role(array['super_admin']::public.app_role[]);
  if _role = 'super_admin' and (select count(*) from public.admin_roles where role = 'super_admin') <= 1 then
    raise exception 'The last super admin cannot be removed'; end if;
  delete from public.admin_roles where user_id = _user_id and role = _role;
  perform public._audit('role.revoked', 'user', _user_id::text, jsonb_build_object('role', _role));
end $$;

create or replace function public.admin_invite(_email text, _role public.app_role) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._require_role(array['super_admin']::public.app_role[]);
  insert into public.admin_invites (email, role, invited_by) values (lower(trim(_email)), _role, auth.uid())
    on conflict (email) do update set role = excluded.role, invited_by = excluded.invited_by;
  perform public._audit('invite.created', 'invite', lower(trim(_email)), jsonb_build_object('role', _role));
end $$;

create or replace function public.admin_delete_invite(_email text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._require_role(array['super_admin']::public.app_role[]);
  delete from public.admin_invites where email = lower(trim(_email));
  perform public._audit('invite.deleted', 'invite', lower(trim(_email)), '{}'::jsonb);
end $$;

create or replace function public.admin_reply_ticket(_id uuid, _reply text, _status text) returns void
language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_subject text;
begin
  perform public._require_role(array['support', 'admin', 'super_admin']::public.app_role[]);
  if _status not in ('open', 'in_progress', 'resolved', 'closed') then raise exception 'Invalid status'; end if;
  update public.support_tickets set status = _status,
    admin_reply = coalesce(nullif(trim(coalesce(_reply, '')), ''), admin_reply), replied_by = auth.uid()
    where id = _id returning user_id, subject into v_user, v_subject;
  if not found then raise exception 'Ticket not found'; end if;
  perform public._audit('ticket.updated', 'ticket', _id::text, jsonb_build_object('status', _status, 'replied', nullif(trim(coalesce(_reply, '')), '') is not null));
  perform public._notify(v_user, 'support', 'Update on your support request', v_subject || ' is now ' || replace(_status, '_', ' ') || '.', '/support');
end $$;

create or replace function public.admin_review_transaction(_id uuid, _flag boolean, _note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._require_role(array['support', 'admin', 'super_admin']::public.app_role[]);
  if _flag then
    update public.transactions set flagged = true, flag_reason = coalesce(nullif(trim(coalesce(_note, '')), ''), 'Flagged by staff'),
      reviewed_by = null, reviewed_at = null where id = _id;
  else
    update public.transactions set reviewed_by = auth.uid(), reviewed_at = now(), review_note = _note where id = _id;
  end if;
  if not found then raise exception 'Transaction not found'; end if;
  perform public._audit(case when _flag then 'transaction.flagged' else 'transaction.reviewed' end, 'transaction', _id::text, jsonb_build_object('note', _note));
end $$;

create or replace function public.admin_send_notification(_user_id uuid, _title text, _body text) returns int
language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  perform public._require_role(array['admin', 'super_admin']::public.app_role[]);
  if char_length(trim(coalesce(_title, ''))) < 3 then raise exception 'A title is required'; end if;
  if _user_id is null then
    insert into public.notifications (user_id, kind, title, body)
    select id, 'announcement', trim(_title), coalesce(trim(_body), '') from public.profiles where status = 'active' and notify_announcements;
  else
    insert into public.notifications (user_id, kind, title, body) values (_user_id, 'announcement', trim(_title), coalesce(trim(_body), ''));
  end if;
  get diagnostics v_count = row_count;
  perform public._audit('notification.sent', 'user', coalesce(_user_id::text, 'all'), jsonb_build_object('title', trim(_title), 'recipients', v_count));
  return v_count;
end $$;

create or replace function public.admin_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  perform public._require_role(array['support', 'admin', 'super_admin']::public.app_role[]);
  select jsonb_build_object(
    'users_total', (select count(*) from public.profiles),
    'users_active_30d', (select count(*) from public.profiles where last_seen_at > now() - interval '30 days' and status = 'active'),
    'users_suspended', (select count(*) from public.profiles where status = 'suspended'),
    'users_new_7d', (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'wallet_total_paise', (select coalesce(sum(balance_paise), 0) from public.wallets),
    'wallets_funded', (select count(*) from public.wallets where balance_paise > 0),
    'txn_total', (select count(*) from public.transactions),
    'txn_success', (select count(*) from public.transactions where status = 'success'),
    'txn_failed', (select count(*) from public.transactions where status = 'failed'),
    'txn_pending', (select count(*) from public.transactions where status = 'pending'),
    'transfer_volume_paise', (select coalesce(sum(amount_paise), 0) from public.transactions where status = 'success' and type = 'transfer'),
    'fees_paise', (select coalesce(sum(fee_paise), 0) from public.transactions where status = 'success'),
    'orders_pending', (select count(*) from public.payment_orders where status = 'created'),
    'orders_paid', (select count(*) from public.payment_orders where status = 'paid'),
    'orders_failed', (select count(*) from public.payment_orders where status = 'failed'),
    'orders_refund_requested', (select count(*) from public.payment_orders where status = 'refund_requested'),
    'tickets_open', (select count(*) from public.support_tickets where status in ('open', 'in_progress')),
    'adjustments_pending', (select count(*) from public.adjustment_requests where status = 'pending'),
    'flagged_unreviewed', (select count(*) from public.transactions where flagged and reviewed_at is null),
    'ledger_mismatches', (select count(*) from public.wallets w where w.balance_paise <> coalesce((
        select sum(case when l.direction = 'credit' then l.amount_paise else -l.amount_paise end) from public.wallet_ledger l where l.wallet_id = w.id), 0)),
    'demo_mode', public._setting_bool('demo_mode', true),
    'live_payments_enabled', public._setting_bool('live_payments_enabled', false),
    'checked_at', now()) into v;
  return v;
end $$;

-- ============ FUNCTION PERMISSIONS ============
do $$
begin
  if exists (select 1 from pg_policies where schemaname = 'public' and roles && array['public', 'anon']::name[]) then
    raise exception 'a public-schema policy still applies to anon';
  end if;
end $$;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.has_role(uuid, public.app_role), public.is_staff(uuid) to authenticated, service_role;
grant execute on function
  public.lookup_recipient(text), public.record_login(text), public.transfer_money(text, bigint, text, text, text),
  public.set_transaction_category(uuid, text), public.my_monthly_summary(int), public.my_lifetime_stats(),
  public.create_payment_order(bigint, text), public.confirm_demo_payment(uuid), public.cancel_payment_order(uuid),
  public.claim_admin_invite(), public.admin_set_user_status(uuid, text, text),
  public.admin_request_adjustment(uuid, text, bigint, text), public.admin_review_adjustment(uuid, boolean, text),
  public.admin_refund_order(uuid, text), public.admin_fail_order(uuid, text), public.admin_update_setting(text, jsonb),
  public.admin_grant_role(uuid, public.app_role), public.admin_revoke_role(uuid, public.app_role),
  public.admin_invite(text, public.app_role), public.admin_delete_invite(text), public.admin_reply_ticket(uuid, text, text),
  public.admin_review_transaction(uuid, boolean, text), public.admin_send_notification(uuid, text, text), public.admin_stats()
  to authenticated;
grant execute on function public._credit_order(uuid, text) to service_role;

-- ============ REALTIME ============
alter publication supabase_realtime add table public.wallets;
alter publication supabase_realtime add table public.notifications;
