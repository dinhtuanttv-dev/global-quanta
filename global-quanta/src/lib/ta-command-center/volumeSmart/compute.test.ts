import { describe, expect, it } from "vitest";
import type { OhlcvBar } from "../types";
import { computeVolumeSmart, type ContextDay, type VolumeContext, type VsBox } from "./compute";

const date = (i: number) => new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10);

/** KL sao cho z = k trên nền luân phiên (trung vị ln V = ln 1000, MAD = 0.1). */
const vol = (k: number) => 1000 * Math.exp(k * 0.14826);

const bar = (p: Partial<OhlcvBar> = {}): OhlcvBar => ({
  date: "",
  open: 100,
  high: 101,
  low: 99,
  close: 100,
  volume: 1000,
  ...p,
});

/** 80 nến nền đi ngang (ATR = 2), KL luân phiên; nến 79 là nến KL cao. */
const base = (n = 80) => Array.from({ length: n }, (_, i) => bar({ volume: 1000 * Math.exp(i % 2 ? 0.1 : -0.1) }));

const series = (...tail: Partial<OhlcvBar>[]) =>
  [...base(), ...tail.map(bar)].map((b, i) => ({ ...b, date: date(i) }));

const day = (i: number, p: Partial<ContextDay> = {}): ContextDay => ({
  date: date(i),
  dealRatio: 0,
  locked: null,
  marketVolume: null,
  ...p,
});
const ctxOf = (days: ContextDay[]): VolumeContext => ({ days, pace: null });

const times = (n: number, p: Partial<OhlcvBar>) => Array.from({ length: n }, () => p);

describe("nền thống kê", () => {
  it("cần đủ 40 giá trị nến trước", () => {
    const r = computeVolumeSmart(series());
    expect(r.bars[39].usual).toBeNull();
    expect(r.bars[39].z).toBeNull();
    expect(r.bars[40].usual).toBeCloseTo(1000, 6);
    expect(r.status.code).toBe("NONE");
    expect(computeVolumeSmart(series().slice(0, 40)).status.code).toBe("NODATA");
    expect(computeVolumeSmart([]).status.code).toBe("NODATA");
  });

  it("không dùng chính nến đang xét làm nền", () => {
    const r = computeVolumeSmart(series({ volume: 1e9 }));
    expect(r.bars[80].usual).toBeCloseTo(1000, 6);
  });

  it("bỏ nến khoá và nến KL 0 khỏi nền", () => {
    const bars = series().slice(0, 41);
    expect(computeVolumeSmart(bars).bars[40].usual).not.toBeNull();
    expect(computeVolumeSmart(bars, ctxOf([day(3, { locked: "CEIL" })])).bars[40].usual).toBeNull();
    const zero = bars.map((b, i) => (i === 3 ? { ...b, volume: 0 } : b));
    expect(computeVolumeSmart(zero).bars[40].usual).toBeNull();
    expect(computeVolumeSmart(zero).bars[3].z).toBeNull();
  });

  it("MAD = 0 thì z null", () => {
    const flat = series().map((b) => ({ ...b, volume: 1000 }));
    const r = computeVolumeSmart(flat);
    expect(r.bars[60].usual).toBeCloseTo(1000, 6);
    expect(r.bars[60].z).toBeNull();
  });
});

