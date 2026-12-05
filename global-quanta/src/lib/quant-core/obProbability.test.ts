import { describe, expect, it } from "vitest";
import type { Bar } from "./math";
import {
  baseRates, bootstrapSkill, brierSkill, buildObRecords, calibrationFit, mulberry32, obOutcome, obProbability, obProbabilityAt, priorRate, scoreObp, assertSessionDates,
  OBP_HP, OBP_MIN_CELL, type ObRecord,
} from "./obProbability";

// ---- nến tay: OB tăng vùng [98, 100], t = 0, ATR = 1 ----
const day = (i: number) => new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10);
const flat = (n: number, px = 110): Bar[] => Array.from({ length: n }, (_, i) => ({ date: day(i), open: px, high: px + 0.5, low: px - 0.5, close: px, volume: 1000 }));
const set = (bars: Bar[], i: number, b: Partial<Bar>) => { bars[i] = { ...bars[i], ...b }; return bars; };
const ATR1 = (n: number) => new Array<number>(n).fill(1);
const bull = { dir: "bullish" as const, top: 100, bottom: 98, confirmedIndex: 0 };
const bear = { dir: "bearish" as const, top: 102, bottom: 100, confirmedIndex: 0 };

describe("obOutcome — ca biên khoá trong prereg §2", () => {
  it("gap qua cả vùng ở t+120 → THỦNG ngay tại k", () => {
    const b = set(flat(200), 120, { open: 95, high: 96, low: 94, close: 95 });
    expect(obOutcome(b, ATR1(200), bull)).toEqual({ kind: "BREAK", y: 0, touchIndex: 120, resolvedIndex: 120 });
  });
  it("cùng gap ở t+121 (120 nến không tương tác) → KHÔNG TƯƠNG TÁC", () => {
    const b = set(flat(200), 121, { open: 95, high: 96, low: 94, close: 95 });
    expect(obOutcome(b, ATR1(200), bull).kind).toBe("NO_TOUCH");
  });
  it("k = t+120, đóng đúng top + ATR ở k+39 → GIỮ; ở k+40 → HẾT HẠN", () => {
    const mk = (at: number) => {
      const b = flat(220, 99.5);
      for (let i = 1; i < 120; i++) set(b, i, { open: 110, high: 110.5, low: 109.5, close: 110 });
      set(b, at, { close: 101, high: 101.2 });
      return b;
    };
    expect(obOutcome(mk(159), ATR1(220), bull)).toEqual({ kind: "HOLD", y: 1, touchIndex: 120, resolvedIndex: 159 });
    expect(obOutcome(mk(160), ATR1(220), bull)).toEqual({ kind: "EXPIRED", y: null, touchIndex: 120, resolvedIndex: null });
  });
  it("chạm râu và đóng ≥ top + ATR cùng nến k → GIỮ tại k", () => {
    const b = set(flat(200), 5, { open: 100.5, low: 99.8, close: 101.5, high: 101.6 });
    expect(obOutcome(b, ATR1(200), bull)).toMatchObject({ kind: "HOLD", touchIndex: 5, resolvedIndex: 5 });
  });
  it("THỦNG xét trước GIỮ theo thứ tự nến", () => {
    const b = set(set(flat(200), 5, { low: 99, close: 99.5 }), 6, { low: 97, close: 97.5 });
    set(b, 7, { close: 105, high: 105 });
    expect(obOutcome(b, ATR1(200), bull)).toMatchObject({ kind: "BREAK", resolvedIndex: 6 });
  });
  it("dùng ATR cố định tại k, không phải ATR về sau", () => {
    const b = set(flat(200, 99.5), 8, { close: 101.5, high: 101.6 }); // chạm ngay t+1, đứng trong vùng
    const atr = ATR1(200);
    atr[8] = 5; // ATR tăng sau k không được đổi ngưỡng
    expect(obOutcome(b, atr, bull)).toMatchObject({ kind: "HOLD", touchIndex: 1, resolvedIndex: 8 });
  });
  it("nến đã ở trong vùng tại t không tính; tương tác tính từ t+1", () => {
    const b = flat(200, 99);
    set(b, 0, { low: 98.5, close: 99 });
    expect(obOutcome(b, ATR1(200), bull).touchIndex).toBe(1);
  });
  it("cắt cuối dữ liệu → CENSORED (chưa chạm khi < 120 nến; đã chạm khi < 40 nến)", () => {
    expect(obOutcome(flat(100), ATR1(100), bull).kind).toBe("CENSORED");
    expect(obOutcome(flat(30, 99.5), ATR1(30), bull)).toMatchObject({ kind: "CENSORED", touchIndex: 1 });
  });
  it("OB giảm đối xứng", () => {
    const b = set(flat(200, 101), 7, { close: 98.9, low: 98.8 });
    expect(obOutcome(b, ATR1(200), bear)).toMatchObject({ kind: "HOLD", touchIndex: 1, resolvedIndex: 7 });
    const c = set(flat(200, 101), 6, { close: 102.5, high: 102.6 });
    expect(obOutcome(c, ATR1(200), bear)).toMatchObject({ kind: "BREAK", resolvedIndex: 6 });
  });
});

