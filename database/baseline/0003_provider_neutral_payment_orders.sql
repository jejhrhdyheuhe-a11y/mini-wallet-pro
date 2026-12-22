alter table public.payment_orders drop constraint payment_orders_provider_check;
alter table public.payment_orders add constraint payment_orders_provider_check check (provider ~ '^[a-z0-9_]{2,30}$');

create or replace function public.create_payment_order(_amount_paise bigint, _idempotency_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_o public.payment_orders;
begin
  if v_uid is null then raise exception 'Please sign in again' using errcode = '28000'; end if;
  if _idempotency_key is null or char_length(_idempotency_key) not between 8 and 80 then raise exception 'Invalid request'; end if;
  if not exists (select 1 from public.profiles where id = v_uid and status = 'active') then
    raise exception 'Your account is suspended. Contact support.'; end if;
  if _amount_paise is null or _amount_paise < public._setting_int('min_add_paise', 100) then
    raise exception 'Minimum amount is %', public._rupees(public._setting_int('min_add_paise', 100)); end if;
  if _amount_paise > public._setting_int('max_add_paise', 10000000) then
    raise exception 'Maximum amount is %', public._rupees(public._setting_int('max_add_paise', 10000000)); end if;
  -- No payment provider is connected, so only demo orders can exist.
  if not public._setting_bool('demo_mode', true) then
    raise exception 'Adding real money is not available yet'; end if;
  select * into v_o from public.payment_orders where user_id = v_uid and idempotency_key = _idempotency_key;
  if not found then
    insert into public.payment_orders (user_id, amount_paise, provider, mode, idempotency_key)
    values (v_uid, _amount_paise, 'demo', 'demo', _idempotency_key)
    on conflict (user_id, idempotency_key) do nothing returning * into v_o;
    if v_o.id is null then
      select * into v_o from public.payment_orders where user_id = v_uid and idempotency_key = _idempotency_key;
    end if;
  end if;
  return jsonb_build_object('order_id', v_o.id, 'amount_paise', v_o.amount_paise, 'mode', v_o.mode, 'provider', v_o.provider, 'status', v_o.status);
end $$;
revoke execute on function public.create_payment_order(bigint, text) from public, anon;
grant execute on function public.create_payment_order(bigint, text) to authenticated;