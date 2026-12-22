import { describe, expect, it } from "vitest";

import {
  checkAmount,
  feePaise,
  formatINR,
  normaliseHandle,
  parsePayLink,
  paiseToRupeeInput,
  rupeesToPaise,
  toCsv,
} from "@/lib/money";

describe("amounts are whole paise", () => {
  it("converts rupee text to integer paise without float drift", () => {
    expect(rupeesToPaise("1")).toBe(100);
    expect(rupeesToPaise("0.1")).toBe(10);
    expect(rupeesToPaise("19.99")).toBe(1999);
    expect(rupeesToPaise("1,250.50")).toBe(125050);
    expect(rupeesToPaise("₹ 500")).toBe(50000);
    expect(rupeesToPaise("0.07")).toBe(7);
  });

  it("rejects anything that is not a plain positive amount", () => {
    for (const bad of ["", "abc", "-5", "1.234", "1e3", "5.", ".5", "1 000x"]) {
      expect(rupeesToPaise(bad)).toBeNull();
    }
  });

  it("round-trips paise back to an editable rupee value", () => {
    expect(paiseToRupeeInput(50000)).toBe("500");
    expect(paiseToRupeeInput(125050)).toBe("1250.50");
    expect(paiseToRupeeInput(7)).toBe("0.07");
  });

  it("formats paise as Indian rupees", () => {
    expect(formatINR(12345678)).toBe("₹1,23,456.78");
    expect(formatINR(0)).toBe("₹0.00");
  });
});

describe("transfer fee", () => {
  it("charges 2% at 200 basis points, rounded to the nearest paisa", () => {
    expect(feePaise(50000, 200)).toBe(1000); // ₹500 -> ₹10
    expect(feePaise(100, 200)).toBe(2); // ₹1 -> 2 paise
    expect(feePaise(125, 200)).toBe(3); // 2.5 paise rounds up
    expect(feePaise(1_000_000, 200)).toBe(20000); // ₹10,000 -> ₹200
  });

  it("charges nothing when the fee is zero", () => {
    expect(feePaise(999_999, 0)).toBe(0);
  });
});

describe("amount limits", () => {
  const limits = { min: 100, max: 1_000_000 }; // ₹1 to ₹10,000 per transfer

  it("allows amounts inside the limits, including both edges", () => {
    expect(checkAmount(100, limits)).toBeNull();
    expect(checkAmount(1_000_000, limits)).toBeNull();
  });

  it("blocks amounts outside the limits and invalid input", () => {
    expect(checkAmount(99, limits)).toBe("Minimum amount is ₹1.00");
    expect(checkAmount(1_000_001, limits)).toBe("Maximum amount is ₹10,000.00");
    expect(checkAmount(null, limits)).toBe("Enter a valid amount");
    expect(checkAmount(0, limits)).toBe("Enter a valid amount");
  });
});

describe("Pay ID and QR links", () => {
  it("normalises a typed Pay ID", () => {
    expect(normaliseHandle("  @Priya.S ")).toBe("priya.s");
  });

  it("reads the Pay ID and amount from a scanned payment link", () => {
    expect(parsePayLink("https://example.com/send?to=priya.s&amount=25000")).toEqual({
      handle: "priya.s",
      amountPaise: 25000,
    });
    expect(parsePayLink("https://example.com/send?to=raj_patel")).toEqual({ handle: "raj_patel" });
    expect(parsePayLink("@anjali")).toEqual({ handle: "anjali" });
  });

  it("rejects QR codes that are not payment links", () => {
    expect(parsePayLink("https://example.com/")).toBeNull();
    expect(parsePayLink("upi://pay?pa=someone@bank")).toBeNull();
    expect(parsePayLink("x")).toBeNull();
    expect(parsePayLink("https://example.com/send?to=priya&amount=-5")).toEqual({
      handle: "priya",
    });
  });
});

describe("CSV export", () => {
  it("quotes commas and quotes, and defuses spreadsheet formulas", () => {
    expect(
      toCsv(
        ["A", "B"],
        [
          ["x,y", 'say "hi"'],
          ["=SUM(1)", 5],
        ],
      ),
    ).toBe('A,B\r\n"x,y","say ""hi"""\r\n\'=SUM(1),5');
  });
});
