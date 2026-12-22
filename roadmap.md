# Roadmap

- [ ] Connect Supabase project bgejdwkpnrrmrraxifvn to this Lovable project (owner: Settings → General → External Supabase → Connect). Needed to read the live `admin_credit_wallet`, apply `database/migrations/0004` and `0005`, and check auth settings.
- [ ] After connecting: run `database/inspect/01_read_only_checks.sql`, apply 0004 then 0005, re-run the checks, then test Admin Wallet Credit against the real project with a confirmed admin account.
- [ ] Dashboard-only settings for the owner: leaked password protection, site URL + redirect URLs (`/auth`, `/reset-password`), Google provider (optional), custom SMTP for email delivery.
- [ ] Real-money Add Money: payment provider not chosen. Webhook with signature check, reconciliation and refunds wait on that; demo mode stays on.
- [ ] Email notification for wallet credits: waits on email delivery being configured.
- [ ] Vercel: owner deploys from the GitHub repo (no environment variables required), then adds the Vercel address to the Supabase auth redirect URLs. The Vercel build target could not be exercised inside Lovable.
- [ ] Owner signs in on the real project and repeats add money / send once; checks so far used stand-in backend responses.
