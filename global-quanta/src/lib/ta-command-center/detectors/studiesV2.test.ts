// T-150 (Chart Pro C6): đối chiếu số từng chỉ báo — (1) ví dụ tính tay trên chuỗi nhỏ, (2) bản tham chiếu viết độc lập theo định nghĩa
// (vòng lặp thẳng, không dùng lại hàm của module) trên chuỗi 300 nến giả có xu hướng + dao động.
import { describe, expect, it } from "vitest";
import { accDist, aroon, donchian, fractals, keltner, linreg, periodKey, pivotStandard, roc, trix, vwapAnchored } from "./studiesV2";
import type { OhlcvBar } from "../types";

const bar = (date: string, o: number, h: number, l: number, c: number, v = 100): OhlcvBar => ({ date, open: o, high: h, low: l, close: c, volume: v });
const day = (i: number) => new Date(Date.UTC(2026, 0, 5) + i * 86_400_000).toISOString().slice(0, 10);
const long: OhlcvBar[] = Array.from({ length: 300 }, (_, i) => {
  const c = 100 + i * 0.15 + 8 * Math.sin(i / 7) + 3 * Math.cos(i / 2.3);
  return bar(day(i), c - 0.6 * Math.sin(i), c + 1.5 + (i % 5) * 0.3, c - 1.4 - (i % 3) * 0.4, c, 1000 + ((i * 37) % 500));
});
const close = (xs: (number | null)[], ys: (number | null)[], eps = 1e-9) => {
  expect(xs.length).toBe(ys.length);
  xs.forEach((x, i) => { if (ys[i] == null) expect(x).toBeNull(); else expect(Math.abs((x as number) - (ys[i] as number))).toBeLessThan(eps * Math.max(1, Math.abs(ys[i] as number))); });
};
// --- tham chiếu độc lập ---
const refEma = (xs: number[], n: number) => { const out: (number | null)[] = xs.map(() => null); const k = 2 / (n + 1); let e = 0; for (let i = 0; i < xs.length; i++) { if (i < n - 1) continue; if (i === n - 1) { e = xs.slice(0, n).reduce((a, b) => a + b) / n; } else e = k * xs[i] + (1 - k) * e; out[i] = e; } return out; };
const refAtr = (b: OhlcvBar[], n: number) => { const tr = b.map((x, i) => (i === 0 ? x.high - x.low : Math.max(x.high - x.low, Math.abs(x.high - b[i - 1].close), Math.abs(x.low - b[i - 1].close)))); const out: (number | null)[] = b.map(() => null); let v = 0; for (let i = 0; i < b.length; i++) { if (i === n - 1) v = tr.slice(0, n).reduce((a, x) => a + x) / n; else if (i >= n) v = (v * (n - 1) + tr[i]) / n; else continue; out[i] = v; } return out; };

describe("Keltner (20, 2, ATR 10)", () => {
  it("giữa = EMA 20 đóng cửa; biên = giữa ± 2 · ATR 10 (RMA)", () => {
    const k = keltner(long), m = refEma(long.map((b) => b.close), 20), a = refAtr(long, 10);
    close(k.mid, m);
    close(k.upper, m.map((x, i) => (x == null || a[i] == null ? null : x + 2 * (a[i] as number))));
    close(k.lower, m.map((x, i) => (x == null || a[i] == null ? null : x - 2 * (a[i] as number))));
  });
});

describe("Donchian (n)", () => {
  it("tính tay n = 3", () => {
    const b = [bar(day(0), 0, 5, 1, 3), bar(day(1), 0, 7, 2, 3), bar(day(2), 0, 6, 0, 3), bar(day(3), 0, 4, 3, 3)];
    expect(donchian(b, 3)).toEqual({ upper: [null, null, 7, 7], lower: [null, null, 0, 0], mid: [null, null, 3.5, 3.5] });
  });
});

describe("VWAP neo kỳ", () => {
  it("tính tay: đặt lại đầu tuần (thứ Hai)", () => {
    // 2026-01-09 thứ Sáu, 2026-01-12 thứ Hai.
    const b = [bar("2026-01-08", 0, 12, 9, 9, 100), bar("2026-01-09", 0, 15, 12, 12, 300), bar("2026-01-12", 0, 21, 18, 18, 50)];
    // hlc3: 10, 13, 19 -> (10·100 + 13·300) / 400 = 12,25; tuần mới 19.
    expect(vwapAnchored(b, "W")).toEqual([10, 12.25, 19]);
    expect(vwapAnchored(b, "D")).toEqual([10, 13, 19]);
    expect(periodKey("2026-01-11", "W")).toBe("2026-01-05");
    expect(periodKey("2026-01-12T10:15:00", "D")).toBe("2026-01-12");
    expect(periodKey("2026-01-11T18:30:00Z", "D")).toBe("2026-01-12"); // 01:30 sáng 12/01 giờ VN
    expect(periodKey("2026-01-12T09:15:00+07:00", "D")).toBe("2026-01-12");
  });
  it("kỳ không có khối lượng -> null", () => {
    expect(vwapAnchored([bar(day(0), 0, 2, 1, 1, 0)], "D")).toEqual([null]);
  });
});

