import { describe, expect, it } from "vitest";
import { advance, clockAngle, FLIGHT, flightCount, flightGeom, flightTier, geniePath, landed, particleAt, poseOf, shadesOf, sweepMask, sweepOrder, type Flight } from "./flight";

const lamp = { x: 350, y: 752 }, panel = { left: 0, top: 0, width: 390, height: 716 };
const g = flightGeom(lamp, { left: 12, top: 60, width: 366, height: 300 }, panel);
const run = (f: Flight, ms: number, ready = true) => { let s = f; for (let i = 0; i < ms / 10; i++) s = advance(s, 10, ready); return s; };

describe("T-222 đường bay: tiến độ", () => {
  it("mở hết trong openMs, thu hết trong closeMs, không vượt 0..1", () => {
    const up = run({ p: 0, dir: 1 }, FLIGHT.openMs + 20);
    expect(up.p).toBe(1); expect(landed(up)).toBe(true);
    const down = run({ p: 1, dir: -1 }, FLIGHT.closeMs + 20);
    expect(down.p).toBe(0); expect(landed(down)).toBe(true);
  });
  it("bấm giữa chừng: đổi chiều đi tiếp từ đúng chỗ đang bay, không nhảy", () => {
    const mid = run({ p: 0, dir: 1 }, FLIGHT.openMs / 2);
    const back = advance({ p: mid.p, dir: -1 }, 10, true);
    expect(mid.p).toBeGreaterThan(0.45); expect(mid.p).toBeLessThan(0.55);
    expect(mid.p - back.p).toBeGreaterThan(0); expect(mid.p - back.p).toBeLessThan(0.02);
  });
  it("bảng chưa tải xong: dừng ở hold (Thần đèn đã ra, chưa kết bảng); tải xong thì đi tiếp", () => {
    const wait = run({ p: 0, dir: 1 }, 10_000, false);
    expect(wait.p).toBe(FLIGHT.hold); expect(landed(wait)).toBe(false); expect(poseOf(wait.p).reveal).toBe(0); expect(poseOf(wait.p).genie).toBe(1);
    expect(run(wait, FLIGHT.openMs).p).toBe(1);
    expect(advance({ p: 0.7, dir: 1 }, 10, false).p).toBe(0.7); // đang quá hold thì đứng yên, không giật lùi
  });
});

describe("T-222 đường bay: tư thế", () => {
  it("p = 0: không còn gì trên màn hình; p = 1: bảng hiện đủ, Thần đèn và xoáy đã tan", () => {
    const a = poseOf(0), b = poseOf(1);
    expect([a.genie, a.sweep, a.dim, a.vortex, a.lamp, a.travel]).toEqual([0, 0, 0, 0, 0, 0]);
    expect([b.genie, b.sweep, b.dim, b.pull, b.vortex, b.lamp]).toEqual([0, 1, 1, 0, 0, 0]);
  });
  it("Thần đèn ra khỏi đèn trước, bảng kết sau; lúc thu thì ngược lại", () => {
    expect(poseOf(0.3).genie).toBe(1); expect(poseOf(0.3).sweep).toBe(0);
    expect(poseOf(0.45).travel).toBe(1); expect(poseOf(0.45).sweep).toBeLessThan(0.1);
  });
});

describe("T-222 đường bay: hạt", () => {
  const targets = [[20, 30], [380, 700], [195, 60], [60, 500], [300, 100]] as const;
  it("rời đúng miệng đèn và đáp đúng đích với mọi seed (kể cả hạt lượn thêm một vòng)", () => {
    for (const [x, y] of targets) for (const seed of [0.1, 0.64, 0.66, 0.99]) {
      const o = sweepOrder(g, x, y), a = particleAt(g, { x, y }, o, seed, 0), b = particleAt(g, { x, y }, o, seed, 1);
      expect(a.x).toBeCloseTo(lamp.x, 6); expect(a.y).toBeCloseTo(lamp.y, 6);
      expect(b.x).toBeCloseTo(x, 6); expect(b.y).toBeCloseTo(y, 6);
      expect(a.a).toBe(0); expect(b.a).toBe(0); // trong đèn và khi bảng đã hiện: hạt không che chữ
    }
  });
  it("hạt đáp đúng lúc cánh quạt quét tới, nên chữ hiện ngay dưới hạt", () => {
    for (const [x, y] of targets) {
      const o = sweepOrder(g, x, y), arrive = (1 - FLIGHT.dur - FLIGHT.fade) * o + FLIGHT.dur;
      expect(particleAt(g, { x, y }, o, 0.3, arrive).u).toBeCloseTo(1, 6);
      const p = FLIGHT.revealFrom + arrive * (FLIGHT.revealTo - FLIGHT.revealFrom);
      expect(poseOf(p).sweep).toBeCloseTo(o, 6);
    }
  });
});

