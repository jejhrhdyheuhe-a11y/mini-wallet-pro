<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Backend is the owner's own Supabase project (`bgejdwkpnrrmrraxifvn`), reached through `src/lib/backend.ts` (address + publishable key, overridable with `VITE_WALLET_SUPABASE_URL` / `VITE_WALLET_SUPABASE_PUBLISHABLE_KEY`). App code imports `supabase` from there; table types live in `src/lib/database.types.ts`. Why: the owner ruled out Lovable Cloud, so nothing under `src/integrations/supabase` exists.
- Every balance change happens inside a SECURITY DEFINER SQL function that locks the wallet rows and writes `transactions` + `wallet_ledger` (+ notification, + audit for staff actions) in the same call. Why: atomicity and no client-trusted balances; never update `wallets` from app code.
- `wallet_ledger` and `admin_audit_logs` are append-only, and `transactions`/`wallets`/`payment_orders` cannot be deleted (triggers). Why: financial records are permanent.
- Roles live in `admin_roles` (`super_admin`, `admin`, `support`), checked inside the database with `is_staff` / `has_role` / `_require_role`; page guards only hide screens. Why: no roles on profiles, no client-side trust.
- Pages read through the browser client under RLS and write only through RPCs; user pages wrap themselves in `AppShell`, admin pages live under `_authenticated/admin`. There are no server functions. Why: the database is the single place that enforces rules.
- Schema changes are SQL files in `database/migrations` (numbered, one transaction, re-runnable, no destructive statements) with a matching `database/rollback` file, and must pass `database/tests/run_tests.py` before they are applied. `database/baseline` is reference only. Why: production data must never be reset to fix an error.
- Money helpers live in `src/lib/money.ts` and work in integer paise only.
- Google sign-in uses `supabase.auth.signInWithOAuth` and the button shows only when the project's auth settings report Google enabled.
