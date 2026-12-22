import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Building2,
  ChevronRight,
  Eye,
  EyeOff,
  Plus,
  QrCode,
  ScanLine,
  Send,
} from "lucide-react";
import { useState } from "react";

import { AppShell } from "@/components/app-shell";
import { EmptyState, ErrorState, ListSkeleton, Panel } from "@/components/states";
import { ReceiptDialog, TxnRow } from "@/components/txn";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatINR } from "@/lib/money";
import {
  meQuery,
  recentTxnsQuery,
  settingsQuery,
  summaryQuery,
  type Txn,
} from "@/lib/wallet-queries";

export const Route = createFileRoute("/_authenticated/home")({
  head: () => ({ meta: [{ title: "Home — Mini Wallet" }, { name: "robots", content: "noindex" }] }),
  component: HomePage,
});

const actions = [
  { to: "/add-money", label: "Add", icon: Plus },
  { to: "/send", label: "Send", icon: Send },
  { to: "/scan", label: "Scan", icon: ScanLine },
  { to: "/receive", label: "Receive", icon: QrCode },
] as const;

function HomePage() {
  const me = useQuery(meQuery);
  const settings = useQuery(settingsQuery);
  const recent = useQuery(recentTxnsQuery(me.data?.userId ?? ""));
  const summary = useQuery(summaryQuery(1));
  const [hiddenOverride, setHiddenOverride] = useState<boolean | null>(null);
  const [open, setOpen] = useState<Txn | null>(null);

  if (me.isError) {
    return (
      <AppShell title="Home">
        <ErrorState error={me.error} onRetry={() => void me.refetch()} />
      </AppShell>
    );
  }
  const hidden = hiddenOverride ?? me.data?.profile.hide_balance ?? false;
  const month = summary.data?.[0];
  const firstName = me.data?.profile.full_name.split(" ")[0] ?? "";

  return (
    <AppShell title={firstName ? `Hi, ${firstName}` : "Home"}>
      <Tabs defaultValue="wallet">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="wallet">Wallet</TabsTrigger>
          <TabsTrigger value="bank">Bank</TabsTrigger>
        </TabsList>

        <TabsContent value="wallet" className="mt-4">
          <div className="bg-gradient-card relative overflow-hidden rounded-3xl p-6 text-white shadow-glow">
            <div
              className="absolute -right-12 -top-12 size-44 rounded-full bg-white/10"
              aria-hidden="true"
            />
            <div className="relative">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-widest text-white/70">
                  Wallet balance
                </p>
                {settings.data?.demo_mode && (
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium">
                    Demo credits
                  </span>
                )}
              </div>
              <div className="mt-2 flex items-center gap-3">
                {me.isPending ? (
                  <Skeleton className="h-10 w-44 bg-white/20" />
                ) : (
                  <p
                    className="font-heading text-4xl font-extrabold tracking-tight"
                    data-testid="balance"
                  >
                    {hidden ? "₹ ••••••" : formatINR(me.data.wallet.balance_paise)}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => setHiddenOverride(!hidden)}
                  aria-label={hidden ? "Show balance" : "Hide balance"}
                  className="grid size-9 place-items-center rounded-full bg-white/15 hover:bg-white/25"
                >
                  {hidden ? (
                    <Eye className="size-4.5" aria-hidden="true" />
                  ) : (
                    <EyeOff className="size-4.5" aria-hidden="true" />
                  )}
                </button>
              </div>
              <p className="mt-3 font-mono text-sm text-white/80">
                {me.data ? `@${me.data.profile.handle}` : " "}
              </p>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="bank" className="mt-4">
          <Panel>
            <EmptyState
              icon={Building2}
              title="Bank accounts can't be linked yet"
              description="Linking a bank account needs an authorised banking partner. Until that is in place, Mini Wallet only holds your wallet balance."
            />
          </Panel>
        </TabsContent>
      </Tabs>

      <div className="mt-5 grid grid-cols-4 gap-3">
        {actions.map((a) => (
          <Link
            key={a.to}
            to={a.to}
            className="group flex flex-col items-center gap-2 rounded-2xl border bg-card py-4 transition-colors hover:border-primary/50"
          >
            <span className="grid size-11 place-items-center rounded-full bg-primary/20 text-primary-foreground transition-transform group-hover:-translate-y-0.5">
              <a.icon className="size-5" aria-hidden="true" />
            </span>
            <span className="text-xs font-medium">{a.label}</span>
          </Link>
        ))}
      </div>

      <Link to="/analytics" className="mt-5 block">
        <Panel className="transition-colors hover:border-primary/50">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">This month</h2>
            <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-muted-foreground">Spent</p>
              <p className="mt-0.5 font-heading text-xl font-bold">
                {month ? formatINR(month.spent_paise) : "—"}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Received</p>
              <p className="mt-0.5 font-heading text-xl font-bold text-success">
                {month ? formatINR(month.received_paise) : "—"}
              </p>
            </div>
          </div>
        </Panel>
      </Link>

      <Panel className="mt-5">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Recent transactions</h2>
          <Link
            to="/transactions"
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            See all
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
        {recent.isPending || !me.data ? (
          <ListSkeleton rows={4} />
        ) : recent.isError ? (
          <ErrorState error={recent.error} onRetry={() => void recent.refetch()} />
        ) : recent.data.length === 0 ? (
          <EmptyState
            title="No transactions yet"
            description="Add money or ask someone to pay your Pay ID to get started."
          />
        ) : (
          <div className="-mx-2">
            {recent.data.map((t) => (
              <TxnRow key={t.id} t={t} userId={me.data.userId} onOpen={setOpen} featured />
            ))}
          </div>
        )}
      </Panel>
      {me.data && <ReceiptDialog t={open} userId={me.data.userId} onClose={() => setOpen(null)} />}
    </AppShell>
  );
}
