import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Award, CircleCheck, Lock } from "lucide-react";

import { AppShell } from "@/components/app-shell";
import { ErrorState, Panel } from "@/components/states";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/lib/backend";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/rewards")({
  head: () => ({
    meta: [{ title: "Rewards — Mini Wallet" }, { name: "robots", content: "noindex" }],
  }),
  component: RewardsPage,
});

type Stats = {
  sent_paise: number;
  sent_count: number;
  received_count: number;
  people_paid: number;
  categorised_count: number;
};

const tiers = [
  { name: "Starter", at: 0 },
  { name: "Bronze", at: 100 },
  { name: "Silver", at: 500 },
  { name: "Gold", at: 2000 },
];

function RewardsPage() {
  const stats = useQuery({
    queryKey: ["transactions", "lifetime"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_lifetime_stats");
      if (error) throw error;
      return data as Stats;
    },
  });

  if (stats.isError) {
    return (
      <AppShell title="Rewards" back>
        <ErrorState error={stats.error} onRetry={() => void stats.refetch()} />
      </AppShell>
    );
  }
  const s = stats.data;
  // 1 point for every ₹100 sent.
  const points = s ? Math.floor(s.sent_paise / 10_000) : 0;
  const tierIndex = tiers.reduce((best, t, i) => (points >= t.at ? i : best), 0);
  const tier = tiers[tierIndex] ?? tiers[0];
  const next = tiers[tierIndex + 1];
  const badges = s
    ? [
        { title: "First payment", text: "Send money once", done: s.sent_count >= 1 },
        { title: "Regular", text: "Send 10 payments", done: s.sent_count >= 10 },
        { title: "Well connected", text: "Pay 5 different people", done: s.people_paid >= 5 },
        { title: "Getting paid", text: "Receive 5 payments", done: s.received_count >= 5 },
        {
          title: "Mindful spender",
          text: "Tag 10 payments as a need or want",
          done: s.categorised_count >= 10,
        },
      ]
    : [];

  return (
    <AppShell title="Rewards" back>
      <div className="bg-gradient-card rounded-3xl p-6 text-white shadow-glow">
        <div className="flex items-center gap-3">
          <span className="grid size-12 place-items-center rounded-2xl bg-white/15">
            <Award className="size-6" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs uppercase tracking-widest text-white/70">Your level</p>
            <p className="font-heading text-2xl font-bold">{s ? tier?.name : "…"}</p>
          </div>
        </div>
        <p className="mt-5 font-heading text-4xl font-extrabold">
          {s ? points.toLocaleString("en-IN") : "—"}{" "}
          <span className="text-base font-medium text-white/70">points</span>
        </p>
        {s && next && (
          <div className="mt-4">
            <Progress
              value={Math.min(100, (points / next.at) * 100)}
              className="h-2 bg-white/20"
              aria-label={`Progress to ${next.name}`}
            />
            <p className="mt-2 text-xs text-white/70">
              {next.at - points} more points to reach {next.name}
            </p>
          </div>
        )}
      </div>
      <p className="mt-3 text-center text-xs text-muted-foreground">
        You earn 1 point for every ₹100 you send. Points show your level and have no cash value.
      </p>

      <Panel className="mt-5">
        <h2 className="mb-2 text-sm font-semibold">Badges</h2>
        {!s ? (
          <Skeleton className="h-48 w-full" />
        ) : (
          <ul className="divide-y">
            {badges.map((b) => (
              <li key={b.title} className="flex items-center gap-3 py-3">
                <span
                  className={cn(
                    "grid size-10 shrink-0 place-items-center rounded-full",
                    b.done ? "bg-success/15 text-success" : "bg-secondary text-muted-foreground",
                  )}
                >
                  {b.done ? (
                    <CircleCheck className="size-5" aria-hidden="true" />
                  ) : (
                    <Lock className="size-4" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium">{b.title}</p>
                  <p className="text-xs text-muted-foreground">{b.text}</p>
                </div>
                <span className="ml-auto text-xs text-muted-foreground">
                  {b.done ? "Earned" : "Locked"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </AppShell>
  );
}
