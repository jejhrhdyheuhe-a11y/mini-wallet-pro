import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CircleAlert, CircleCheck } from "lucide-react";

import { PageHeader } from "@/components/admin";
import { ErrorState, Panel } from "@/components/states";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/lib/backend";
import { formatDateTime, formatINR } from "@/lib/money";

export const Route = createFileRoute("/_authenticated/admin/")({ component: AdminDashboard });

type Stats = Record<string, number> & {
  demo_mode: boolean;
  live_payments_enabled: boolean;
  checked_at: string;
};

function Stat({
  label,
  value,
  to,
}: {
  label: string;
  value: string;
  to?:
    | "/admin/users"
    | "/admin/transactions"
    | "/admin/payments"
    | "/admin/support"
    | "/admin/wallets"
    | "/admin/security";
}) {
  const body = (
    <Panel className={to ? "h-full transition-colors hover:border-primary/50" : "h-full"}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 font-heading text-2xl font-bold">{value}</p>
    </Panel>
  );
  return to ? <Link to={to}>{body}</Link> : body;
}

function Health({ ok, label, detail }: { ok: boolean; label: string; detail: string }) {
  const Icon = ok ? CircleCheck : CircleAlert;
  return (
    <li className="flex items-start gap-3 py-3">
      <Icon
        className={`mt-0.5 size-5 shrink-0 ${ok ? "text-success" : "text-warning"}`}
        aria-hidden="true"
      />
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">{detail}</p>
      </div>
    </li>
  );
}

function AdminDashboard() {
  const stats = useQuery({
    queryKey: ["admin", "stats"],
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_stats");
      if (error) throw error;
      return data as Stats;
    },
  });
  if (stats.isError) return <ErrorState error={stats.error} onRetry={() => void stats.refetch()} />;
  const s = stats.data;
  const n = (k: string) => (s ? (s[k] ?? 0).toLocaleString("en-IN") : "…");
  const money = (k: string) => (s ? formatINR(s[k] ?? 0) : "…");

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={s ? `Updated ${formatDateTime(s.checked_at)}` : "Loading…"}
      />
      <h2 className="mb-2 text-sm font-semibold text-muted-foreground">Users</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total users" value={n("users_total")} to="/admin/users" />
        <Stat label="Active in 30 days" value={n("users_active_30d")} />
        <Stat label="Suspended" value={n("users_suspended")} to="/admin/users" />
        <Stat label="New in 7 days" value={n("users_new_7d")} />
      </div>
      <h2 className="mb-2 mt-6 text-sm font-semibold text-muted-foreground">
        Wallets and transactions
      </h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Total wallet balance"
          value={money("wallet_total_paise")}
          to="/admin/wallets"
        />
        <Stat label="Wallets with balance" value={n("wallets_funded")} />
        <Stat
          label="Transfer volume"
          value={money("transfer_volume_paise")}
          to="/admin/transactions"
        />
        <Stat label="Fees collected" value={money("fees_paise")} />
        <Stat label="Successful transactions" value={n("txn_success")} to="/admin/transactions" />
        <Stat label="Failed transactions" value={n("txn_failed")} to="/admin/transactions" />
        <Stat label="Pending transactions" value={n("txn_pending")} />
        <Stat label="Flagged for review" value={n("flagged_unreviewed")} to="/admin/security" />
      </div>
      <h2 className="mb-2 mt-6 text-sm font-semibold text-muted-foreground">
        Payments and support
      </h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Pending payments" value={n("orders_pending")} to="/admin/payments" />
        <Stat label="Successful payments" value={n("orders_paid")} to="/admin/payments" />
        <Stat label="Failed payments" value={n("orders_failed")} to="/admin/payments" />
        <Stat label="Open support requests" value={n("tickets_open")} to="/admin/support" />
      </div>

      <Panel className="mt-6">
        <h2 className="text-sm font-semibold">System health</h2>
        {!s ? (
          <Skeleton className="mt-3 h-32 w-full" />
        ) : (
          <ul className="mt-1 divide-y">
            <Health
              ok
              label="Database"
              detail={`Responding. Last checked ${formatDateTime(s.checked_at)}.`}
            />
            <Health
              ok={s["ledger_mismatches"] === 0}
              label="Ledger integrity"
              detail={
                s["ledger_mismatches"] === 0
                  ? "Every wallet balance matches its ledger entries."
                  : `${s["ledger_mismatches"]} wallet(s) do not match their ledger. Investigate immediately.`
              }
            />
            <Health
              ok={(s["adjustments_pending"] ?? 0) === 0}
              label="Adjustment requests"
              detail={
                (s["adjustments_pending"] ?? 0) === 0
                  ? "Nothing waiting for review."
                  : `${s["adjustments_pending"]} waiting for review.`
              }
            />
            <Health
              ok
              label="Payment mode"
              detail={
                s.demo_mode
                  ? "Demo mode: top-ups add demo credits, no real money moves."
                  : s.live_payments_enabled
                    ? "Live payments are switched on."
                    : "Top-ups are closed: demo mode is off and live payments are not enabled."
              }
            />
          </ul>
        )}
      </Panel>
    </>
  );
}
