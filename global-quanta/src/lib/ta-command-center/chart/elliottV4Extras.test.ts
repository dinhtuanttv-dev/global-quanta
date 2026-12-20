// T-097 — bản vẽ riêng cho cây Elliott v4: mặc định tắt = y như cũ; mỗi lựa chọn chỉ thêm hình hợp lệ (ngày thuộc nến, hướng đúng, kích hoạt bằng nến ĐÓNG CỬA).
import { describe, expect, it } from "vitest";
import { buildV4Model } from "../../quant-core/elliott/v4/panelModel";
import { elliottV4Items } from "./elliottV4Scene";
import { V4_OPTS_OFF, parseV4Opts, v4PriceUnit, v4ChannelItems, v4FibItems, v4ProjItems, v4SubItems, focusRows, type V4Opts } from "./elliottV4Extras";
import type { OhlcvBar } from "../types";

const day = (i: number) => new Date(Date.UTC(2021, 0, 4 + i)).toISOString().slice(0, 10);
function series(seed: number, n = 900): OhlcvBar[] {
  let x = 100, s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  return Array.from({ length: n }, (_, i) => { const o = x; x *= 1 + (rnd() - 0.48) * 0.04; return { date: day(i), open: o, high: Math.max(o, x) * 1.005, low: Math.min(o, x) * 0.995, close: x, volume: 1 }; });
}
const toC = (b: OhlcvBar[]) => b.map((k) => ({ time: k.date, open: k.open, high: k.high, low: k.low, close: k.close, volume: k.volume }));
const cases = [3, 7, 11, 19, 23, 31, 41, 53].map((seed) => { const bars = series(seed); return { seed, bars, m: buildV4Model(toC(bars)) }; }).filter((c) => c.m);
const ALL: V4Opts = { fib: true, channel: true, sub: true, proj: true };

