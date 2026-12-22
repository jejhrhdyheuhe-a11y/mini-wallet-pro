import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";

import { one, PageHeader } from "@/components/admin";
import {
  EmptyState,
  ErrorState,
  ListSkeleton,
  Pager,
  Panel,
  StatusBadge,
} from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { isUuid } from "@/lib/admin-credit";
import { supabase } from "@/lib/backend";
import { formatDateTime, formatINR } from "@/lib/money";
import { safeSearch } from "@/lib/wallet-queries";

export const Route = createFileRoute("/_authenticated/admin/users/")({ component: AdminUsers });
const PAGE_SIZE = 20;

function AdminUsers() {
  const [text, setText] = useState("");
  const [term, setTerm] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const users = useQuery({
    queryKey: ["admin", "users", term, status, page],
    queryFn: async () => {
      let q = supabase
        .from("profiles")
        .select(
          "id, full_name, handle, email, status, created_at, last_seen_at, wallets(balance_paise)",
          { count: "exact" },
        );
      if (isUuid(term)) q = q.eq("id", term.trim());
      else if (term)
        q = q.or(`full_name.ilike.%${term}%,handle.ilike.%${term}%,email.ilike.%${term}%`);
      if (status !== "all") q = q.eq("status", status);
      const { data, error, count } = await q
        .order("created_at", { ascending: false })
        .order("id")
        .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
      if (error) throw error;
      return { rows: data, total: count ?? 0 };
    },
  });

  return (
    <>
      <PageHeader
        title="Users"
        description={
          users.data
            ? `${users.data.total} account${users.data.total === 1 ? "" : "s"}`
            : "Loading…"
        }
      />
      <Panel>
        <form
          role="search"
          className="flex flex-wrap gap-2"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            setTerm(safeSearch(text));
            setPage(1);
          }}
        >
          <Input
            aria-label="Search users"
            placeholder="Name, Pay ID, email or user ID"
            className="min-w-0 flex-1"
            maxLength={60}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <Select
            value={status}
            onValueChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-36" aria-label="Account status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="suspended">Suspended</SelectItem>
            </SelectContent>
          </Select>
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>
        <div className="mt-4">
          {users.isPending ? (
            <ListSkeleton />
          ) : users.isError ? (
            <ErrorState error={users.error} onRetry={() => void users.refetch()} />
          ) : users.data.rows.length === 0 ? (
            <EmptyState title="No users found" />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead className="text-right">Balance</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Joined</TableHead>
                    <TableHead>Last seen</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.data.rows.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell>
                        <Link
                          to="/admin/users/$userId"
                          params={{ userId: u.id }}
                          className="font-medium underline-offset-4 hover:underline"
                        >
                          {u.full_name || "—"}
                        </Link>
                        <div className="font-mono text-xs text-muted-foreground">@{u.handle}</div>
                      </TableCell>
                      <TableCell className="text-sm">{u.email}</TableCell>
                      <TableCell className="text-right font-mono">
                        {formatINR(one(u.wallets)?.balance_paise ?? 0)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={u.status} />
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm">
                        {formatDateTime(u.created_at)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm">
                        {u.last_seen_at ? formatDateTime(u.last_seen_at) : "Never"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Pager page={page} pageSize={PAGE_SIZE} total={users.data.total} onPage={setPage} />
            </>
          )}
        </div>
      </Panel>
    </>
  );
}