// ---- chuỗi tất định đủ dài để có nhiều OB ----
function series(n = 900, seed = 11): Bar[] {
  const rnd = mulberry32(seed);
  const out: Bar[] = [];
  let close = 50_000;
  for (let i = 0; i < n; i++) {
    const drift = Math.sin(i / 40) * 0.004;
    const open = close * (1 + (rnd() - 0.5) * 0.01);
    close = Math.max(5_000, open * (1 + drift + (rnd() - 0.5) * 0.045));
    const high = Math.max(open, close) * (1 + rnd() * 0.012);
    const low = Math.min(open, close) * (1 - rnd() * 0.012);
    out.push({ date: day(i), open, high, low, close, volume: Math.round(1e6 * (0.3 + rnd() * 2 + (rnd() > 0.95 ? 4 : 0))) });
  }
  return out;
}

describe("buildObRecords + obProbability — không nhìn trước", () => {
  const bars = series();
  const full = buildObRecords("AAA", bars);
  const rates = baseRates(full, day(450));

  it("có đủ OB và đủ loại kết cục để test có nghĩa", () => {
    expect(full.length).toBeGreaterThan(20);
    expect(full.some((r) => r.outcome.y === 1)).toBe(true);
    expect(full.some((r) => r.outcome.y === 0)).toBe(true);
    expect(full.every((r) => r.t >= 30)).toBe(true);
  });

  it("thêm nến tương lai không đổi đặc trưng, g, h và p của OB đã xác nhận", () => {
    for (const cut of [300, 500, 700]) {
      const prefix = buildObRecords("AAA", bars.slice(0, cut));
      for (const rec of prefix) {
        const twin = full.find((r) => r.t === rec.t && r.dir === rec.dir)!;
        expect(twin, `OB t=${rec.t}`).toBeTruthy();
        expect([twin.top, twin.bottom, twin.cell]).toEqual([rec.top, rec.bottom, rec.cell]);
        expect(obProbability(rec, prefix, rates)).toEqual(obProbability(twin, full, rates));
        if (rec.outcome.y != null) expect(twin.outcome).toEqual(rec.outcome); // kết cục đã phân định không đổi
      }
    }
  });

  it("p hiển thị trước mốc chia (obProbabilityAt): dựng lại từ dữ liệu cắt tại ngày xác nhận cho cùng p — 2 mã, lịch phiên lệch", () => {
    const barsB = series(900, 29).map((b, i) => ({ ...b, date: day(i + 3) })); // mã B lệch 3 ngày
    const fullB = buildObRecords("BBB", barsB);
    const universe = [...full, ...fullB];
    const split = day(600);
    let checked = 0;
    for (const rec of full.filter((r) => r.date < split).slice(0, 25)) {
      const cutA = buildObRecords("AAA", bars.filter((b) => b.date <= rec.date));
      const cutB = buildObRecords("BBB", barsB.filter((b) => b.date <= rec.date));
      const twin = cutA.find((r) => r.t === rec.t && r.dir === rec.dir)!;
      expect(obProbabilityAt(twin, cutA, [...cutA, ...cutB], split)).toEqual(obProbabilityAt(rec, full, universe, split));
      checked++;
    }
    expect(checked).toBeGreaterThan(5);
  });

  it("nền dựng từ dữ liệu bị cắt tại mốc chia bằng nền từ toàn bộ dữ liệu", () => {
    const C = day(450);
    const cut = buildObRecords("AAA", bars.slice(0, 450)); // phiên cuối 449 < C
    expect(baseRates(cut, C)).toEqual(baseRates(full, C));
  });

  it("followUpOk ⇔ t + 159 ≤ L", () => {
    for (const r of full) expect(r.followUpOk).toBe(r.t + 159 <= bars.length - 1);
  });
});