describe("T-222 đường bay: hình học", () => {
  it("góc theo quy ước conic-gradient: 0 = hướng 12 giờ, tăng thuận kim đồng hồ", () => {
    expect(clockAngle(0, -1)).toBeCloseTo(0, 9); expect(clockAngle(1, 0)).toBeCloseTo(Math.PI / 2, 9); expect(clockAngle(-1, 0)).toBeCloseTo(1.5 * Math.PI, 9);
  });
  it("đường Thần đèn: đầu = miệng đèn, cuối = chỗ đứng, bốc lên trước", () => {
    const to = { x: 195, y: 300 };
    expect(geniePath(lamp, to, 0)).toEqual(lamp); expect(geniePath(lamp, to, 1)).toEqual(to);
    const early = geniePath(lamp, to, 0.15);
    expect(lamp.y - early.y).toBeGreaterThan(Math.abs(lamp.x - early.x));
  });
  it("mặt nạ: đầu chuyến che hết, cuối chuyến gỡ hẳn", () => {
    expect(sweepMask(g, panel, 0)).toContain("#000 0.0deg, transparent 0.0deg"); expect(sweepMask(g, panel, 0.5)).toContain("conic-gradient(from"); expect(sweepMask(g, panel, 1)).toBeNull();
  });
});

describe("T-222 đường bay: mức máy", () => {
  it("giảm chuyển động -> tắt; máy yếu -> lite; còn lại -> full", () => {
    expect(flightTier({ deviceMemory: 8, hardwareConcurrency: 8 }, true)).toBe("off");
    expect(flightTier({ deviceMemory: 2, hardwareConcurrency: 8 }, false)).toBe("lite"); expect(flightTier({ hardwareConcurrency: 2 }, false)).toBe("lite");
    expect(flightTier({ deviceMemory: 6, hardwareConcurrency: 8 }, false)).toBe("full"); expect(flightTier(undefined, false)).toBe("full");
    expect(flightCount("off", 390)).toBe(0); expect(flightCount("lite", 1440)).toBeLessThan(flightCount("full", 390)); expect(flightCount("full", 390)).toBeLessThan(flightCount("full", 1440));
  });
});

describe("T-222 đường bay: màu vòng xoáy theo Thần đèn", () => {
  const lin = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), lum = (c: number[]) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]); // độ sáng WCAG
  it("ba sắc cùng tông, đậm < chính < sáng nên vòng xoáy vẫn có chiều sâu", () => {
    for (const hue of [12, 42, 145]) {
      const s = shadesOf({ hue, grey: false }); expect(lum(s.deep)).toBeLessThan(lum(s.main) * 0.7); expect(lum(s.main)).toBeLessThan(lum(s.light));
      for (const c of [s.deep, s.main, s.light]) { expect(Math.min(...c)).toBeGreaterThanOrEqual(0); expect(Math.max(...c)).toBeLessThanOrEqual(1); }
    }
  });
  it("vàng: đỏ > lục > lam; đỏ cam: đỏ trội; xanh: lục trội; không còn sắc tím", () => {
    const top = (hue: number) => Object.values(shadesOf({ hue, grey: false })).map((c: number[]) => c.indexOf(Math.max(...c)));
    expect(top(42)).toEqual([0, 0, 0]); expect(top(12)).toEqual([0, 0, 0]); expect(top(145)).toEqual([1, 1, 1]);
    for (const [r, g2, b] of Object.values(shadesOf({ hue: 42, grey: false }))) { expect(r).toBeGreaterThan(g2); expect(g2).toBeGreaterThan(b); }
  });
  it("mất dữ liệu: cả ba sắc đều xám", () => { for (const [r, g2, b] of Object.values(shadesOf({ hue: 42, grey: true }))) { expect(r).toBeCloseTo(g2); expect(g2).toBeCloseTo(b); } });
});
