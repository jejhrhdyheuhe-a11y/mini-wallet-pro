-- Rollback for 0004. Money already credited stays credited: transactions and ledger entries are permanent by design.
-- If admin_credit_wallet existed BEFORE 0004 was applied, restore its previous definition from the copy you
-- saved with database/inspect/01_read_only_checks.sql (section 3) instead of dropping it.
begin;
revoke execute on function public.admin_credit_wallet(uuid, bigint, text, text, text) from authenticated;
-- drop function public.admin_credit_wallet(uuid, bigint, text, text, text);   -- only if it did not exist before
delete from public.app_settings where key = 'max_admin_credit_paise';
commit;
