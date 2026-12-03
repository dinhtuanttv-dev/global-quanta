// @vitest-environment node
// Bước 1 — Form-Fit (mô hình đang hình thành đúng mẫu nhất): 4 phần điểm, cờ Top-Fit, điểm dự kiến kích hoạt trên đường biên.
import { describe, expect, it } from "vitest";
import { barIdx, developingFit, lineAtIdx, triggerLine } from "./developingFit";
import { day, flatBars, pattern } from "./fixtures";

// 40 nến: biên độ thu hẹp dần (4 -> 1), KL giảm dần (2000 -> 500) — tam giác nén lý tưởng.
const bars = flatBars(40, (i) => { const w = 2 - (1.5 * i) / 39, vol = 2000 - (1500 * i) / 39; return { h: 100 + w, l: 100 - w, v: vol }; });
const upper = { name: "Biên trên", i0: 0, p0: 104, i1: 30, p1: 101, d0: day(0), d1: day(30) };
const lower = { name: "Biên dưới", i0: 2, p0: 96, i1: 32, p1: 99, d0: day(2), d1: day(32) };
// Điểm nằm đúng trên biên, nhịp đều (cách 8 / 8 / 8 / 6 nến).
const pts = [
  { name: "1", i: 0, date: day(0), price: 104 }, { name: "2", i: 8, date: day(8), price: 96.6 }, { name: "3", i: 16, date: day(16), price: 102.4 },
  { name: "4", i: 24, date: day(24), price: 98.2 }, { name: "5", i: 30, date: day(30), price: 101 },
];

describe("Form-Fit", () => {
  it("chỉ tính cho FORMING", () => {
    expect(developingFit(pattern({ state: "BREAKOUT" }), bars, 5)).toBeNull();
  });

  it("tam giác nén chuẩn, áp sát biên, còn 30% độ rộng tới đỉnh -> ≥ 80% và Top-Fit khi ≥ 4★", () => {
    const p = pattern({ points: pts, lines: [upper, lower], heightPct: 8, distancePct: 1.2, apexBarsAhead: 12, width: 40 });
    const f = developingFit(p, bars, 4)!;
    expect(f.parts.boundary).toBe(30);
    expect(f.parts.touches).toBe(25);
    expect(f.parts.coiling).toBe(25);
    expect(f.parts.proximity).toBe(20);
    expect(f.score).toBe(100);
    expect(f.isTopFit).toBe(true);
    expect(developingFit(p, bars, 3)!.isTopFit).toBe(false); // chưa đủ sao
    expect(developingFit({ ...p, distancePct: 5 }, bars, 5)!.isTopFit).toBe(false); // còn xa điểm phá vỡ
  });

  it("điểm dự kiến kích hoạt = đường biên trên (mô hình tăng) tại nến hiện tại", () => {
    const p = pattern({ points: pts, lines: [upper, lower], heightPct: 8 });
    expect(triggerLine(p, bars)?.name).toBe("Biên trên");
    const f = developingFit(p, bars, 4)!;
    expect(f.projected).toEqual({ date: day(39), price: Math.round((104 - (3 * 39) / 30) * 100) / 100 });
    expect(f.trigger).toEqual({ d0: day(0), p0: 104, d1: day(30), p1: 101 });
    expect(triggerLine({ ...p, dir: "bear" }, bars)?.name).toBe("Biên dưới");
  });

  it("không nén / không áp sát / thiếu điểm chạm -> điểm thấp; không có đường biên -> bám biên trung bình 15", () => {
    const loose = flatBars(40, (i) => ({ h: 100 + 1 + i * 0.1, l: 100 - 1 - i * 0.1, v: 1000 + i * 50 }));
    const f = developingFit(pattern({ points: pts.slice(0, 2), lines: [], distancePct: 9 }), loose, 4)!;
    expect(f.parts.boundary).toBe(15);
    expect(f.parts.coiling).toBe(0);
    expect(f.parts.proximity).toBe(0);
    expect(f.score).toBeLessThan(40);
  });

  it("chỉ số nến theo ngày + nội suy đường", () => {
    expect(barIdx(bars, day(5))).toBe(5);
    expect(barIdx(bars, "2025-01-01")).toBe(-1);
    expect(lineAtIdx(upper, bars, 15)).toBeCloseTo(102.5);
  });
});
