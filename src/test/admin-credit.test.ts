import { describe, expect, it } from "vitest";

import { isUuid, readCreditResult, validateCredit } from "@/lib/admin-credit";
import type { Txn } from "@/lib/wallet-queries";
import { isSenderCredit, txnTitle, typeLabel } from "@/lib/wallet-queries";

const MAX = 10_000_000;
const txn = (over: Partial<Txn>): Txn =>
  ({
    id: "t1",
    type: "adjustment",
    status: "success",
    amount_paise: 50_000,
    fee_paise: 0,
    sender_id: null,
    receiver_id: "rahul",
    sender_name: "Amazon",
    receiver_name: "Rahul Sharma",
    is_demo: false,
    note: "Amazon Reward",
    ...over,
  }) as Txn;

describe("admin wallet credit form", () => {
  it("accepts ₹500 from Amazon with a reason", () => {
    const r = validateCredit(
      { amount: "500", senderName: " Amazon ", reason: "Amazon Reward" },
      MAX,
    );
    expect(r).toEqual({
      ok: true,
      value: { paise: 50_000, senderName: "Amazon", reason: "Amazon Reward" },
    });
  });

  it("rejects zero, negative, malformed and over-limit amounts", () => {
    for (const amount of ["0", "-5", "abc", "12.345", "", "100001"]) {
      const r = validateCredit({ amount, senderName: "Amazon", reason: "Reward" }, MAX);
      expect(r.ok, amount).toBe(false);
    }
  });

  it("requires a sender name and a reason", () => {
    const r = validateCredit({ amount: "500", senderName: " ", reason: "ab" }, MAX);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["reason", "senderName"]);
  });

  it("reads the confirmation returned by the database", () => {
    const sent = { paise: 50_000, senderName: "Amazon", reason: "Amazon Reward" };
    const r = readCreditResult(
      {
        ok: true,
        duplicate: false,
        reference: "MWABC",
        transaction_id: "t1",
        balance_paise: 75_000,
      },
      sent,
    );
    expect(r).toMatchObject({
      reference: "MWABC",
      amountPaise: 50_000,
      senderName: "Amazon",
      balancePaise: 75_000,
      duplicate: false,
    });
    expect(readCreditResult(null, sent).amountPaise).toBe(50_000);
  });

  it("recognises user IDs", () => {
    expect(isUuid("3f2c1a9e-8b7d-4c6e-9f10-2a3b4c5d6e7f")).toBe(true);
    expect(isUuid("rahul")).toBe(false);
  });
});

describe("history wording", () => {
  it('shows "Amazon sent you ₹500.00" for an admin credit', () => {
    const t = txn({});
    expect(isSenderCredit(t)).toBe(true);
    expect(txnTitle(t, "rahul", "₹500.00")).toBe("Amazon sent you ₹500.00");
    expect(typeLabel(t)).toBe("Wallet credit");
  });

  it("keeps reviewed adjustments and transfers distinct", () => {
    expect(typeLabel(txn({ sender_name: "Mini Wallet adjustment" }))).toBe("Adjustment");
    const transfer = txn({ type: "transfer", sender_id: "priya", sender_name: "Priya Singh" });
    expect(txnTitle(transfer, "rahul", "₹100.00")).toBe("Priya Singh sent you ₹100.00");
    expect(txnTitle(transfer, "priya", "₹100.00")).toBe("You sent ₹100.00 to Rahul Sharma");
  });
});
