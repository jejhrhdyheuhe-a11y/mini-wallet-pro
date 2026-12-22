import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { one, PageHeader, ReasonDialog, useAdminAction, useAdminRoles } from "@/components/admin";
import {
  EmptyState,
  ErrorState,
  ListSkeleton,
  Pager,
  Panel,
  StatusBadge,
} from "@/components/states";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { supabase } from "@/lib/backend";
import { formatDateTime, formatINR } from "@/lib/money";
import { settingsQuery } from "@/lib/wallet-queries";

export const Route = createFileRoute("/_authenticated/admin/payments")({
  component: AdminPayments,
});
const PAGE_SIZE = 20;

function AdminPayments() {
  const { canManage } = useAdminRoles();
  const settings = useQuery(settingsQuery);
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [action, setAction] = useState<{ id: string; kind: "fail" | "refund" } | null>(null);

  const orders = useQuery({
    queryKey: ["admin", "orders", status, page],
    queryFn: async () => {
      let q = supabase
        .from("payment_orders")
        .select("*, profiles(full_name, handle)", { count: "exact" });
      if (status !== "all") q = q.eq("status", status);
      const { data, error, count } = await q
        .order("created_at", { ascending: false })
        .order("id")
        .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
      if (error) throw error;
      return { rows: data, total: count ?? 0 };
    },
  });
  const events = useQuery({
    queryKey: ["admin", "payment-events"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payment_events")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return data;
    },
  });
  const run = useAdminAction(
    (v: { id: string; kind: "fail" | "refund"; reason: string }) =>
      v.kind === "fail"
        ? supabase.rpc("admin_fail_order", { _order_id: v.id, _reason: v.reason })
        : supabase.rpc("admin_refund_order", { _order_id: v.id, _reason: v.reason }),
    "Payment updated",
    () => setAction(null),
  );

  return (
    <>
      <PageHeader
        title="Payments"
        description="Provider setup, payment orders and provider event history."
      />
      <Panel>
        <h2 className="text-sm font-semibold">Payment provider</h2>
        <dl className="mt-2 divide-y text-sm">
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-muted-foreground">Demo mode</dt>
            <dd>
              {settings.data
                ? settings.data.demo_mode
                  ? "On: top-ups add demo credits"
                  : "Off"
                : "…"}
            </dd>
          </div>
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-muted-foreground">Real-money payments</dt>
            <dd>
              {settings.data
                ? settings.data.live_payments_enabled
                  ? "Switched on"
                  : "Switched off"
                : "…"}
            </dd>
          </div>
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-muted-foreground">Provider connection</dt>
            <dd className="text-right">
              Not connected. Real payments stay closed until an authorised provider is connected.
            </dd>
          </div>
        </dl>
        <Button asChild variant="secondary" size="sm" className="mt-3">
          <Link to="/admin/settings">Change payment settings</Link>
        </Button>
      </Panel>

      <Panel className="mt-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">Payment orders</h2>
          <Select
            value={status}
            onValueChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-44" aria-label="Order status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="created">Pending</SelectItem>
              <SelectItem value="paid">Successful</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
              <SelectItem value="refund_requested">Refund requested</SelectItem>
              <SelectItem value="refunded">Refunded</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {orders.isPending ? (
          <ListSkeleton />
        ) : orders.isError ? (
          <ErrorState error={orders.error} onRetry={() => void orders.refetch()} />
        ) : orders.data.rows.length === 0 ? (
          <EmptyState title="No payment orders" />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Created</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>Mode</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.data.rows.map((o) => {
                  const p = one(o.profiles);
                  return (
                    <TableRow key={o.id}>
                      <TableCell className="whitespace-nowrap text-sm">
                        {formatDateTime(o.created_at)}
                      </TableCell>
                      <TableCell>
                        <Link
                          to="/admin/users/$userId"
                          params={{ userId: o.user_id }}
                          className="underline-offset-4 hover:underline"
                        >
                          {p?.full_name || "—"}
                        </Link>
                      </TableCell>
                      <TableCell className="capitalize">{o.mode}</TableCell>
                      <TableCell className="font-mono text-xs">
                        {o.provider_payment_id ?? o.provider_order_id ?? o.id.slice(0, 8)}
                        {(o.failure_reason ?? o.refund_reason) && (
                          <div className="font-sans text-muted-foreground">
                            {o.failure_reason ?? o.refund_reason}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        {formatINR(o.amount_paise)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={o.status} />
                      </TableCell>
                      <TableCell>
                        {canManage && o.status === "created" && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setAction({ id: o.id, kind: "fail" })}
                          >
                            Mark failed
                          </Button>
                        )}
                        {canManage && o.status === "paid" && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setAction({ id: o.id, kind: "refund" })}
                          >
                            {o.mode === "demo" ? "Reverse" : "Request refund"}
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <Pager page={page} pageSize={PAGE_SIZE} total={orders.data.total} onPage={setPage} />
          </>
        )}
      </Panel>

      <Panel className="mt-4">
        <h2 className="mb-2 text-sm font-semibold">Provider event history</h2>
        {events.isPending ? (
          <ListSkeleton rows={2} />
        ) : events.isError ? (
          <ErrorState error={events.error} onRetry={() => void events.refetch()} />
        ) : events.data.length === 0 ? (
          <EmptyState
            title="No provider events yet"
            description="Events from the payment provider will be listed here once one is connected."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Received</TableHead>
                <TableHead>Provider</TableHead>
                <TableHead>Event</TableHead>
                <TableHead>Signature</TableHead>
                <TableHead>Processed</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {events.data.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="whitespace-nowrap text-sm">
                    {formatDateTime(e.created_at)}
                  </TableCell>
                  <TableCell className="capitalize">{e.provider}</TableCell>
                  <TableCell className="font-mono text-xs">{e.event_type}</TableCell>
                  <TableCell>{e.signature_valid ? "Valid" : "Invalid"}</TableCell>
                  <TableCell>{e.processed ? "Yes" : "No"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>

      <ReasonDialog
        open={action !== null}
        title={action?.kind === "fail" ? "Mark this payment as failed?" : "Reverse this top-up?"}
        description={
          action?.kind === "fail"
            ? "The order is closed and can no longer be completed."
            : "For demo top-ups the credits are removed from the wallet with a ledger entry and the user is notified. For real payments this records a refund request."
        }
        confirmLabel="Confirm"
        destructive
        pending={run.isPending}
        onClose={() => setAction(null)}
        onConfirm={(reason) => action && run.mutate({ ...action, reason })}
      />
    </>
  );
}
