import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CircleCheck, Info, Lock } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/app-shell";
import { EmptyState, ErrorState, ListSkeleton, Panel, StatusBadge } from "@/components/states";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/backend";
import { checkAmount, errMsg, formatDateTime, formatINR, rupeesToPaise } from "@/lib/money";
import { meQuery, settingsQuery } from "@/lib/wallet-queries";

export const Route = createFileRoute("/_authenticated/add-money")({
  head: () => ({
    meta: [{ title: "Add money — Mini Wallet" }, { name: "robots", content: "noindex" }],
  }),
  component: AddMoneyPage,
});

type Order = { order_id: string; amount_paise: number; mode: string; status: string };
const presets = [100, 500, 1000, 2000];

function AddMoneyPage() {
  const queryClient = useQueryClient();
  const me = useQuery(meQuery);
  const settings = useQuery(settingsQuery);
  const orders = useQuery({
    queryKey: ["payment-orders", "mine", me.data?.userId],
    enabled: me.data !== undefined,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payment_orders")
        .select("*")
        .eq("user_id", me.data?.userId ?? "")
        .order("created_at", { ascending: false })
        .limit(8);
      if (error) throw error;
      return data;
    },
  });
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [done, setDone] = useState<{ amount: number; reference: string } | null>(null);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["payment-orders"] });
    void queryClient.invalidateQueries({ queryKey: ["me"] });
    void queryClient.invalidateQueries({ queryKey: ["transactions"] });
    void queryClient.invalidateQueries({ queryKey: ["summary"] });
  };

  const create = useMutation({
    mutationFn: async (paise: number) => {
      const { data, error: err } = await supabase.rpc("create_payment_order", {
        _amount_paise: paise,
        _idempotency_key: crypto.randomUUID(),
      });
      if (err) throw err;
      return data as Order;
    },
    onSuccess: (o) => {
      setOrder(o);
      refresh();
    },
    onError: (e) => setError(errMsg(e)),
  });

  const confirm = useMutation({
    mutationFn: async (o: Order) => {
      const { data, error: err } = await supabase.rpc("confirm_demo_payment", {
        _order_id: o.order_id,
      });
      if (err) throw err;
      return {
        amount: o.amount_paise,
        reference: (data as { reference?: string }).reference ?? "",
      };
    },
    onSuccess: (r) => {
      setOrder(null);
      setDone(r);
      setAmount("");
      refresh();
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const cancel = useMutation({
    mutationFn: async (id: string) => {
      const { error: err } = await supabase.rpc("cancel_payment_order", { _order_id: id });
      if (err) throw err;
    },
    onSuccess: () => {
      setOrder(null);
      refresh();
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!settings.data) return;
    const paise = rupeesToPaise(amount);
    const problem = checkAmount(paise, {
      min: settings.data.min_add_paise,
      max: settings.data.max_add_paise,
    });
    setError(problem);
    if (problem || paise === null) return;
    create.mutate(paise);
  }

  const demo = settings.data?.demo_mode ?? false;
  const suspended = me.data?.profile.status === "suspended";

  return (
    <AppShell title="Add money" back>
      {done ? (
        <Panel className="text-center">
          <span className="mx-auto grid size-16 place-items-center rounded-full bg-success/15 text-success">
            <CircleCheck className="size-8" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-xl font-bold">{formatINR(done.amount)} added</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Demo credits were added to your wallet. This is not real money.
          </p>
          {done.reference && (
            <p className="mt-2 font-mono text-xs text-muted-foreground">{done.reference}</p>
          )}
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Button variant="secondary" onClick={() => setDone(null)}>
              Add more
            </Button>
            <Button asChild className="bg-gradient-primary text-white hover:opacity-90">
              <Link to="/home">Done</Link>
            </Button>
          </div>
        </Panel>
      ) : settings.isPending ? (
        <Panel>
          <ListSkeleton rows={3} />
        </Panel>
      ) : settings.isError ? (
        <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />
      ) : !demo ? (
        <Panel>
          <EmptyState
            icon={Lock}
            title="Adding real money isn't available yet"
            description="Payments are not set up yet. Real-money top-ups will open once an authorised payment provider is connected."
          />
        </Panel>
      ) : (
        <Panel>
          <div className="mb-4 flex gap-2.5 rounded-xl bg-warning/10 p-3 text-sm text-warning">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>
              Demo mode is on. You'll get demo credits to try the wallet. No real money is charged
              or stored.
            </p>
          </div>
          <form onSubmit={submit} noValidate className="space-y-4">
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
                Between {formatINR(settings.data.min_add_paise)} and{" "}
                {formatINR(settings.data.max_add_paise)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {presets.map((p) => (
                <Button
                  key={p}
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setAmount(String(p))}
                >
                  +₹{p.toLocaleString("en-IN")}
                </Button>
              ))}
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button
              type="submit"
              disabled={create.isPending || suspended}
              className="bg-gradient-primary h-12 w-full text-white hover:opacity-90"
            >
              {create.isPending ? "Creating order…" : "Continue"}
            </Button>
          </form>
        </Panel>
      )}

      <Panel className="mt-5">
        <h2 className="mb-3 text-sm font-semibold">Recent top-ups</h2>
        {orders.isPending ? (
          <ListSkeleton rows={3} />
        ) : orders.isError ? (
          <ErrorState error={orders.error} onRetry={() => void orders.refetch()} />
        ) : orders.data.length === 0 ? (
          <EmptyState title="No top-ups yet" />
        ) : (
          <ul className="divide-y">
            {orders.data.map((o) => (
              <li
                key={o.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3"
              >
                <div className="min-w-0">
                  <p className="font-mono text-sm font-medium">{formatINR(o.amount_paise)}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {formatDateTime(o.created_at)}
                    {o.failure_reason ? ` · ${o.failure_reason}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={o.status} />
                  {o.status === "created" && o.mode === "demo" && demo && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        setOrder({
                          order_id: o.id,
                          amount_paise: o.amount_paise,
                          mode: o.mode,
                          status: o.status,
                        })
                      }
                    >
                      Finish
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Dialog
        open={order !== null}
        onOpenChange={(o) => !o && !confirm.isPending && setOrder(null)}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Confirm demo top-up</DialogTitle>
            <DialogDescription>
              No real money will be charged. These credits only work inside Mini Wallet.
            </DialogDescription>
          </DialogHeader>
          <p className="rounded-2xl bg-secondary/60 py-5 text-center font-heading text-3xl font-bold">
            {order ? formatINR(order.amount_paise) : ""}
          </p>
          <DialogFooter className="grid grid-cols-2 gap-2 sm:space-x-0">
            <Button
              variant="secondary"
              disabled={confirm.isPending || cancel.isPending}
              onClick={() => order && cancel.mutate(order.order_id)}
            >
              Cancel
            </Button>
            <Button
              className="bg-gradient-primary text-white hover:opacity-90"
              disabled={confirm.isPending || cancel.isPending}
              onClick={() => order && confirm.mutate(order)}
            >
              {confirm.isPending ? "Adding…" : "Add credits"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