// ---- bản ghi tổng hợp ----
const rec = (o: Partial<ObRecord> & { t: number; y: 0 | 1 | null; res?: number | null }): ObRecord => ({
  symbol: o.symbol ?? "S", t: o.t, date: o.date ?? day(o.t), dir: "bullish", top: 1, bottom: 0,
  cell: o.cell ?? { d: false, v: false, kind: "BOS" },
  outcome: { kind: o.y == null ? "EXPIRED" : o.y ? "HOLD" : "BREAK", y: o.y, touchIndex: o.y == null ? null : o.t + 1, resolvedIndex: o.res ?? (o.y == null ? null : o.t + 2) },
  resolvedDate: o.y == null ? null : day(o.res ?? o.t + 2), followUpOk: o.followUpOk ?? true,
});

describe("baseRates / priorRate / obProbability — chống rò rỉ qua mốc chia", () => {
  it("OB xác nhận trước C nhưng phân định sau C không vào nền; đổi kết cục của nó không đổi p ngoài mẫu", () => {
    const C = day(100);
    const base = Array.from({ length: 60 }, (_, i) => rec({ symbol: "X" + i, t: i, y: (i % 3 === 0 ? 1 : 0) as 0 | 1 }));
    const straddle = (y: 0 | 1) => rec({ symbol: "S", t: 95, y, res: 105 });
    const oos = rec({ symbol: "S", t: 120, y: 1 });
    const A = [...base, straddle(1), oos];
    const B = [...base, straddle(0), oos];
    expect(baseRates(A, C)).toEqual(baseRates(B, C));
    // straddle phân định ở 105 < 120 → vào g/h của OB ngoài mẫu (đúng: biết trước t), nhưng nền thì không
    const rA = baseRates(A, C);
    expect(obProbability(oos, A, rA).g).toBe(1);
    expect(obProbability(oos, B, rA).h).toBe(1);
  });

  it("g/h chỉ đếm OB cùng mã phân định trước t (resolvedIndex < t)", () => {
    const rs = [rec({ t: 1, y: 1, res: 5 }), rec({ t: 2, y: 0, res: 10 }), rec({ t: 3, y: 1, res: 9 }), rec({ symbol: "Z", t: 1, y: 1, res: 2 })];
    const me = rec({ t: 10, y: 1 });
    const r = baseRates(Array.from({ length: 60 }, (_, i) => rec({ symbol: "B" + i, t: i, y: 1 })), day(999));
    expect(obProbability(me, [...rs, me], r)).toMatchObject({ g: 2, h: 0 });
  });

  it("quy tắc gộp: ô ≥ 50 → D×V ≥ 50 → r₀ → không đủ dữ liệu", () => {
    const mk = (n: number, kind: "BOS" | "CHoCH", d: boolean, y: 0 | 1) =>
      Array.from({ length: n }, (_, i) => rec({ symbol: `${kind}${d}${i}`, t: i, y, cell: { d, v: false, kind } }));
    const rates = baseRates([...mk(OBP_MIN_CELL, "BOS", false, 1), ...mk(30, "CHoCH", false, 0), ...mk(10, "BOS", true, 0)], day(999));
    expect(priorRate(rates, { d: false, v: false, kind: "BOS" })).toMatchObject({ r: 1, source: "CELL", hold: OBP_MIN_CELL, n: OBP_MIN_CELL });
    expect(priorRate(rates, { d: false, v: false, kind: "CHoCH" }).source).toBe("DV");
    expect(priorRate(rates, { d: true, v: false, kind: "BOS" }).source).toBe("R0");
    expect(priorRate(baseRates([], day(999)), { d: true, v: true, kind: "BOS" })).toMatchObject({ r: null, source: "NONE" });
  });

  it("công thức p và ngưỡng HP: nền 0,5 cần 14 lần GIỮ khi chưa THỦNG", () => {
    const r = baseRates(Array.from({ length: 100 }, (_, i) => rec({ symbol: "B" + i, t: i, y: (i % 2) as 0 | 1 })), day(999));
    const hist = (g: number) => Array.from({ length: g }, (_, i) => rec({ t: i, y: 1, res: i + 1 }));
    const me = rec({ t: 200, y: 1 });
    expect(obProbability(me, [...hist(13), me], r).hp).toBe(false);
    const p14 = obProbability(me, [...hist(14), me], r);
    expect(p14.p).toBeCloseTo(24 / 34, 12);
    expect(p14.hp).toBe(p14.p! >= OBP_HP);
    expect(p14.hp).toBe(true);
  });
});

