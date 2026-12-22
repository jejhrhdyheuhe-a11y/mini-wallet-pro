import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { one, PageHeader, useAdminAction, useAdminRoles } from "@/components/admin";
import { EmptyState, ErrorState, ListSkeleton, Panel } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/lib/backend";
import { paiseToRupeeInput, rupeesToPaise } from "@/lib/money";
import { settingsQuery, type Role, type Settings } from "@/lib/wallet-queries";

export const Route = createFileRoute("/_authenticated/admin/settings")({
  component: AdminSettings,
});

const moneyFields = [
  ["min_transfer_paise", "Minimum transfer (₹)"],
  ["max_transfer_paise", "Maximum per transfer (₹)"],
  ["daily_transfer_limit_paise", "Daily sending limit per user (₹)"],
  ["min_add_paise", "Minimum add money (₹)"],
  ["max_add_paise", "Maximum add money (₹)"],
  ["suspicious_threshold_paise", "Flag transfers at or above (₹)"],
  ["max_admin_credit_paise", "Maximum admin wallet credit (₹)"],
] as const satisfies readonly (readonly [keyof Settings, string])[];

function LimitsForm({ settings, disabled }: { settings: Settings; disabled: boolean }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [fee, setFee] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setValues(Object.fromEntries(moneyFields.map(([k]) => [k, paiseToRupeeInput(settings[k])])));
    setFee(String(settings.transfer_fee_bps / 100));
  }, [settings]);

  const save = useAdminAction(async (changes: [string, number][]) => {
    for (const [key, value] of changes) {
      const { error: err } = await supabase.rpc("admin_update_setting", {
        _key: key,
        _value: value,
      });
      if (err) return { error: err };
    }
    return { error: null };
  }, "Settings saved");

  function submit() {
    setError(null);
    const changes: [string, number][] = [];
    for (const [key, label] of moneyFields) {
      const paise = rupeesToPaise(values[key] ?? "");
      if (paise === null) return setError(`${label}: enter a valid amount`);
      if (paise !== settings[key]) changes.push([key, paise]);
    }
    const pct = Number(fee);
    if (!/^\d{1,2}(\.\d{1,2})?$/.test(fee) || pct > 10)
      return setError("Fee must be between 0% and 10%");
    const bps = Math.round(pct * 100);
    if (bps !== settings.transfer_fee_bps) changes.push(["transfer_fee_bps", bps]);
    if (changes.length === 0) return setError("Nothing has changed");
    save.mutate(changes);
  }

  return (
    <>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        {moneyFields.map(([key, label]) => (
          <div key={key} className="space-y-1.5">
            <Label htmlFor={key}>{label}</Label>
            <Input
              id={key}
              inputMode="decimal"
              disabled={disabled}
              value={values[key] ?? ""}
              onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
            />
          </div>
        ))}
        <div className="space-y-1.5">
          <Label htmlFor="fee">Transfer fee (%)</Label>
          <Input
            id="fee"
            inputMode="decimal"
            disabled={disabled}
            value={fee}
            onChange={(e) => setFee(e.target.value)}
          />
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {!disabled && (
        <Button className="mt-4" disabled={save.isPending} onClick={submit}>
          Save limits and fees
        </Button>
      )}
    </>
  );
}