describe("mức, cạn, thoả thuận, khoá", () => {
  const last = (k: number, ctx?: VolumeContext) => computeVolumeSmart(series({ volume: vol(k) }), ctx).bars[80];

  it("ngưỡng HIGH / EXTREME", () => {
    expect(last(2.01).z).toBeCloseTo(2.01, 6);
    expect(last(1.99).level).toBe("NONE");
    expect(last(2.01).level).toBe("HIGH");
    expect(last(3.99).level).toBe("HIGH");
    expect(last(4.01).level).toBe("EXTREME");
  });

  it("ngưỡng cạn", () => {
    expect(last(-1.49).dry).toBe(false);
    expect(last(-1.51).dry).toBe(true);
  });

  it("nến khoá không có mức, không cạn", () => {
    const ctx = ctxOf([day(80, { locked: "FLOOR" })]);
    expect(last(5, ctx).level).toBe("NONE");
    expect(last(5, ctx).locked).toBe("FLOOR");
    expect(last(-3, ctx).dry).toBe(false);
  });

  it("thoả thuận = KL * dealRatio, không có ngữ cảnh thì 0", () => {
    expect(last(0, ctxOf([day(80, { dealRatio: 0.25 })])).deal).toBeCloseTo(250, 6);
    expect(last(0, ctxOf([day(79, { dealRatio: 0.25 })])).deal).toBe(0);
  });

  it("mực triều cần đủ 40 giá trị thị trường", () => {
    const days = (n: number) => [
      ...Array.from({ length: n }, (_, k) => day(79 - k, { marketVolume: 1e6 })),
      day(80, { marketVolume: 2e6 }),
    ];
    expect(last(0, ctxOf(days(40))).tide).toBeCloseTo(2000, 6);
    expect(last(0, ctxOf(days(39))).tide).toBeNull();
  });
});

describe("luật K: STALL", () => {
  const boxesOf = (tail: Partial<OhlcvBar>, ctx?: VolumeContext) =>
    computeVolumeSmart(series(tail), ctx).boxes;

  it("KL lớn, giá đứng thì có hộp", () => {
    const r = computeVolumeSmart(series({ volume: vol(4) }));
    expect(r.boxes).toEqual([{ kind: "STALL", from: 78, to: 80, lo: 99, hi: 101, state: "OPEN", endedAt: null }]);
    expect(r.status).toEqual({ code: "STALL", text: "Khối lượng lớn, giá đứng: chưa ngã ngũ" });
  });

  it("z trung bình chưa tới 1 thì không", () => {
    expect(boxesOf({ volume: vol(1.2) })).toHaveLength(1); // cửa sổ 1 nến z = 1.2
    expect(boxesOf({ volume: vol(0.9) })).toHaveLength(0);
  });

  it("giá đi quá 0.5 ATR thì không", () => {
    const move = (close: number) => boxesOf({ volume: vol(4), close, high: 101.5, low: 99.5 });
    // biên cửa sổ 1 nến = 2, còn cửa sổ 2-3 nến rộng 2.5 > trung vị
    expect(move(100.98)).toHaveLength(1);
    expect(move(101.02)).toHaveLength(0);
  });

  it("biên rộng hơn trung vị thì không", () => {
    expect(boxesOf({ volume: vol(4), high: 101, low: 99 })).toHaveLength(1);
    expect(boxesOf({ volume: vol(4), high: 101.2, low: 98.9 })).toHaveLength(0);
  });

  it("không xét cửa sổ có nến khoá", () => {
    const r = computeVolumeSmart(series({ volume: vol(4) }), ctxOf([day(80, { locked: "CEIL" })]));
    expect(r.boxes).toHaveLength(0);
    expect(r.status).toEqual({ code: "LOCKED", text: "Phiên khoá trần: không đọc khối lượng" });
  });

  it("nến đang chạy không mở hộp", () => {
    const bars = series({ volume: vol(4) });
    expect(computeVolumeSmart(bars).boxes).toHaveLength(1);
    expect(computeVolumeSmart(bars, undefined, { forming: true }).boxes).toHaveLength(0);
  });

  it("gộp cửa sổ chồng nhau, giữ mép của cửa sổ đầu", () => {
    const r = computeVolumeSmart(series({ volume: vol(4) }, { volume: vol(4), high: 100.8, low: 99.2 }));
    expect(r.boxes).toHaveLength(1);
    expect(r.boxes[0]).toMatchObject({ from: 78, to: 81, lo: 99, hi: 101 });
  });

  // Các nến sau KL thấp để không nối dài hộp.
  const quiet = { volume: vol(-3) };
  const after = (...tail: Partial<OhlcvBar>[]) => computeVolumeSmart(series({ volume: vol(4) }, ...tail)).boxes;

  it("đóng cửa ra ngoài mép thì ngã ngũ", () => {
    expect(after({ ...quiet, close: 101, high: 102 })[0]).toMatchObject({ state: "OPEN", endedAt: null });
    expect(after({ ...quiet, close: 101.1, high: 102 })[0]).toMatchObject({ state: "UP", endedAt: 81 });
    expect(after({ ...quiet, close: 98.9, low: 98 })[0]).toMatchObject({ state: "DOWN", endedAt: 81 });
  });

  it("quá 10 nến thì hết hạn", () => {
    expect(after(...times(10, quiet))[0]).toMatchObject({ to: 80, state: "OPEN" });
    expect(after(...times(11, quiet))[0]).toMatchObject({ to: 80, state: "EXPIRED", endedAt: 91 });
  });
});

