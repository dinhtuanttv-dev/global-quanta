// Ô số nhập tay trong Nhật ký đọc theo cùng quy tắc với file CSV (trước đây "500,000,000" thành NaN, "95.5" thành 955).
import { describe, expect, it } from "vitest";
import { numVN } from "./useJournal";

describe("numVN", () => {
  it("dấu chấm / phẩy nghìn và thập phân", () => {
    expect([numVN("500,000,000"), numVN("500.000.000"), numVN("95.5"), numVN("95,5"), numVN("95.500"), numVN("")]).toEqual([500_000_000, 500_000_000, 95.5, 95.5, 95_500, null]);
    expect(Number.isNaN(numVN("abc"))).toBe(true);
  });
});