describe("ngày phiên + biên khởi động (T-014 #5, #7)", () => {
  it("từ chối ngày sai định dạng hoặc không tăng dần", () => {
    const b = flat(40);
    expect(() => assertSessionDates(b)).not.toThrow();
    expect(() => assertSessionDates(set(flat(40), 3, { date: "01/08/2025" }))).toThrow();
    expect(() => assertSessionDates(set(flat(40), 3, { date: day(1) }))).toThrow();
  });
  it("chuỗi đúng 31 nến không bị trả rỗng chỉ vì độ dài", () => {
    expect(() => buildObRecords("S", series(31))).not.toThrow();
    expect(buildObRecords("S", series(30))).toEqual([]);
  });
});

describe("biên mốc chia và ngưỡng chính xác (T-014 #1, #2)", () => {
  it("nhãn phân định ĐÚNG ngày C không vào nền (dấu <); OB xác nhận đúng C dùng nền tại C", () => {
    const C = day(100);
    const base = Array.from({ length: 60 }, (_, i) => rec({ symbol: "X" + i, t: i, y: 1 }));
    const atC = (y: 0 | 1) => rec({ symbol: "Q", t: 97, y, res: 100 });
    expect(baseRates([...base, atC(0)], C)).toEqual(baseRates([...base, atC(1)], C));
    const oos = rec({ symbol: "S", t: 100, y: 1 });
    const flip = (y: 0 | 1) => [...base, rec({ symbol: "S", t: 98, y, res: 130 }), oos];
    expect(obProbabilityAt(oos, flip(0), flip(0), C)).toEqual(obProbabilityAt(oos, flip(1), flip(1), C));
  });
  it("p đúng bằng 0,70 (nền 69/100, g = 3, h = 1) là HP", () => {
    const base = Array.from({ length: 100 }, (_, i) => rec({ symbol: "B" + i, t: i, y: (i < 69 ? 1 : 0) as 0 | 1 }));
    const r = baseRates(base, day(999));
    const me = rec({ t: 200, y: 1 });
    const hist = [rec({ t: 1, y: 1, res: 2 }), rec({ t: 2, y: 1, res: 3 }), rec({ t: 3, y: 1, res: 4 }), rec({ t: 4, y: 0, res: 5 })];
    expect(obProbability(me, [...hist, me], r).hp).toBe(true);
  });
  it("(d) chênh đúng 8 điểm % (HP 42/100, toàn mẫu 102/300) là đạt; thiếu 1 HP thì không", () => {
    // dựng trực tiếp: 300 OB ngoài mẫu, trong đó 100 HP giữ 42; nền r = 0,9 để mọi OB của ô "HP" đều HP
    const mk = (sym: string, cell: { d: boolean; v: boolean; kind: "BOS" | "CHoCH" }, y: 0 | 1, t: number) => rec({ symbol: sym, t, y, cell });
    const hpCell = { d: true, v: true, kind: "BOS" as const }, loCell = { d: false, v: false, kind: "BOS" as const };
    const build = (hpN: number) => {
      const by = new Map<string, ObRecord[]>();
      let k = 0;
      const push = (r: ObRecord) => by.set(r.symbol, [...(by.get(r.symbol) ?? []), r]);
      for (let i = 0; i < 60; i++) push(mk("IS" + i, hpCell, i < 54 ? 1 : 0, 1));   // nền ô HP 0,9
      for (let i = 0; i < 60; i++) push(mk("IL" + i, loCell, i < 18 ? 1 : 0, 1));   // nền ô thường 0,3
      for (let i = 0; i < hpN; i++) push(mk("H" + k++, hpCell, i < 42 ? 1 : 0, 200));
      for (let i = 0; i < 300 - hpN; i++) push(mk("L" + k++, loCell, i < 60 ? 1 : 0, 200));
      return by;
    };
    const v = scoreObp(build(100), day(150));
    expect([v.n, v.hpN]).toEqual([300, 100]);
    expect(v.criteria.d).toBe(true);
    expect(scoreObp(build(99), day(150)).criteria.d).toBe(false);
  });
});

