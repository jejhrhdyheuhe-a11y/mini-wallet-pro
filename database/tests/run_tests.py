#!/usr/bin/env python3
"""Database safety tests for Mini Wallet.

Runs against a THROWAWAY local Postgres (never the real project): builds the schema from
database/baseline, seeds "existing" data, applies database/migrations, then checks the rules.
Usage: PGHOST=... PGPORT=... PGUSER=postgres python3 database/tests/run_tests.py
"""
import json, os, subprocess, sys, uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DB = "mw_test"
results = []

def psql(sql, db=DB, file=None):
    cmd = ["psql", "-X", "-q", "-At", "-v", "ON_ERROR_STOP=1", "-d", db]
    cmd += ["-f", str(file)] if file else ["-c", sql]
    p = subprocess.run(cmd, capture_output=True, text=True)
    return p.returncode == 0, (p.stdout.strip() if p.returncode == 0 else p.stderr.strip())

def admin(sql):
    ok, out = psql(sql)
    if not ok: raise RuntimeError(out)
    return out

def as_user(uid, sql, role="authenticated"):
    claims = json.dumps({"sub": uid, "role": role}) if uid else ""
    return psql(f"begin; set local role {role}; select set_config('request.jwt.claims', '{claims}', true) \\gset x_\n{sql};\ncommit;".replace("\\gset x_\n", ";\n"))

def rpc(uid, call, role="authenticated"):
    ok, out = as_user(uid, f"select {call}", role)
    out = out.splitlines()[-1] if ok and out else out
    return ok, out

def check(name, cond, detail=""):
    results.append((name, bool(cond)))
    print(("PASS  " if cond else "FAIL  ") + name + ("" if cond else f"   [{detail}]"))

def new_user(email, name):
    return admin(f"insert into auth.users (email, raw_user_meta_data, email_confirmed_at) values ('{email}', '{json.dumps({'full_name': name})}', now()) returning id").splitlines()[0]

def bal(uid): return int(admin(f"select balance_paise from wallets where user_id='{uid}'"))
def count(table, where="true"): return int(admin(f"select count(*) from {table} where {where}"))
def key(): return str(uuid.uuid4())
def credit(admin_id, user, paise, sender="Amazon", reason="Amazon Reward", k=None):
    return rpc(admin_id, f"admin_credit_wallet('{user}', {paise}, $s${sender}$s$, $r${reason}$r$, '{k or key()}')")
def mismatches():
    return int(admin("""select count(*) from wallets w where w.balance_paise <> coalesce((select sum(case when l.direction='credit'
      then l.amount_paise else -l.amount_paise end) from wallet_ledger l where l.wallet_id = w.id), 0)"""))

# ---------- build ----------
psql(f"drop database if exists {DB}", db="postgres"); psql("drop database if exists mw_guard", db="postgres")
for r in ("anon", "authenticated", "service_role", "authenticator"):
    psql(f"drop role if exists {r}", db="postgres")
ok, out = psql(f"create database {DB}", db="postgres"); assert ok, out
for f in [ROOT / "tests/00_supabase_stub.sql", *sorted((ROOT / "baseline").glob("*.sql"))]:
    ok, out = psql(None, file=f); check(f"schema builds: {f.name}", ok, out)

# "Existing" production-like data created BEFORE the new migrations.
superadmin = new_user("owner@example.com", "Owner"); adm = new_user("admin@example.com", "Asha Admin")
support = new_user("support@example.com", "Sam Support"); rahul = new_user("rahul@example.com", "Rahul Sharma")
priya = new_user("priya@example.com", "Priya Singh"); zed = new_user("zed@example.com", "Zed Suspended")
admin(f"""insert into admin_roles (user_id, role) values ('{superadmin}','super_admin'), ('{adm}','admin'), ('{support}','support')""")
ok, o = rpc(rahul, f"create_payment_order(500000, '{key()}')"); order = json.loads(o)["order_id"]
rpc(rahul, f"confirm_demo_payment('{order}')")
rpc(rahul, f"transfer_money('priya', 100000, 'lunch', 'needs', '{key()}')")
before = admin("select json_agg(row_to_json(t) order by user_id) from (select user_id, balance_paise from wallets) t")
before_counts = [count(t) for t in ("profiles", "wallets", "transactions", "wallet_ledger", "notifications", "admin_roles")]