describe("ROC (9)", () => {
  it("100 · (C − C[n]) / C[n]", () => {
    const r = roc(long, 9);
    close(r, long.map((b, i) => (i < 9 ? null : (100 * (b.close - long[i - 9].close)) / long[i - 9].close)));
    expect(roc([bar(day(0), 0, 0, 0, 50), bar(day(1), 0, 0, 0, 55)], 1)).toEqual([null, 10]);
  });
});

describe("TRIX (18)", () => {
  it("10000 · Δ EMA³(log close) — trùng tham chiếu độc lập", () => {
    const lg = long.map((b) => Math.log(b.close));
    const e1 = refEma(lg, 18), s1 = e1.findIndex((v) => v != null);
    const e2 = e1.map(() => null as number | null); refEma(e1.slice(s1) as number[], 18).forEach((v, i) => { e2[s1 + i] = v; });
    const s2 = e2.findIndex((v) => v != null);
    const e3 = e1.map(() => null as number | null); refEma(e2.slice(s2) as number[], 18).forEach((v, i) => { e3[s2 + i] = v; });
    close(trix(long, 18), e3.map((v, i) => (i === 0 || v == null || e3[i - 1] == null ? null : 10000 * (v - (e3[i - 1] as number)))), 1e-7);
    expect(trix(long, 18).filter((v) => v != null).length).toBe(300 - 3 * 17 - 1);
  });
});

describe("Aroon (n)", () => {
  it("tính tay n = 4: đỉnh cách 1 nến -> 75, đáy ở nến hiện tại -> 100", () => {
    const b = [3, 5, 4, 6, 2].map((v, i) => bar(day(i), 0, v + 1, v - 1, v));
    expect(aroon(b, 4)).toEqual({ up: [null, null, null, null, 75], down: [null, null, null, null, 100] });
  });
  it("đúng định nghĩa trên chuỗi dài", () => {
    const n = 14, r = aroon(long, n);
    for (let i = n; i < long.length; i += 17) {
      const win = long.slice(i - n, i + 1);
      const hiAgo = n - win.map((b) => b.high).lastIndexOf(Math.max(...win.map((b) => b.high)));
      const loAgo = n - win.map((b) => b.low).lastIndexOf(Math.min(...win.map((b) => b.low)));
      expect([r.up[i], r.down[i]]).toEqual([(100 * (n - hiAgo)) / n, (100 * (n - loAgo)) / n]);
    }
  });
});

describe("A/D", () => {
  it("tính tay: CLV · KL cộng dồn, H = L góp 0", () => {
    const b = [bar(day(0), 0, 10, 0, 8, 100), bar(day(1), 0, 10, 0, 2, 50), bar(day(2), 0, 5, 5, 5, 999)];
    // CLV: (8−0 − (10−8))/10 = 0,6 -> 60; (2 − 8)/10 = −0,6 · 50 = −30 -> 30; H=L -> 30.
    expect(accDist(b).map((x) => Math.round(x * 1e9) / 1e9)).toEqual([60, 30, 30]);
  });
});

describe("Pivot chuẩn", () => {
  it("tính tay theo tháng: kỳ trước H 110 L 90 C 100", () => {
    const b = [bar("2026-01-30", 0, 110, 95, 98), bar("2026-01-31", 0, 105, 90, 100), bar("2026-02-02", 0, 101, 99, 100), bar("2026-02-03", 0, 101, 99, 100)];
    const p = pivotStandard(b, "M");
    expect([p.p[3], p.r1[3], p.s1[3], p.r2[3], p.s2[3], p.r3[3], p.s3[3]]).toEqual([100, 110, 90, 120, 80, 130, 70]);
    expect([p.p[0], p.p[1], p.p[2]]).toEqual([null, null, 100]); // kỳ đầu chưa có kỳ trước -> trống; kỳ mới có giá trị ngay nến đầu
  });
});

describe("Hồi quy tuyến tính (LSMA)", () => {
  it("chuỗi thẳng -> đúng giá cuối; chuỗi dài trùng bình phương nhỏ nhất tham chiếu", () => {
    const line = Array.from({ length: 10 }, (_, i) => bar(day(i), 0, 0, 0, 5 + 2 * i));
    expect(linreg(line, 5).slice(4).map((v) => Math.round((v as number) * 1e9) / 1e9)).toEqual([13, 15, 17, 19, 21, 23]);
    const n = 25, r = linreg(long, n);
    for (let i = n - 1; i < long.length; i += 23) {
      const ys = long.slice(i - n + 1, i + 1).map((b) => b.close), xm = (n - 1) / 2, ym = ys.reduce((a, b) => a + b) / n;
      const slope = ys.reduce((a, y, x) => a + (x - xm) * (y - ym), 0) / ys.reduce((a, _y, x) => a + (x - xm) ** 2, 0);
      expect(Math.abs((r[i] as number) - (ym + slope * (n - 1 - xm)))).toBeLessThan(1e-9);
    }
  });
});

describe("Fractals Williams (2)", () => {
  it("tính tay: đỉnh ở nến 2, đáy ở nến 4; hai mép không xét", () => {
    const hl: [number, number][] = [[5, 3], [6, 4], [9, 5], [7, 3], [6, 1], [7, 2], [8, 4]];
    const b = hl.map(([h, l], i) => bar(day(i), 0, h, l, (h + l) / 2));
    expect(fractals(b, 2)).toEqual({ up: [null, null, 9, null, null, null, null], down: [null, null, null, null, 1, null, null] });
  });
});
