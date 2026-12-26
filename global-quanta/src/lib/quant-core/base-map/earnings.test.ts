// Nền giá · bảng lợi nhuận: số đối chiếu đọc từ ảnh mẫu MRNA.
import { describe, expect, it } from "vitest";
import { accelerationOf, buildEarnings, growthPct, type EarningsRow } from "./earnings";
import { buildBaseMap } from "./engine";
import { MRNA, PICTURE_DAY, upTo } from "./testkit";

const year = (period: string, eps: number, epsPrev: number, sales: number, salesPrev: number, estimate?: boolean): EarningsRow => ({ period, kind: "year", estimate, eps, epsPrev, sales, salesPrev });
/** Quý có tăng trưởng định trước: kỳ trước −1 / 100. */
const quarter = (period: string, eps: number | null, sales: number | null, estimate?: boolean): EarningsRow => ({ period, kind: "quarter", estimate, eps: eps == null ? null : -1 + eps / 100, epsPrev: -1, sales: sales == null ? null : 100 + sales, salesPrev: 100 });
const pct = (x: number | null) => (x == null ? null : Math.round(x));

describe("Nền giá · bảng lợi nhuận", () => {
  const rows = [year("2024", -9.28, -12.33, 3236, 6848), year("2025", -7.27, -9.28, 1944, 3236), year("2026", -7.06, -7.27, 2400, 1944, true), quarter("Q1", -35, 260), quarter("Q2", 8, 2), quarter("Q3", 175, 29)];
  it("tăng trưởng năm khớp ảnh", () => {
    const t = buildEarnings(rows);
    expect(t.years.map((y) => [y.period, y.estimate, pct(y.epsGrowthPct), pct(y.salesGrowthPct)])).toEqual([["2024", false, 25, -53], ["2025", false, 22, -40], ["2026", true, 3, 23]]);
  });
  it("ba quý: EPS −35 → 8 → 175 tăng tốc, doanh thu 260 → 2 → 29 lẫn lộn", () => {
    const t = buildEarnings(rows);
    expect(t.epsTrend.values.map(pct)).toEqual([-35, 8, 175]);
    expect(t.epsTrend.state).toBe("up");
    expect(t.salesTrend.values.map(pct)).toEqual([260, 2, 29]);
    expect(t.salesTrend.state).toBe("mixed");
  });
  it("chỉ lấy ba quý gần nhất, bỏ quý ước tính, không nhảy qua quý thiếu số", () => {
    const more = [quarter("Q4", 500, 900), ...rows, quarter("Q4E", 999, 999, true)];
    expect(buildEarnings(more).epsTrend).toMatchObject({ periods: ["Q1", "Q2", "Q3"], state: "up" });
    expect(buildEarnings([quarter("Q4", 1, 1), quarter("Q1", 2, 2), quarter("Q2", null, 3), quarter("Q3", 4, 4)]).epsTrend.state).toBeNull();
  });
  it("trạng thái tăng tốc: các biên", () => {
    expect([accelerationOf([3, 2, 1]), accelerationOf([1, 1, 2]), accelerationOf([1, 2]), accelerationOf([1, null, 2]), accelerationOf([])]).toEqual(["down", "mixed", null, null, null]);
  });
  it("mẫu số là |kỳ trước|; 0 hoặc thiếu -> null", () => {
    expect([growthPct(1, -1), growthPct(-2, -1), growthPct(1, 0), growthPct(1, null), growthPct(null, 1), growthPct(NaN, 1)]).toEqual([200, -100, null, null, null, null]);
  });
  it("dòng ATR lấy từ tài liệu nền giá; không có tài liệu -> null", () => {
    const { atr } = buildEarnings([], buildBaseMap(upTo(MRNA, PICTURE_DAY), { tf: "D" }));
    expect(atr.atrPct).toBeCloseTo(8.3, 1);
    expect(atr.midPct).toBeCloseTo(4.9, 1);
    expect(atr.atrMultiple).toBeCloseTo(0.6, 1);
    expect(buildEarnings([]).atr).toEqual({ atrPct: null, midPct: null, atrMultiple: null });
  });
});

it("kỳ trước gần 0: phần trăm quá lớn nên không kết luận tăng tốc hay giảm tốc", () => {
  expect(accelerationOf([5000, 3000, 20])).toBeNull();
  expect(accelerationOf([999, 500, 20])).toBe("down");
});

it("tăng tốc xét trên số đã làm tròn như bảng hiện: 7 → 7 → 7 không phải giảm tốc", () => {
  expect(accelerationOf([7.4, 7.2, 6.9])).toBe("mixed");
  expect(accelerationOf([-35, 8, 175])).toBe("up");
  expect(accelerationOf([260, 2, 29])).toBe("mixed");
});
