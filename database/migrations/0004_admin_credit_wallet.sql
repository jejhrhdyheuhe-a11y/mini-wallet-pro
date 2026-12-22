-- 0004_admin_credit_wallet.sql
-- Admin Wallet Credit / Send Money to User.
--
-- What it does : (re)defines public.admin_credit_wallet IN PLACE (same name, same arguments) so that one
--                call locks the wallet, checks the caller's role, credits the balance and writes the
--                transaction, the ledger entry, the notification and the audit log together.
-- Data impact  : none. No table is dropped, truncated or rewritten; no existing row is changed.
--                One settings row (max_admin_credit_paise) is added if it is missing.
-- Safety       : runs in one transaction. If a function with this name but DIFFERENT arguments already
--                exists, the script stops with an error and changes nothing (no second, conflicting function).
-- Rollback     : see database/rollback/0004_rollback.sql

begin;

do $$
declare v_other text;
begin
  select pg_get_function_identity_arguments(p.oid) into v_other
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'admin_credit_wallet'
    and pg_get_function_identity_arguments(p.oid)
        <> '_user_id uuid, _amount_paise bigint, _sender_name text, _reason text, _idempotency_key text'
  limit 1;
  if v_other is not null then
    raise exception 'public.admin_credit_wallet already exists with different arguments (%). Nothing was changed.', v_other;
  end if;
end $$;

insert into public.app_settings (key, value, description)
values ('max_admin_credit_paise', '10000000', 'Largest amount an admin can credit to a wallet in one go')
on conflict (key) do nothing;

create or replace function public.admin_credit_wallet(
  _user_id uuid, _amount_paise bigint, _sender_name text, _reason text, _idempotency_key text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_admin uuid := auth.uid();
  v_sender text := regexp_replace(trim(coalesce(_sender_name, '')), '\s+', ' ', 'g');
  v_reason text := regexp_replace(trim(coalesce(_reason, '')), '\s+', ' ', 'g');
  v_max bigint := public._setting_int('max_admin_credit_paise', 10000000);
  v_p public.profiles;
  v_w public.wallets;
  v_txn public.transactions;
  v_new bigint;
begin
  -- 1. Authorization: enforced here, so calling the API directly gives no extra power.
  perform public._require_role(array['admin', 'super_admin']::public.app_role[]);

  -- 2. Input validation.
  if _user_id is null then raise exception 'Choose a user to credit'; end if;
  if _user_id = v_admin then raise exception 'You cannot credit your own wallet'; end if;
  if _idempotency_key is null or char_length(_idempotency_key) not between 8 and 80 then raise exception 'Invalid request'; end if;
  if _amount_paise is null or _amount_paise <= 0 then raise exception 'Enter a valid amount'; end if;
  if _amount_paise > v_max then raise exception 'Maximum credit is %', public._rupees(v_max); end if;
  if char_length(v_sender) not between 2 and 60 or v_sender ~ '[[:cntrl:]<>]' then
    raise exception 'Sender name must be 2 to 60 characters'; end if;
  if char_length(v_reason) not between 3 and 140 or v_reason ~ '[[:cntrl:]]' then
    raise exception 'Reason must be 3 to 140 characters'; end if;

  -- 3. Lock the wallet row. Concurrent credits to the same wallet queue up here.
  select * into v_w from public.wallets where user_id = _user_id for update;
  if not found then raise exception 'Wallet not found'; end if;

  -- 4. Idempotency: the same key from the same admin can only ever credit once.
  select * into v_txn from public.transactions where initiated_by = v_admin and idempotency_key = _idempotency_key;
  if found then
    if v_txn.receiver_id is distinct from _user_id or v_txn.amount_paise <> _amount_paise then
      raise exception 'This request was already used for a different credit';
    end if;
    return jsonb_build_object('ok', v_txn.status = 'success', 'duplicate', true, 'transaction_id', v_txn.id,
      'reference', v_txn.reference, 'status', v_txn.status, 'amount_paise', v_txn.amount_paise,
      'sender_name', v_txn.sender_name, 'reason', v_txn.note, 'created_at', v_txn.created_at,
      'balance_paise', (select l.balance_after_paise from public.wallet_ledger l
                        where l.transaction_id = v_txn.id and l.user_id = _user_id limit 1));
  end if;

  select * into v_p from public.profiles where id = _user_id;
  if not found then raise exception 'User not found'; end if;
  if v_p.status <> 'active' then raise exception 'This account is suspended and cannot receive credit'; end if;

  -- 5. Transaction + balance + ledger + notification + audit. Any failure rolls all of it back.
  insert into public.transactions (type, status, amount_paise, initiated_by, receiver_id, sender_name,
    receiver_name, receiver_handle, note, idempotency_key, completed_at)
  values ('adjustment', 'success', _amount_paise, v_admin, _user_id, v_sender,
    v_p.full_name, v_p.handle, v_reason, _idempotency_key, now())
  returning * into v_txn;

  update public.wallets set balance_paise = balance_paise + _amount_paise where id = v_w.id
    returning balance_paise into v_new;

  insert into public.wallet_ledger (wallet_id, user_id, transaction_id, direction, entry_type, amount_paise, balance_after_paise, description)
  values (v_w.id, _user_id, v_txn.id, 'credit', 'adjustment', _amount_paise, v_new, left('Credit from ' || v_sender || ': ' || v_reason, 250));

  perform public._notify(_user_id, 'credit', v_sender || ' sent you ' || public._rupees(_amount_paise), v_reason, '/transactions');

  perform public._audit('wallet.admin_credit', 'user', _user_id::text, jsonb_build_object(
    'amount_paise', _amount_paise, 'sender_name', v_sender, 'reason', v_reason,
    'transaction_id', v_txn.id, 'reference', v_txn.reference, 'balance_after_paise', v_new));

  return jsonb_build_object('ok', true, 'duplicate', false, 'transaction_id', v_txn.id, 'reference', v_txn.reference,
    'status', 'success', 'amount_paise', _amount_paise, 'sender_name', v_sender, 'reason', v_reason,
    'created_at', v_txn.created_at, 'balance_paise', v_new);
end $$;

revoke all on function public.admin_credit_wallet(uuid, bigint, text, text, text) from public, anon;
grant execute on function public.admin_credit_wallet(uuid, bigint, text, text, text) to authenticated;

commit;
