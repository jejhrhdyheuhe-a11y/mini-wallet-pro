import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  Copy,
  Download,
  Gift,
  LifeBuoy,
  Plus,
  RefreshCcw,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";

import amazonMark from "@/assets/amazon-mark.svg.asset.json";
import { StatusBadge } from "@/components/states";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { downloadBlob, formatDateTime, formatINR } from "@/lib/money";
import { cn } from "@/lib/utils";
import {
  balanceAfterQuery,
  isCredit,
  isSenderCredit,
  txnTitle,
  typeLabel,
  type Txn,
} from "@/lib/wallet-queries";

function TxnIcon({ t, credit }: { t: Txn; credit: boolean }) {
  const Icon =
    t.type === "add_money"
      ? Plus
      : t.type === "adjustment" && !isSenderCredit(t)
        ? SlidersHorizontal
        : t.type === "refund"
          ? RefreshCcw
          : credit
            ? ArrowDownLeft
            : ArrowUpRight;
  return (
    <span
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-full",
        t.status === "failed"
          ? "bg-destructive/15 text-destructive"
          : credit
            ? "bg-success/15 text-success"
            : "bg-primary/20 text-primary-foreground",
      )}
    >
      <Icon className="size-5" aria-hidden="true" />
    </span>
  );
}

/** A known brand's logo for the sender of a credit, matched on the stored sender name. */
function brandLogo(t: Txn, credit: boolean): { src: string; name: string } | null {
  if (credit && /^amazon\b/i.test(t.sender_name.trim()))
    return { src: amazonMark.url, name: "Amazon" };
  return null;
}

/** The amount shown as a rounded badge: neon green for money received, quiet for the rest. */
function AmountPill({ t, credit }: { t: Txn; credit: boolean }) {
  const received = credit && t.status === "success";
  const Icon = isSenderCredit(t) ? Gift : ArrowDownLeft;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1.5 font-heading text-xs font-bold sm:px-3 sm:text-sm",
        received
          ? "border-neon/70 bg-neon/10 text-neon shadow-neon"
          : t.status === "failed"
            ? "border-border bg-secondary/40 text-muted-foreground line-through"
            : "border-border bg-secondary/60 text-foreground",
      )}
    >
      {received && <Icon className="size-3.5 shrink-0 sm:size-4" aria-hidden="true" />}
      {credit ? "+" : "−"}
      {formatINR(t.amount_paise)}
    </span>
  );
}

export function TxnRow({
  t,
  userId,
  onOpen,
  featured = false,
}: {
  t: Txn;
  userId: string;
  onOpen: (t: Txn) => void;
  /** The dashboard look: brand logo, amount badge, text that wraps instead of being cut off. */
  featured?: boolean;
}) {
  const credit = isCredit(t, userId);
  const brand = featured ? brandLogo(t, credit) : null;
  return (
    <button
      type="button"
      onClick={() => onOpen(t)}
      className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-secondary/60 focus-visible:outline-2 focus-visible:outline-ring"
    >
      {brand ? (
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-success/80">
          <img
            src={brand.src}
            alt={`${brand.name} logo`}
            width={24}
            height={24}
            className="size-6 translate-y-px object-contain"
          />
        </span>
      ) : (
        <TxnIcon t={t} credit={credit} />
      )}
      <span className="min-w-0">
        <span
          className={cn("block text-sm font-medium", featured ? "wrap-break-word" : "truncate")}
        >
          {txnTitle(t, userId, formatINR(t.amount_paise))}
        </span>
        <span
          className={cn(
            "block text-xs text-muted-foreground",
            featured ? "wrap-break-word" : "truncate",
          )}
        >
          {typeLabel(t)} · {formatDateTime(t.created_at)}
        </span>
      </span>
      {featured ? (
        <span className="flex items-center gap-1.5 max-[379px]:col-start-2 max-[379px]:row-start-2">
          <span className="flex flex-col items-end gap-1 max-[379px]:items-start">
            <AmountPill t={t} credit={credit} />
            {t.status !== "success" && <StatusBadge status={t.status} />}
          </span>
          <ChevronRight
            className="hidden size-4 shrink-0 text-muted-foreground sm:block"
            aria-hidden="true"
          />
        </span>
      ) : (
        <span className="text-right">
          <span
            className={cn(
              "block font-mono text-sm font-medium",
              t.status === "failed"
                ? "text-muted-foreground line-through"
                : credit
                  ? "text-success"
                  : "text-foreground",
            )}
          >
            {credit ? "+" : "−"}
            {formatINR(t.amount_paise)}
          </span>
          {t.status !== "success" && <StatusBadge status={t.status} className="mt-0.5" />}
        </span>
      )}
    </button>
  );
}

