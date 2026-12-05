// @vitest-environment node
// Bước 1 — hội tụ nến: nhận đúng mẫu 1–3 thanh, CHỈ tại nến trong ±1,5% quanh mức của mô hình.
import { describe, expect, it } from "vitest";
import type { CompactBar } from "../../../hooks/usePatterns";
import { candleAt, candleConfluence } from "./candleConfluence";
import { day, flatBars, pattern } from "./fixtures";

const set = (bars: CompactBar[], k: number, o: number, h: number, l: number, c: number, v = 1000) => { bars[k] = [day(k), o, h, l, c, v]; };

describe("mẫu nến", () => {
  it("nhấn chìm tăng / giảm", () => {
    const b = flatBars(5); set(b, 3, 101, 101.5, 99.5, 100); set(b, 4, 99.8, 102, 99.6, 101.6);
    expect(candleAt(b, 4)).toEqual({ kind: "engulfing", direction: "bull" });
    set(b, 3, 100, 101.5, 99.5, 101); set(b, 4, 101.2, 101.4, 99, 99.5);
    expect(candleAt(b, 4)).toEqual({ kind: "engulfing", direction: "bear" });
  });
  it("búa / sao băng (râu ≥ 2× thân), marubozu cần KL ≥ 1,5× TB 25", () => {
    const b = flatBars(30); set(b, 29, 100, 100.6, 97, 100.5);
    expect(candleAt(b, 29)).toEqual({ kind: "hammer", direction: "bull" });
    set(b, 29, 100.5, 104, 99.9, 100);
    expect(candleAt(b, 29)).toEqual({ kind: "shootingStar", direction: "bear" });
    set(b, 29, 100, 104.1, 99.9, 104, 1600);
    expect(candleAt(b, 29)).toEqual({ kind: "marubozu", direction: "bull" });
    set(b, 29, 100, 104.1, 99.9, 104, 1200);
    expect(candleAt(b, 29)).toBeNull();
  });
  it("sao mai / sao hôm (3 thanh)", () => {
    const b = flatBars(5); set(b, 2, 104, 104.2, 99.8, 100); set(b, 3, 99.8, 100.2, 99.4, 99.9); set(b, 4, 100, 103.5, 99.9, 103.2);
    expect(candleAt(b, 4)).toEqual({ kind: "morningStar", direction: "bull" });
    set(b, 2, 100, 104.2, 99.8, 104); set(b, 3, 104.1, 104.5, 103.8, 104.2); set(b, 4, 104, 104.1, 100.5, 100.8);
    expect(candleAt(b, 4)).toEqual({ kind: "eveningStar", direction: "bear" });
  });
});

describe("hội tụ với mức của mô hình — SN1 chỉ vị trí quan trọng", () => {
  // Nến nền đi ngang quanh 100 (biên độ 2) → ATR ≈ 2, ngưỡng chạm ≈ 1.
  it("nến trong vùng nhưng KHÔNG ở vị trí quan trọng (không phá vỡ / đỉnh-đáy) → bỏ, kể cả khi sát đường biên", () => {
    const b = flatBars(40);
    for (let k = 4; k < 40; k += 4) { set(b, k - 1, 101, 101.2, 99.5, 99.6); set(b, k, 100, 100.6, 97, 100.5, 3000); }
    const p = pattern({ failLevel: 99.5, lines: [{ name: "Biên dưới", i0: 0, p0: 98, i1: 39, p1: 98, d0: day(0), d1: day(39) }] });
    expect(candleConfluence(p, b)).toEqual([]);
  });
  it("đáy mô hình: búa sau đợt giảm được giữ (không cần KL); đỉnh mô hình chỉ nhận nến giảm", () => {
    const b = flatBars(40);
    set(b, 16, 101, 101.5, 100.5, 101); set(b, 19, 100, 100.3, 99, 99.2); set(b, 20, 99, 99.3, 95, 99.2); // đáy tại 20: búa sau giảm
    set(b, 30, 100, 100.6, 97, 100.5); // búa tại đỉnh 30 → sai chiều, bỏ
    const p = pattern({ points: [{ name: "Đáy 2", i: 20, date: day(20), price: 95 }, { name: "Đỉnh 3", i: 30, date: day(30), price: 100.6 }] });
    const s = candleConfluence(p, b);
    expect(s.map((x) => [x.date, x.kind, x.where, x.level])).toEqual([[day(20), "hammer", "pivot", "Đáy 2"]]);
  });
  it("nến phá vỡ cùng chiều + KL ≥ 1,2× TB20 được ưu tiên; KL thấp thì bỏ", () => {
    const b = flatBars(40);
    set(b, 34, 99.5, 100, 99.4, 99.6); set(b, 35, 99.5, 103.2, 99.4, 103, 2500); // nhấn chìm tăng tại phá vỡ
    const p = pattern({ levelAtBreakout: 101, breakout: { date: day(35), price: 103, volRatio: 2.5, confirmDate: null } });
    expect(candleConfluence(p, b).map((x) => [x.date, x.where])).toEqual([[day(35), "breakout"]]);
    set(b, 35, 99.5, 103.2, 99.4, 103, 1100);
    expect(candleConfluence(p, b)).toEqual([]);
  });
  it("tối đa 3 tín hiệu, cách nhau ≥ 5 nến", () => {
    const b = flatBars(60);
    const pts = [10, 12, 20, 30, 40, 50].map((k, j) => { set(b, k - 1, 100.5, 101, 99.8, 99.9); set(b, k, 99.8, 100, 96, 99.7); return { name: `Đáy ${j + 1}`, i: k, date: day(k), price: 96 }; });
    for (const k of [10, 12, 20, 30, 40, 50]) set(b, k - 4, 102, 102.5, 101.5, 102);
    const s = candleConfluence(pattern({ points: pts }), b);
    expect(s.length).toBeLessThanOrEqual(3);
    const ks = s.map((x) => x.date).sort();
    for (let j = 1; j < ks.length; j++) expect((Date.parse(ks[j]) - Date.parse(ks[j - 1])) / 864e5).toBeGreaterThanOrEqual(5);
  });
});
