import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Bar, BarChart, CartesianGrid, XAxis } from "recharts";
import { toast } from "sonner";

import { AppShell } from "@/components/app-shell";
import { EmptyState, ErrorState, ListSkeleton, Panel } from "@/components/states";
import { Button } from "@/components/ui/button";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/lib/backend";
import { errMsg, formatDateTime, formatINR } from "@/lib/money";
import { meQuery, summaryQuery } from "@/lib/wallet-queries";

export const Route = createFileRoute("/_authenticated/analytics")({
  head: () => ({
    meta: [{ title: "Spending insights — Mini Wallet" }, { name: "robots", content: "noindex" }],
  }),
  component: AnalyticsPage,
});

const chartConfig = {
  spent: { label: "Spent", color: "var(--chart-1)" },
  received: { label: "Received", color: "var(--chart-2)" },
} satisfies ChartConfig;

const shortMonth = new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "UTC" });

function Split({
  label,
  paise,
  total,
  tone,
}: {
  label: string;
  paise: number;
  total: number;
  tone: string;
}) {
  const pct = total > 0 ? Math.round((paise / total) * 100) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="font-mono">
          {formatINR(paise)} <span className="text-muted-foreground">· {pct}%</span>
        </span>
      </div>
      <div
        className="mt-1.5 h-2 overflow-hidden rounded-full bg-secondary"
        role="img"
        aria-label={`${label}: ${pct}% of spending`}
      >
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function AnalyticsPage() {
  const queryClient = useQueryClient();
  const me = useQuery(meQuery);
  const userId = me.data?.userId ?? "";
  const summary = useQuery(summaryQuery(6));
  const untagged = useQuery({
    queryKey: ["transactions", "untagged", userId],
    enabled: userId !== "",
    queryFn: async () => {
      const { data, error } = await supabase
        .from("transactions")
        .select("id, receiver_name, amount_paise, created_at")
        .eq("sender_id", userId)
        .eq("type", "transfer")
        .eq("status", "success")
        .is("category", null)
        .order("created_at", { ascending: false })
        .limit(10);
      if (error) throw error;
      return data;
    },
  });
  const tag = useMutation({
    mutationFn: async (v: { id: string; category: string }) => {
      const { error } = await supabase.rpc("set_transaction_category", {
        _transaction_id: v.id,
        _category: v.category,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["transactions"] });
      void queryClient.invalidateQueries({ queryKey: ["summary"] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const months = summary.data ?? [];
  const current = months.at(-1);
  const data = months.map((m) => ({
    month: shortMonth.format(new Date(`${m.month}T00:00:00Z`)),
    spent: m.spent_paise / 100,
    received: m.received_paise / 100,
  }));

  return (
    <AppShell title="Insights">
      <Panel>
        <h2 className="text-sm font-semibold">Monthly spending</h2>
        {summary.isPending ? (
          <Skeleton className="mt-4 h-56 w-full" />
        ) : summary.isError ? (
          <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />
        ) : (
          <>
            <div className="mt-3 grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-muted-foreground">Spent this month</p>
                <p className="font-heading text-2xl font-bold">
                  {formatINR(current?.spent_paise ?? 0)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Received this month</p>
                <p className="font-heading text-2xl font-bold text-success">
                  {formatINR(current?.received_paise ?? 0)}
                </p>
              </div>
            </div>
            <ChartContainer config={chartConfig} className="mt-4 h-56 w-full">
              <BarChart data={data} accessibilityLayer>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="spent" fill="var(--color-spent)" radius={6} />
                <Bar dataKey="received" fill="var(--color-received)" radius={6} />
              </BarChart>
            </ChartContainer>
          </>
        )}
      </Panel>

      <Panel className="mt-5">
        <h2 className="text-sm font-semibold">Needs and wants this month</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Tag what you send as a need or a want to see where your money goes.
        </p>
        {current ? (
          <div className="mt-4 space-y-4">
            <Split
              label="Needs"
              paise={current.needs_paise}
              total={current.spent_paise}
              tone="bg-primary"
            />
            <Split
              label="Wants"
              paise={current.wants_paise}
              total={current.spent_paise}
              tone="bg-violet"
            />
            <Split
              label="Not tagged"
              paise={current.other_paise}
              total={current.spent_paise}
              tone="bg-muted-foreground"
            />
          </div>
        ) : (
          <Skeleton className="mt-4 h-24 w-full" />
        )}
      </Panel>

      <Panel className="mt-5">
        <h2 className="mb-2 text-sm font-semibold">Payments to tag</h2>
        {untagged.isPending ? (
          <ListSkeleton rows={3} />
        ) : untagged.isError ? (
          <ErrorState error={untagged.error} onRetry={() => void untagged.refetch()} />
        ) : untagged.data.length === 0 ? (
          <EmptyState
            title="Everything is tagged"
            description="New payments you send will appear here."
          />
        ) : (
          <ul className="divide-y">
            {untagged.data.map((t) => (
              <li
                key={t.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {t.receiver_name} ·{" "}
                    <span className="font-mono">{formatINR(t.amount_paise)}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">{formatDateTime(t.created_at)}</p>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={tag.isPending}
                    onClick={() => tag.mutate({ id: t.id, category: "needs" })}
                  >
                    Need
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={tag.isPending}
                    onClick={() => tag.mutate({ id: t.id, category: "wants" })}
                  >
                    Want
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </AppShell>
  );
}
