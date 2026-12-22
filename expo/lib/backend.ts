// The phone's connection to the owner's own Supabase project (the same one the web wallet uses).
// Only the project address and the publishable key live here; never a secret key.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

if (Platform.OS !== "web") require("react-native-url-polyfill/auto");

const URL_ = "https://bgejdwkpnrrmrraxifvn.supabase.co";
const KEY = "sb_publishable_rR9arCtR8Dz-H8toMpvIlQ_3PKjeLL6";

type SecureStoreModule = typeof import("expo-secure-store");
// The secure store is native: it is missing in Quick view and until the phone shell is rebuilt.
const secure: SecureStoreModule | null =
  Platform.OS !== "web" && requireOptionalNativeModule("ExpoSecureStore")
    ? (require("expo-secure-store") as SecureStoreModule)
    : null;

const CHUNK = 1800; // the keychain rejects large values, so a session is stored in pieces
const safeKey = (k: string) => k.replace(/[^A-Za-z0-9._-]/g, "_");

const sessionStorage_ = secure
  ? {
      async getItem(key: string) {
        const k = safeKey(key);
        const n = Number(await secure.getItemAsync(`${k}.n`));
        if (!n) return null;
        const parts = await Promise.all(
          Array.from({ length: n }, (_, i) => secure.getItemAsync(`${k}.${i}`)),
        );
        return parts.some((p) => p === null) ? null : parts.join("");
      },
      async setItem(key: string, value: string) {
        const k = safeKey(key);
        const n = Math.ceil(value.length / CHUNK);
        for (let i = 0; i < n; i++)
          await secure.setItemAsync(`${k}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
        await secure.setItemAsync(`${k}.n`, String(n));
      },
      async removeItem(key: string) {
        const k = safeKey(key);
        const n = Number(await secure.getItemAsync(`${k}.n`));
        for (let i = 0; i < n; i++) await secure.deleteItemAsync(`${k}.${i}`);
        await secure.deleteItemAsync(`${k}.n`);
      },
    }
  : AsyncStorage;

// New-style keys are not bearer tokens, so they go in the apikey header only.
const walletFetch: typeof fetch = (input, init) => {
  const headers = new Headers(init?.headers);
  if (headers.get("Authorization") === `Bearer ${KEY}`) headers.delete("Authorization");
  headers.set("apikey", KEY);
  return fetch(input, { ...init, headers });
};

export const supabase = createClient(URL_, KEY, {
  global: { fetch: walletFetch },
  auth: {
    storage: sessionStorage_,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});