describe("chấm OBP-r1", () => {
  it("dự báo hằng bằng r₀ cho Brier skill 0 và hiệu chuẩn không xác định", () => {
    const xs = Array.from({ length: 50 }, (_, i) => ({ symbol: "S" + (i % 5), p: 0.4, y: (i % 5 < 2 ? 1 : 0) as 0 | 1, hp: false }));
    expect(brierSkill(xs, 0.4)).toBeCloseTo(0, 12);
    expect(calibrationFit(xs)).toBeNull();
  });

  it("hiệu chuẩn tổng hợp (hạt giống cố định): p đúng → b ≈ 1, a ≈ 0; p bị kéo giãn → b < 0,7", () => {
    const rnd = mulberry32(7);
    const xs = Array.from({ length: 6000 }, () => { const p = 0.15 + 0.7 * rnd(); return { p, y: rnd() < p ? 1 : 0 }; });
    const fit = calibrationFit(xs)!;
    expect(fit.b).toBeGreaterThan(0.85);
    expect(fit.b).toBeLessThan(1.15);
    expect(Math.abs(fit.a)).toBeLessThan(0.15);
    const over = xs.map((x) => { const l = Math.log(x.p / (1 - x.p)) * 2; return { p: 1 / (1 + Math.exp(-l)), y: x.y }; });
    expect(calibrationFit(over)!.b).toBeLessThan(0.7);
  });

  it("Newton không thất bại khi nghiệm hữu hạn có b = 1 (ca GPT T-014 #3)", () => {
    const xs = [{ p: 0.99, y: 1 }, { p: 0.99, y: 0 }, ...Array.from({ length: 10 }, () => ({ p: 990 / 991, y: 1 })), { p: 990 / 991, y: 0 }];
    const fit = calibrationFit(xs)!;
    expect(fit).not.toBeNull();
    expect(fit.b).toBeCloseTo(1, 4);
    expect(fit.a).toBeCloseTo(-Math.log(99), 3);
  });

  it("tựa phân tách (hai lớp chỉ chạm nhau ở biên) → không xác định", () => {
    expect(calibrationFit([{ p: 0.2, y: 0 }, { p: 0.5, y: 0 }, { p: 0.5, y: 1 }, { p: 0.8, y: 1 }])).toBeNull();
  });

  it("phân tách hoàn toàn hoặc p ∈ {0,1} → không xác định", () => {
    expect(calibrationFit([{ p: 0.2, y: 0 }, { p: 0.3, y: 0 }, { p: 0.7, y: 1 }, { p: 0.8, y: 1 }])).toBeNull();
    expect(calibrationFit([{ p: 0, y: 0 }, { p: 0.5, y: 1 }, { p: 0.6, y: 0 }])).toBeNull();
  });

  it("bootstrap theo mã tất định với cùng hạt giống", () => {
    const rnd = mulberry32(3);
    const xs = Array.from({ length: 400 }, (_, i) => { const p = 0.2 + 0.6 * rnd(); return { symbol: "S" + (i % 40), p, y: (rnd() < p ? 1 : 0) as 0 | 1, hp: p >= 0.7 }; });
    const a = bootstrapSkill(xs, 0.5, 300, 42)!;
    expect(bootstrapSkill(xs, 0.5, 300, 42)).toEqual(a);
    expect(a.lo).toBeLessThan(a.hi);
  });

  it("bootstrap có lượt không xác định → (b) không đạt; phân vị theo hạng ⌈f·n⌉", () => {
    // r₀ = 1: lượt nào chỉ rút được OB GIỮ thì Brier đối chứng = 0
    const xs = [{ symbol: "A", p: 0.9, y: 1 as const, hp: true }, { symbol: "B", p: 0.6, y: 0 as const, hp: false }];
    const ci = bootstrapSkill(xs, 1, 200, 1)!;
    expect(ci.undefinedDraws).toBeGreaterThan(0);
    const by = new Map<string, ObRecord[]>();
    by.set("S", [...Array.from({ length: 60 }, (_, i) => rec({ symbol: "S", t: i, y: 1 })), rec({ symbol: "S", t: 200, y: 0 })]);
    expect(scoreObp(by, day(150)).criteria.b).toBe(false);
  });

  it("nền rỗng: vẫn đếm đúng n, chỉ số dự báo không xác định (T-014 #6)", () => {
    const by = new Map<string, ObRecord[]>([["S", Array.from({ length: 5 }, (_, i) => rec({ t: 200 + i, y: (i % 2) as 0 | 1 }))]]);
    const v = scoreObp(by, day(150));
    expect([v.n, v.unscored, v.skill, v.calib]).toEqual([5, 5, null, null]);
    expect(v.pass).toBe(false);
  });

  it("scoreObp: chỉ chấm OB xác nhận từ mốc chia, followUpOk, có nhãn; tiêu chí (a) cần n ≥ 300", () => {
    const by = new Map<string, ObRecord[]>();
    by.set("S", [
      ...Array.from({ length: 60 }, (_, i) => rec({ t: i, y: (i % 2) as 0 | 1 })),
      rec({ t: 200, y: 1 }), rec({ t: 201, y: 0, followUpOk: false }), rec({ t: 202, y: null }),
    ]);
    const v = scoreObp(by, day(150));
    expect(v.n).toBe(1);
    expect(v.criteria.a).toBe(false);
    expect(v.pass).toBe(false);
    expect(v.r0).toBeCloseTo(0.5, 12);
  });
});