# ---------- migrations ----------
for f in sorted((ROOT / "migrations").glob("*.sql")):
    ok, out = psql(None, file=f); check(f"migration applies: {f.name}", ok, out)
for f in sorted((ROOT / "migrations").glob("*.sql")):
    ok, out = psql(None, file=f); check(f"migration is safe to re-run: {f.name}", ok, out)
after = admin("select json_agg(row_to_json(t) order by user_id) from (select user_id, balance_paise from wallets) t")
after_counts = [count(t) for t in ("profiles", "wallets", "transactions", "wallet_ledger", "notifications", "admin_roles")]
check("existing balances are preserved by the migrations", before == after)
check("existing row counts are preserved by the migrations", before_counts == after_counts, f"{before_counts} vs {after_counts}")
ok, _ = psql(None, file=ROOT / "inspect/01_read_only_checks.sql"); check("read-only check script runs", ok, _)

# ---------- signup ----------
check("signup creates exactly one profile and one wallet", count("profiles", f"id='{rahul}'") == 1 and count("wallets", f"user_id='{rahul}'") == 1)
ok, _ = psql(f"insert into wallets (user_id) values ('{rahul}')"); check("a second wallet for the same user is rejected", not ok)

# ---------- permissions ----------
check("visitors (anon) can run no public function", admin("""select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and has_function_privilege('anon', p.oid, 'execute') and p.proname not in ('set_updated_at','prevent_mutation')""") == "0")
check("internal helpers are not callable by signed-in users", admin("""select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname like '\\_%' and has_function_privilege('authenticated', p.oid, 'execute')""") == "0")
check("every SECURITY DEFINER function pins search_path", admin("""select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.prosecdef and not exists (select 1 from unnest(coalesce(p.proconfig,'{}')) c where c like 'search_path=%')""") == "0")
check("row level security is on for every app table", admin("""select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relkind='r' and not c.relrowsecurity""") == "0")
ok, _ = as_user(None, "select * from profiles", role="anon"); check("visitors cannot read profiles", not ok)
ok, _ = rpc(None, f"admin_credit_wallet('{rahul}', 100, 'X Corp', 'test reason', '{key()}')", role="anon"); check("visitors cannot call admin credit", not ok)

# ---------- admin credit ----------
b0 = bal(rahul); t0 = count("transactions")
ok, o = credit(rahul, rahul, 50000); check("a normal user cannot credit their own wallet", not ok and "Not authorized" in o, o)
ok, o = credit(priya, rahul, 50000); check("a normal user cannot credit someone else's wallet", not ok and "Not authorized" in o, o)
ok, o = credit(support, rahul, 50000); check("a support-role account cannot credit wallets", not ok and "Not authorized" in o, o)
check("failed credit attempts leave balance and history untouched", bal(rahul) == b0 and count("transactions") == t0)

k1 = key(); ok, o = credit(adm, rahul, 50000, k=k1); r = json.loads(o) if ok else {}
check("admin can credit an active user's wallet", ok and r.get("ok") is True and r.get("duplicate") is False, o)
check("balance rises by exactly the credited amount", bal(rahul) == b0 + 50000)
check("returned balance matches the wallet", r.get("balance_paise") == bal(rahul))
tid = r.get("transaction_id")
row = admin(f"select sender_name || '|' || status || '|' || amount_paise || '|' || coalesce(note,'') || '|' || (sender_id is null) || '|' || reference from transactions where id='{tid}'")
check("transaction stores the custom sender name, reason and success status", row.startswith("Amazon|success|50000|Amazon Reward|true|"), row)
check("exactly one ledger entry with the right running balance", admin(f"select count(*) || '|' || max(balance_after_paise) || '|' || max(direction) from wallet_ledger where transaction_id='{tid}'") == f"1|{b0+50000}|credit")
check("user gets the notification 'Amazon sent you ₹500.00'", count("notifications", f"user_id='{rahul}' and kind='credit' and title='Amazon sent you ₹500.00' and body='Amazon Reward'") == 1)
check("admin audit log records the credit", count("admin_audit_logs", f"action='wallet.admin_credit' and admin_id='{adm}' and target_id='{rahul}' and details->>'sender_name'='Amazon' and details->>'transaction_id'='{tid}'") == 1)
ok, o = as_user(rahul, f"select sender_name from transactions where id='{tid}'"); check("the user sees 'Amazon' in their own history", ok and o.splitlines()[-1] == "Amazon", o)
ok, o = as_user(priya, f"select count(*) from transactions where id='{tid}'"); check("another user cannot see that transaction", ok and o.splitlines()[-1] == "0", o)

