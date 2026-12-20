// T-086: KPI "Yield TB" chỉ trên mã có giá; không in "NaN%"; (Timeline điểm mua đang khoá F0 nên giao diện không đổi).
import { describe, expect, it } from "vitest";
import { dsToStock, type DsRow } from "./dsStocks";
import { fmtPct, yieldAverage } from "../quant-cotuc";

const row = (price: number | null): DsRow => ({
  t: "AAA", name: "A", sector: null, sectorGroup: null, price, changePct: null, liquidity20: null, mcap: null, trend: null, ma50: null, ma200: null, rsi14: null, rsRating: null,
  yieldGross: null, yieldNet: null, fund: null, ex: null,
  div: { ttmCash: 1000, payments12m: 1, stockPct12m: 0, lastEx: "2026-12-10", lastCash: 1000, nextEx: null, nextCash: null, nextPay: null, nextRecord: null, agmNext: null, lastFy: 2025, lastFyCash: 1000, streak: 1, cagr3: null, cuts5: 0, years5: 0, history: [] },
});

describe("T-086", () => {
  it("bỏ mã thiếu giá khỏi trung bình", () => expect(yieldAverage([dsToStock(row(20000)), dsToStock(row(null))])).toBe(5));
  it("danh sách rỗng -> null, fmtPct không in NaN", () => { expect(yieldAverage([])).toBeNull(); expect(fmtPct(NaN)).toBe("—"); expect(fmtPct(5)).toBe("5.0%"); });
});
