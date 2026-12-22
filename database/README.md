# Mini Wallet database

Target: the owner's Supabase project `bgejdwkpnrrmrraxifvn`. Nothing in this folder runs by itself.

| Folder | What it is |
| --- | --- |
| `baseline/` | The schema the project was built from (0000–0003). Reference only: do not re-run on a database that already has it. |
| `migrations/` | Changes still to apply, in number order. Each is one transaction, changes no existing row and can be re-run. |
| `rollback/` | How to undo each migration. |
| `inspect/` | Read-only checks (SELECT only) for before and after. |
| `tests/` | Safety tests. They build a throwaway local Postgres and never touch the real project. |

## Applying to the real project
1. Run `inspect/01_read_only_checks.sql` and keep the output (section 3 is the current `admin_credit_wallet`).
2. Run `migrations/0004_admin_credit_wallet.sql`, then `migrations/0005_security_hardening.sql`.
3. Run `inspect/01_read_only_checks.sql` again: row counts and total balance must be unchanged, sections 2, 5 and 6 must return no rows.

## Running the tests
`PGHOST=<socket dir> PGPORT=<port> PGUSER=postgres python3 database/tests/run_tests.py` against a local Postgres 16 (it creates and drops its own `mw_test` database).

## Real-money payments (not built yet)
Demo mode stays on. The database side is ready for a provider: `payment_orders`, `payment_events` (unique per provider event, so a repeated webhook is ignored)
and `_credit_order`, which only the server role can call. Still needed once a provider is chosen: a server webhook that verifies the provider's signature,
records the event, then calls `_credit_order`; a reconciliation job; and the provider's refund call for `refund_requested` orders.
A wallet is never credited from a browser response.