describe("luật K: THIN", () => {
  const up = (k: number, close: number) => ({ volume: vol(k), close, high: close + 0.5, low: 100 });

  it("giá đi, KL cạn thì có hộp", () => {
    const r = computeVolumeSmart(series(up(-1, 102.5)));
    expect(r.boxes).toHaveLength(1);
    expect(r.boxes[0]).toMatchObject({ kind: "THIN", to: 80, state: "OPEN" });
    expect(r.status).toEqual({ code: "THIN", text: "Giá đi, khối lượng cạn" });
  });

  it("giá đi chưa tới 1.2 hoặc KL chưa đủ cạn thì không", () => {
    expect(computeVolumeSmart(series(up(-1, 102.3))).boxes).toHaveLength(0);
    expect(computeVolumeSmart(series(up(-0.3, 102.5))).boxes).toHaveLength(0);
  });

  it("OPEN tối đa 5 nến, không phân xử theo giá", () => {
    const stay = { volume: 1000, close: 102.5, high: 103, low: 102 };
    const run = (n: number) => computeVolumeSmart(series(up(-1, 102.5), ...times(n, stay))).boxes;
    expect(run(5)).toHaveLength(1);
    expect(run(5)[0].state).toBe("OPEN");
    expect(run(6)[0]).toMatchObject({ state: "EXPIRED", endedAt: 86 });
  });
});

describe("luật L: thử lại đỉnh/đáy", () => {
  // Nến 80 là đỉnh swing (110); ATR tại lần chạm = (19*2 + 11)/20 = 2.45 → ngưỡng 108.775.
  const peak = { high: 110, volume: 2000 };
  const touch = { high: 109, volume: 1180 };
  const flat = (n: number) => times(n, {});
  const run = (...tail: Partial<OhlcvBar>[]) => computeVolumeSmart(series(...tail));

  it("chạm đỉnh cũ: tỷ lệ RVOL và câu trạng thái", () => {
    const r = run(peak, ...flat(7), touch);
    expect(r.retest).toMatchObject({ anchor: 80, at: 88, side: "HIGH" });
    const rv = (i: number) => r.bars[i].volume / r.bars[i].usual!;
    expect(r.retest!.ratio).toBeCloseTo(rv(88) / rv(80), 10);
    expect(r.status.code).toBe("RETEST");
    expect(r.status.text).toBe(
      `Thử lại đỉnh cũ: mức đột biến bằng ${Math.round(r.retest!.ratio * 100)}% lần đầu`,
    );
  });

  it("gần chạm thì không", () => {
    expect(run(peak, ...flat(7), { high: 108.5 }).retest).toBeNull();
  });

  it("chạm trong lúc chưa xác nhận xong thì không tính", () => {
    expect(run(peak, ...flat(4), touch).retest).toBeNull(); // nến 85 = nến xác nhận thứ 5
    expect(run(peak, ...flat(5), touch).retest).toMatchObject({ anchor: 80, at: 86 });
  });

  it("chỉ trong 5 nến cuối, và chỉ lần chạm đầu", () => {
    expect(run(peak, ...flat(7), touch, ...flat(4)).retest).toMatchObject({ at: 88 });
    expect(run(peak, ...flat(7), touch, ...flat(5)).retest).toBeNull();
    const again = run(peak, ...flat(7), touch, ...flat(5), { high: 108.9 });
    expect(again.retest?.anchor).not.toBe(80);
  });

  it("đáy cũ", () => {
    const r = run({ low: 90, volume: 2000 }, ...flat(7), { low: 91, volume: 1180 });
    expect(r.retest).toMatchObject({ anchor: 80, at: 88, side: "LOW" });
    expect(r.status.text).toContain("Thử lại đáy cũ");
    expect(run({ low: 90 }, ...flat(7), { low: 91.5 }).retest).toBeNull();
  });

  it("nến khoá thì không đọc", () => {
    const r = computeVolumeSmart(series(peak, ...flat(7), touch), ctxOf([day(88, { locked: "CEIL" })]));
    expect(r.retest).toBeNull();
  });
});

