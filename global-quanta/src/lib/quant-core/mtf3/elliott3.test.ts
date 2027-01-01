// MTF v3 · S3 — hợp lưu Elliott × dải EMA: bất biến cấu trúc kết quả, ngày ghim đúng chuỗi, mục tiêu đúng phía, đồng thuận cắt lỗ.
import { describe, expect, it } from "vitest";
import type { Bar } from "../math";
import { analyze3 } from "./frame";
import { elliott3, ELLIOTT3, type Elliott3 } from "./elliott3";
import { buildStructure3 } from "./doc";

function walk(n: number, seed: number, drift: number): Bar[] {
  let s = seed, p = 30000;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const out: Bar[] = [];
  for (let k = 0; out.length < n; k++) {
    const dt = new Date(Date.UTC(2019, 0, 7) + k * 86400000);
    if (dt.getUTCDay() % 6 === 0) continue;
    const r = drift + 0.02 * (rnd() + rnd() + rnd() - 1.5) + 0.004 * Math.sin(out.length / 30);
    const o = p, c = p * (1 + r);
    out.push({ date: dt.toISOString().slice(0, 10), open: o, high: Math.max(o, c) * (1 + rnd() * 0.008), low: Math.min(o, c) * (1 - rnd() * 0.008), close: c, volume: 1e6 });
    p = c;
  }
  return out;
}

describe("MTF v3 · S3 Elliott × EMA", () => {
  for (const [seed, drift] of [[3, 0.0012], [9, -0.0008], [21, 0.0004]] as const) {
    it(`bất biến kết quả (seed ${seed})`, () => {
      const bars = walk(1200, seed, drift), e = elliott3(bars, analyze3(bars));
      expect(["strong", "partial", "none"]).toContain(e.confluence);
      if (e.waveEnd) {
        const w = e.waveEnd;
        if (w.date) expect(bars.some((b) => b.date === w.date)).toBe(true);
        if (w.band) expect(w.band[0]).toBeLessThanOrEqual(w.band[1]);
        if (w.retrace != null) {
          const [lo, hi] = w.wave === "2" ? ELLIOTT3.w2Retrace : ELLIOTT3.w4Retrace;
          expect(w.inFibZone).toBe(w.retrace >= lo && w.retrace <= hi);
        }
        expect(e.confluence === "strong").toBe(!!(w.inFibZone && w.inEmaBand));
      } else expect(e.confluence).toBe("none");
      if (e.waveEnd) expect(e.day?.template === "wave3" || e.day?.template === "wave5").toBe(true);
      if (e.nested3) expect(e.day?.template === "wave3" && e.week?.template === "wave3").toBe(true);
      if (e.stopAgreement) expect(e.invalidation?.side).toBe("below");
      if (e.invalidation && e.trigger) expect(e.invalidation.side === "below" ? e.invalidation.price < e.trigger.price : e.invalidation.price > e.trigger.price).toBe(true);
    });
  }
});

// EW-62: thẻ từng hiện "vô hiệu dưới 42.000" khi giá đã ở 41.600 (SAB, 31/12/2026).
describe("MTF v3 · kịch bản đã bị phá mốc vô hiệu", () => {
  /** Giá hiện tại đã nằm sai phía của mốc vô hiệu đang hiển thị. */
  const wrongSide = (e: Elliott3, close: number) => !!e.invalidation && (e.invalidation.side === "below" ? close < e.invalidation.price : close > e.invalidation.price);
  const runs = ([[3, 0.0012], [9, -0.0008], [21, 0.0004], [5, -0.0002]] as const).flatMap(([seed, drift]) => {
    const bars = walk(1200, seed, drift);
    return Array.from({ length: 12 }, (_, k) => {
      const cut = bars.slice(0, 760 + k * 40), a = analyze3(cut);
      return { cut, close: cut[cut.length - 1].close, off: elliott3(cut, a), on: elliott3(cut, a, { alive: true }) };
    });
  });

  it("tắt: lỗi có thật trên mẫu này; bật: không còn ca nào", () => {
    expect(runs.filter((r) => wrongSide(r.off, r.close)).length).toBeGreaterThan(0);
    expect(runs.filter((r) => wrongSide(r.on, r.close)).length).toBe(0);
  });
  it("bật: mọi kịch bản bị bỏ đều có phiên phá mốc thật, kịch bản còn sống giữ nguyên", () => {
    const dead = runs.flatMap((r) => (r.on.dead ?? []).map((d) => ({ d, bar: r.cut.find((b) => b.date === d.date) })));
    expect(dead.length).toBeGreaterThan(0);
    for (const { d, bar } of dead) {
      const extreme = d.side === "below" ? bar?.low : bar && -bar.high;
      expect(extreme).toBeLessThanOrEqual((d.side === "below" ? d.price : -d.price) + 0.01);
    }
    const same = runs.filter((r) => !r.on.dead);
    expect(same.length).toBeGreaterThan(0);
    for (const r of same) expect(r.on).toEqual(r.off);
  });
  it("mặc định tắt: kết quả không có trường mới", () => {
    for (const r of runs) expect("dead" in r.off).toBe(false);
  });
  it("bật: mục tiêu 2 của kế hoạch luôn xa hơn mục tiêu 1", () => {
    const plans = runs.map((r) => [buildStructure3(r.cut).decision.plan, buildStructure3(r.cut, { elliottAlive: true }).decision.plan] as const);
    const bad = (p: (typeof plans)[number][number]) => !!p && p.target2 != null && p.target2 <= p.target1;
    expect(plans.filter(([, on]) => !!on).length).toBeGreaterThan(0);
    expect(plans.filter(([off]) => bad(off)).length).toBeGreaterThan(0);
    expect(plans.filter(([, on]) => bad(on)).length).toBe(0);
  });
});
