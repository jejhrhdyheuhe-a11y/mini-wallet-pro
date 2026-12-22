import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";

import { PageHeader, ReasonDialog, useAdminAction, useAdminRoles } from "@/components/admin";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/lib/backend";
import { formatDateTime, formatINR, rupeesToPaise } from "@/lib/money";
import type { Role } from "@/lib/wallet-queries";

export const Route = createFileRoute("/_authenticated/admin/users/$userId")({
  component: AdminUserDetail,
});

function AdminUserDetail() {
  const { userId } = Route.useParams();
  const { canManage, isSuper } = useAdminRoles();
  const [statusOpen, setStatusOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [notifyOpen, setNotifyOpen] = useState(false);
  const [direction, setDirection] = useState("credit");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [role, setRole] = useState<Role>("support");

  const detail = useQuery({
    queryKey: ["admin", "user", userId],
    queryFn: async () => {
      const [p, w, r, t, l, logins] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
        supabase.from("wallets").select("*").eq("user_id", userId).maybeSingle(),
        supabase.from("admin_roles").select("role").eq("user_id", userId),
        supabase
          .from("transactions")
          .select("*")
          .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
          .order("created_at", { ascending: false })
          .limit(15),
        supabase
          .from("wallet_ledger")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(15),
        supabase
          .from("login_events")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(8),
      ]);
      for (const x of [p, w, r, t, l, logins]) if (x.error) throw x.error;
      return {
        profile: p.data,
        wallet: w.data,
        roles: (r.data ?? []).map((x) => x.role as Role),
        txns: t.data ?? [],
        ledger: l.data ?? [],
        logins: logins.data ?? [],
      };
    },
  });

  const setStatus = useAdminAction(
    (v: { status: string; reason: string }) =>
      supabase.rpc("admin_set_user_status", {
        _user_id: userId,
        _status: v.status,
        _reason: v.reason,
      }),
    "Account status updated",
    () => setStatusOpen(false),
  );
  const adjust = useAdminAction(
    (v: { paise: number }) =>
      supabase.rpc("admin_request_adjustment", {
        _user_id: userId,
        _direction: direction,
        _amount_paise: v.paise,
        _reason: reason.trim(),
      }),
    "Adjustment request created. It needs review before the balance changes.",
    () => {
      setAdjustOpen(false);
      setAmount("");
      setReason("");
    },
  );
  const notify = useAdminAction(
    () =>
      supabase.rpc("admin_send_notification", {
        _user_id: userId,
        _title: title.trim(),
        _body: body.trim(),
      }),
    "Notification sent",
    () => {
      setNotifyOpen(false);
      setTitle("");
      setBody("");
    },
  );
  const grant = useAdminAction(
    (r: Role) => supabase.rpc("admin_grant_role", { _user_id: userId, _role: r }),
    "Role granted",
  );
  const revoke = useAdminAction(
    (r: Role) => supabase.rpc("admin_revoke_role", { _user_id: userId, _role: r }),
    "Role removed",
  );

  if (detail.isPending) return <ListSkeleton rows={6} />;
  if (detail.isError)
    return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;
  const { profile, wallet, roles, txns, ledger, logins } = detail.data;
  if (!profile)
    return (
      <EmptyState
        title="User not found"
        action={
          <Button asChild variant="secondary">
            <Link to="/admin/users">Back to users</Link>
          </Button>
        }
      />
    );
  const suspended = profile.status === "suspended";
  const paise = rupeesToPaise(amount);

  return (
    <>
      <Link
        to="/admin/users"
        className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> All users
      </Link>
      <PageHeader
        title={profile.full_name || "Unnamed user"}
        description={`@${profile.handle} · ${profile.email ?? "no email"}`}
      >
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => setNotifyOpen(true)}>
              Send notification
            </Button>
            <Button asChild size="sm" className="bg-gradient-primary text-white hover:opacity-90">
              <Link to="/admin/credit" search={{ user: userId }}>
                Credit wallet
              </Link>
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setAdjustOpen(true)}>
              Request adjustment
            </Button>
            <Button
              variant={suspended ? "default" : "destructive"}
              size="sm"
              onClick={() => setStatusOpen(true)}
            >
              {suspended ? "Activate account" : "Suspend account"}
            </Button>
          </div>
        )}
      </PageHeader>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel>
          <p className="text-xs text-muted-foreground">Wallet balance</p>
          <p className="mt-1 font-heading text-2xl font-bold">
            {formatINR(wallet?.balance_paise ?? 0)}
          </p>
          <p className="mt-2 font-mono text-xs text-muted-foreground">{wallet?.id}</p>
        </Panel>
        <Panel>
          <p className="text-xs text-muted-foreground">Account status</p>
          <div className="mt-2">
            <StatusBadge status={profile.status} />
          </div>
          {profile.status_reason && (
            <p className="mt-2 text-sm text-muted-foreground">{profile.status_reason}</p>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            Joined {formatDateTime(profile.created_at)}
          </p>
          <p className="text-xs text-muted-foreground">Phone: {profile.phone ?? "not provided"}</p>
        </Panel>
        <Panel>
          <p className="text-xs text-muted-foreground">Staff roles</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {roles.length === 0 && <span className="text-sm text-muted-foreground">None</span>}
            {roles.map((r) => (
              <span
                key={r}
                className="inline-flex items-center gap-1.5 rounded-full bg-warning/15 px-2.5 py-0.5 text-xs font-medium capitalize text-warning"
              >
                {r.replace(/_/g, " ")}
                {isSuper && (
                  <button
                    type="button"
                    aria-label={`Remove ${r} role`}
                    className="hover:text-foreground"
                    onClick={() => revoke.mutate(r)}
                  >
                    ×
                  </button>
                )}
              </span>
            ))}
          </div>
          {isSuper && (
            <div className="mt-3 flex gap-2">
              <Select value={role} onValueChange={(v) => setRole(v as Role)}>
                <SelectTrigger className="w-36" aria-label="Role to grant">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="support">Support</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                  <SelectItem value="super_admin">Super admin</SelectItem>
                </SelectContent>
              </Select>
              <Button
                size="sm"
                variant="secondary"
                disabled={grant.isPending}
                onClick={() => grant.mutate(role)}
              >
                Grant
              </Button>
            </div>
          )}
        </Panel>
      </div>

      <Panel className="mt-4">
        <h2 className="mb-2 text-sm font-semibold">Recent transactions</h2>
        {txns.length === 0 ? (
          <EmptyState title="No transactions" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>From</TableHead>
                <TableHead>To</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {txns.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="font-mono text-xs">{t.reference}</TableCell>
                  <TableCell className="capitalize">{t.type.replace(/_/g, " ")}</TableCell>
                  <TableCell>{t.sender_name || "—"}</TableCell>
                  <TableCell>{t.receiver_name || "—"}</TableCell>
                  <TableCell className="text-right font-mono">
                    {t.receiver_id === userId ? "+" : "−"}
                    {formatINR(t.amount_paise)}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={t.status} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm">
                    {formatDateTime(t.created_at)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel>
          <h2 className="mb-2 text-sm font-semibold">Wallet ledger</h2>
          {ledger.length === 0 ? (
            <EmptyState title="No ledger entries" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Entry</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Balance after</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ledger.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell>
                      <div className="text-sm">{l.description}</div>
                      <div className="text-xs text-muted-foreground">
                        {formatDateTime(l.created_at)}
                      </div>
                    </TableCell>
                    <TableCell
                      className={`text-right font-mono ${l.direction === "credit" ? "text-success" : ""}`}
                    >
                      {l.direction === "credit" ? "+" : "−"}
                      {formatINR(l.amount_paise)}
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {formatINR(l.balance_after_paise)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Panel>
        <Panel>
          <h2 className="mb-2 text-sm font-semibold">Sign-in activity</h2>
          {logins.length === 0 ? (
            <EmptyState title="No sign-ins recorded" />
          ) : (
            <ul className="divide-y text-sm">
              {logins.map((l) => (
                <li key={l.id} className="py-2.5">
                  <p>{formatDateTime(l.created_at)}</p>
                  <p className="break-words text-xs text-muted-foreground">
                    {l.user_agent ?? "Unknown device"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <ReasonDialog
        open={statusOpen}
        title={suspended ? "Activate this account?" : "Suspend this account?"}
        description={
          suspended
            ? "The user will be able to send and add money again."
            : "The user will not be able to send or add money. They will be notified with your reason."
        }
        confirmLabel={suspended ? "Activate" : "Suspend"}
        destructive={!suspended}
        pending={setStatus.isPending}
        onClose={() => setStatusOpen(false)}
        onConfirm={(r) =>
          setStatus.mutate({ status: suspended ? "active" : "suspended", reason: r })
        }
      />

      <Dialog open={adjustOpen} onOpenChange={setAdjustOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Request a balance adjustment</DialogTitle>
            <DialogDescription>
              The balance does not change until the request is approved. Approval writes a ledger
              entry, an audit log entry and notifies the user.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="adj-dir">Type</Label>
              <Select value={direction} onValueChange={setDirection}>
                <SelectTrigger id="adj-dir">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="credit">Credit (add to wallet)</SelectItem>
                  <SelectItem value="debit">Debit (remove from wallet)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="adj-amount">Amount (₹)</Label>
              <Input
                id="adj-amount"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="adj-reason">Reason</Label>
              <Textarea
                id="adj-reason"
                rows={3}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setAdjustOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={adjust.isPending || !paise || reason.trim().length < 5}
              onClick={() => paise && adjust.mutate({ paise })}
            >
              Create request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={notifyOpen} onOpenChange={setNotifyOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Send a notification</DialogTitle>
            <DialogDescription>It appears in this user's notifications.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="n-title">Title</Label>
              <Input
                id="n-title"
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="n-body">Message</Label>
              <Textarea
                id="n-body"
                rows={3}
                maxLength={1000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setNotifyOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={notify.isPending || title.trim().length < 3}
              onClick={() => notify.mutate(undefined)}
            >
              Send
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
