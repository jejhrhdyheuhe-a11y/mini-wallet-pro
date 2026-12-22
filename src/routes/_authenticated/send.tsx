import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CircleCheck, CircleX, ScanLine, UserCheck } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import { AppShell } from "@/components/app-shell";
import { Panel } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { supabase } from "@/lib/backend";
import {
  checkAmount,
  errMsg,
  feePaise,
  formatINR,
  normaliseHandle,
  paiseToRupeeInput,
  rupeesToPaise,
} from "@/lib/money";
import { meQuery, settingsQuery } from "@/lib/wallet-queries";

type SendSearch = { to?: string; amount?: number };

export const Route = createFileRoute("/_authenticated/send")({
  validateSearch: (s: Record<string, unknown>): SendSearch => {
    const out: SendSearch = {};
    const to = s["to"];
    const amount = Number(s["amount"]);
    if (typeof to === "string" && to) out.to = to.slice(0, 40);
    if (Number.isSafeInteger(amount) && amount > 0) out.amount = amount;
    return out;
  },
  head: () => ({
    meta: [{ title: "Send money — Mini Wallet" }, { name: "robots", content: "noindex" }],
  }),
  component: SendPage,
});

function useDebounced(value: string, ms: number): string {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

type Recipient = { id: string; full_name: string; handle: string };
type Review = { recipient: Recipient; paise: number; fee: number; key: string };
type Result = { ok: boolean; message: string; reference: string; status: string };

function SendPage() {
  const search = Route.useSearch();
  const queryClient = useQueryClient();
  const me = useQuery(meQuery);
  const settings = useQuery(settingsQuery);
  const [handle, setHandle] = useState(search.to ?? "");
  const [amount, setAmount] = useState(search.amount ? paiseToRupeeInput(search.amount) : "");
  const [note, setNote] = useState("");
  const [category, setCategory] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [result, setResult] = useState<(Result & { review: Review }) | null>(null);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const term = useDebounced(normaliseHandle(handle), 250);
  // Suggestions are a convenience; the recipient is always re-checked before the review step.
  const suggestions = useQuery({
    queryKey: ["recipients", term],
    enabled: suggestOpen && term.length >= 2,
    staleTime: 30_000,
    retry: false,
    queryFn: async () => {
      const { data, error: err } = await supabase.rpc("search_recipients", { _q: term });
      if (err) return [];
      return data;
    },
  });

  const lookup = useMutation({
    mutationFn: async (paise: number) => {
      const { data, error: err } = await supabase.rpc("lookup_recipient", {
        _handle: normaliseHandle(handle),
      });
      if (err) throw err;
      const recipient = data[0];
      if (!recipient) throw new Error("No one found with that Pay ID");
      return { recipient, paise };
    },
    onSuccess: ({ recipient, paise }) =>
      setReview({
        recipient,
        paise,
        fee: feePaise(paise, settings.data?.transfer_fee_bps ?? 0),
        key: crypto.randomUUID(),
      }),
    onError: (e) => setError(errMsg(e)),
  });

  const send = useMutation({
    mutationFn: async (r: Review) => {
      // The same key is reused if this request is retried, so the money can only move once.
      const { data, error: err } = await supabase.rpc("transfer_money", {
        _receiver_handle: r.recipient.handle,
        _amount_paise: r.paise,
        _note: note.trim(),
        _category: (category || null) as never,
        _idempotency_key: r.key,
      });
      if (err) throw err;
      return { ...(data as Result), review: r };
    },
    onSuccess: (r) => {
      setResult(r);
      setReview(null);
      void queryClient.invalidateQueries({ queryKey: ["me"] });
      void queryClient.invalidateQueries({ queryKey: ["transactions"] });
      void queryClient.invalidateQueries({ queryKey: ["summary"] });
    },
    onError: (e) => setError(errMsg(e)),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!settings.data || !me.data) return;
    if (!/^[a-z0-9_.]{3,30}$/.test(normaliseHandle(handle)))
      return setError("Enter a valid Pay ID, like @name");
    const paise = rupeesToPaise(amount);
    const problem = checkAmount(paise, {
      min: settings.data.min_transfer_paise,
      max: settings.data.max_transfer_paise,
    });
    if (problem || paise === null) return setError(problem);
    const total = paise + feePaise(paise, settings.data.transfer_fee_bps);
    if (total > me.data.wallet.balance_paise) {
      return setError(`Not enough balance. You need ${formatINR(total)} including the fee.`);
    }
    lookup.mutate(paise);
  }

  function reset() {
    setResult(null);
    setHandle("");
    setAmount("");
    setNote("");
    setCategory("");
    setError(null);
  }

  if (result) {
    const Icon = result.ok ? CircleCheck : CircleX;
    return (
      <AppShell title="Send money" back>
        <Panel className="text-center">
          <span
            className={`mx-auto grid size-16 place-items-center rounded-full ${result.ok ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive"}`}
          >
            <Icon className="size-8" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-xl font-bold">
            {result.ok ? `${formatINR(result.review.paise)} sent` : "Payment failed"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {result.ok
              ? `To ${result.review.recipient.full_name} (@${result.review.recipient.handle})`
              : result.message}
          </p>
          <p className="mt-2 font-mono text-xs text-muted-foreground">{result.reference}</p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Button variant="secondary" onClick={reset}>
              Send again
            </Button>
            <Button asChild className="bg-gradient-primary text-white hover:opacity-90">
              <Link to="/transactions">View history</Link>
            </Button>
          </div>
        </Panel>
      </AppShell>
    );
  }

  if (review) {
    return (
      <AppShell title="Review payment" back>
        <Panel>
          <div className="flex items-center gap-3">
            <span className="grid size-12 place-items-center rounded-full bg-primary/20 text-primary-foreground">
              <UserCheck className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate font-semibold">{review.recipient.full_name}</p>
              <p className="truncate font-mono text-xs text-muted-foreground">
                @{review.recipient.handle}
              </p>
            </div>
          </div>
          <dl className="mt-5 divide-y text-sm">
            <div className="flex justify-between py-2.5">
              <dt className="text-muted-foreground">Amount</dt>
              <dd className="font-mono">{formatINR(review.paise)}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-muted-foreground">Fee</dt>
              <dd className="font-mono">{formatINR(review.fee)}</dd>
            </div>
            <div className="flex justify-between py-2.5 font-semibold">
              <dt>You pay</dt>
              <dd className="font-mono">{formatINR(review.paise + review.fee)}</dd>
            </div>
            {note.trim() && (
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-muted-foreground">Note</dt>
                <dd className="min-w-0 break-words text-right">{note.trim()}</dd>
              </div>
            )}
          </dl>
          {error && (
            <p role="alert" className="mt-3 text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Button variant="secondary" disabled={send.isPending} onClick={() => setReview(null)}>
              Back
            </Button>
            <Button
              className="bg-gradient-primary text-white hover:opacity-90"
              disabled={send.isPending}
              onClick={() => send.mutate(review)}
            >
              {send.isPending ? "Sending…" : `Pay ${formatINR(review.paise + review.fee)}`}
            </Button>
          </div>
        </Panel>
      </AppShell>
    );
  }

  const feeBps = settings.data?.transfer_fee_bps ?? 0;
  return (
    <AppShell title="Send money" back>
      <Panel>
        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="payid">Pay ID</Label>
            <div className="flex gap-2">
              <Input
                id="payid"
                placeholder="@name"
                autoCapitalize="none"
                autoCorrect="off"
                maxLength={40}
                value={handle}
                onChange={(e) => {
                  setHandle(e.target.value);
                  setSuggestOpen(true);
                }}
                aria-describedby="payid-help"
              />
              <Button
                asChild
                type="button"
                variant="secondary"
                size="icon"
                aria-label="Scan a QR code"
              >
                <Link to="/scan">
                  <ScanLine aria-hidden="true" />
                </Link>
              </Button>
            </div>
            <p id="payid-help" className="text-xs text-muted-foreground">
              Type a Pay ID or the start of a name.
            </p>
          </div>
          {suggestOpen && (suggestions.data?.length ?? 0) > 0 && (
            <ul aria-label="Matching people" className="-mt-2 divide-y rounded-xl border bg-card">
              {suggestions.data?.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    className="grid w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-3 px-3 py-2.5 text-left hover:bg-secondary/60"
                    onClick={() => {
                      setHandle(`@${r.handle}`);
                      setSuggestOpen(false);
                    }}
                  >
                    <span className="grid size-9 place-items-center rounded-full bg-primary/20 text-primary-foreground">
                      <UserCheck className="size-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{r.full_name}</span>
                      <span className="block truncate font-mono text-xs text-muted-foreground">
                        @{r.handle}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="amount">Amount (₹)</Label>
            <Input
              id="amount"
              inputMode="decimal"
              placeholder="0"
              className="h-14 font-heading text-2xl font-bold"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              aria-describedby="amount-help"
            />
            <p id="amount-help" className="text-xs text-muted-foreground">
              Balance {me.data ? formatINR(me.data.wallet.balance_paise) : "…"}
              {feeBps > 0 ? ` · ${feeBps / 100}% fee applies` : " · No fee"}
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="note">Note (optional)</Label>
            <Input
              id="note"
              maxLength={140}
              placeholder="What's it for?"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label id="cat-label">Is this a need or a want? (optional)</Label>
            <ToggleGroup
              type="single"
              variant="outline"
              aria-labelledby="cat-label"
              value={category}
              onValueChange={setCategory}
              className="justify-start"
            >
              <ToggleGroupItem value="needs">Need</ToggleGroupItem>
              <ToggleGroupItem value="wants">Want</ToggleGroupItem>
            </ToggleGroup>
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button
            type="submit"
            disabled={
              lookup.isPending ||
              !settings.data ||
              !me.data ||
              me.data.profile.status === "suspended"
            }
            className="bg-gradient-primary h-12 w-full text-white hover:opacity-90"
          >
            {lookup.isPending ? "Checking…" : "Continue"}
          </Button>
        </form>
      </Panel>
    </AppShell>
  );
}
