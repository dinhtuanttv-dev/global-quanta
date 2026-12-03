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

describe("hội tụ với mức của mô hình", () => {
  it("chỉ báo nến nằm trong ±1,5% quanh đường biên / mức phá vỡ / thất bại / mục tiêu — bỏ nến ở xa", () => {
    const b = flatBars(40);
    set(b, 20, 100, 100.6, 97, 100.5);   // búa ở 100 — gần mức thất bại 99,5
    set(b, 30, 120, 120.6, 117, 120.5);  // búa ở 120 — xa mọi mức
    set(b, 35, 104.5, 108, 104.4, 104.2); // sao băng chạm đường biên trên (~105)
    const p = pattern({ failLevel: 99.5, targets: [130], levelAtBreakout: null,
      lines: [{ name: "Biên trên", i0: 0, p0: 105, i1: 39, p1: 105, d0: day(0), d1: day(39) }] });
    const s = candleConfluence(p, b);
    expect(s.map((x) => [x.date, x.kind, x.level])).toEqual([[day(35), "shootingStar", "Biên trên"], [day(20), "hammer", "Thất bại 50%"]]);
    expect(s[1]).toMatchObject({ direction: "bull", label: "Búa / Pinbar tăng", levelPrice: 99.5, price: 100.5 });
  });
  it("trước ngày bắt đầu mô hình không quét; tối đa `max` tín hiệu", () => {
    const b = flatBars(40);
    for (let k = 3; k < 40; k += 3) set(b, k, 100, 100.6, 97, 100.5);
    expect(candleConfluence(pattern({ startDate: day(30), failLevel: 100 }), b).every((x) => x.date >= day(30))).toBe(true);
    expect(candleConfluence(pattern({ failLevel: 100 }), b, { max: 3 })).toHaveLength(3);
  });
});
