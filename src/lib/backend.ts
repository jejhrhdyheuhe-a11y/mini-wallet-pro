// The app's database connection: the owner's own Supabase project.
// Only the project address and the publishable key live here; both are safe to ship in browser code.
// Never put a secret key or database password in this file.
import { createClient } from "@supabase/supabase-js";

import { brokeredPreviewStorage } from "@/lib/preview-auth-storage";
import type { Database } from "@/lib/database.types";

const OWN_URL = "https://bgejdwkpnrrmrraxifvn.supabase.co";
const OWN_PUBLISHABLE_KEY = "sb_publishable_rR9arCtR8Dz-H8toMpvIlQ_3PKjeLL6";

// A hosting provider can point the app at another project with these two variables.
export const BACKEND_URL = (
  (import.meta.env["VITE_WALLET_SUPABASE_URL"] as string | undefined) || OWN_URL
).replace(/\/+$/, "");
export const BACKEND_PUBLISHABLE_KEY =
  (import.meta.env["VITE_WALLET_SUPABASE_PUBLISHABLE_KEY"] as string | undefined) ||
  OWN_PUBLISHABLE_KEY;

// New-style keys are not bearer tokens, so they go in the apikey header only.
const walletFetch: typeof fetch = (input, init) => {
  const headers = new Headers(
    typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
  );
  if (init?.headers) new Headers(init.headers).forEach((value, key) => headers.set(key, value));
  if (
    BACKEND_PUBLISHABLE_KEY.startsWith("sb_publishable_") &&
    headers.get("Authorization") === `Bearer ${BACKEND_PUBLISHABLE_KEY}`
  ) {
    headers.delete("Authorization");
  }
  headers.set("apikey", BACKEND_PUBLISHABLE_KEY);
  return fetch(input, { ...init, headers });
};

function createWalletClient() {
  return createClient<Database>(BACKEND_URL, BACKEND_PUBLISHABLE_KEY, {
    global: { fetch: walletFetch },
    auth: { storage: brokeredPreviewStorage(), persistSession: true, autoRefreshToken: true },
  });
}

let client: ReturnType<typeof createWalletClient> | undefined;

// Created on first use so that importing this file on the server does nothing.
export const supabase = new Proxy({} as ReturnType<typeof createWalletClient>, {
  get(_, prop, receiver) {
    if (!client) client = createWalletClient();
    return Reflect.get(client, prop, receiver);
  },
});

/** Whether Google sign-in is switched on in the connected project. */
export async function googleSignInEnabled(): Promise<boolean> {
  try {
    const res = await fetch(`${BACKEND_URL}/auth/v1/settings`, {
      headers: { apikey: BACKEND_PUBLISHABLE_KEY },
    });
    if (!res.ok) return false;
    const body = (await res.json()) as { external?: Record<string, boolean> };
    return body.external?.["google"] === true;
  } catch {
    return false;
  }
}
