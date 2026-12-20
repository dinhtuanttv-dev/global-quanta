// T-084: Gateway bật FEATURE_DIV_NORMALIZE gửi div.annualCash; giao diện tính lợi suất theo trường đó, thiếu thì như trước.
import { describe, expect, it } from "vitest";
import { dsToStock, type DsRow } from "./dsStocks";

const row = (div: Partial<NonNullable<DsRow["div"]>>): DsRow => ({
  t: "AAA", name: "A", sector: null, sectorGroup: null, price: 40000, changePct: null, liquidity20: null, mcap: null, trend: null, ma50: null, ma200: null, rsi14: null, rsRating: null,
  yieldGross: null, yieldNet: null, fund: null, ex: null,
  div: { ttmCash: 4000, payments12m: 2, stockPct12m: 0, lastEx: "2026-12-15", lastCash: 2000, nextEx: null, nextCash: null, nextPay: null, nextRecord: null, agmNext: null, lastFy: 2025, lastFyCash: 2000, streak: 3, cagr3: 0, cuts5: 0, years5: 3, history: [], ...div },
});

describe("dsToStock: cơ sở lợi suất", () => {
  it("có annualCash -> lợi suất theo niên độ", () => expect(dsToStock(row({ annualCash: 2000, yieldBasis: "FY2025" })).dividendYield).toBe(5));
  it("không có annualCash (công tắc tắt) -> tổng 12 tháng như main", () => expect(dsToStock(row({})).dividendYield).toBe(10));
});
