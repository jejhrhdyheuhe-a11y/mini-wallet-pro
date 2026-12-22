-- Read-only checks. Safe to run at any time: every statement is a SELECT.

-- 1. Row level security is on for every app table (expect rls_enabled = true everywhere).
select c.relname as table_name, c.relrowsecurity as rls_enabled
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' order by 1;

-- 2. No policy applies to visitors who are not signed in (expect 0 rows).
select tablename, policyname, roles from pg_policies
where schemaname = 'public' and roles && array['public', 'anon']::name[];

-- 3. Current definition of the admin credit function (save this output before applying 0004).
select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'admin_credit_wallet';

-- 4. SECURITY DEFINER functions, their search_path and who may run them
--    (expect a search_path on every row and no 'anon' / 'PUBLIC' in can_execute).
select p.proname, p.proconfig as settings,
  (select string_agg(coalesce(nullif(a.grantee::regrole::text, '-'), 'PUBLIC'), ', ')
     from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where a.privilege_type = 'EXECUTE') as can_execute
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prosecdef order by 1;

-- 5. Ledger consistency: every wallet balance equals the sum of its ledger entries (expect 0 rows).
select w.id, w.user_id, w.balance_paise,
  coalesce(sum(case when l.direction = 'credit' then l.amount_paise else -l.amount_paise end), 0) as ledger_total
from public.wallets w left join public.wallet_ledger l on l.wallet_id = w.id
group by w.id having w.balance_paise <> coalesce(sum(case when l.direction = 'credit' then l.amount_paise else -l.amount_paise end), 0);

-- 6. Every account has exactly one profile and one wallet (expect 0 rows).
select u.id from auth.users u
left join public.profiles p on p.id = u.id left join public.wallets w on w.user_id = u.id
where p.id is null or w.id is null;

-- 7. Tables sent to the app live (expect wallets and notifications).
select tablename from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public';

-- 8. Avatar bucket is private (expect public = false).
select id, public from storage.buckets where id = 'avatars';

-- 9. Row counts, to compare before and after a migration.
select 'profiles' t, count(*) from public.profiles union all select 'wallets', count(*) from public.wallets
union all select 'transactions', count(*) from public.transactions union all select 'wallet_ledger', count(*) from public.wallet_ledger
union all select 'notifications', count(*) from public.notifications union all select 'admin_roles', count(*) from public.admin_roles;
select coalesce(sum(balance_paise), 0) as total_balance_paise from public.wallets;
