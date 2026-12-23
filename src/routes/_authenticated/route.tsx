import { createFileRoute, Outlet, redirect, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

import { useWalletLive } from "@/components/app-shell";
import { supabase } from "@/lib/backend";

// The account the auth service has confirmed during this visit. Later page changes read the
// saved session only, so they do not wait on the network.
let confirmedUserId: string | null = null;

const warmRoutes = [
  "/home",
  "/transactions",
  "/scan",
  "/analytics",
  "/profile",
  "/add-money",
  "/send",
  "/receive",
  "/notifications",
] as const;

// Client-only gate: the session lives in the browser, so the server cannot check it.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data: saved } = await supabase.auth.getSession();
    const session = saved.session;
    if (!session) {
      confirmedUserId = null;
      throw redirect({ to: "/auth" });
    }
    // Without a connection the saved session is all there is; the database still checks every read.
    const offline = typeof navigator !== "undefined" && !navigator.onLine;
    if (!offline && confirmedUserId !== session.user.id) {
      const { data } = await supabase.auth.getUser();
      if (!data.user) {
        confirmedUserId = null;
        throw redirect({ to: "/auth" });
      }
      confirmedUserId = data.user.id;
    }
    return { userId: session.user.id };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { userId } = Route.useRouteContext();
  const router = useRouter();
  useWalletLive(userId);

  // Fetch the code of the main pages while the phone is idle, so opening them is instant.
  useEffect(() => {
    const warm = () => {
      for (const to of warmRoutes) void router.preloadRoute({ to }).catch(() => undefined);
    };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(warm, { timeout: 4000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(warm, 1500);
    return () => window.clearTimeout(id);
  }, [router]);

  return <Outlet />;
}