ok, o = credit(adm, rahul, 50000, k=k1); r2 = json.loads(o) if ok else {}
check("same idempotency key does not credit twice", ok and r2.get("duplicate") is True and r2.get("reference") == r.get("reference") and bal(rahul) == b0 + 50000, o)
check("the repeat created no extra transaction, ledger, notification or audit row",
      count("transactions", f"idempotency_key='{k1}'") == 1 and count("wallet_ledger", f"transaction_id='{tid}'") == 1
      and count("admin_audit_logs", f"details->>'transaction_id'='{tid}'") == 1)
ok, o = credit(adm, rahul, 70000, k=k1); check("reusing a key for a different amount is refused", not ok, o)

kc = key(); b1 = bal(rahul)
with ThreadPoolExecutor(20) as ex: list(ex.map(lambda _: credit(adm, rahul, 10000, k=kc), range(20)))
check("20 simultaneous requests with one key credit once", bal(rahul) == b1 + 10000 and count("transactions", f"idempotency_key='{kc}'") == 1, bal(rahul) - b1)
b2 = bal(rahul)
with ThreadPoolExecutor(20) as ex: res = list(ex.map(lambda _: credit(superadmin, rahul, 10000), range(20)))
check("20 simultaneous different credits all land, none lost", all(x[0] for x in res) and bal(rahul) == b2 + 200000)

admin(f"update profiles set status='suspended', status_reason='test' where id='{zed}'")
ok, o = credit(adm, zed, 10000); check("a suspended account cannot be credited", not ok and "suspended" in o, o)
ok, o = credit(adm, adm, 10000); check("an admin cannot credit their own wallet", not ok and "own wallet" in o, o)
for label, paise, sender, reason in [("zero amount", 0, "Amazon", "Reward"), ("negative amount", -500, "Amazon", "Reward"),
        ("amount above the limit", 10000001, "Amazon", "Reward"), ("blank sender name", 100, " ", "Reward"), ("blank reason", 100, "Amazon", " ")]:
    ok, o = credit(adm, rahul, paise, sender, reason); check(f"credit refused: {label}", not ok, o)
ok, o = rpc(adm, f"admin_credit_wallet('{uuid.uuid4()}', 100, 'Amazon', 'Reward', '{key()}')"); check("credit refused: unknown user", not ok, o)

# ---------- direct table access ----------
for label, sql in [("update own wallet balance", f"update wallets set balance_paise = 99999999 where user_id='{rahul}'"),
        ("insert a transaction", f"insert into transactions (type,status,amount_paise,initiated_by,receiver_id,idempotency_key) values ('adjustment','success',100,'{rahul}','{rahul}','{key()}')"),
        ("insert a ledger entry", f"insert into wallet_ledger (wallet_id,user_id,transaction_id,direction,entry_type,amount_paise,balance_after_paise) select id,user_id,'{tid}','credit','adjustment',1,1 from wallets where user_id='{rahul}'"),
        ("change own account status", f"update profiles set status='active' where id='{rahul}'"),
        ("grant themselves a role", f"insert into admin_roles (user_id, role) values ('{rahul}','super_admin')"),
        ("write a notification", f"insert into notifications (user_id,title) values ('{priya}','hi')"),
        ("change app settings", "update app_settings set value='false' where key='demo_mode'")]:
    ok, o = as_user(rahul, sql); check(f"a signed-in user cannot {label} directly", not ok and "permission denied" in o, o)
ok, o = psql(f"update wallet_ledger set amount_paise = 1 where transaction_id='{tid}'"); check("ledger entries cannot be edited, even by the database owner", not ok)
ok, o = psql(f"delete from transactions where id='{tid}'"); check("transactions cannot be deleted, even by the database owner", not ok)
ok, o = psql(f"update wallets set balance_paise = -1 where user_id='{rahul}'"); check("a wallet balance can never go negative", not ok)

# ---------- privacy ----------
for t, col in [("wallets", "user_id"), ("notifications", "user_id"), ("wallet_ledger", "user_id"), ("payment_orders", "user_id"), ("profiles", "id"), ("login_events", "user_id")]:
    ok, o = as_user(priya, f"select count(*) from {t} where {col} = '{rahul}'"); check(f"one user cannot read another user's {t}", ok and o.splitlines()[-1] == "0", o)
