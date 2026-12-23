import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import {
  ArrowLeft,
  Bell,
  ChartPie,
  CreditCard,
  Gift,
  History,
  Home,
  LifeBuoy,
  LogOut,
  Plus,
  QrCode,
  ScanLine,
  Send,
  ShieldCheck,
  User,
} from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { toast } from "sonner";

import { Logo } from "@/components/logo";
import { supabase } from "@/lib/backend";
import { cn } from "@/lib/utils";
import { meQuery, unreadCountQuery } from "@/lib/wallet-queries";

const sideNav = [
  { to: "/home", label: "Home", icon: Home },
  { to: "/add-money", label: "Add money", icon: Plus },
  { to: "/send", label: "Send money", icon: Send },
  { to: "/receive", label: "Receive", icon: QrCode },
  { to: "/scan", label: "Scan QR", icon: ScanLine },
  { to: "/transactions", label: "History", icon: History },
  { to: "/analytics", label: "Insights", icon: ChartPie },
  { to: "/card", label: "Card & account", icon: CreditCard },
  { to: "/rewards", label: "Rewards", icon: Gift },
  { to: "/notifications", label: "Notifications", icon: Bell },
  { to: "/support", label: "Help & support", icon: LifeBuoy },
  { to: "/profile", label: "Profile & settings", icon: User },
] as const satisfies readonly { to: string; label: string; icon: LucideIcon }[];

const bottomNav = [
  { to: "/home", label: "Home", icon: Home },
  { to: "/transactions", label: "History", icon: History },
  { to: "/scan", label: "Scan", icon: ScanLine },
  { to: "/analytics", label: "Insights", icon: ChartPie },
  { to: "/profile", label: "Profile", icon: User },
] as const satisfies readonly { to: string; label: string; icon: LucideIcon }[];

let visitRecordedFor: string | null = null;

/**
 * Keeps the balance and notifications fresh and records the visit once per page load.
 * Mounted once by the signed-in layout, so moving between pages keeps one live connection.
 */
export function useWalletLive(userId: string | undefined) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!userId) return;
    if (visitRecordedFor !== userId) {
      visitRecordedFor = userId;
      void supabase.rpc("record_login", { _user_agent: navigator.userAgent }).then(() => undefined);
      void supabase.rpc("claim_admin_invite").then(({ data }) => {
        if (data) void queryClient.invalidateQueries({ queryKey: ["me"] });
      });
    }
    const suffix = Math.random().toString(36).slice(2);
    const channel = supabase
      .channel(`wallet-${userId}-${suffix}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "wallets", filter: `user_id=eq.${userId}` },
        () => {
          void queryClient.invalidateQueries({ queryKey: ["me"] });
          void queryClient.invalidateQueries({ queryKey: ["transactions"] });
          void queryClient.invalidateQueries({ queryKey: ["summary"] });
        },
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          void queryClient.invalidateQueries({ queryKey: ["notifications"] });
          const title = (payload.new as { title?: string }).title;
          if (title) toast(title);
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, queryClient]);
}

export function useSignOut() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  };
}

export function AppShell({
  title,
  back,
  children,
}: {
  title: string;
  back?: boolean;
  children: ReactNode;
}) {
  const me = useQuery(meQuery);
  const unread = useQuery(unreadCountQuery);
  const signOut = useSignOut();
  const isStaff = (me.data?.roles.length ?? 0) > 0;
  const suspended = me.data?.profile.status === "suspended";

  return (
    <div className="min-h-dvh bg-background">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r bg-sidebar p-4 lg:flex">
        <Link to="/home" className="px-2 py-2">
          <Logo />
        </Link>
        <nav aria-label="Main" className="mt-6 flex-1 space-y-1 overflow-y-auto">
          {sideNav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              activeProps={{ className: "bg-primary/15 !text-foreground" }}
            >
              <item.icon className="size-4.5 shrink-0" aria-hidden="true" />
              <span className="flex-1">{item.label}</span>
              {item.to === "/notifications" && (unread.data ?? 0) > 0 && (
                <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">
                  {unread.data}
                </span>
              )}
            </Link>
          ))}
          {isStaff && (
            <Link
              to="/admin"
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-warning transition-colors hover:bg-secondary"
            >
              <ShieldCheck className="size-4.5" aria-hidden="true" /> Admin panel
            </Link>
          )}
        </nav>
        <button
          type="button"
          onClick={() => void signOut()}
          className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          <LogOut className="size-4.5" aria-hidden="true" /> Sign out
        </button>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 border-b bg-background/92 pt-[env(safe-area-inset-top)] backdrop-blur-md">
          <div className="mx-auto grid h-14 max-w-3xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4">
            <div className="flex min-w-0 items-center gap-2">
              {back ? (
                <Link
                  to="/home"
                  aria-label="Back to home"
                  className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-secondary lg:hidden"
                >
                  <ArrowLeft className="size-5" aria-hidden="true" />
                </Link>
              ) : (
                <Link to="/home" className="lg:hidden" aria-label="Mini Wallet home">
                  <Logo showName={false} />
                </Link>
              )}
              <h1 className="truncate text-lg font-bold">{title}</h1>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {isStaff && (
                <Link
                  to="/admin"
                  aria-label="Admin panel"
                  className="grid size-9 place-items-center rounded-full text-warning hover:bg-secondary lg:hidden"
                >
                  <ShieldCheck className="size-5" aria-hidden="true" />
                </Link>
              )}
              <Link
                to="/notifications"
                aria-label={`Notifications, ${unread.data ?? 0} unread`}
                className="relative grid size-9 place-items-center rounded-full hover:bg-secondary"
              >
                <Bell className="size-5" aria-hidden="true" />
                {(unread.data ?? 0) > 0 && (
                  <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-destructive" />
                )}
              </Link>
            </div>
          </div>
        </header>

        {suspended && (
          <div
            role="alert"
            className="border-b border-destructive/40 bg-destructive/15 px-4 py-2.5 text-center text-sm"
          >
            Your account is suspended, so sending and adding money are paused.{" "}
            <Link to="/support" className="font-medium underline">
              Contact support
            </Link>
          </div>
        )}

        <main className="animate-slide-up mx-auto max-w-3xl px-4 pb-28 pt-5 lg:pb-12">
          {children}
        </main>
      </div>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/94 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5">
          {bottomNav.map((item) => {
            const scan = item.to === "/scan";
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "flex min-h-14 select-none flex-col items-center justify-end gap-1 py-2 text-[11px] font-medium text-muted-foreground transition-transform active:scale-95",
                )}
                activeProps={{ className: "!text-foreground" }}
              >
                <span
                  className={cn(
                    "grid place-items-center",
                    scan
                      ? "bg-gradient-primary -mt-6 size-12 rounded-2xl text-white shadow-glow"
                      : "size-6",
                  )}
                >
                  <item.icon className={scan ? "size-6" : "size-5"} aria-hidden="true" />
                </span>
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
