-- 0005_security_hardening.sql
-- What it does : tightens four existing functions, re-asserts function permissions, turns on live
--                notifications, adds a recipient search and two small indexes.
-- Data impact  : none. No table is dropped, truncated or rewritten; no existing row is changed.
-- Safety       : runs in one transaction; any error leaves the database exactly as it was.
-- Rollback     : see database/rollback/0005_rollback.sql

begin;

-- 1. Adjustments: nobody may approve their own request (previously a super admin could).
create or replace function public.admin_review_adjustment(_id uuid, _approve boolean, _note text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_r public.adjustment_requests;
  v_w public.wallets;
  v_p public.profiles;
  v_txn public.transactions;
  v_new bigint;
  v_note text := left(nullif(trim(coalesce(_note, '')), ''), 500);
begin
  perform public._require_role(array['admin', 'super_admin']::public.app_role[]);
  if _approve is null then raise exception 'Invalid request'; end if;
  select * into v_r from public.adjustment_requests where id = _id for update;
  if not found then raise exception 'Adjustment not found'; end if;
  if v_r.status <> 'pending' then raise exception 'This adjustment was already reviewed'; end if;
  if not _approve then
    update public.adjustment_requests set status = 'rejected', reviewed_by = auth.uid(), review_note = v_note, reviewed_at = now() where id = _id;
    perform public._audit('adjustment.rejected', 'adjustment', _id::text, jsonb_build_object('note', v_note));
    return;
  end if;
  if v_r.requested_by = auth.uid() then raise exception 'A different admin must approve this adjustment'; end if;
  if v_r.user_id = auth.uid() then raise exception 'You cannot approve an adjustment to your own wallet'; end if;
  select * into v_p from public.profiles where id = v_r.user_id;
  select * into v_w from public.wallets where user_id = v_r.user_id for update;
  if v_w.id is null then raise exception 'Wallet not found'; end if;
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
  update public.adjustment_requests set status = 'approved', reviewed_by = auth.uid(), review_note = v_note, reviewed_at = now(), transaction_id = v_txn.id where id = _id;
  perform public._audit('adjustment.approved', 'adjustment', _id::text,
    jsonb_build_object('user_id', v_r.user_id, 'direction', v_r.direction, 'amount_paise', v_r.amount_paise, 'transaction_id', v_txn.id, 'note', v_note));
  perform public._notify(v_r.user_id, case when v_r.direction = 'credit' then 'credit' else 'debit' end,
    'Wallet adjustment: ' || case when v_r.direction = 'credit' then '+' else '-' end || public._rupees(v_r.amount_paise),
    'Reason: ' || v_r.reason, '/transactions');
end $$;

-- 2. Adjustment requests: clear validation, and never for your own wallet.
create or replace function public.admin_request_adjustment(_user_id uuid, _direction text, _amount_paise bigint, _reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_reason text := trim(coalesce(_reason, ''));
begin
  perform public._require_role(array['admin', 'super_admin']::public.app_role[]);
  if _user_id = auth.uid() then raise exception 'You cannot adjust your own wallet'; end if;
  if _direction is null or _direction not in ('credit', 'debit') then raise exception 'Invalid adjustment type'; end if;
  if _amount_paise is null or _amount_paise <= 0 then raise exception 'Enter a valid amount'; end if;
  if char_length(v_reason) not between 5 and 500 then raise exception 'Reason must be 5 to 500 characters'; end if;
  if not exists (select 1 from public.profiles where id = _user_id) then raise exception 'User not found'; end if;
  insert into public.adjustment_requests (user_id, direction, amount_paise, reason, requested_by)
  values (_user_id, _direction, _amount_paise, v_reason, auth.uid()) returning id into v_id;
  perform public._audit('adjustment.requested', 'adjustment', v_id::text,
    jsonb_build_object('user_id', _user_id, 'direction', _direction, 'amount_paise', _amount_paise, 'reason', v_reason));
  return v_id;
end $$;

-- 3. Account status: only a super admin may suspend or re-activate a staff account.
create or replace function public.admin_set_user_status(_user_id uuid, _status text, _reason text) returns void
language plpgsql security definer set search_path = public as $$
declare v_old text;
begin
  perform public._require_role(array['admin', 'super_admin']::public.app_role[]);
  if _status is null or _status not in ('active', 'suspended') then raise exception 'Invalid status'; end if;
  if _user_id = auth.uid() then raise exception 'You cannot change your own account status'; end if;
  if char_length(trim(coalesce(_reason, ''))) not between 5 and 500 then raise exception 'A reason of 5 to 500 characters is required'; end if;
  if public.is_staff(_user_id) and not public.has_role(auth.uid(), 'super_admin') then
    raise exception 'Only a super admin can change a staff account' using errcode = '42501'; end if;
  select status into v_old from public.profiles where id = _user_id for update;
  if not found then raise exception 'User not found'; end if;
  update public.profiles set status = _status, status_reason = trim(_reason) where id = _user_id;
  perform public._audit('user.' || _status, 'user', _user_id::text, jsonb_build_object('from', v_old, 'reason', trim(_reason)));
  perform public._notify(_user_id, 'security',
    case when _status = 'suspended' then 'Your account has been suspended' else 'Your account is active again' end,
    'Reason: ' || trim(_reason), '/support');
end $$;

-- 4. Demo top-ups: a suspended account cannot finish an order it created earlier.
create or replace function public.confirm_demo_payment(_order_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_o public.payment_orders;
begin
  if auth.uid() is null then raise exception 'Please sign in again' using errcode = '28000'; end if;
  select * into v_o from public.payment_orders where id = _order_id and user_id = auth.uid();
  if not found then raise exception 'Payment order not found'; end if;
  if v_o.mode <> 'demo' then raise exception 'This payment must be verified by the payment provider'; end if;
  if v_o.status <> 'paid' then
    if not public._setting_bool('demo_mode', true) then raise exception 'Demo mode is turned off'; end if;
    if not exists (select 1 from public.profiles where id = auth.uid() and status = 'active') then
      raise exception 'Your account is suspended. Contact support.'; end if;
  end if;
  return public._credit_order(_order_id, null);
end $$;

-- 5. Recipient search for Send money: signed-in, active accounts only, at most 8 results,
--    and only the public Pay ID details (name + handle). Never email, phone or balance.
create or replace function public.search_recipients(_q text)
returns table (id uuid, full_name text, handle text)
language sql stable security definer set search_path = public as $$
  with q as (select lower(ltrim(trim(coalesce(_q, '')), '@')) as term)
  select p.id, p.full_name, p.handle
  from public.profiles p, q
  where auth.uid() is not null
    and char_length(q.term) between 2 and 30
    and p.status = 'active' and p.id <> auth.uid()
    and (p.handle like replace(replace(replace(q.term, '\', '\\'), '%', '\%'), '_', '\_') || '%'
      or lower(p.full_name) like replace(replace(replace(q.term, '\', '\\'), '%', '\%'), '_', '\_') || '%')
  order by (p.handle = q.term) desc, p.handle
  limit 8
$$;

-- 6. Function permissions. Internal helpers are callable only from inside other functions;
--    nothing is callable by visitors who are not signed in.
do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as fn, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f' and (
      p.proname like '\_%' or p.proname like 'admin\_%' or p.proname in (
        'lookup_recipient', 'search_recipients', 'record_login', 'transfer_money', 'set_transaction_category',
        'my_monthly_summary', 'my_lifetime_stats', 'create_payment_order', 'confirm_demo_payment',
        'cancel_payment_order', 'claim_admin_invite', 'has_role', 'is_staff', 'handle_new_user'))
  loop
    execute format('revoke all on function %s from public, anon', r.fn);
    if r.proname like '\_%' or r.proname = 'handle_new_user' then
      execute format('revoke all on function %s from authenticated', r.fn);
    else
      execute format('grant execute on function %s to authenticated', r.fn);
    end if;
  end loop;
end $$;
grant execute on function public._credit_order(uuid, text) to service_role;

-- 7. Live notifications: the app listens for new notifications, so publish that table too.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- 8. Indexes for the unread badge and for name search.
create index if not exists notifications_unread_idx on public.notifications (user_id) where read_at is null;
create index if not exists profiles_full_name_lower_idx on public.profiles (lower(full_name) text_pattern_ops);
create index if not exists profiles_handle_pattern_idx on public.profiles (handle text_pattern_ops);

commit;
