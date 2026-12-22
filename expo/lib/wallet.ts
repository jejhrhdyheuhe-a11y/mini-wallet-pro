import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";

import { supabase } from "./backend";

export type Txn = {
  id: string;
  reference: string;
  type: string;
  status: string;
  amount_paise: number;
  fee_paise: number;
  sender_id: string | null;
  receiver_id: string | null;
  sender_name: string;
  receiver_name: string;
  sender_handle: string | null;
  receiver_handle: string | null;
  note: string | null;
  failure_reason: string | null;
  is_demo: boolean;
  created_at: string;
};

export type Me = {
  userId: string;
  email: string;
  fullName: string;
  handle: string;
  balancePaise: number;
};

/** The signed-in session; `undefined` while it is still being read from the phone. */
export function useSession(): Session | null | undefined {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return session;
}

/** Loads data when the screen comes into focus and on `reload()`; keeps the last result while refreshing. */
export function useLoad<T>(load: () => Promise<T>, key: string) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const fn = useRef(load);
  fn.current = load;
  const reload = useCallback(async () => {
    setRefreshing(true);
    try {
      setData(await fn.current());
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setRefreshing(false);
    }
  }, []);
  useEffect(() => {
    setData(undefined);
  }, [key]);
  useFocusEffect(
    useCallback(() => {
      if (key) void reload();
    }, [key, reload]),
  );
  return { data, failed: failed && data === undefined, refreshing, reload };
}

export async function fetchMe(): Promise<Me> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("You are signed out");
  const [p, w] = await Promise.all([
    supabase.from("profiles").select("full_name, handle").eq("id", user.id).single(),
    supabase.from("wallets").select("balance_paise").eq("user_id", user.id).single(),
  ]);
  if (p.error) throw p.error;
  if (w.error) throw w.error;
  return {
    userId: user.id,
    email: user.email ?? "",
    fullName: p.data.full_name as string,
    handle: p.data.handle as string,
    balancePaise: w.data.balance_paise as number,
  };
}

export async function fetchTxns(userId: string, limit: number): Promise<Txn[]> {
  const { data, error } = await supabase
    .from("transactions")
    .select("*")
    .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
    .order("created_at", { ascending: false })
    .order("id")
    .limit(limit);
  if (error) throw error;
  return data as Txn[];
}

export async function fetchMonth(): Promise<{ spent: number; received: number } | null> {
  const { data, error } = await supabase.rpc("my_monthly_summary", { _months: 1 });
  if (error) throw error;
  const m = (data as { spent_paise: number; received_paise: number }[])[0];
  return m ? { spent: m.spent_paise, received: m.received_paise } : null;
}

export async function fetchFeeBps(): Promise<number> {
  const { data, error } = await supabase.from("app_settings").select("key, value").eq("key", "transfer_fee_bps");
  if (error) throw error;
  return Number((data as { value: unknown }[])[0]?.value ?? 0) || 0;
}

export function isCredit(t: Txn, userId: string): boolean {
  return t.receiver_id === userId;
}

/** A credit sent by staff under a custom sender name ("Amazon"), as opposed to a reviewed adjustment. */
export function isSenderCredit(t: Txn): boolean {
  return (
    t.type === "adjustment" && t.sender_id === null && t.sender_name !== "" && t.sender_name !== "Mini Wallet adjustment"
  );
}

/** The headline for a history row, such as "Amazon sent you ₹500.00". */
export function txnTitle(t: Txn, userId: string, amount: string): string {
  const credit = isCredit(t, userId);
  const name = (credit ? t.sender_name : t.receiver_name) || "Mini Wallet";
  if (t.status !== "success") return name;
  if (credit && (t.type === "transfer" || isSenderCredit(t))) return `${name} sent you ${amount}`;
  if (!credit && t.type === "transfer") return `You sent ${amount} to ${name}`;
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
