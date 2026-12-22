import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Camera, ChevronRight, CreditCard, Gift, LifeBuoy, LogOut } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { AppShell, useSignOut } from "@/components/app-shell";
import { InstallAppCard } from "@/components/install-app";
import { ErrorState, ListSkeleton, Panel } from "@/components/states";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/lib/backend";
import { errMsg, formatDateTime } from "@/lib/money";
import { meQuery } from "@/lib/wallet-queries";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [{ title: "Profile and settings — Mini Wallet" }, { name: "robots", content: "noindex" }],
  }),
  component: ProfilePage,
});

const links = [
  { to: "/card", label: "Card & account details", icon: CreditCard },
  { to: "/rewards", label: "Rewards", icon: Gift },
  { to: "/support", label: "Help & support", icon: LifeBuoy },
] as const;

function ProfilePage() {
  const queryClient = useQueryClient();
  const signOut = useSignOut();
  const me = useQuery(meQuery);
  const userId = me.data?.userId ?? "";
  const profile = me.data?.profile;
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setName(profile.full_name);
      setPhone(profile.phone ?? "");
    }
  }, [profile]);

  const avatar = useQuery({
    queryKey: ["avatar", profile?.avatar_path],
    enabled: Boolean(profile?.avatar_path),
    staleTime: 30 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage
        .from("avatars")
        .createSignedUrl(profile?.avatar_path ?? "", 3600);
      if (error) throw error;
      return data.signedUrl;
    },
  });
  const logins = useQuery({
    queryKey: ["logins", userId],
    enabled: userId !== "",
    queryFn: async () => {
      const { data, error } = await supabase
        .from("login_events")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(5);
      if (error) throw error;
      return data;
    },
  });

  const update = useMutation({
    mutationFn: async (patch: {
      full_name?: string;
      phone?: string | null;
      avatar_path?: string;
      hide_balance?: boolean;
      notify_transactions?: boolean;
      notify_announcements?: boolean;
    }) => {
      const { error } = await supabase.from("profiles").update(patch).eq("id", userId);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["me"] });
      toast.success("Saved");
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const upload = useMutation({
    mutationFn: async (file: File) => {
      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type))
        throw new Error("Choose a PNG, JPG or WebP image");
      if (file.size > 2 * 1024 * 1024) throw new Error("The image must be smaller than 2 MB");
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = `${userId}/avatar-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from("avatars")
        .upload(path, file, { contentType: file.type });
      if (error) throw error;
      const old = profile?.avatar_path;
      const { error: err } = await supabase
        .from("profiles")
        .update({ avatar_path: path })
        .eq("id", userId);
      if (err) throw err;
      if (old) await supabase.storage.from("avatars").remove([old]);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["me"] });
      toast.success("Photo updated");
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const password = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.auth.updateUser({
        password: next,
        current_password: current,
      } as Parameters<typeof supabase.auth.updateUser>[0]);
      if (error) throw error;
    },
    onSuccess: () => {
      setCurrent("");
      setNext("");
      toast.success("Password changed");
    },
    onError: (e) => setPwError(errMsg(e)),
  });

  function saveProfile(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const n = name.trim();
    const p = phone.replace(/[\s-]/g, "");
    if (n.length < 2 || n.length > 80) return setFormError("Enter your name (2 to 80 characters)");
    if (p && !/^\+?[0-9]{7,15}$/.test(p))
      return setFormError("Enter a valid phone number, digits only");
    update.mutate({ full_name: n, phone: p || null });
  }

  if (me.isError) {
    return (
      <AppShell title="Profile">
        <ErrorState error={me.error} onRetry={() => void me.refetch()} />
      </AppShell>
    );
  }
  if (!profile || !me.data) {
    return (
      <AppShell title="Profile">
        <Panel>
          <ListSkeleton rows={4} />
        </Panel>
      </AppShell>
    );
  }
  const initials =
    profile.full_name
      .split(" ")
      .map((w) => w[0] ?? "")
      .join("")
      .slice(0, 2)
      .toUpperCase() || "MW";

  return (
    <AppShell title="Profile">
      <Panel>
        <div className="flex items-center gap-4">
          <div className="relative">
            <Avatar className="size-20">
              {avatar.data && <AvatarImage src={avatar.data} alt="" />}
              <AvatarFallback className="bg-gradient-primary text-xl font-bold text-white">
                {initials}
              </AvatarFallback>
            </Avatar>
            <button
              type="button"
              aria-label="Change profile photo"
              disabled={upload.isPending}
              onClick={() => fileRef.current?.click()}
              className="absolute -bottom-1 -right-1 grid size-8 place-items-center rounded-full border bg-card hover:bg-secondary"
            >
              <Camera className="size-4" aria-hidden="true" />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              aria-label="Profile photo file"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) upload.mutate(f);
                e.target.value = "";
              }}
            />
          </div>
          <div className="min-w-0">
            <p className="truncate text-lg font-bold">{profile.full_name}</p>
            <p className="truncate font-mono text-sm text-muted-foreground">@{profile.handle}</p>
            <p className="truncate text-xs text-muted-foreground">{me.data.email}</p>
          </div>
        </div>
      </Panel>

      <Panel className="mt-5">
        <h2 className="text-sm font-semibold">Personal details</h2>
        <form onSubmit={saveProfile} noValidate className="mt-3 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="p-name">Full name</Label>
            <Input
              id="p-name"
              maxLength={80}
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-phone">Phone (optional)</Label>
            <Input
              id="p-phone"
              type="tel"
              maxLength={20}
              autoComplete="tel"
              placeholder="+91"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          {formError && (
            <p role="alert" className="text-sm text-destructive">
              {formError}
            </p>
          )}
          <Button type="submit" disabled={update.isPending}>
            Save changes
          </Button>
        </form>
      </Panel>

      <Panel className="mt-5">
        <h2 className="text-sm font-semibold">Settings</h2>
        <div className="mt-2 divide-y">
          {(
            [
              [
                "hide_balance",
                "Hide balance by default",
                "Your balance stays hidden until you tap the eye.",
              ],
              [
                "notify_transactions",
                "Payment notifications",
                "Show a pop-up when money moves in or out.",
              ],
              [
                "notify_announcements",
                "Announcements",
                "Receive updates from the Mini Wallet team.",
              ],
            ] as const
          ).map(([key, label, text]) => (
            <div key={key} className="flex items-center justify-between gap-4 py-3">
              <div>
                <Label htmlFor={key} className="text-sm font-medium">
                  {label}
                </Label>
                <p className="text-xs text-muted-foreground">{text}</p>
              </div>
              <Switch
                id={key}
                checked={profile[key]}
                disabled={update.isPending}
                onCheckedChange={(v) => update.mutate({ [key]: v })}
              />
            </div>
          ))}
        </div>
      </Panel>

      <Panel className="mt-5 empty:hidden">
        <InstallAppCard />
      </Panel>

      <Panel className="mt-5">
        <h2 className="text-sm font-semibold">Change password</h2>
        <form
          noValidate
          className="mt-3 space-y-4"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            setPwError(null);
            if (!current) return setPwError("Enter your current password");
            if (next.length < 8)
              return setPwError("The new password must be at least 8 characters");
            password.mutate();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="pw-current">Current password</Label>
            <Input
              id="pw-current"
              type="password"
              autoComplete="current-password"
              maxLength={72}
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pw-new">New password</Label>
            <Input
              id="pw-new"
              type="password"
              autoComplete="new-password"
              maxLength={72}
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
          </div>
          {pwError && (
            <p role="alert" className="text-sm text-destructive">
              {pwError}
            </p>
          )}
          <Button type="submit" variant="secondary" disabled={password.isPending}>
            Update password
          </Button>
        </form>
      </Panel>

      <Panel className="mt-5">
        <h2 className="text-sm font-semibold">Recent sign-ins</h2>
        {logins.data && logins.data.length > 0 ? (
          <ul className="mt-2 divide-y text-sm">
            {logins.data.map((l) => (
              <li key={l.id} className="py-2.5">
                <p>{formatDateTime(l.created_at)}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {l.user_agent ?? "Unknown device"}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">
            {logins.isPending ? "Loading…" : "No sign-ins recorded yet."}
          </p>
        )}
      </Panel>

      <Panel className="mt-5 p-2 sm:p-2">
        {links.map((l) => (
          <Link
            key={l.to}
            to={l.to}
            className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium hover:bg-secondary"
          >
            <l.icon className="size-4.5 text-muted-foreground" aria-hidden="true" />
            <span className="flex-1">{l.label}</span>
            <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
          </Link>
        ))}
        <button
          type="button"
          onClick={() => void signOut()}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-destructive hover:bg-secondary"
        >
          <LogOut className="size-4.5" aria-hidden="true" /> Sign out
        </button>
      </Panel>
    </AppShell>
  );
}
