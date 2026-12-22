// All money is integer paise. Never use floats for amounts.

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatINR(paise: number): string {
  return inr.format(paise / 100);
}

/** Parses a rupee string such as "1,250.50" into paise, or null when it is not a valid amount. */
export function rupeesToPaise(input: string): number | null {
  const s = input.replace(/[₹,\s]/g, "");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(s)) return null;
  const [whole = "0", frac = ""] = s.split(".");
  const paise = Number(whole) * 100 + Number((frac + "00").slice(0, 2));
  return Number.isSafeInteger(paise) ? paise : null;
}

export function paiseToRupeeInput(paise: number): string {
  const whole = Math.trunc(paise / 100);
  const frac = paise % 100;
  return frac === 0 ? String(whole) : `${whole}.${String(frac).padStart(2, "0")}`;
}

/** Fee in paise for a transfer; mirrors the database rule (basis points, rounded to the nearest paisa). */
export function feePaise(amountPaise: number, feeBps: number): number {
  return Math.round((amountPaise * feeBps) / 10000);
}

export type Limits = { min: number; max: number };

/** Returns an error message when the amount is outside the limits, or null when it is allowed. */
export function checkAmount(paise: number | null, limits: Limits): string | null {
  if (paise === null || paise <= 0) return "Enter a valid amount";
  if (paise < limits.min) return `Minimum amount is ${formatINR(limits.min)}`;
  if (paise > limits.max) return `Maximum amount is ${formatINR(limits.max)}`;
  return null;
}

export function normaliseHandle(input: string): string {
  return input.trim().replace(/^@+/, "").toLowerCase();
}

/** Reads a Pay ID (and optional amount) from a scanned QR value or pasted link. */
export function parsePayLink(value: string): { handle: string; amountPaise?: number } | null {
  const raw = value.trim();
  let handle = "";
  let amount: string | null = null;
  try {
    const url = new URL(raw);
    handle = url.searchParams.get("to") ?? "";
    amount = url.searchParams.get("amount");
  } catch {
    handle = raw;
  }
  handle = normaliseHandle(handle);
  if (!/^[a-z0-9_.]{3,30}$/.test(handle)) return null;
  const amountPaise = amount && /^\d{1,11}$/.test(amount) ? Number(amount) : undefined;
  return amountPaise ? { handle, amountPaise } : { handle };
}

function csvCell(value: unknown): string {
  let s = value === null || value === undefined ? "" : String(value);
  // Stop spreadsheet apps from running a cell as a formula.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  return [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

const dateTime = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});
const monthYear = new Intl.DateTimeFormat("en-IN", {
  month: "long",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}
export function formatMonth(iso: string): string {
  return monthYear.format(new Date(iso));
}
/** Month key (YYYY-MM) in India time, used to group history by month. */
export function monthKey(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
  return parts.slice(0, 7);
}

export function errMsg(e: unknown): string {
  if (e && typeof e === "object" && "message" in e && typeof e.message === "string")
    return e.message;
  return "Something went wrong. Please try again.";
}
