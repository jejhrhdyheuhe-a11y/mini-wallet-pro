// Rules for the Admin Wallet Credit form. The database function enforces the same rules again;
// these checks only give the admin an immediate, readable message.
import { formatINR, rupeesToPaise } from "@/lib/money";

export type CreditForm = { amount: string; senderName: string; reason: string };
export type CreditInput = { paise: number; senderName: string; reason: string };
export type CreditErrors = Partial<Record<keyof CreditForm, string>>;

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
// eslint-disable-next-line no-control-regex
const hasControlChars = (s: string) => /[\u0000-\u001f\u007f]/.test(s);

export function validateCredit(
  form: CreditForm,
  maxPaise: number,
): { ok: true; value: CreditInput } | { ok: false; errors: CreditErrors } {
  const errors: CreditErrors = {};
  const paise = rupeesToPaise(form.amount);
  if (paise === null || paise <= 0) errors.amount = "Enter a valid amount in rupees";
  else if (paise > maxPaise) errors.amount = `Maximum credit is ${formatINR(maxPaise)}`;

  const senderName = clean(form.senderName);
  if (senderName.length < 2 || senderName.length > 60 || /[<>]/.test(senderName))
    errors.senderName = "Sender name must be 2 to 60 characters";
  else if (hasControlChars(form.senderName.trim()))
    errors.senderName = "Sender name has characters that can't be used";

  const reason = clean(form.reason);
  if (reason.length < 3 || reason.length > 140)
    errors.reason = "Reason must be 3 to 140 characters";

  if (Object.keys(errors).length > 0 || paise === null) return { ok: false, errors };
  return { ok: true, value: { paise, senderName, reason } };
}

export type CreditReceipt = {
  reference: string;
  transactionId: string;
  status: string;
  amountPaise: number;
  senderName: string;
  reason: string;
  createdAt: string;
  balancePaise: number | null;
  duplicate: boolean;
};

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const num = (v: unknown): number | null =>
  typeof v === "number" && Number.isSafeInteger(v) ? v : null;

/** Reads whatever the database function returned, falling back to what the admin submitted. */
export function readCreditResult(data: unknown, sent: CreditInput): CreditReceipt {
  const o: Record<string, unknown> =
    data !== null && typeof data === "object" && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : {};
  return {
    reference: str(o["reference"]),
    transactionId: str(o["transaction_id"]) || (typeof data === "string" ? data : ""),
    status: str(o["status"]) || "success",
    amountPaise: num(o["amount_paise"]) ?? sent.paise,
    senderName: str(o["sender_name"]) || sent.senderName,
    reason: str(o["reason"]) || sent.reason,
    createdAt: str(o["created_at"]) || new Date().toISOString(),
    balancePaise: num(o["balance_paise"]),
    duplicate: o["duplicate"] === true,
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isUuid = (s: string) => UUID.test(s.trim());
