import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Download, Search, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/app-shell";
import { EmptyState, ErrorState, ListSkeleton, Pager, Panel } from "@/components/states";
import { ReceiptDialog, TxnRow } from "@/components/txn";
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
import { supabase } from "@/lib/backend";
import {
  downloadBlob,
  errMsg,
  formatDateTime,
  formatINR,
  formatMonth,
  monthKey,
  toCsv,
} from "@/lib/money";
import {
  isCredit,
  meQuery,
  safeSearch,
  summaryQuery,
  typeLabel,
  type Txn,
} from "@/lib/wallet-queries";

type HistorySearch = {
  q?: string;
  dir?: "in" | "out";
  status?: string;
  from?: string;
  to?: string;
  page?: number;
};
const PAGE_SIZE = 20;
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

export const Route = createFileRoute("/_authenticated/transactions")({
  validateSearch: (s: Record<string, unknown>): HistorySearch => {
    const out: HistorySearch = {};
    const q = s["q"];
    const dir = s["dir"];
    const status = s["status"];
    const page = Number(s["page"]);
    if (typeof q === "string" && q) out.q = q.slice(0, 60);
    if (dir === "in" || dir === "out") out.dir = dir;
    if (typeof status === "string" && ["success", "failed", "pending", "reversed"].includes(status))
      out.status = status;
    if (isDate(s["from"])) out.from = s["from"];
    if (isDate(s["to"])) out.to = s["to"];
    if (Number.isInteger(page) && page > 1) out.page = page;
    return out;
  },
  head: () => ({
    meta: [{ title: "Transaction history — Mini Wallet" }, { name: "robots", content: "noindex" }],
  }),
  component: HistoryPage,
});

