import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Copy } from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/app-shell";
import { ErrorState, Panel, StatusBadge } from "@/components/states";
import { Logo } from "@/components/logo";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime, formatINR } from "@/lib/money";
import { meQuery, settingsQuery } from "@/lib/wallet-queries";

export const Route = createFileRoute("/_authenticated/card")({
  head: () => ({
    meta: [{ title: "Card and account — Mini Wallet" }, { name: "robots", content: "noindex" }],
  }),
  component: CardPage,
});

function Row({ label, value, copy }: { label: string; value: string; copy?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 text-sm">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="flex min-w-0 items-center gap-2">
        <span className="truncate font-mono text-xs sm:text-sm">{value}</span>
        {copy && (
          <button
            type="button"
            aria-label={`Copy ${label}`}
            className="grid size-7 shrink-0 place-items-center rounded-full hover:bg-secondary"
            onClick={() =>
              void navigator.clipboard.writeText(value).then(() => toast.success(`${label} copied`))
            }
          >
            <Copy className="size-3.5" aria-hidden="true" />
          </button>
        )}
      </dd>
    </div>
  );
}

function CardPage() {
  const me = useQuery(meQuery);
  const settings = useQuery(settingsQuery);
  if (me.isError) {
    return (
      <AppShell title="Card & account" back>
        <ErrorState error={me.error} onRetry={() => void me.refetch()} />
      </AppShell>
    );
  }
  const walletNo = me.data
    ? me.data.wallet.id
        .replace(/-/g, "")
        .slice(0, 16)
        .toUpperCase()
        .replace(/(.{4})/g, "$1 ")
        .trim()
    : "";

  return (
    <AppShell title="Card & account" back>
      <div className="bg-gradient-card relative mx-auto aspect-[1.586] w-full max-w-md overflow-hidden rounded-3xl p-6 text-white shadow-glow">
        <div
          className="absolute -right-12 -top-12 size-48 rounded-full bg-white/10"
          aria-hidden="true"
        />
        <div
          className="absolute -bottom-16 -left-10 size-40 rounded-full bg-white/5"
          aria-hidden="true"
        />
        <div className="relative flex h-full flex-col justify-between">
          <div className="flex items-center justify-between">
            <Logo className="[&>span:first-child]:bg-white/15 [&>span:first-child]:shadow-none" />
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium">
              Wallet card
            </span>
          </div>
          <div className="font-mono text-lg tracking-[0.18em] sm:text-xl">
            {walletNo || <Skeleton className="h-6 w-56 bg-white/20" />}
          </div>
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-widest text-white/60">Holder</p>
              <p className="truncate text-sm font-semibold">{me.data?.profile.full_name ?? " "}</p>
            </div>
            <div className="text-right">
              <p className="text-[10px] uppercase tracking-widest text-white/60">Balance</p>
              <p className="font-mono text-sm font-semibold">
                {me.data ? formatINR(me.data.wallet.balance_paise) : " "}
              </p>
            </div>
          </div>
        </div>
      </div>
      <p className="mx-auto mt-3 max-w-md text-center text-xs text-muted-foreground">
        This card shows your wallet inside Mini Wallet. It is not a bank or payment-network card and
        can't be used in shops or online.
      </p>

      <Panel className="mt-5">
        <h2 className="text-sm font-semibold">Account details</h2>
        {me.data ? (
          <dl className="mt-1 divide-y">
            <Row label="Pay ID" value={`@${me.data.profile.handle}`} copy />
            <Row label="Wallet number" value={walletNo} copy />
            <Row label="Email" value={me.data.email} />
            <div className="flex items-center justify-between py-3 text-sm">
              <dt className="text-muted-foreground">Status</dt>
              <dd>
                <StatusBadge status={me.data.profile.status} />
              </dd>
            </div>
            <Row label="Currency" value="INR (₹)" />
            <Row label="Member since" value={formatDateTime(me.data.profile.created_at)} />
          </dl>
        ) : (
          <Skeleton className="mt-3 h-40 w-full" />
        )}
      </Panel>

      <Panel className="mt-5">
        <h2 className="text-sm font-semibold">Limits and fees</h2>
        {settings.data ? (
          <dl className="mt-1 divide-y">
            <Row
              label="Per transfer"
              value={`${formatINR(settings.data.min_transfer_paise)} – ${formatINR(settings.data.max_transfer_paise)}`}
            />
            <Row
              label="Daily sending limit"
              value={formatINR(settings.data.daily_transfer_limit_paise)}
            />
            <Row label="Transfer fee" value={`${settings.data.transfer_fee_bps / 100}%`} />
            <Row
              label="Add money"
              value={`${formatINR(settings.data.min_add_paise)} – ${formatINR(settings.data.max_add_paise)}`}
            />
          </dl>
        ) : (
          <Skeleton className="mt-3 h-32 w-full" />
        )}
      </Panel>
    </AppShell>
  );
}
