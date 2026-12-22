import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";

import { PageHeader } from "@/components/admin";
import { TxnDetail } from "@/components/admin-txn-detail";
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
import { Label } from "@/components/ui/label";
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
import { formatDateTime, formatINR, rupeesToPaise } from "@/lib/money";
import { safeSearch, type Txn } from "@/lib/wallet-queries";

export const Route = createFileRoute("/_authenticated/admin/transactions")({
  component: AdminTransactions,
});
const PAGE_SIZE = 25;
const empty = { q: "", status: "all", type: "all", min: "", max: "", from: "", to: "" };

function AdminTransactions() {
  const [form, setForm] = useState(empty);
  const [filters, setFilters] = useState(empty);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<Txn | null>(null);

  const list = useQuery({
    queryKey: ["admin", "transactions", filters, page],
    queryFn: async () => {
      let q = supabase.from("transactions").select("*", { count: "exact" });
      const term = safeSearch(filters.q);
      if (term) {
        q = q.or(
          ["reference", "sender_name", "receiver_name", "sender_handle", "receiver_handle"]
            .map((c) => `${c}.ilike.%${term}%`)
            .join(","),
        );
      }
      if (filters.status !== "all") q = q.eq("status", filters.status);
      if (filters.type !== "all") q = q.eq("type", filters.type);
      const min = rupeesToPaise(filters.min);
      const max = rupeesToPaise(filters.max);
      if (min !== null) q = q.gte("amount_paise", min);
      if (max !== null) q = q.lte("amount_paise", max);
      if (filters.from) q = q.gte("created_at", `${filters.from}T00:00:00+05:30`);
      if (filters.to) q = q.lte("created_at", `${filters.to}T23:59:59.999+05:30`);
      const { data, error, count } = await q
        .order("created_at", { ascending: false })
        .order("id")
        .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
      if (error) throw error;
      return { rows: data, total: count ?? 0 };
    },
  });
  const set = (k: keyof typeof empty) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <>
      <PageHeader
        title="Transactions"
        description={list.data ? `${list.data.total} matching` : "Loading…"}
      />
      <Panel>
        <form
          role="search"
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            setFilters(form);
            setPage(1);
          }}
        >
          <div className="space-y-1 lg:col-span-2">
            <Label htmlFor="t-q" className="text-xs">
              Transaction ID, name or Pay ID
            </Label>
            <Input
              id="t-q"
              maxLength={60}
              value={form.q}
              onChange={(e) => set("q")(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="t-status" className="text-xs">
              Status
            </Label>
            <Select value={form.status} onValueChange={set("status")}>
              <SelectTrigger id="t-status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="success">Successful</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
                <SelectItem value="reversed">Reversed</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="t-type" className="text-xs">
              Type
            </Label>
            <Select value={form.type} onValueChange={set("type")}>
              <SelectTrigger id="t-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="transfer">Transfer</SelectItem>
                <SelectItem value="add_money">Add money (credit)</SelectItem>
                <SelectItem value="adjustment">Adjustment</SelectItem>
                <SelectItem value="refund">Reversal (debit)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="t-min" className="text-xs">
              Min amount (₹)
            </Label>
            <Input
              id="t-min"
              inputMode="decimal"
              value={form.min}
              onChange={(e) => set("min")(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="t-max" className="text-xs">
              Max amount (₹)
            </Label>
            <Input
              id="t-max"
              inputMode="decimal"
              value={form.max}
              onChange={(e) => set("max")(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="t-from" className="text-xs">
              From date
            </Label>
            <Input
              id="t-from"
              type="date"
              value={form.from}
              onChange={(e) => set("from")(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="t-to" className="text-xs">
              To date
            </Label>
            <Input
              id="t-to"
              type="date"
              value={form.to}
              onChange={(e) => set("to")(e.target.value)}
            />
          </div>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
            <Button type="submit">Apply filters</Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setForm(empty);
                setFilters(empty);
                setPage(1);
              }}
            >
              Clear
            </Button>
          </div>
        </form>
      </Panel>
      <Panel className="mt-4">
        {list.isPending ? (
          <ListSkeleton />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : list.data.rows.length === 0 ? (
          <EmptyState title="No transactions match" />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>From</TableHead>
                  <TableHead>To</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.data.rows.map((t) => (
                  <TableRow key={t.id} className="cursor-pointer" onClick={() => setOpen(t)}>
                    <TableCell>
                      <button
                        type="button"
                        className="font-mono text-xs underline-offset-4 hover:underline"
                        onClick={() => setOpen(t)}
                      >
                        {t.reference}
                      </button>
                      {t.flagged && !t.reviewed_at && (
                        <span className="ml-2 rounded-full bg-warning/15 px-1.5 text-[11px] text-warning">
                          Flagged
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      {formatDateTime(t.created_at)}
                    </TableCell>
                    <TableCell className="capitalize">{t.type.replace(/_/g, " ")}</TableCell>
                    <TableCell>{t.sender_name || "—"}</TableCell>
                    <TableCell>{t.receiver_name || "—"}</TableCell>
                    <TableCell className="text-right font-mono">
                      {formatINR(t.amount_paise)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={t.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager page={page} pageSize={PAGE_SIZE} total={list.data.total} onPage={setPage} />
          </>
        )}
      </Panel>
      <TxnDetail t={open} onClose={() => setOpen(null)} />
    </>
  );
}
