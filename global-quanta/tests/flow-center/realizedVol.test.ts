import { describe, expect, it } from "vitest";
import { prepareClosedDaily } from "../../src/lib/flow-center/prepareDaily";
import { RV_WINDOWS, buildRvSurface, logReturns, rvAt, rvSummary, SURFACE_LIMIT_NOTE } from "../../src/lib/flow-center/realizedVol";
import { series, volatilityDailyRv20 } from "./_fixture";

const prep = (n: number, o = {}) => prepareClosedDaily({ bars: series(n, 11, o) });

describe("bề mặt biến động thực hiện", () => {
  it("RV ≥ 0; giá hằng → 0; nhân giá với hằng số không đổi RV", () => {
    const flat = prepareClosedDaily({ bars: series(60).map((b) => ({ ...b, open: 50, high: 50, low: 50, close: 50 })) });
    const g0 = buildRvSurface(flat);
    expect(g0.z.flat().filter((v): v is number => v !== null).every((v) => v === 0)).toBe(true);
    const a = buildRvSurface(prep(200)), bBars = series(200, 11).map((b) => ({ ...b, open: b.open * 1000, high: b.high * 1000, low: b.low * 1000, close: b.close * 1000 }));
    const b = buildRvSurface(prepareClosedDaily({ bars: bBars }));
    a.z.forEach((row, yi) => row.forEach((v, xi) => { const w = b.z[yi][xi]; if (v === null) expect(w).toBeNull(); else expect(Math.abs(v - (w as number))).toBeLessThan(1e-8); }));
    expect(a.z.flat().filter((v): v is number => v !== null).every((v) => v >= 0)).toBe(true);
  });
  it("w=20 khớp công thức volatilityDaily (1 chữ số thập phân) ở MỌI tiền tố đủ điều kiện", () => {
    const bars = series(300, 5), p = prepareClosedDaily({ bars }), r = logReturns(p);
    let checked = 0;
    for (let t = 29; t < p.bars.length; t++) {
      const want = volatilityDailyRv20(p.bars.slice(0, t + 1));
      const got = rvAt(r, t, 20);
      expect(got).not.toBeNull();
      expect(Math.round((got as number) * 10) / 10).toBe(want); checked++;
    }
    expect(checked).toBeGreaterThan(200);
  });
  it("số nến tối thiểu: RV5 cần 6 nến, RV20 cần 21, RV120 cần 121", () => {
    for (const w of RV_WINDOWS) {
      const r = logReturns(prep(w + 1)), r2 = logReturns(prep(w));
      expect(rvAt(r, w, w)).not.toBeNull();
      expect(rvAt(r2, w - 1, w)).toBeNull();
    }
  });
  it("không nhìn trước: thêm một nến chỉ thêm một cột, các cột cũ không đổi", () => {
    const b = series(160, 9), g1 = buildRvSurface(prepareClosedDaily({ bars: b.slice(0, 150) }), { maxColumns: 150 });
    const g2 = buildRvSurface(prepareClosedDaily({ bars: b.slice(0, 151) }), { maxColumns: 151 });
    expect(g2.xs.length).toBe(g1.xs.length + 1);
    g1.z.forEach((row, yi) => row.forEach((v, xi) => expect(g2.z[yi][xi]).toBe(v)));
  });
  it("đứt đoạn không nối lợi suất: ô có cửa sổ chứa chỗ đứt là null, sau đủ w lợi suất mới có số", () => {
    const p = prep(100, { gapAt: 50, gapDays: 25 }), g = buildRvSurface(p, { maxColumns: 100 }), yi5 = g.ys.indexOf(5);
    expect(p.segmentStart[50]).toBe(true);
    expect(g.z[yi5][50]).toBeNull(); expect(g.z[yi5][54]).toBeNull(); expect(g.z[yi5][55]).not.toBeNull();
  });
  it("lưới: 6 hàng, tối đa 120 cột, missing đếm đúng, note có câu giới hạn nguyên văn và không có từ IV", () => {
    const g = buildRvSurface(prep(300));
    expect(g.ys).toEqual([5, 10, 20, 40, 60, 120]); expect(g.xs.length).toBe(120); expect(g.z.length).toBe(6);
    expect(g.missing).toBe(g.z.flat().filter((v) => v === null).length);
    expect(g.note).toContain(SURFACE_LIMIT_NOTE); expect(g.note).not.toMatch(/\bIV\b|implied|ngụ ý/i);
    expect(g.zMin).toBeLessThanOrEqual(g.zMax);
    const empty = buildRvSurface(prep(0)); expect(empty.xs).toEqual([]); expect(empty.zMin).toBeLessThanOrEqual(empty.zMax);
  });
  it("rvSummary: đúng số với ví dụ tính tay; RV5=0 hoặc thiếu -> null", () => {
    const grid = { mode: "rv" as const, xs: ["a", "b", "c", "d", "e", "f", "g"], ys: [5, 10, 20, 40, 60, 120], yLabels: [], unit: "%/năm" as const, zMin: 0, zMax: 1, missing: 0, note: "",
      z: [[10, 10, 10, 10, 10, 10, 10], [0, 0, 0, 0, 0, 0, 0], [20, 20, 20, 20, 20, 20, 24], [0, 0, 0, 0, 0, 0, 0], [30, 30, 30, 30, 30, 30, 30], [0, 0, 0, 0, 0, 0, 0]] as (number | null)[][] };
    const s = rvSummary(grid, 6), v = (id: string) => s.items.find((i) => i.id === id)!.value;
    expect(v("rv20")).toBe(24); expect(v("slope")).toBeCloseTo(200, 9); expect(v("chg5")).toBe(4); expect(s.date).toBe("g");
    expect(rvSummary(grid, 2).items.find((i) => i.id === "chg5")!.value).toBeNull();
    grid.z[0][6] = 0; expect(rvSummary(grid, 6).items.find((i) => i.id === "slope")!.value).toBeNull();
    expect(rvSummary(grid, 99).items.every((i) => i.value === null)).toBe(true);
  });
});
