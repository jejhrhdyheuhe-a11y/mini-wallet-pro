revoke all on public.profiles, public.admin_roles, public.admin_invites, public.wallets, public.payment_orders, public.transactions,
  public.wallet_ledger, public.payment_events, public.support_tickets, public.adjustment_requests,
  public.admin_audit_logs, public.login_events, public.app_settings, public.notifications from anon, authenticated, public;

grant select on public.profiles, public.admin_roles, public.admin_invites, public.wallets, public.payment_orders, public.transactions,
  public.wallet_ledger, public.payment_events, public.support_tickets, public.adjustment_requests,
  public.admin_audit_logs, public.login_events, public.app_settings, public.notifications to authenticated;
grant update (full_name, phone, avatar_path, hide_balance, notify_transactions, notify_announcements) on public.profiles to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant insert (user_id, category, subject, message, transaction_id) on public.support_tickets to authenticated;