ok, o = as_user(priya, "select count(*) from admin_audit_logs"); check("a normal user cannot read audit logs", ok and o.splitlines()[-1] == "0", o)
ok, o = as_user(priya, "select count(*) from adjustment_requests"); check("a normal user cannot read adjustment requests", ok and o.splitlines()[-1] == "0", o)
ok, o = rpc(priya, "admin_stats()"); check("a normal user cannot read admin statistics", not ok, o)

# ---------- transfers ----------
bp, br = bal(priya), bal(rahul); kt = key()
ok, o = rpc(rahul, f"transfer_money('@priya', 20000, 'rent', null, '{kt}')"); r = json.loads(o) if ok else {}
fee = r.get("fee_paise", 0)
check("transfer moves the money and charges the fee once", ok and r.get("ok") and bal(priya) == bp + 20000 and bal(rahul) == br - 20000 - fee and fee == 400, o)
ok, o = rpc(rahul, f"transfer_money('@priya', 20000, 'rent', null, '{kt}')")
check("a repeated transfer request does not move money twice", ok and json.loads(o).get("duplicate") and bal(priya) == bp + 20000)
ok, o = rpc(priya, f"transfer_money('rahul', {bal(priya) + 1}, null, null, '{key()}')")
check("a transfer larger than the balance fails and is recorded as failed", ok and json.loads(o)["ok"] is False and bal(priya) == bp + 20000 and count("transactions", f"sender_id='{priya}' and status='failed'") == 1, o)
ok, o = rpc(rahul, f"transfer_money('rahul', 100, null, null, '{key()}')"); check("you cannot send money to yourself", not ok, o)
ok, o = rpc(rahul, f"transfer_money('zed', 100, null, null, '{key()}')"); check("you cannot send money to a suspended account", not ok, o)
carol = new_user("carol@example.com", "Carol"); credit(adm, carol, 100000)
with ThreadPoolExecutor(12) as ex: res = list(ex.map(lambda _: rpc(carol, f"transfer_money('priya', 60000, null, null, '{key()}')"), range(12)))
wins = sum(1 for ok, o in res if ok and json.loads(o).get("ok"))
check("12 simultaneous spends of one balance: only one succeeds, no overdraft", wins == 1 and bal(carol) == 100000 - 60000 - 1200, f"wins={wins} bal={bal(carol)}")

# ---------- suspended accounts ----------
ok, o = rpc(carol, f"create_payment_order(10000, '{key()}')"); pending_order = json.loads(o)["order_id"]
admin(f"update profiles set status='suspended' where id='{carol}'"); bc = bal(carol)
ok, o = rpc(carol, f"transfer_money('priya', 100, null, null, '{key()}')"); check("a suspended user cannot send money", not ok and "suspended" in o, o)
ok, o = rpc(carol, f"create_payment_order(10000, '{key()}')"); check("a suspended user cannot start a top-up", not ok and "suspended" in o, o)
ok, o = rpc(carol, f"confirm_demo_payment('{pending_order}')"); check("a suspended user cannot finish an earlier top-up", not ok and "suspended" in o, o)
check("the suspended user's balance did not change", bal(carol) == bc)
ok, o = as_user(carol, "select count(*) from wallets"); check("a suspended user can still see their own wallet", ok and o.splitlines()[-1] == "1")

# ---------- payment orders ----------
ko = key(); ok, o1 = rpc(priya, f"create_payment_order(30000, '{ko}')"); ok2, o2 = rpc(priya, f"create_payment_order(30000, '{ko}')")
oid = json.loads(o1)["order_id"]; check("a repeated top-up request creates one order", ok and ok2 and json.loads(o2)["order_id"] == oid)
ok, o = rpc(rahul, f"confirm_demo_payment('{oid}')"); check("one user cannot confirm another user's order", not ok, o)
bp = bal(priya); rpc(priya, f"confirm_demo_payment('{oid}')"); rpc(priya, f"confirm_demo_payment('{oid}')")
check("confirming an order twice credits once", bal(priya) == bp + 30000)
ok, o = rpc(priya, f"_credit_order('{oid}', 'x')"); check("users cannot call the internal credit function", not ok and "permission denied" in o, o)
admin("update app_settings set value='false' where key='demo_mode'")
ok, o = rpc(priya, f"create_payment_order(30000, '{key()}')"); check("with demo mode off, no order can be created (live payments stay closed)", not ok, o)
admin("update app_settings set value='true' where key='demo_mode'")
ok, o = rpc(adm, "admin_update_setting('live_payments_enabled', 'true'::jsonb)"); check("an admin (not super admin) cannot switch on live payments", not ok, o)