function buildQuery(s: HistorySearch, userId: string) {
  let q = supabase
    .from("transactions")
    .select("*", { count: "exact" })
    .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`);
  if (s.dir === "in") q = q.eq("receiver_id", userId);
  if (s.dir === "out") q = q.eq("sender_id", userId);
  if (s.status) q = q.eq("status", s.status);
  if (s.from) q = q.gte("created_at", `${s.from}T00:00:00+05:30`);
  if (s.to) q = q.lte("created_at", `${s.to}T23:59:59.999+05:30`);
  const term = s.q ? safeSearch(s.q) : "";
  if (term) {
    q = q.or(
      ["reference", "sender_name", "receiver_name", "sender_handle", "receiver_handle", "note"]
        .map((c) => `${c}.ilike.%${term}%`)
        .join(","),
    );
  }
  return q.order("created_at", { ascending: false }).order("id");
}

function HistoryPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const me = useQuery(meQuery);
  const userId = me.data?.userId ?? "";
  const page = search.page ?? 1;
  const [text, setText] = useState(search.q ?? "");
  const [open, setOpen] = useState<Txn | null>(null);
  const [exporting, setExporting] = useState(false);

  const list = useQuery({
    queryKey: ["transactions", "history", userId, search],
    enabled: userId !== "",
    queryFn: async () => {
      const { data, error, count } = await buildQuery(search, userId).range(
        (page - 1) * PAGE_SIZE,
        page * PAGE_SIZE - 1,
      );
      if (error) throw error;
      return { rows: data, total: count ?? 0 };
    },
  });
  const summary = useQuery(summaryQuery(24));
  const monthTotals = new Map((summary.data ?? []).map((m) => [m.month.slice(0, 7), m]));

  const setFilter = (patch: Partial<HistorySearch>) =>
    void navigate({
      to: ".",
      search: (prev) => {
        const next: HistorySearch = { ...prev, ...patch };
        delete next.page;
        for (const k of Object.keys(next) as (keyof HistorySearch)[]) if (!next[k]) delete next[k];
        return next;
      },
    });

  async function exportCsv() {
    setExporting(true);
    try {
      const all: Txn[] = [];
      for (let from = 0; from < 10_000; from += 500) {
        const { data, error } = await buildQuery(search, userId).range(from, from + 499);
        if (error) throw error;
        all.push(...data);
        if (data.length < 500) break;
      }
      const csv = toCsv(
        [
          "Transaction ID",
          "Date (IST)",
          "Type",
          "Direction",
          "From",
          "To",
          "Amount (INR)",
          "Fee (INR)",
          "Status",
          "Note",
        ],
        all.map((t) => [
          t.reference,
          formatDateTime(t.created_at),
          typeLabel(t),
          isCredit(t, userId) ? "Credit" : "Debit",
          t.sender_name || "Mini Wallet",
          t.receiver_name || "Mini Wallet",
          (t.amount_paise / 100).toFixed(2),
          (t.fee_paise / 100).toFixed(2),
          t.status,
          t.note ?? "",
        ]),
      );
      downloadBlob(
        new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }),
        "mini-wallet-transactions.csv",
      );
      toast.success(`Exported ${all.length} transactions`);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setExporting(false);
    }
  }

  const hasFilters = Boolean(search.q || search.dir || search.status || search.from || search.to);
  let lastMonth = "";

  return (
    <AppShell title="History">
      <Panel>
        <form
          role="search"
          className="flex gap-2"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            setFilter({ q: text.trim() });
          }}
        >
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              aria-label="Search transactions"
              placeholder="Name, note or transaction ID"
              className="pl-9"
              maxLength={60}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </div>
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="space-y-1">
            <Label htmlFor="f-dir" className="text-xs">
              Direction
            </Label>
            <Select
              value={search.dir ?? "all"}
              onValueChange={(v) =>
                setFilter({
                  dir: v === "all" ? undefined : (v as "in" | "out"),
                } as Partial<HistorySearch>)
              }
            >
              <SelectTrigger id="f-dir">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="in">Money in</SelectItem>
                <SelectItem value="out">Money out</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="f-status" className="text-xs">
              Status
            </Label>
            <Select
              value={search.status ?? "all"}
              onValueChange={(v) => setFilter({ status: v === "all" ? "" : v })}
            >
              <SelectTrigger id="f-status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="success">Successful</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="reversed">Reversed</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="f-from" className="text-xs">
              From
            </Label>
            <Input
              id="f-from"
              type="date"
              value={search.from ?? ""}
              onChange={(e) => setFilter({ from: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="f-to" className="text-xs">
              To
            </Label>
            <Input
              id="f-to"
              type="date"
              value={search.to ?? ""}
              onChange={(e) => setFilter({ to: e.target.value })}
            />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {list.data ? `${list.data.total} transaction${list.data.total === 1 ? "" : "s"}` : " "}
          </p>
          <div className="flex gap-2">
            {hasFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setText("");
                  void navigate({ to: ".", search: {} });
                }}
              >
                <X aria-hidden="true" /> Clear
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              disabled={exporting || !list.data || list.data.total === 0}
              onClick={() => void exportCsv()}
            >
              <Download aria-hidden="true" /> {exporting ? "Exporting…" : "Export CSV"}
            </Button>
          </div>
        </div>
      </Panel>

      <Panel className="mt-5">
        {list.isPending ? (
          <ListSkeleton rows={8} />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : list.data.rows.length === 0 ? (
          <EmptyState
            title={hasFilters ? "No transactions match" : "No transactions yet"}
            description={hasFilters ? "Try different filters." : "Your payments will show up here."}
          />
        ) : (
          <div>
            {list.data.rows.map((t) => {
              const key = monthKey(t.created_at);
              const header = key !== lastMonth;
              lastMonth = key;
              const m = monthTotals.get(key);
              return (
                <div key={t.id}>
                  {header && (
                    <div className="mt-3 flex items-center justify-between border-b pb-2 first:mt-0">
                      <h2 className="text-sm font-semibold">{formatMonth(t.created_at)}</h2>
                      {m && !hasFilters && (
                        <p className="text-xs text-muted-foreground">
                          Spent {formatINR(m.spent_paise)}
                        </p>
                      )}
                    </div>
                  )}
                  <div className="-mx-2">
                    <TxnRow t={t} userId={userId} onOpen={setOpen} />
                  </div>
                </div>
              );
            })}
            <Pager
              page={page}
              pageSize={PAGE_SIZE}
              total={list.data.total}
              onPage={(p) => void navigate({ to: ".", search: (prev) => ({ ...prev, page: p }) })}
            />
          </div>
        )}
      </Panel>
      <ReceiptDialog t={open} userId={userId} onClose={() => setOpen(null)} />
    </AppShell>
  );
}