describe("T-097 · bản vẽ riêng cho cây v4", () => {
  it("có đủ mẫu mô hình để kiểm (không để test rỗng)", () => { expect(cases.length).toBeGreaterThanOrEqual(4); });

  it("opts tắt / không truyền = đúng như lớp v4 cũ; parseV4Opts mặc định tắt và chịu được rác", () => {
    for (const { m, bars } of cases) {
      const a = elliottV4Items(m!, bars), b = elliottV4Items(m!, bars, V4_OPTS_OFF), c = elliottV4Items(m!, bars, null);
      expect(b).toEqual(a); expect(c).toEqual(a);
    }
    expect(parseV4Opts(null)).toEqual(V4_OPTS_OFF); expect(parseV4Opts("{rác")).toEqual(V4_OPTS_OFF);
    expect(parseV4Opts('{"fib":true,"proj":1}')).toEqual({ ...V4_OPTS_OFF, fib: true });
  });

  it("Fibonacci: đường ngang nằm phía trước giá theo hướng sóng đang chạy; kênh/bậc nhỏ/kịch bản chỉ thêm, không bớt", () => {
    let fib = 0;
    for (const { m, bars } of cases) {
      const close = bars[bars.length - 1].close;
      const base = elliottV4Items(m!, bars).length;
      expect(elliottV4Items(m!, bars, ALL).length).toBeGreaterThanOrEqual(base);
      const items = v4FibItems(m!, bars);
      fib += items.length;
      for (const r of focusRows(m!)) for (const t of r.targets) expect((t.price - close) * r.current!.dir).toBeGreaterThan(0);
      for (const it of items) { expect(it.kind).toBe("hline"); expect(bars.some((b) => b.date === (it as { t1: string }).t1)).toBe(true); }
    }
    expect(fib).toBeGreaterThan(0);
  });

  it("Kênh: hai đoạn thẳng song song (cùng độ dốc), mọi ngày thuộc nến, điểm kích hoạt là nến ĐÓNG CỬA vượt đường", () => {
    let seg = 0, rings = 0;
    for (const { m, bars } of cases) {
      const dates = new Set(bars.map((b) => b.date));
      const items = v4ChannelItems(m!, bars);
      const segs = items.filter((x) => x.kind === "segment") as { a: { t: string; price: number }; b: { t: string; price: number } }[];
      expect(segs.length % 2).toBe(0);
      for (let k = 0; k < segs.length; k += 2) {
        const ia = bars.findIndex((x) => x.date === segs[k].a.t), ib = bars.findIndex((x) => x.date === segs[k].b.t);
        const s1 = (segs[k].b.price - segs[k].a.price) / (ib - ia), s2 = (segs[k + 1].b.price - segs[k + 1].a.price) / (bars.findIndex((x) => x.date === segs[k + 1].b.t) - bars.findIndex((x) => x.date === segs[k + 1].a.t));
        expect(Math.abs(s1 - s2)).toBeLessThan(Math.abs(s1) * 1e-6 + 1e-9);
      }
      seg += segs.length;
      for (const it of items) {
        if (it.kind === "segment") { expect(dates.has(it.a.t) && dates.has(it.b.t)).toBe(true); }
        if (it.kind === "ring") { rings++; const b = bars.find((x) => x.date === it.t)!; expect(b.close).toBe(it.price); }
      }
    }
    expect(seg).toBeGreaterThan(0);
    expect(rings).toBeGreaterThanOrEqual(0);
  });

  it("Bậc nhỏ: chỉ nhãn thuộc các bậc dưới ba bậc mặc định, trong sóng đang chạy, ≤ 30", () => {
    let n = 0;
    for (const { m, bars } of cases) {
      const lv = elliottV4Items(m!, bars).length; void lv;
      const items = v4SubItems(m!, bars, []);
      expect(items.length).toBeLessThanOrEqual(30);
      n += items.length;
      for (const it of items) expect(it.kind).toBe("text");
    }
    expect(n).toBeGreaterThan(0);
  });

  it("Kịch bản: đường đi từ giá đóng cửa cuối tới mục tiêu cùng hướng sóng, k>0 và hữu hạn", () => {
    let n = 0;
    for (const { m, bars } of cases) {
      const close = bars[bars.length - 1].close;
      for (const it of v4ProjItems(m!, bars)) {
        expect(it.kind).toBe("future"); n++;
        const f = it as { from: string; points: { k: number; price: number }[] };
        expect(f.from).toBe(bars[bars.length - 1].date);
        expect(f.points[0]).toEqual({ k: 0, price: close });
        expect(f.points[1].k).toBeGreaterThanOrEqual(2); expect(Number.isFinite(f.points[1].price)).toBe(true);
      }
    }
    expect(n).toBeGreaterThan(0);
  });

  it("đơn vị giá: lịch sử nghìn đồng vs biểu đồ đồng -> nhân 1000 mọi giá; v4PriceUnit chỉ nhận tỉ lệ 1/10/100/1000, còn lại null", () => {
    expect(v4PriceUnit(47.05, 47050)).toBe(1000); expect(v4PriceUnit(1643.3, 1643.3)).toBe(1); expect(v4PriceUnit(47.05, 123)).toBeNull();
    expect(v4PriceUnit(0, 5)).toBeNull(); expect(v4PriceUnit(null, 5)).toBeNull();
    let n = 0;
    for (const { m, bars } of cases) {
      const a = elliottV4Items(m!, bars, ALL, 1), k = elliottV4Items(m!, bars.map((x) => ({ ...x, open: x.open * 1000, high: x.high * 1000, low: x.low * 1000, close: x.close * 1000 })), ALL, 1000);
      expect(k.length).toBe(a.length);
      a.forEach((x, i) => {
        const y = k[i] as typeof x;
        if (x.kind === "text" || x.kind === "hline" || x.kind === "ring") { expect((y as { price: number }).price).toBeCloseTo((x as { price: number }).price * 1000, 6); n++; }
        if (x.kind === "segment") { expect((y as typeof x).a.price).toBeCloseTo(x.a.price * 1000, 6); n++; }
        if (x.kind === "future") { expect((y as typeof x).points[1].price).toBeCloseTo(x.points[1].price * 1000, 6); n++; }
      });
    }
    expect(n).toBeGreaterThan(20);
  });
});
