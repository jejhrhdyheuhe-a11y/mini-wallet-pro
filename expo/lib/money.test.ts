import { expect, test } from "bun:test";

import { feePaise, formatINR, normaliseHandle, rupeesToPaise } from "./money";

test("formats rupees with Indian grouping", () => {
  expect(formatINR(10500000)).toBe("₹1,05,000.00");
  expect(formatINR(50000)).toBe("₹500.00");
  expect(formatINR(123456789)).toBe("₹12,34,567.89");
  expect(formatINR(5)).toBe("₹0.05");
});
test("parses rupee input into paise", () => {
  expect(rupeesToPaise("1,250.50")).toBe(125050);
  expect(rupeesToPaise("₹ 100")).toBe(10000);
  expect(rupeesToPaise("12.345")).toBeNull();
  expect(rupeesToPaise("abc")).toBeNull();
});
test("fee follows basis points", () => {
  expect(feePaise(10000, 200)).toBe(200);
  expect(feePaise(10000, 0)).toBe(0);
});
test("cleans a Pay ID", () => {
  expect(normaliseHandle(" @Rahul ")).toBe("rahul");
});
