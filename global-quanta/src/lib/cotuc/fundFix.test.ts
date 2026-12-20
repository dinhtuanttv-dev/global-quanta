// T-085: lãi -> lỗ hiện "lỗ" và bật cờ tăng trưởng âm (khi Gateway gửi growthStatus); F-Score kèm mẫu số thật.
import { describe, expect, it } from "vitest";
import { dsToStock, type DsRow } from "./dsStocks";
import { detectRiskFlags } from "../quant-cotuc";

const row = (fund: Partial<NonNullable<DsRow["fund"]>>): DsRow => ({
  t: "AAA", name: "A", sector: "Bất động sản", sectorGroup: null, price: 20000, changePct: null, liquidity20: null, mcap: null, trend: null, ma50: null, ma200: null, rsi14: 50, rsRating: null,
  yieldGross: null, yieldNet: null, ex: null, div: null,
  fund: { quarter: "Q3/2026", tpl: "corp", pe: null, pb: null, roe: 0.1, de: 0.3, interestCover: null, netDebtEbitda: null, netMargin: null, growthTtm: 0.1, npatYoY: null, epsTtm: 2000, payout: 0.3,
    fcfCover: null, cfoToNpat: null, accrual: null, f: 6, m: null, mFlag: null, z: null, zZone: null, flags: [], ...fund } as NonNullable<DsRow["fund"]>,
});

describe("T-085 giao diện", () => {
  it("lãi -> lỗ: trạng thái LOSS, bật cờ tăng trưởng âm", () => {
    const s = dsToStock(row({ growthTtm: null, growthStatus: "TO_LOSS" }));
    expect(s.fields?.growth).toBe("LOSS");
    expect(detectRiskFlags(s)).toContain("Tăng trưởng lợi nhuận âm");
  });
  it("không có growthStatus (công tắc tắt): như main", () => {
    const s = dsToStock(row({ growthTtm: null }));
    expect(s.fields?.growth).toBe("MISSING");
    expect(detectRiskFlags(s)).not.toContain("Tăng trưởng lợi nhuận âm");
  });
  it("F-Score kèm mẫu số", () => {
    expect(dsToStock(row({ f: 7, fOf: 8 })).fscoreOf).toBe(8);
    expect(dsToStock(row({ f: 7 })).fscoreOf).toBeNull();
  });
});
