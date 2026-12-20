// T-083 (tab Cơ bản PR-1): nhãn pha giao dịch chỉ mô tả, số ngày theo giờ Việt Nam, nhãn lọc cờ rủi ro đúng hành vi.
import { describe, expect, it } from "vitest";
import { DIVIDEND_STOCKS, detectRiskFlags, filterDetail, DEFAULT_FILTER, getDaysUntil, getTradePhase, type DividendStock } from "../quant-cotuc";

const NOW = new Date("2026-12-17T03:00:00Z"); // 10:00 ngày 17/12 giờ VN
const vnDate = (days: number) => { const d = new Date(Date.UTC(2026, 11, 17) + days * 864e5); return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`; };
const base: DividendStock = { ...DIVIDEND_STOCKS[0], agmDate: "", exDividendDate: vnDate(20), rsi: 50, priceTrend: null };
const ADVICE = /mua|gom|bán|an toàn \(|khuyến nghị|cơ hội \(|\d+\/10/i;

describe("getTradePhase: chỉ mô tả, không khuyên mua và không chấm điểm an toàn", () => {
  const cases: [string, Partial<DividendStock>][] = [
    ["PRE_AGM", { agmDate: vnDate(5) }],
    ["PREPARATION", { exDividendDate: vnDate(50) }],
    ["RUN_UP", { rsi: 65, priceTrend: "UP" }],
    ["DISCOUNT", { rsi: 35, priceTrend: "DOWN" }],
    ["ACCUMULATION", {}],
    ["EXPIRED", { exDividendDate: vnDate(-3) }],
  ];
  for (const [status, patch] of cases) {
    it(status, () => {
      const p = getTradePhase({ ...base, ...patch }, NOW);
      expect(p.status).toBe(status);
      for (const t of [p.label, p.action, p.desc, p.safety]) expect(t).not.toMatch(ADVICE);
    });
  }
  it("ghi rõ là mô tả chưa kiểm định", () => {
    expect(getTradePhase({ ...base, exDividendDate: vnDate(50) }, NOW).safety).toBe("Mô tả, chưa kiểm định");
  });
});

describe("getDaysUntil: 'hôm nay' theo giờ Việt Nam", () => {
  it("01:00 sáng 17/12 giờ VN (18:00 UTC ngày 16/12): GDKHQ 17/12 là hôm nay", () => {
    expect(getDaysUntil("17/12/2026", new Date("2026-12-16T18:00:00Z"))).toBe(0);
    expect(getDaysUntil("18/12/2026", new Date("2026-12-16T18:00:00Z"))).toBe(1);
  });
  it("23:30 tối 17/12 giờ VN vẫn là ngày 17/12", () => {
    expect(getDaysUntil("17/12/2026", new Date("2026-12-17T16:30:00Z"))).toBe(0);
  });
});

describe("Lọc cờ rủi ro: hành vi giữ nguyên, nhãn nói đúng ngưỡng 3 cờ", () => {
  it("mã có 2 cờ vẫn đạt khi bật lọc (đúng như nhãn 'từ 3 cờ')", () => {
    const s: DividendStock = { ...base, fundamentalsReal: true, debtEquity: 1.5, pe: 40, sector: "Bất động sản", fields: { ...(base.fields ?? {}), de: "OK", pe: "OK" } as DividendStock["fields"] };
    expect(detectRiskFlags(s).length).toBe(2);
    expect(filterDetail(s, { ...DEFAULT_FILTER, hideRiskFlags: true, hideStaleEvents: false }).verdict).not.toBe("FAIL");
  });
});