describe("nhịp trong phiên và trạng thái", () => {
  const pace = { date: date(80), ratio: 1.5, median: 400, traded: 600, asOfTime: "10:30", sessions: 20 };

  it("pace kèm mức thường cả ngày; lệch ngày thì bỏ", () => {
    const bars = series({});
    const r = computeVolumeSmart(bars, { days: [], pace });
    expect(r.pace).toEqual({ ...pace, expectedDay: r.bars[80].usual });
    expect(computeVolumeSmart(bars, { days: [], pace: { ...pace, date: date(79) } }).pace).toBeNull();
    expect(computeVolumeSmart(bars).pace).toBeNull();
  });

  it("EXTREME và HIGH khi không có hộp", () => {
    const wide = (k: number) => computeVolumeSmart(series({ volume: vol(k), high: 104, low: 96 }));
    expect(wide(5).status.code).toBe("EXTREME");
    expect(wide(3).status.code).toBe("HIGH");
  });
});

/** Chuỗi giả ngẫu nhiên có hạt giống cố định. */
function random(n: number) {
  let seed = 12345;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  let close = 100;
  const bars: OhlcvBar[] = [];
  const days: ContextDay[] = [];
  for (let i = 0; i < n; i++) {
    const open = close;
    close = Math.max(10, open + (rnd() < 0.3 ? (rnd() - 0.5) * 0.4 : (rnd() - 0.5) * 6));
    bars.push({
      date: date(i),
      open,
      high: Math.max(open, close) + rnd(),
      low: Math.min(open, close) - rnd(),
      close,
      volume: Math.round(1000 * Math.exp((rnd() - 0.5) * 2)),
    });
    days.push(day(i, { dealRatio: rnd() * 0.2, locked: rnd() < 0.03 ? "CEIL" : null, marketVolume: 1e6 * (1 + rnd()) }));
  }
  return { bars, ctx: ctxOf(days) };
}

describe("không nhìn trước và hiệu năng", () => {
  it("cắt chuỗi tại t cho cùng kết quả tới t; hộp/retest không xuất hiện sớm", () => {
    const { bars, ctx } = random(400);
    const full = computeVolumeSmart(bars, ctx);
    expect(full.boxes.some((b) => b.kind === "STALL")).toBe(true);
    expect(full.boxes.some((b) => b.kind === "THIN")).toBe(true);
    let retests = 0;
    let prev: VsBox[] = [];
    const same = (a: VsBox, b: VsBox) => a.kind === b.kind && a.lo === b.lo && a.hi === b.hi && b.from <= a.from;
    for (let t = 0; t < bars.length; t++) {
      const cut = computeVolumeSmart(bars.slice(0, t + 1), ctx);
      expect(cut.bars).toEqual(full.bars.slice(0, t + 1));
      for (const box of cut.boxes) {
        expect(box.to).toBeLessThanOrEqual(t);
        const later = full.boxes.find((f) => same(box, f) && f.to >= box.to);
        expect(later).toBeDefined();
        expect([null, later!.endedAt]).toContain(box.endedAt);
      }
      // Hộp mới chỉ sinh ra từ cửa sổ kết thúc đúng tại t; hộp cũ không mất.
      for (const box of cut.boxes.slice(prev.length)) expect(box.to).toBe(t);
      expect(cut.boxes.length).toBeGreaterThanOrEqual(prev.length);
      prev = cut.boxes;
      expect(cut.retest?.at ?? 0).toBeLessThanOrEqual(t);
      retests += cut.retest ? 1 : 0;
    }
    expect(prev).toEqual(full.boxes);
    expect(retests).toBeGreaterThan(0);
  });

  it("1250 nến chạy nhanh", () => {
    const { bars, ctx } = random(1250);
    const start = performance.now();
    computeVolumeSmart(bars, ctx);
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
