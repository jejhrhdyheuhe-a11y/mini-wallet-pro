import { queryOptions } from "@tanstack/react-query";

import { supabase } from "@/lib/backend";
import type { Tables } from "@/lib/database.types";

export type Txn = Tables<"transactions">;
export type Profile = Tables<"profiles">;
export type Role = "super_admin" | "admin" | "support";

export const meQuery = queryOptions({
  queryKey: ["me"],
  staleTime: 15_000,
  queryFn: async () => {
    // The saved session names the user without a network trip; the database checks every read.
    const { data: auth } = await supabase.auth.getSession();
    const user = auth.session?.user;
    if (!user) throw new Error("You are signed out");
    const [p, w, r] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).single(),
      supabase.from("wallets").select("*").eq("user_id", user.id).single(),
      supabase.from("admin_roles").select("role").eq("user_id", user.id),
    ]);
    if (p.error) throw p.error;
    if (w.error) throw w.error;
    if (r.error) throw r.error;
    return {
      userId: user.id,
      email: user.email ?? "",
      profile: p.data,
      wallet: w.data,
      roles: r.data.map((x) => x.role as Role),
    };
  },
});

export type Settings = {
  transfer_fee_bps: number;
  min_transfer_paise: number;
  max_transfer_paise: number;
  daily_transfer_limit_paise: number;
  min_add_paise: number;
  max_add_paise: number;
  suspicious_threshold_paise: number;
  max_admin_credit_paise: number;
  demo_mode: boolean;
  live_payments_enabled: boolean;
};

const defaults: Settings = {
  transfer_fee_bps: 0,
  min_transfer_paise: 100,
  max_transfer_paise: 1_000_000,
  daily_transfer_limit_paise: 5_000_000,
  min_add_paise: 100,
  max_add_paise: 10_000_000,
  suspicious_threshold_paise: 800_000,
  max_admin_credit_paise: 10_000_000,
  demo_mode: true,
  live_payments_enabled: false,
};

export const settingsQuery = queryOptions({
  queryKey: ["settings"],
  staleTime: 60_000,
  queryFn: async (): Promise<Settings> => {
    const { data, error } = await supabase.from("app_settings").select("key, value");
    if (error) throw error;
    const out: Record<string, unknown> = { ...defaults };
    for (const row of data) out[row.key] = row.value;
    return out as Settings;
  },
});

export const summaryQuery = (months: number) =>
  queryOptions({
    queryKey: ["summary", months],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_monthly_summary", { _months: months });
      if (error) throw error;
      return data;
    },
  });

export const recentTxnsQuery = (userId: string) =>
  queryOptions({
    queryKey: ["transactions", "recent", userId],
    enabled: userId !== "",
    queryFn: async () => {
      const { data, error } = await supabase
        .from("transactions")
        .select("*")
        .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
        .order("created_at", { ascending: false })
        .order("id")
        .limit(6);
      if (error) throw error;
      return data;
    },
  });

export const unreadCountQuery = queryOptions({
  queryKey: ["notifications", "unread"],
  queryFn: async () => {
    const { count, error } = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .is("read_at", null);
    if (error) throw error;
    return count ?? 0;
  },
});

/** Strips characters that have a meaning in the Data API filter syntax. */
export function safeSearch(q: string): string {
  return q
    .replace(/[,()%*\\"']/g, " ")
    .trim()
    .slice(0, 60);
}

export function isCredit(t: Txn, userId: string): boolean {
  return t.receiver_id === userId;
}

export function counterparty(t: Txn, userId: string): string {
  return isCredit(t, userId) ? t.sender_name || "Mini Wallet" : t.receiver_name || "Mini Wallet";
}

/** A credit sent by staff under a custom sender name ("Amazon"), as opposed to a reviewed adjustment. */
export function isSenderCredit(t: Txn): boolean {
  return (
    t.type === "adjustment" &&
    t.sender_id === null &&
    t.sender_name !== "" &&
    t.sender_name !== "Mini Wallet adjustment"
  );
}

/** The headline for a history row, such as "Amazon sent you ₹500.00". */
export function txnTitle(t: Txn, userId: string, amount: string): string {
  const name = counterparty(t, userId);
  if (t.status !== "success") return name;
  if (isCredit(t, userId) && (t.type === "transfer" || isSenderCredit(t)))
    return `${name} sent you ${amount}`;
  if (!isCredit(t, userId) && t.type === "transfer") return `You sent ${amount} to ${name}`;
  return name;
}

export function typeLabel(t: Txn): string {
  switch (t.type) {
    case "add_money":
      return t.is_demo ? "Demo top-up" : "Money added";
    case "adjustment":
      return isSenderCredit(t) ? "Wallet credit" : "Adjustment";
    case "refund":
      return "Reversal";
    case "transfer":
      return "Transfer";
    default:
      return t.type.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
  }
}

/** The wallet balance right after a transaction, read from the permanent ledger. */
export const balanceAfterQuery = (transactionId: string, userId: string) =>
  queryOptions({
    queryKey: ["transactions", "balance-after", transactionId, userId],
    enabled: transactionId !== "" && userId !== "",
    staleTime: Infinity,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("wallet_ledger")
        .select("balance_after_paise")
        .eq("transaction_id", transactionId)
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .order("balance_after_paise", { ascending: true })
        .limit(1);
      if (error) throw error;
      return data[0]?.balance_after_paise ?? null;
    },
  });
