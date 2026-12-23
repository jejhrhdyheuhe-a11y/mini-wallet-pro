import { createFileRoute, Link, Outlet, redirect } from "@tanstack/react-router";
import {
  ArrowLeft,
  BadgeIndianRupee,
  CreditCard,
  LayoutDashboard,
  LifeBuoy,
  ListOrdered,
  LogOut,
  Settings,
  ShieldAlert,
  Users,
  Wallet,
} from "lucide-react";

import { useSignOut } from "@/components/app-shell";
import { Logo } from "@/components/logo";
import { supabase } from "@/lib/backend";
import type { Role } from "@/lib/wallet-queries";

// The page gate only hides the screens. Every admin read is limited by database rules and
// every admin action re-checks the role inside the database.
export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: async ({ context }) => {
    // Remembered for a minute, so moving between admin pages does not wait on the database.
    let roles: Role[];
    try {
      roles = await context.queryClient.ensureQueryData({
        queryKey: ["admin-roles", context.userId],
        staleTime: 60_000,
        queryFn: async () => {
          const { data, error } = await supabase
            .from("admin_roles")
            .select("role")
            .eq("user_id", context.userId);
          if (error) throw error;
          return data.map((r) => r.role as Role);
        },
      });
    } catch {
      throw redirect({ to: "/home" });
    }
    if (roles.length === 0) throw redirect({ to: "/home" });
    return { roles };
  },
  head: () => ({
    meta: [{ title: "Admin — Mini Wallet" }, { name: "robots", content: "noindex" }],
  }),
  component: AdminLayout,
});

const nav = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { to: "/admin/users", label: "Users", icon: Users, exact: false },
  { to: "/admin/wallets", label: "Wallets", icon: Wallet, exact: false },
  { to: "/admin/credit", label: "Wallet credit", icon: BadgeIndianRupee, exact: false },
  { to: "/admin/transactions", label: "Transactions", icon: ListOrdered, exact: false },
  { to: "/admin/payments", label: "Payments", icon: CreditCard, exact: false },
  { to: "/admin/support", label: "Support", icon: LifeBuoy, exact: false },
  { to: "/admin/security", label: "Security", icon: ShieldAlert, exact: false },
  { to: "/admin/settings", label: "Settings", icon: Settings, exact: false },
] as const;

function AdminLayout() {
  const signOut = useSignOut();
  const { roles } = Route.useRouteContext();
  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-30 border-b bg-background/94 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-3">
            <Logo showName={false} />
            <span className="truncate font-heading text-base font-bold">Admin panel</span>
            <span className="hidden rounded-full bg-warning/15 px-2 py-0.5 text-xs font-medium capitalize text-warning sm:inline">
              {roles.join(", ").replace(/_/g, " ")}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Link
              to="/home"
              className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />{" "}
              <span className="hidden sm:inline">My wallet</span>
            </Link>
            <button
              type="button"
              onClick={() => void signOut()}
              aria-label="Sign out"
              className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <LogOut className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
        <nav aria-label="Admin" className="mx-auto max-w-7xl overflow-x-auto px-2">
          <ul className="flex gap-1 pb-2">
            {nav.map((n) => (
              <li key={n.to}>
                <Link
                  to={n.to}
                  activeOptions={{ exact: n.exact }}
                  className="flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
                  activeProps={{ className: "bg-primary/15 !text-foreground" }}
                >
                  <n.icon className="size-4" aria-hidden="true" /> {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