# ---------- admin roles and adjustments ----------
ok, o = rpc(support, f"admin_request_adjustment('{priya}', 'credit', 1000, 'support tries')"); check("support cannot request adjustments", not ok, o)
ok, o = rpc(support, f"admin_set_user_status('{priya}', 'suspended', 'support tries')"); check("support cannot suspend accounts", not ok, o)
ok, o = rpc(support, f"admin_grant_role('{support}', 'super_admin')"); check("support cannot grant roles", not ok, o)
ok, o = rpc(adm, f"admin_grant_role('{adm}', 'super_admin')"); check("an admin cannot make themselves super admin", not ok, o)
ok, o = rpc(adm, f"admin_set_user_status('{superadmin}', 'suspended', 'hostile takeover')"); check("an admin cannot suspend a super admin", not ok, o)
ok, o = rpc(superadmin, f"admin_request_adjustment('{priya}', 'credit', 5000, 'goodwill credit')"); aid = o
ok, o = rpc(superadmin, f"admin_review_adjustment('{aid}', true, 'ok')"); check("nobody can approve their own adjustment request (super admin included)", not ok and "different admin" in o, o)
bp = bal(priya); ok, o = rpc(adm, f"admin_review_adjustment('{aid}', true, 'ok')"); check("a different admin can approve it, and the wallet is credited", ok and bal(priya) == bp + 5000, o)
ok, o = rpc(adm, f"admin_review_adjustment('{aid}', true, 'again')"); check("an adjustment cannot be approved twice", not ok and bal(priya) == bp + 5000, o)
ok, o = rpc(superadmin, f"admin_request_adjustment('{priya}', 'debit', {bal(priya) + 1}, 'too large debit')"); aid2 = o
ok, o = rpc(adm, f"admin_review_adjustment('{aid2}', true, 'ok')"); check("a debit larger than the balance is refused", not ok, o)
a0 = count("admin_audit_logs"); rpc(adm, f"admin_send_notification('{priya}', 'Hello there', 'body')"); check("admin actions are written to the audit log", count("admin_audit_logs") == a0 + 1)
ok, o = psql("delete from admin_audit_logs"); check("audit logs cannot be deleted", not ok)

# ---------- recipient search ----------
ok, o = as_user(rahul, "select string_agg(handle, ',') from search_recipients('pri')"); check("recipient search finds active users by Pay ID", ok and "priya" in o, o)
ok, o = as_user(rahul, "select count(*) from search_recipients('zed')"); check("recipient search hides suspended users", ok and o.splitlines()[-1] == "0", o)
ok, o = as_user(rahul, "select count(*) from search_recipients('%')"); check("recipient search ignores wildcard probing", ok and o.splitlines()[-1] == "0", o)
ok, o = as_user(None, "select count(*) from search_recipients('pri')", role="anon"); check("visitors cannot search recipients", not ok, o)

# ---------- consistency ----------
check("every wallet balance equals the sum of its ledger entries", mismatches() == 0, mismatches())
ok, o = rpc(adm, "admin_stats()"); check("admin dashboard reports 0 ledger mismatches", ok and json.loads(o)["ledger_mismatches"] == 0, o)
check("every successful transaction has a ledger entry", count("transactions t", "status='success' and not exists (select 1 from wallet_ledger l where l.transaction_id=t.id)") == 0)
check("no wallet is negative", count("wallets", "balance_paise < 0") == 0)

# ---------- conflicting function guard ----------
psql("create database mw_guard template template0", db="postgres")
psql("create function public.admin_credit_wallet(_user uuid, _amount numeric) returns void language sql as 'select'", db="mw_guard")
ok, o = psql(None, db="mw_guard", file=ROOT / "migrations/0004_admin_credit_wallet.sql")
n = psql("select count(*) from pg_proc where proname='admin_credit_wallet'", db="mw_guard")[1]
check("0004 refuses to create a second, conflicting admin_credit_wallet", not ok and n == "1", o)
psql("drop database mw_guard", db="postgres")

failed = [n for n, ok in results if not ok]
print(f"\n{len(results) - len(failed)} passed, {len(failed)} failed")
sys.exit(1 if failed else 0)
