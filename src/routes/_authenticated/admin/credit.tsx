import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CircleCheck, Copy, Lock, Search, UserRound, X } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { one, PageHeader, useAdminRoles } from "@/components/admin";
import { EmptyState, ErrorState, ListSkeleton, Panel, StatusBadge } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  isUuid,
  readCreditResult,
  validateCredit,
  type CreditErrors,
  type CreditInput,
  type CreditReceipt,
} from "@/lib/admin-credit";
import { supabase } from "@/lib/backend";
import { errMsg, formatDateTime, formatINR } from "@/lib/money";
import { safeSearch, settingsQuery } from "@/lib/wallet-queries";

type CreditSearch = { user?: string };

export const Route = createFileRoute("/_authenticated/admin/credit")({
  validateSearch: (s: Record<string, unknown>): CreditSearch => {
    const user = s["user"];
    return typeof user === "string" && isUuid(user) ? { user } : {};
  },
  component: AdminCredit,
});

const USER_COLUMNS =
  "id, full_name, handle, email, status, created_at, last_seen_at, wallets(balance_paise)";

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 text-sm">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className={`min-w-0 break-words text-right ${mono ? "font-mono text-xs" : ""}`}>
        {value}
      </dd>
    </div>
  );
}

function AdminCredit() {
  const { canManage } = useAdminRoles();
  const { userId: adminId } = Route.useRouteContext();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const settings = useQuery(settingsQuery);

  const [text, setText] = useState("");
  const [term, setTerm] = useState("");
  const [amount, setAmount] = useState("");
  const [senderName, setSenderName] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<CreditErrors>({});
  const [review, setReview] = useState<CreditInput | null>(null);
  const [receipt, setReceipt] = useState<CreditReceipt | null>(null);
  // One key per reviewed request: a retry or a double click reuses it, so the wallet is credited once.
  const requestKey = useRef("");

  const selectedId = search.user ?? "";
  const maxPaise = settings.data?.max_admin_credit_paise ?? 10_000_000;

  const results = useQuery({
    queryKey: ["admin", "credit-search", term],
    enabled: term !== "" && selectedId === "",
    queryFn: async () => {
      let q = supabase.from("profiles").select(USER_COLUMNS);
      q = isUuid(term)
        ? q.eq("id", term)
        : q.or(`full_name.ilike.%${term}%,handle.ilike.%${term}%,email.ilike.%${term}%`);
      const { data, error } = await q.order("full_name").order("id").limit(8);
      if (error) throw error;
      return data;
    },
  });

  const selected = useQuery({
    queryKey: ["admin", "credit-user", selectedId],
    enabled: selectedId !== "",
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select(USER_COLUMNS)
        .eq("id", selectedId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const credit = useMutation({
    mutationFn: async (input: CreditInput) => {
      const key = requestKey.current;
      const { data, error } = await supabase.rpc("admin_credit_wallet", {
        _user_id: selectedId,
        _amount_paise: input.paise,
        _sender_name: input.senderName,
        _reason: input.reason,
        _idempotency_key: key,
      });
      if (error) throw error;
      const result = readCreditResult(data, input);
      // Confirm against the stored record, so the reference shown is the one the user will see.
      const { data: txn } = await supabase
        .from("transactions")
        .select("id, reference, status, created_at, sender_name, amount_paise")
        .eq("initiated_by", adminId)
        .eq("idempotency_key", key)
        .maybeSingle();
      if (txn) {
        result.transactionId = txn.id;
        result.reference = txn.reference;
        result.status = txn.status;
        result.createdAt = txn.created_at;
        result.senderName = txn.sender_name || result.senderName;
        result.amountPaise = txn.amount_paise;
      }
      if (result.balancePaise === null) {
        const { data: w } = await supabase
          .from("wallets")
          .select("balance_paise")
          .eq("user_id", selectedId)
          .maybeSingle();
        result.balancePaise = w?.balance_paise ?? null;
      }
      return result;
    },
    onSuccess: (r) => {
      setReceipt(r);
      setReview(null);
      void queryClient.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  function pick(id: string) {
    setReceipt(null);
    setReview(null);
    void navigate({ to: ".", search: { user: id } });
  }

  function startOver(keepUser: boolean) {
    setReceipt(null);
    setReview(null);
    setAmount("");
    setReason("");
    setErrors({});
    if (!keepUser) {
      setSenderName("");
      void navigate({ to: ".", search: {} });
    }
  }

  function toReview(e: FormEvent) {
    e.preventDefault();
    const r = validateCredit({ amount, senderName, reason }, maxPaise);
    if (!r.ok) return setErrors(r.errors);
    setErrors({});
    requestKey.current = crypto.randomUUID();
    setReview(r.value);
  }

  if (!canManage) {
    return (
      <>
        <PageHeader title="Admin Wallet Credit" description="Send money to a user's wallet." />
        <Panel>
          <EmptyState
            icon={Lock}
            title="Only admins can credit wallets"
            description="Your support role can view accounts and answer tickets, but cannot move money."
          />
        </Panel>
      </>
    );
  }

  const user = selected.data;
  const balance = one(user?.wallets)?.balance_paise ?? 0;
  const isSelf = selectedId === adminId;
  const blocked = !user || user.status !== "active" || isSelf;

  return (
    <>
      <PageHeader
        title="Admin Wallet Credit"
        description="Send money to a user's wallet under a sender name they will recognise."
      />

      {receipt && user ? (
        <Panel className="mx-auto max-w-xl">
          <div className="text-center">
            <span className="mx-auto grid size-16 place-items-center rounded-full bg-success/15 text-success">
              <CircleCheck className="size-8" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-xl font-bold">{formatINR(receipt.amountPaise)} credited</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {user.full_name || `@${user.handle}`} sees “{receipt.senderName} sent you{" "}
              {formatINR(receipt.amountPaise)}”.
            </p>
            {receipt.duplicate && (
              <p className="mt-2 text-xs text-warning">
                This request had already been processed. The wallet was credited once.
              </p>
            )}
          </div>
          <dl className="mt-5 divide-y">
            <Row label="Transaction reference" value={receipt.reference || "—"} mono />
            <Row label="Status" value={receipt.status} />
            <Row label="Credited to" value={`${user.full_name} · @${user.handle}`} />
            <Row label="Sender name shown" value={receipt.senderName} />
            <Row label="Reason" value={receipt.reason} />
            <Row label="Date and time" value={formatDateTime(receipt.createdAt)} />
            {receipt.balancePaise !== null && (
              <Row label="Updated wallet balance" value={formatINR(receipt.balancePaise)} />
            )}
          </dl>
          <div className="mt-5 grid gap-2 sm:grid-cols-3">
            <Button
              variant="secondary"
              disabled={!receipt.reference}
              onClick={() => {
                void navigator.clipboard
                  .writeText(receipt.reference)
                  .then(() => toast.success("Reference copied"));
              }}
            >
              <Copy aria-hidden="true" /> Copy reference
            </Button>
            <Button variant="secondary" onClick={() => startOver(true)}>
              Credit again
            </Button>
            <Button
              className="bg-gradient-primary text-white hover:opacity-90"
              onClick={() => startOver(false)}
            >
              Choose another user
            </Button>
          </div>
        </Panel>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <Panel>
            <h2 className="text-sm font-semibold">1. Choose a user</h2>
            {selectedId === "" ? (
              <>
                <form
                  role="search"
                  className="mt-3 flex gap-2"
                  onSubmit={(e: FormEvent) => {
                    e.preventDefault();
                    setTerm(isUuid(text) ? text.trim() : safeSearch(text.replace(/^@+/, "")));
                  }}
                >
                  <div className="relative min-w-0 flex-1">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      aria-label="Search users"
                      placeholder="Email, name, @handle or user ID"
                      className="pl-9"
                      maxLength={60}
                      autoCapitalize="none"
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                    />
                  </div>
                  <Button type="submit" variant="secondary" disabled={text.trim().length < 2}>
                    Search
                  </Button>
                </form>
                <div className="mt-3">
                  {term === "" ? (
                    <EmptyState
                      icon={UserRound}
                      title="Find the person to credit"
                      description="Search by email, name, Pay ID handle or user ID."
                    />
                  ) : results.isPending ? (
                    <ListSkeleton rows={3} />
                  ) : results.isError ? (
                    <ErrorState error={results.error} onRetry={() => void results.refetch()} />
                  ) : results.data.length === 0 ? (
                    <EmptyState
                      title="No users found"
                      description="Check the spelling and try again."
                    />
                  ) : (
                    <ul className="divide-y">
                      {results.data.map((u) => (
                        <li key={u.id}>
                          <button
                            type="button"
                            onClick={() => pick(u.id)}
                            className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-2 py-3 text-left transition-colors hover:bg-secondary/60"
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-medium">
                                {u.full_name || "Unnamed user"}
                              </span>
                              <span className="block truncate text-xs text-muted-foreground">
                                @{u.handle} · {u.email ?? "no email"}
                              </span>
                            </span>
                            <StatusBadge status={u.status} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            ) : selected.isPending ? (
              <div className="mt-3">
                <ListSkeleton rows={2} />
              </div>
            ) : selected.isError ? (
              <ErrorState error={selected.error} onRetry={() => void selected.refetch()} />
            ) : !user ? (
              <EmptyState
                title="User not found"
                action={
                  <Button variant="secondary" size="sm" onClick={() => startOver(false)}>
                    Search again
                  </Button>
                }
              />
            ) : (
              <div className="mt-3">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold">
                      {user.full_name || "Unnamed user"}
                    </p>
                    <p className="truncate font-mono text-xs text-muted-foreground">
                      @{user.handle}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={credit.isPending}
                    onClick={() => startOver(false)}
                  >
                    <X aria-hidden="true" /> Change
                  </Button>
                </div>
                <div className="mt-4 rounded-2xl bg-secondary/60 p-4">
                  <p className="text-xs text-muted-foreground">Current wallet balance</p>
                  <p className="mt-1 font-heading text-2xl font-bold" data-testid="credit-balance">
                    {formatINR(balance)}
                  </p>
                </div>
                <dl className="mt-2 divide-y">
                  <Row label="Email" value={user.email ?? "—"} />
                  <div className="flex items-center justify-between gap-4 py-2.5 text-sm">
                    <dt className="text-muted-foreground">Account status</dt>
                    <dd>
                      <StatusBadge status={user.status} />
                    </dd>
                  </div>
                  <Row label="Joined" value={formatDateTime(user.created_at)} />
                  <Row
                    label="Last seen"
                    value={user.last_seen_at ? formatDateTime(user.last_seen_at) : "Never"}
                  />
                  <Row label="User ID" value={user.id} mono />
                </dl>
                <Link
                  to="/admin/users/$userId"
                  params={{ userId: user.id }}
                  className="mt-2 inline-block text-xs text-muted-foreground underline-offset-4 hover:underline"
                >
                  Open full account
                </Link>
              </div>
            )}
          </Panel>

          <Panel>
            {review && user ? (
              <>
                <h2 className="text-sm font-semibold">3. Review and confirm</h2>
                <div className="mt-3 rounded-2xl bg-secondary/60 p-5 text-center">
                  <p className="font-heading text-3xl font-bold text-success">
                    +{formatINR(review.paise)}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    “{review.senderName} sent you {formatINR(review.paise)}”
                  </p>
                </div>
                <dl className="mt-3 divide-y">
                  <Row label="To" value={`${user.full_name} · @${user.handle}`} />
                  <Row label="Sender name" value={review.senderName} />
                  <Row label="Reason" value={review.reason} />
                  <Row label="Balance now" value={formatINR(balance)} />
                  <Row label="Balance after" value={formatINR(balance + review.paise)} />
                </dl>
                <p className="mt-3 text-xs text-muted-foreground">
                  This is final. The credit is written to the permanent ledger and the audit log,
                  and the user is notified straight away.
                </p>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <Button
                    variant="secondary"
                    disabled={credit.isPending}
                    onClick={() => setReview(null)}
                  >
                    Back
                  </Button>
                  <Button
                    className="bg-gradient-primary text-white hover:opacity-90"
                    disabled={credit.isPending}
                    onClick={() => credit.mutate(review)}
                  >
                    {credit.isPending ? "Crediting…" : `Credit ${formatINR(review.paise)}`}
                  </Button>
                </div>
              </>
            ) : (
              <>
                <h2 className="text-sm font-semibold">2. Credit details</h2>
                {user && user.status !== "active" && (
                  <p role="alert" className="mt-3 rounded-xl bg-destructive/15 p-3 text-sm">
                    This account is suspended and cannot receive credit.
                  </p>
                )}
                {user && isSelf && (
                  <p role="alert" className="mt-3 rounded-xl bg-destructive/15 p-3 text-sm">
                    You cannot credit your own wallet.
                  </p>
                )}
                <form onSubmit={toReview} noValidate className="mt-3 space-y-4">
                  <fieldset disabled={blocked} className="space-y-4 disabled:opacity-60">
                    <div className="space-y-1.5">
                      <Label htmlFor="credit-amount">Amount (₹)</Label>
                      <Input
                        id="credit-amount"
                        inputMode="decimal"
                        placeholder="0"
                        className="h-14 font-heading text-2xl font-bold"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        aria-invalid={errors.amount ? true : undefined}
                        aria-describedby="credit-amount-help"
                      />
                      <p
                        id="credit-amount-help"
                        role={errors.amount ? "alert" : undefined}
                        className={`text-xs ${errors.amount ? "text-destructive" : "text-muted-foreground"}`}
                      >
                        {errors.amount ?? `Up to ${formatINR(maxPaise)} per credit`}
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="credit-sender">Sender or company name</Label>
                      <Input
                        id="credit-sender"
                        placeholder="Amazon"
                        maxLength={60}
                        value={senderName}
                        onChange={(e) => setSenderName(e.target.value)}
                        aria-invalid={errors.senderName ? true : undefined}
                        aria-describedby="credit-sender-help"
                      />
                      <p
                        id="credit-sender-help"
                        role={errors.senderName ? "alert" : undefined}
                        className={`text-xs ${errors.senderName ? "text-destructive" : "text-muted-foreground"}`}
                      >
                        {errors.senderName ?? "Shown to the user as who sent the money."}
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="credit-reason">Reason or message</Label>
                      <Textarea
                        id="credit-reason"
                        rows={3}
                        maxLength={140}
                        placeholder="Amazon Reward"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        aria-invalid={errors.reason ? true : undefined}
                        aria-describedby="credit-reason-help"
                      />
                      <p
                        id="credit-reason-help"
                        role={errors.reason ? "alert" : undefined}
                        className={`text-xs ${errors.reason ? "text-destructive" : "text-muted-foreground"}`}
                      >
                        {errors.reason ?? `${reason.trim().length}/140 · shown on the receipt`}
                      </p>
                    </div>
                    <Button
                      type="submit"
                      className="bg-gradient-primary h-12 w-full text-white hover:opacity-90"
                    >
                      Review credit
                    </Button>
                  </fieldset>
                  {!user && <p className="text-xs text-muted-foreground">Choose a user first.</p>}
                </form>
              </>
            )}
          </Panel>
        </div>
      )}
    </>
  );
}
