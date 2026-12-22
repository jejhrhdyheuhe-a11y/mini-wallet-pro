import { useAdminAction } from "@/components/admin";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/lib/backend";
import { formatDateTime, formatINR } from "@/lib/money";
import type { Txn } from "@/lib/wallet-queries";

export function TxnDetail({ t, onClose }: { t: Txn | null; onClose: () => void }) {
  const review = useAdminAction(
    (v: { flag: boolean }) =>
      supabase.rpc("admin_review_transaction", {
        _id: t?.id ?? "",
        _flag: v.flag,
        _note: v.flag ? "Flagged by staff" : "Reviewed",
      }),
    "Transaction updated",
    onClose,
  );
  const rows: [string, string][] = t
    ? [
        ["Transaction ID", t.reference],
        ["Type", t.type.replace(/_/g, " ")],
        ["Status", t.status],
        ["From", `${t.sender_name || "—"}${t.sender_handle ? ` (@${t.sender_handle})` : ""}`],
        ["To", `${t.receiver_name || "—"}${t.receiver_handle ? ` (@${t.receiver_handle})` : ""}`],
        ["Amount", formatINR(t.amount_paise)],
        ["Fee", formatINR(t.fee_paise)],
        ["Created", formatDateTime(t.created_at)],
        ["Completed", t.completed_at ? formatDateTime(t.completed_at) : "—"],
        ["Note", t.note ?? "—"],
        ["Failure reason", t.failure_reason ?? "—"],
        ["Payment order", t.payment_order_id ?? "—"],
        ["Demo credits", t.is_demo ? "Yes" : "No"],
        [
          "Flag",
          t.flagged
            ? `${t.flag_reason ?? "Flagged"}${t.reviewed_at ? " (reviewed)" : " (needs review)"}`
            : "Not flagged",
        ],
      ]
    : [];
  return (
    <Dialog open={t !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Transaction details</DialogTitle>
          <DialogDescription>Financial records are read-only.</DialogDescription>
        </DialogHeader>
        <dl className="divide-y text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-2">
              <dt className="shrink-0 text-muted-foreground">{k}</dt>
              <dd className="min-w-0 break-words text-right">{v}</dd>
            </div>
          ))}
        </dl>
        {t && (
          <div className="flex justify-end gap-2">
            {t.flagged && !t.reviewed_at ? (
              <Button disabled={review.isPending} onClick={() => review.mutate({ flag: false })}>
                Mark as reviewed
              </Button>
            ) : (
              <Button
                variant="secondary"
                disabled={review.isPending}
                onClick={() => review.mutate({ flag: true })}
              >
                Flag as suspicious
              </Button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
