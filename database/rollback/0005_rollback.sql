-- Rollback for 0005. No data is touched.
-- The four functions return to their earlier behaviour by re-running their definitions from
-- database/baseline/0000_mini_wallet_core_schema.sql (admin_review_adjustment, admin_request_adjustment,
-- admin_set_user_status, confirm_demo_payment). The statements below undo everything else.
begin;
drop function if exists public.search_recipients(text);
drop index if exists public.notifications_unread_idx;
drop index if exists public.profiles_full_name_lower_idx;
drop index if exists public.profiles_handle_pattern_idx;
do $$ begin
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
    alter publication supabase_realtime drop table public.notifications;
  end if;
end $$;
commit;