function receiptText(t: Txn, credit: boolean, balanceAfter: number | null): string {
  return [
    "MINI WALLET — RECEIPT",
    "----------------------------------------",
    `Transaction ID : ${t.reference}`,
    `Type           : ${typeLabel(t)}`,
    `Status         : ${t.status}`,
    `Date           : ${formatDateTime(t.created_at)} IST`,
    `From           : ${t.sender_name || "Mini Wallet"}${t.sender_handle ? ` (@${t.sender_handle})` : ""}`,
    `To             : ${t.receiver_name || "Mini Wallet"}${t.receiver_handle ? ` (@${t.receiver_handle})` : ""}`,
    `Amount         : ${credit ? "+" : "-"}${formatINR(t.amount_paise)}`,
    ...(!credit && t.fee_paise > 0
      ? [
          `Fee            : ${formatINR(t.fee_paise)}`,
          `Total paid     : ${formatINR(t.amount_paise + t.fee_paise)}`,
        ]
      : []),
    ...(t.note ? [`${isSenderCredit(t) ? "Reason" : "Note  "}         : ${t.note}`] : []),
    ...(t.failure_reason ? [`Failed because : ${t.failure_reason}`] : []),
    ...(balanceAfter !== null ? [`Balance after  : ${formatINR(balanceAfter)}`] : []),
    ...(t.is_demo ? ["", "Demo credits. Not real money."] : []),
  ].join("\n");
}

function Line({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className={cn("min-w-0 break-words text-right", mono && "font-mono text-xs")}>{value}</dd>
    </div>
  );
}

export function ReceiptDialog({
  t,
  userId,
  onClose,
}: {
  t: Txn | null;
  userId: string;
  onClose: () => void;
}) {
  const credit = t ? isCredit(t, userId) : false;
  const after = useQuery(
    balanceAfterQuery(t && t.status !== "failed" && t.status !== "pending" ? t.id : "", userId),
  );
  const balanceAfter = after.data ?? null;
  return (
    <Dialog open={t !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        {t && (
          <>
            <DialogHeader>
              <DialogTitle>Receipt</DialogTitle>
              <DialogDescription>
                {t.status === "success"
                  ? txnTitle(t, userId, formatINR(t.amount_paise))
                  : typeLabel(t)}
              </DialogDescription>
            </DialogHeader>
            <div className="rounded-2xl bg-secondary/60 p-5 text-center">
              <p
                className={cn(
                  "font-heading text-3xl font-bold",
                  credit ? "text-success" : "text-foreground",
                )}
              >
                {credit ? "+" : "−"}
                {formatINR(t.amount_paise)}
              </p>
              <StatusBadge status={t.status} className="mt-2" />
              {t.is_demo && (
                <p className="mt-2 text-xs text-warning">Demo credits. Not real money.</p>
              )}
            </div>
            <dl className="divide-y">
              <Line
                label="From"
                value={`${t.sender_name || "Mini Wallet"}${t.sender_handle ? ` · @${t.sender_handle}` : ""}`}
              />
              <Line
                label="To"
                value={`${t.receiver_name || "Mini Wallet"}${t.receiver_handle ? ` · @${t.receiver_handle}` : ""}`}
              />
              <Line label="Date and time" value={formatDateTime(t.created_at)} />
              {!credit && t.fee_paise > 0 && <Line label="Fee" value={formatINR(t.fee_paise)} />}
              {!credit && t.fee_paise > 0 && (
                <Line label="Total paid" value={formatINR(t.amount_paise + t.fee_paise)} />
              )}
              <Line label="Type" value={typeLabel(t)} />
              {t.note && <Line label={isSenderCredit(t) ? "Reason" : "Note"} value={t.note} />}
              {t.failure_reason && <Line label="Failed because" value={t.failure_reason} />}
              {balanceAfter !== null && (
                <Line label="Balance after" value={formatINR(balanceAfter)} />
              )}
              <Line label="Transaction ID" value={t.reference} mono />
            </dl>
            <div className="grid grid-cols-3 gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  void navigator.clipboard
                    .writeText(t.reference)
                    .then(() => toast.success("Transaction ID copied"));
                }}
              >
                <Copy aria-hidden="true" /> Copy ID
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  downloadBlob(
                    new Blob([receiptText(t, credit, balanceAfter)], {
                      type: "text/plain;charset=utf-8",
                    }),
                    `receipt-${t.reference}.txt`,
                  )
                }
              >
                <Download aria-hidden="true" /> Download
              </Button>
              <Button asChild variant="secondary" size="sm">
                <Link to="/support" search={{ txn: t.reference }}>
                  <LifeBuoy aria-hidden="true" /> Get help
                </Link>
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
