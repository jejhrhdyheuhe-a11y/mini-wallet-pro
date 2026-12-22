import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

import { supabase } from "@/lib/backend";

// Client-only gate: the session lives in the browser, so the server cannot check it.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    // Without a connection the saved session is all there is; the database still checks every read.
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      const { data: saved } = await supabase.auth.getSession();
      if (!saved.session) throw redirect({ to: "/auth" });
      return { userId: saved.session.user.id };
    }
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    return { userId: data.user.id };
  },
  component: () => <Outlet />,
});
