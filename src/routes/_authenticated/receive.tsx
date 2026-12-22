import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Copy, Share2 } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/app-shell";
import { ErrorState, Panel } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { formatINR, rupeesToPaise } from "@/lib/money";
import { meQuery } from "@/lib/wallet-queries";

export const Route = createFileRoute("/_authenticated/receive")({
  head: () => ({
    meta: [{ title: "Receive money — Mini Wallet" }, { name: "robots", content: "noindex" }],
  }),
  component: ReceivePage,
});

function ReceivePage() {
  const me = useQuery(meQuery);
  const [amount, setAmount] = useState("");
  const paise = rupeesToPaise(amount);

  if (me.isError) {
    return (
      <AppShell title="Receive money" back>
        <ErrorState error={me.error} onRetry={() => void me.refetch()} />
      </AppShell>
    );
  }
  const handle = me.data?.profile.handle;
  const link = handle
    ? `${window.location.origin}/send?to=${handle}${paise ? `&amount=${paise}` : ""}`
    : "";

  async function share() {
    if (navigator.share) {
      await navigator.share({ title: "Pay me on Mini Wallet", url: link }).catch(() => undefined);
    } else {
      await navigator.clipboard.writeText(link);
      toast.success("Payment link copied");
    }
  }

  return (
    <AppShell title="Receive money" back>
      <Panel className="text-center">
        <div className="mx-auto w-fit rounded-3xl bg-white p-4">
          {handle ? (
            <QRCodeSVG value={link} size={208} level="M" title={`QR code to pay @${handle}`} />
          ) : (
            <Skeleton className="size-52" />
          )}
        </div>
        <p className="mt-4 text-lg font-bold">{me.data?.profile.full_name ?? " "}</p>
        <p className="font-mono text-sm text-muted-foreground">{handle ? `@${handle}` : " "}</p>
        {paise ? <p className="mt-2 text-sm">Requesting {formatINR(paise)}</p> : null}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Button
            variant="secondary"
            disabled={!handle}
            onClick={() => {
              void navigator.clipboard
                .writeText(`@${handle ?? ""}`)
                .then(() => toast.success("Pay ID copied"));
            }}
          >
            <Copy aria-hidden="true" /> Copy Pay ID
          </Button>
          <Button
            className="bg-gradient-primary text-white hover:opacity-90"
            disabled={!handle}
            onClick={() => void share()}
          >
            <Share2 aria-hidden="true" /> Share link
          </Button>
        </div>
      </Panel>
      <Panel className="mt-5">
        <div className="space-y-1.5">
          <Label htmlFor="req">Request a specific amount (optional)</Label>
          <Input
            id="req"
            inputMode="decimal"
            placeholder="₹ 0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            The QR code updates so the payer sees this amount filled in.
          </p>
        </div>
      </Panel>
    </AppShell>
  );
}
