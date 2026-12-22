import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { one, PageHeader, useAdminAction, useAdminRoles } from "@/components/admin";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/lib/backend";
import { formatDateTime, formatINR } from "@/lib/money";

export const Route = createFileRoute("/_authenticated/admin/wallets")({ component: AdminWallets });
const PAGE_SIZE = 25;

function UserCell({ id, p }: { id: string; p: { full_name: string; handle: string } | undefined }) {
  return (
    <Link
      to="/admin/users/$userId"
      params={{ userId: id }}
      className="underline-offset-4 hover:underline"
    >
      {p?.full_name || "—"}{" "}
      <span className="font-mono text-xs text-muted-foreground">@{p?.handle}</span>
    </Link>
  );
}

function Balances() {
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ["admin", "wallets", page],
    queryFn: async () => {
      const { data, error, count } = await supabase
        .from("wallets")
        .select("id, user_id, balance_paise, updated_at, profiles(full_name, handle, status)", {
          count: "exact",
        })
        .order("balance_paise", { ascending: false })
        .order("id")
        .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
      if (error) throw error;
      return { rows: data, total: count ?? 0 };
    },
  });
  if (q.isPending) return <ListSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (q.data.rows.length === 0) return <EmptyState title="No wallets yet" />;
  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Owner</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Balance</TableHead>
            <TableHead>Last change</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {q.data.rows.map((w) => {
            const p = one(w.profiles);
            return (
              <TableRow key={w.id}>
                <TableCell>
                  <UserCell id={w.user_id} p={p} />
                </TableCell>
                <TableCell>
                  <StatusBadge status={p?.status ?? "active"} />
                </TableCell>
                <TableCell className="text-right font-mono">{formatINR(w.balance_paise)}</TableCell>
                <TableCell className="whitespace-nowrap text-sm">
                  {formatDateTime(w.updated_at)}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <Pager page={page} pageSize={PAGE_SIZE} total={q.data.total} onPage={setPage} />
    </>
  );
}

function Ledger() {
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ["admin", "ledger", page],
    queryFn: async () => {
      const { data, error, count } = await supabase
        .from("wallet_ledger")
        .select("*, profiles(full_name, handle)", { count: "exact" })
        .order("created_at", { ascending: false })
        .order("id")
        .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
      if (error) throw error;
      return { rows: data, total: count ?? 0 };
    },
  });
  if (q.isPending) return <ListSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (q.data.rows.length === 0) return <EmptyState title="The ledger is empty" />;
  return (
    <>
      <p className="mb-3 text-xs text-muted-foreground">
        Ledger entries are permanent. They cannot be edited or deleted by anyone.
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>Wallet owner</TableHead>
            <TableHead>Entry</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead className="text-right">Balance after</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {q.data.rows.map((l) => (
            <TableRow key={l.id}>
              <TableCell className="whitespace-nowrap text-sm">
                {formatDateTime(l.created_at)}
              </TableCell>
              <TableCell>
                <UserCell id={l.user_id} p={one(l.profiles)} />
              </TableCell>
              <TableCell>
                <span className="capitalize">{l.entry_type.replace(/_/g, " ")}</span>
                <div className="text-xs text-muted-foreground">{l.description}</div>
              </TableCell>
              <TableCell
                className={`text-right font-mono ${l.direction === "credit" ? "text-success" : ""}`}
              >
                {l.direction === "credit" ? "+" : "−"}
                {formatINR(l.amount_paise)}
              </TableCell>
              <TableCell className="text-right font-mono">
                {formatINR(l.balance_after_paise)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Pager page={page} pageSize={PAGE_SIZE} total={q.data.total} onPage={setPage} />
    </>
  );
}

function Adjustments() {
  const { canManage } = useAdminRoles();
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ["admin", "adjustments", page],
    queryFn: async () => {
      const { data, error, count } = await supabase
        .from("adjustment_requests")
        .select("*, profiles(full_name, handle)", { count: "exact" })
        .order("created_at", { ascending: false })
        .order("id")
        .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
      if (error) throw error;
      return { rows: data, total: count ?? 0 };
    },
  });
  const review = useAdminAction(
    (v: { id: string; approve: boolean }) =>
      supabase.rpc("admin_review_adjustment", {
        _id: v.id,
        _approve: v.approve,
        _note: v.approve ? "Approved" : "Rejected",
      }),
    "Adjustment reviewed",
  );
  if (q.isPending) return <ListSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (q.data.rows.length === 0)
    return (
      <EmptyState title="No adjustment requests" description="Create one from a user's page." />
    );
  return (
    <>
      <p className="mb-3 text-xs text-muted-foreground">
        A request must be approved by a different admin than the one who created it. Approval
        updates the ledger, the audit log and notifies the user.
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Requested</TableHead>
            <TableHead>User</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead>Reason</TableHead>
            <TableHead>Status</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {q.data.rows.map((a) => (
            <TableRow key={a.id}>
              <TableCell className="whitespace-nowrap text-sm">
                {formatDateTime(a.created_at)}
              </TableCell>
              <TableCell>
                <UserCell id={a.user_id} p={one(a.profiles)} />
              </TableCell>
              <TableCell className="text-right font-mono">
                {a.direction === "credit" ? "+" : "−"}
                {formatINR(a.amount_paise)}
              </TableCell>
              <TableCell className="max-w-xs break-words text-sm">{a.reason}</TableCell>
              <TableCell>
                <StatusBadge status={a.status} />
              </TableCell>
              <TableCell>
                {a.status === "pending" && canManage && (
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      disabled={review.isPending}
                      onClick={() => review.mutate({ id: a.id, approve: true })}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={review.isPending}
                      onClick={() => review.mutate({ id: a.id, approve: false })}
                    >
                      Reject
                    </Button>
                  </div>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Pager page={page} pageSize={PAGE_SIZE} total={q.data.total} onPage={setPage} />
    </>
  );
}

function AdminWallets() {
  return (
    <>
      <PageHeader
        title="Wallets"
        description="Balances, the permanent ledger and adjustment requests."
      >
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" className="bg-gradient-primary text-white hover:opacity-90">
            <Link to="/admin/credit">Credit a wallet</Link>
          </Button>
          <Button asChild variant="secondary" size="sm">
            <Link to="/admin/support">Transaction disputes</Link>
          </Button>
        </div>
      </PageHeader>
      <Tabs defaultValue="balances">
        <TabsList>
          <TabsTrigger value="balances">Balances</TabsTrigger>
          <TabsTrigger value="ledger">Ledger</TabsTrigger>
          <TabsTrigger value="adjustments">Adjustments</TabsTrigger>
        </TabsList>
        <TabsContent value="balances">
          <Panel>
            <Balances />
          </Panel>
        </TabsContent>
        <TabsContent value="ledger">
          <Panel>
            <Ledger />
          </Panel>
        </TabsContent>
        <TabsContent value="adjustments">
          <Panel>
            <Adjustments />
          </Panel>
        </TabsContent>
      </Tabs>
    </>
  );
}