function AdminSettings() {
  const { canManage, isSuper } = useAdminRoles();
  const settings = useQuery(settingsQuery);
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Role>("support");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  const staff = useQuery({
    queryKey: ["admin", "staff"],
    queryFn: async () => {
      const [roles, invites] = await Promise.all([
        supabase
          .from("admin_roles")
          .select("id, user_id, role, created_at, profiles(full_name, handle, email)")
          .order("created_at"),
        supabase.from("admin_invites").select("*").order("created_at"),
      ]);
      if (roles.error) throw roles.error;
      if (invites.error) throw invites.error;
      return { roles: roles.data, invites: invites.data };
    },
  });

  const toggle = useAdminAction(
    (v: { key: string; value: boolean }) =>
      supabase.rpc("admin_update_setting", { _key: v.key, _value: v.value }),
    "Setting updated",
  );
  const invite = useAdminAction(
    () => supabase.rpc("admin_invite", { _email: email.trim().toLowerCase(), _role: inviteRole }),
    "Invite saved",
    () => setEmail(""),
  );
  const removeInvite = useAdminAction(
    (e: string) => supabase.rpc("admin_delete_invite", { _email: e }),
    "Invite removed",
  );
  const revoke = useAdminAction(
    (v: { user_id: string; role: Role }) =>
      supabase.rpc("admin_revoke_role", { _user_id: v.user_id, _role: v.role }),
    "Role removed",
  );
  const broadcast = useAdminAction(
    () =>
      supabase.rpc("admin_send_notification", {
        _user_id: null as never,
        _title: title.trim(),
        _body: body.trim(),
      }),
    "Announcement sent",
    () => {
      setTitle("");
      setBody("");
    },
  );

  return (
    <>
      <PageHeader title="Settings" description="Every change here is recorded in the audit log." />
      <Panel>
        <h2 className="text-sm font-semibold">Transaction limits and fees</h2>
        {settings.isPending ? (
          <ListSkeleton rows={3} />
        ) : settings.isError ? (
          <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />
        ) : (
          <LimitsForm settings={settings.data} disabled={!canManage} />
        )}
      </Panel>

      <Panel className="mt-4">
        <h2 className="text-sm font-semibold">Payment mode</h2>
        <div className="mt-2 divide-y">
          <div className="flex items-center justify-between gap-4 py-3">
            <div>
              <Label htmlFor="demo" className="text-sm font-medium">
                Demo mode
              </Label>
              <p className="text-xs text-muted-foreground">
                Add Money gives clearly labelled demo credits. No real money is charged.
              </p>
            </div>
            <Switch
              id="demo"
              checked={settings.data?.demo_mode ?? false}
              disabled={!canManage || !settings.data || toggle.isPending}
              onCheckedChange={(v) => toggle.mutate({ key: "demo_mode", value: v })}
            />
          </div>
          <div className="flex items-center justify-between gap-4 py-3">
            <div>
              <Label htmlFor="live" className="text-sm font-medium">
                Real-money payments
              </Label>
              <p className="text-xs text-muted-foreground">
                Super admins only. Keep this off until an authorised payment provider is connected
                and regulatory requirements are met.
              </p>
            </div>
            <Switch
              id="live"
              checked={settings.data?.live_payments_enabled ?? false}
              disabled={!isSuper || !settings.data || toggle.isPending}
              onCheckedChange={(v) => toggle.mutate({ key: "live_payments_enabled", value: v })}
            />
          </div>
        </div>
      </Panel>

      <Panel className="mt-4">
        <h2 className="text-sm font-semibold">Admin roles and permissions</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Support can view everything and answer tickets. Admins can also suspend accounts, handle
          adjustments and payments, and change settings. Super admins also manage roles and the
          real-money switch.
        </p>
        {staff.isPending ? (
          <ListSkeleton rows={2} />
        ) : staff.isError ? (
          <ErrorState error={staff.error} onRetry={() => void staff.refetch()} />
        ) : (
          <>
            <ul className="mt-3 divide-y">
              {staff.data.roles.map((r) => {
                const p = one(r.profiles);
                return (
                  <li
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                  >
                    <Link
                      to="/admin/users/$userId"
                      params={{ userId: r.user_id }}
                      className="min-w-0 underline-offset-4 hover:underline"
                    >
                      {p?.full_name || "User"}{" "}
                      <span className="text-muted-foreground">{p?.email}</span>
                    </Link>
                    <span className="flex items-center gap-2">
                      <span className="rounded-full bg-warning/15 px-2.5 py-0.5 text-xs font-medium capitalize text-warning">
                        {r.role.replace(/_/g, " ")}
                      </span>
                      {isSuper && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={revoke.isPending}
                          onClick={() =>
                            revoke.mutate({ user_id: r.user_id, role: r.role as Role })
                          }
                        >
                          Remove
                        </Button>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
            <h3 className="mt-4 text-sm font-medium">Pending invites</h3>
            {staff.data.invites.length === 0 ? (
              <p className="mt-1 text-sm text-muted-foreground">No pending invites.</p>
            ) : (
              <ul className="mt-1 divide-y">
                {staff.data.invites.map((i) => (
                  <li
                    key={i.email}
                    className="flex items-center justify-between gap-2 py-2.5 text-sm"
                  >
                    <span className="min-w-0 truncate">
                      {i.email}{" "}
                      <span className="capitalize text-muted-foreground">
                        · {i.role.replace(/_/g, " ")}
                      </span>
                    </span>
                    {isSuper && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={removeInvite.isPending}
                        onClick={() => removeInvite.mutate(i.email)}
                      >
                        Remove
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {isSuper ? (
              <div className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
                <Input
                  type="email"
                  aria-label="Email to invite"
                  placeholder="person@example.com"
                  maxLength={255}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <Select value={inviteRole} onValueChange={(v) => setInviteRole(v as Role)}>
                  <SelectTrigger className="w-36" aria-label="Role">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="support">Support</SelectItem>
                    <SelectItem value="admin">Admin</SelectItem>
                    <SelectItem value="super_admin">Super admin</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  disabled={invite.isPending || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())}
                  onClick={() => invite.mutate(undefined)}
                >
                  Invite
                </Button>
                <p className="text-xs text-muted-foreground sm:col-span-3">
                  The role is granted when that person signs in with this confirmed email. There is
                  no public admin signup.
                </p>
              </div>
            ) : (
              <EmptyState title="Only super admins can change roles" />
            )}
          </>
        )}
      </Panel>

      {canManage && (
        <Panel className="mt-4">
          <h2 className="text-sm font-semibold">Announcement to all users</h2>
          <div className="mt-3 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="b-title">Title</Label>
              <Input
                id="b-title"
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="b-body">Message</Label>
              <Textarea
                id="b-body"
                rows={3}
                maxLength={1000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            </div>
            <Button
              disabled={broadcast.isPending || title.trim().length < 3}
              onClick={() => broadcast.mutate(undefined)}
            >
              Send to everyone
            </Button>
          </div>
        </Panel>
      )}
    </>
  );
}
