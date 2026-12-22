import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { one, PageHeader } from "@/components/admin";
import { TxnDetail } from "@/components/admin-txn-detail";
import { EmptyState, ErrorState, ListSkeleton, Pager, Panel } from "@/components/states";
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
import type { Txn } from "@/lib/wallet-queries";

export const Route = createFileRoute("/_authenticated/admin/security")({
  component: AdminSecurity,
});
const PAGE_SIZE = 25;

function Flagged() {
  const [open, setOpen] = useState<Txn | null>(null);
  const q = useQuery({
    queryKey: ["admin", "flagged"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("transactions")
        .select("*")
        .eq("flagged", true)
        .is("reviewed_at", null)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data;
    },
  });
  if (q.isPending) return <ListSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (q.data.length === 0)
    return (
      <EmptyState
        title="Nothing to review"
        description="Large or staff-flagged transactions appear here."
      />
    );
  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>ID</TableHead>
            <TableHead>Date</TableHead>
            <TableHead>From</TableHead>
            <TableHead>To</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead>Why</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {q.data.map((t) => (
            <TableRow key={t.id}>
              <TableCell className="font-mono text-xs">{t.reference}</TableCell>
              <TableCell className="whitespace-nowrap text-sm">
                {formatDateTime(t.created_at)}
              </TableCell>
              <TableCell>{t.sender_name || "—"}</TableCell>
              <TableCell>{t.receiver_name || "—"}</TableCell>
              <TableCell className="text-right font-mono">{formatINR(t.amount_paise)}</TableCell>
              <TableCell className="text-sm">{t.flag_reason}</TableCell>
              <TableCell>
                <Button size="sm" variant="secondary" onClick={() => setOpen(t)}>
                  Review
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <TxnDetail t={open} onClose={() => setOpen(null)} />
    </>
  );
}

function AuditLog() {
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ["admin", "audit", page],
    queryFn: async () => {
      const { data, error, count } = await supabase
        .from("admin_audit_logs")
        .select("*", { count: "exact" })
        .order("created_at", { ascending: false })
        .order("id")
        .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
      if (error) throw error;
      const ids = [...new Set(data.map((d) => d.admin_id).filter((x): x is string => x !== null))];
      const names = new Map<string, string>();
      if (ids.length > 0) {
        const { data: people, error: err } = await supabase
          .from("profiles")
          .select("id, full_name, handle")
          .in("id", ids);
        if (err) throw err;
        for (const p of people) names.set(p.id, p.full_name || `@${p.handle}`);
      }
      return { rows: data, total: count ?? 0, names };
    },
  });
  if (q.isPending) return <ListSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (q.data.rows.length === 0) return <EmptyState title="No admin actions recorded yet" />;
  return (
    <>
      <p className="mb-3 text-xs text-muted-foreground">
        Audit entries are permanent and cannot be edited or deleted.
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>When</TableHead>
            <TableHead>Admin</TableHead>
            <TableHead>Action</TableHead>
            <TableHead>Target</TableHead>
            <TableHead>Details</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {q.data.rows.map((a) => (
            <TableRow key={a.id}>
              <TableCell className="whitespace-nowrap text-sm">
                {formatDateTime(a.created_at)}
              </TableCell>
              <TableCell>
                {a.admin_id ? (q.data.names.get(a.admin_id) ?? "Unknown") : "System"}
              </TableCell>
              <TableCell className="font-mono text-xs">{a.action}</TableCell>
              <TableCell className="font-mono text-xs">
                {a.target_type}
                {a.target_id
                  ? `: ${a.target_id.length > 20 ? `${a.target_id.slice(0, 8)}…` : a.target_id}`
                  : ""}
              </TableCell>
              <TableCell className="max-w-sm break-words font-mono text-xs text-muted-foreground">
                {JSON.stringify(a.details)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Pager page={page} pageSize={PAGE_SIZE} total={q.data.total} onPage={setPage} />
    </>
  );
}

function Logins() {
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ["admin", "logins", page],
    queryFn: async () => {
      const { data, error, count } = await supabase
        .from("login_events")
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
  if (q.data.rows.length === 0) return <EmptyState title="No sign-ins recorded yet" />;
  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>When</TableHead>
            <TableHead>User</TableHead>
            <TableHead>Device</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {q.data.rows.map((l) => {
            const p = one(l.profiles);
            return (
              <TableRow key={l.id}>
                <TableCell className="whitespace-nowrap text-sm">
                  {formatDateTime(l.created_at)}
                </TableCell>
                <TableCell>
                  <Link
                    to="/admin/users/$userId"
                    params={{ userId: l.user_id }}
                    className="underline-offset-4 hover:underline"
                  >
                    {p?.full_name || "User"}{" "}
                    <span className="font-mono text-xs text-muted-foreground">@{p?.handle}</span>
                  </Link>
                </TableCell>
                <TableCell className="max-w-md break-words text-xs text-muted-foreground">
                  {l.user_agent ?? "Unknown"}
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

function AdminSecurity() {
  return (
    <>
      <PageHeader
        title="Security"
        description="Suspicious transactions, the admin audit trail and sign-in history."
      />
      <Tabs defaultValue="flagged">
        <TabsList>
          <TabsTrigger value="flagged">To review</TabsTrigger>
          <TabsTrigger value="audit">Audit log</TabsTrigger>
          <TabsTrigger value="logins">Sign-ins</TabsTrigger>
        </TabsList>
        <TabsContent value="flagged">
          <Panel>
            <Flagged />
          </Panel>
        </TabsContent>
        <TabsContent value="audit">
          <Panel>
            <AuditLog />
          </Panel>
        </TabsContent>
        <TabsContent value="logins">
          <Panel>
            <Logins />
          </Panel>
        </TabsContent>
      </Tabs>
    </>
  );
}
