// Nền giá · bộ tính Ngày: khớp ảnh mẫu và bộ máy mẫu, không nhìn trước, chịu được dữ liệu hỏng.
import { describe, expect, it } from "vitest";
import type { Bar } from "../math";
import type { Stage4 } from "../mtf3/structure";
import ORACLE from "./__fixtures__/oracle.json";
import { buildBaseMap } from "./engine";
import { buildBaseMaps } from "./frames";
import { FPT, MRNA, PICTURE_DAY, fromCloses, upTo, walk, weekdays } from "./testkit";
import type { BaseMapDoc, BaseMapOptions, BmBase, BmWarningCode } from "./types";

const day = (bars: Bar[], o: Partial<BaseMapOptions> = {}) => buildBaseMap(bars, { tf: "D", priceBasis: "ADJUSTED_CUMULATIVE", ...o });
const codes = (d: BaseMapDoc) => d.warnings.map((w) => w.code);
const datesOf = (d: BaseMapDoc, code: BmWarningCode) => d.warnings.find((w) => w.code === code)?.dates;

describe("Nền giá · khớp ảnh mẫu MRNA 18/12/2026", () => {
  const d = day(upTo(MRNA, PICTURE_DAY));
  it("giai đoạn 2, nền hiện tại 'Nền 3 · 5 tuần · 32%'", () => {
    expect(d.asOf).toBe(PICTURE_DAY);
    expect(d.stage.now).toBe("S2");
    expect(d.stage.since).toBe("2025-12-19");
    expect(d.current?.label).toBe("Nền 3 · 5 tuần · 32%");
    expect(d.current?.pivot).toBe(280.8);
    expect(d.current?.endIndex).toBeNull();
    expect(d.current?.short).toBe(false);
  });
  it("nhãn, ngày phá vỡ và khối lượng của các nền đã xong, đúng thứ tự", () => {
    expect(d.bases.map((b) => [b.label, b.startDate, b.endDate, b.hv])).toEqual([
      ["Nền 1 (nông)", "2026-01-22", "2026-03-04", true],
      ["Nền 1", "2026-03-04", "2026-06-17", true],
      ["Nền 2", "2026-07-06", "2026-08-19", true],
      ["Pivot (nông)", "2026-08-19", "2026-09-22", false],
    ]);
  });
  it("cắt lỗ 229,32 (−4,8%), đỉnh 52 tuần +17,3%, đáy 52 tuần −87,9%", () => {
    expect(d.stop.now).toBeCloseTo(229.32, 2);
    expect(d.stop.pct!.toFixed(1)).toBe("-4.8");
    expect(d.hl52).toMatchObject({ hi: 282.5, hiDate: "2026-12-17", lo: 29.06, full: true });
    expect(d.hl52!.hiPct).toBeCloseTo(17.3, 1);
    expect(d.hl52!.loPct).toBeCloseTo(-87.9, 1);
  });
  it("đáy quan trọng 179,53 · 52,66 · 43,90 chưa bị thủng; LCP ngày 17/12 (tâm thẻ trong ảnh trùng nến 17/12, lệch 0,1 nến); ATR 8,3% · cách MA50 +5% · 0,6 lần", () => {
    expect(d.keyLevels.filter((k) => k.kind === "L" && k.brokenDate == null).slice(-3).map((k) => k.price)).toEqual([43.9, 52.66, 179.53]);
    expect(d.lcp[d.lcp.length - 1].date).toBe("2026-12-17");
    expect(d.metrics.atrPct).toBeCloseTo(8.3, 1);
    expect(Math.round(d.metrics.midPct!)).toBe(5);
    expect(d.metrics.atrMultiple).toBeCloseTo(0.6, 1);
  });
});

type OracleBase = { s: number; e: number | null; piv: number; lo: number; d: number; w: number; len: number; short: boolean; n: number; named: boolean; hv: boolean | null; h1: number | null; h2: number | null; legs: [number, number, number, boolean][]; tail: number; w2: [number, number] | null; rt: [number, number, number] | null };
const sig = (x: number | null) => (x == null ? null : +x.toPrecision(10));
const mineToOracle = (b: BmBase): OracleBase => ({
  s: b.startIndex, e: b.endIndex, piv: b.pivot, lo: b.low, d: sig(b.depthPct)!, w: b.weeks, len: b.bars, short: b.short, n: b.number!, named: b.named, hv: b.hv,
  h1: b.targets[0].hitIndex, h2: b.targets[1].hitIndex, legs: b.legs.map((l) => [l.hiIndex, l.loIndex, sig(l.depthPct)!, l.open]), tail: b.vcpTail,
  w2: b.wBottom && [b.wBottom.lo1Index, b.wBottom.lo2Index], rt: b.rt && [b.rt.index, b.rt.price, sig(b.rt.rangePct)!],
});
// Hai chỗ CỐ Ý khác bộ máy mẫu nên không so: tỷ lệ KL (nay loại nến phá vỡ khỏi trung bình) và cờ VCP (nay đòi mọi nhịp co, như MTF v3).
const roundOracle = ({ r: _r, vcp: _vcp, ...b }: OracleBase & { r?: unknown; vcp?: unknown }): OracleBase => ({ ...b, d: sig(b.d)!, legs: b.legs.map(([h, l, p, o]) => [h, l, sig(p)!, o]), rt: b.rt && [b.rt[0], b.rt[1], sig(b.rt[2])!] });

describe("Nền giá · trùng bộ máy mẫu (oracle.json)", () => {
  const cases = ([["MRNA", MRNA], ["FPT", FPT]] as const).flatMap(([s, bars]) => ORACLE[s].map((o) => ({ s, o, bars, name: `${s} ${o.cut}` })));
  it("có đủ mốc đối chiếu", () => expect(cases.length).toBe(15));
  for (const { o, bars, name } of cases) it(name, () => {
    const d = day(bars.slice(0, o.t + 1), { config: { lcp: { periods: [10, 21, 50], maxSpreadPct: 4, minGapBars: 10 } } }); // bộ máy mẫu dùng ngưỡng LCP 4%
    expect(d.stage.series.map((s) => (s === "NA" ? "0" : s[1])).join("")).toBe(o.S);
    expect(d.bases.map(mineToOracle)).toEqual((o.bases as unknown as OracleBase[]).map(roundOracle));
    // Bộ máy mẫu không gán "nông" cho nền đang mở; nay có (xem mô tả nền nông), nên chỗ đó không so.
    expect(d.current && { ...mineToOracle(d.current), short: false }).toEqual(o.cur && roundOracle(o.cur as unknown as OracleBase));
    expect(d.lcp.map((x) => x.index)).toEqual(o.lcp.map((x) => x[0]));
    d.lcp.forEach((x, k) => expect(x.spreadPct).toBeCloseTo(o.lcp[k][1], 5));
    expect(d.stop.hits).toBe(o.hits);
    expect(d.stop.series.filter((x) => x == null).length).toBe(o.stopNull);
    for (const [i, v] of o.stop) expect(d.stop.series[i!]).toBeCloseTo(v!, 8);
    expect([d.hl52!.hi, d.hl52!.lo, d.hl52!.full]).toEqual([o.hi52, o.lo52, o.full52]);
    expect(d.keyLevels.map((k) => [k.index, k.price, k.kind, k.brokenDate])).toEqual(o.key.map(([i, v, k, e]) => [i, v, k, e == null ? null : d.dates[e as number]]));
    const key = (i: number, t: string) => `${String(i).padStart(5, "0")}:${t}`;
    expect(d.events.map((e) => key(e.index, e.type)).sort()).toEqual(o.ev.map(([i, t]) => key(i as number, t as string)).sort());
    expect(d.metrics.atrPct).toBeCloseTo(o.atrp!, 8);
    expect(d.metrics.midPct).toBeCloseTo(o.ma50p!, 8);
  });
});

/** Phần của tài liệu mà người xem tại nến t đã biết; `full` chạy trên chuỗi dài hơn phải cho đúng phần này. */
function knownAt(d: BaseMapDoc, t: number) {
  const date = d.dates[t], cut = <T,>(xs: T[]) => xs.slice(0, t + 1), seen = (x: string | null) => (x != null && x <= date ? x : null);
  return {
    stage: cut(d.stage.series), stop: cut(d.stop.series), lines: Object.values(d.lines).map((l) => cut<number | boolean | null>(l)),
    lcp: d.lcp.filter((x) => x.index <= t), events: d.events.filter((x) => x.index <= t),
    bases: d.bases.filter((b) => b.endIndex! <= t).map((b) => ({ ...b, targets: b.targets.map((g) => (seen(g.hitDate) ? g : { ...g, hitIndex: null, hitDate: null })) })),
    key: d.keyLevels.filter((k) => k.confirmedDate <= date).map((k) => ({ ...k, brokenDate: seen(k.brokenDate) })),
  };
}

describe("Nền giá · không nhìn trước (chạy trên tiền tố cho cùng kết quả)", () => {
  for (const [name, bars, listingDate] of [["MRNA", MRNA, null], ["FPT", FPT, null], ["MRNA coi như mới niêm yết", MRNA, MRNA[0].date], ["chuỗi ngẫu nhiên", walk(900), null]] as const) {
    it(`${name} · Ngày`, () => {
      const full = day(bars, { listingDate });
      let forming = 0;
      for (let t = 0; t < bars.length; t += 3) {
        const part = day(bars.slice(0, t + 1), { listingDate });
        expect(knownAt(part, t)).toEqual(knownAt(full, t));
        // nền chưa phá vỡ tại t nhưng đã qua knownDate thì tại t phải đang hiện là nền hiện tại, đúng pivot
        for (const b of full.bases.filter((x) => x.knownIndex <= t && x.endIndex! > t && x.kind === "base")) { forming++; expect([part.current?.id, part.current?.pivot, part.current?.knownIndex]).toEqual([b.id, b.pivot, b.knownIndex]); }
      }
      expect(forming).toBeGreaterThan(0);
    });
    it(`${name} · Tuần (mỗi lần dừng ở phiên cuối tuần)`, () => {
      const full = buildBaseMaps(bars.slice(), { listingDate }).W;
      let n = 0;
      for (let w = 0, i = 0; i < bars.length; i++) {
        const next = bars[i + 1], monday = (s: string) => Math.floor((Date.parse(s) / 864e5 + 3) / 7);
        if (next && monday(next.date) === monday(bars[i].date)) continue;
        const part = buildBaseMaps(bars.slice(0, i + 1), { listingDate, weekClosed: true }).W;
        expect(part.dates.length).toBe(w + 1);
        expect(knownAt(part, w)).toEqual(knownAt(full, w));
        w++; n++;
      }
      expect(n).toBe(full.dates.length);
    });
  }
  it("đỉnh / đáy quan trọng chỉ xuất hiện sau đúng pivotSide nến, và chỉ thủng sau khi đã xác nhận", () => {
    const d = day(FPT);
    expect(d.keyLevels.length).toBeGreaterThan(10);
    for (const k of d.keyLevels) {
      expect(k.confirmedDate).toBe(d.dates[k.index + 20]);
      expect((k.brokenDate ?? "9999") > k.confirmedDate).toBe(true);
    }
  });
});

describe("Nền giá · dữ liệu hỏng", () => {
  it("chuỗi rỗng: tài liệu hợp lệ, cảnh báo EMPTY", () => {
    const d = day([]);
    expect(codes(d)).toEqual(["EMPTY"]);
    expect(d).toMatchObject({ asOf: null, dates: [], bases: [], current: null, hl52: null, keyLevels: [], events: [], lcp: [], stage: { now: "NA", since: null, segments: [] }, stop: { series: [], now: null, pct: null, hits: 0 }, metrics: { close: null, atrPct: null, midPct: null, atrMultiple: null } });
  });
  it("một nến", () => {
    const d = day(FPT.slice(0, 1));
    expect(codes(d)).toEqual(["SHORT_HISTORY", "NO_52W"]);
    expect(d.hl52).toMatchObject({ full: false, hi: FPT[0].high, lo: FPT[0].low });
    expect(JSON.stringify(d)).not.toContain("NaN");
  });
  it("chuỗi ngắn: 169 nến chưa có giai đoạn, nến 170 có", () => {
    expect(codes(day(FPT.slice(0, 169)))).toContain("SHORT_HISTORY");
    expect(day(FPT.slice(0, 169)).stage.now).toBe("NA");
    expect(codes(day(FPT.slice(0, 170)))).not.toContain("SHORT_HISTORY");
    expect(day(FPT.slice(0, 170)).stage.now).not.toBe("NA");
    expect(day(FPT.slice(0, 251)).hl52!.full).toBe(false);
    expect(day(FPT.slice(0, 252)).hl52!.full).toBe(true);
  });
  it("nến hỏng chèn vào bị bỏ, kết quả không đổi; mảng gốc không bị sửa", () => {
    const bad: Bar[] = [{ ...FPT[300], date: "2024-10-19", close: NaN }, { ...FPT[300], date: "2024-10-20", low: 0 }, { ...FPT[300], date: "2025-02-08", high: 1, low: 2 }];
    const dirty = [...FPT, ...bad].sort((a, b) => (a.date < b.date ? -1 : 1)), before = JSON.stringify(dirty), d = day(dirty), clean = day(FPT);
    expect(datesOf(d, "BAD_BARS")).toEqual(["2024-10-19", "2024-10-20", "2025-02-08"]);
    expect({ ...d, warnings: [] }).toEqual({ ...clean, warnings: [] });
    expect(JSON.stringify(dirty)).toBe(before);
  });
  it("đảo thứ tự và trùng ngày: xếp lại, ngày trùng giữ bản sau cùng", () => {
    const mixed = [...FPT]; [mixed[400], mixed[401]] = [mixed[401], mixed[400]];
    mixed.splice(100, 0, { ...mixed[100], close: mixed[100].close * 1.001 });
    const d = day(mixed);
    expect(datesOf(d, "UNSORTED")).toEqual([FPT[100].date, FPT[400].date]);
    expect({ ...d, warnings: [] }).toEqual({ ...day(FPT), warnings: [] });
    expect(codes(day(FPT))).toEqual([]);
  });
  it("khối lượng toàn 0: vẫn đủ nền, volRatio / hv = null", () => {
    const d = day(FPT.map((b) => ({ ...b, volume: 0 })));
    expect(codes(d)).toEqual(["NO_VOLUME"]);
    expect(d.bases.map((b) => [b.endDate, b.volRatio, b.hv])).toEqual([["2024-10-10", null, null], ["2024-11-29", null, null]]);
  });
  it("NO_VOLUME khi quá nửa số nến không có khối lượng", () => {
    const zero = (k: number) => day(FPT.map((b, i) => ({ ...b, volume: i < FPT.length * k ? 0 : b.volume })));
    expect([codes(zero(0.6)), codes(zero(0.4))]).toEqual([["NO_VOLUME"], []]);
  });
  it("khối lượng lẻ rồi về 0: số dư làm tròn không biến thành tỷ lệ", () => {
    const d = day(FPT.map((b, i) => ({ ...b, volume: i < 200 ? b.volume / 3.3 : 0 })));
    expect(d.bases.map((b) => b.volRatio)).toEqual([null, null]);
  });
  it("priceBasis bỏ trống -> BASIS_UNKNOWN", () => {
    expect(codes(buildBaseMap(FPT, { tf: "D" }))).toEqual(["BASIS_UNKNOWN"]);
    expect(codes(buildBaseMap(FPT, { tf: "D", priceBasis: null }))).toEqual(["BASIS_UNKNOWN"]);
  });
});

describe("Nền giá · quy tắc khác bộ máy mẫu (sửa sau phản biện)", () => {
  const d = day(upTo(MRNA, PICTURE_DAY));
  it("tỷ lệ KL so với 50 nến TRƯỚC nến phá vỡ; nhãn HV / LV không đổi so với ảnh", () => {
    const i = MRNA.findIndex((b) => b.date === "2026-08-19"), avg = MRNA.slice(i - 50, i).reduce((s, b) => s + b.volume, 0) / 50;
    expect(d.bases.find((b) => b.endDate === "2026-08-19")!.volRatio).toBeCloseTo(MRNA[i].volume / avg, 10);
    expect(d.bases.map((b) => [b.endDate, b.hv, +b.volRatio!.toFixed(2)])).toEqual([["2026-03-04", true, 1.92], ["2026-06-17", true, 1.86], ["2026-08-19", true, 27.41], ["2026-09-22", false, 1.33]]);
  });
  it("ngưỡng HV đúng 1,4: 1,40 là HV, 1,39 là LV", () => {
    const i = FPT.findIndex((b) => b.date === "2024-10-10"), avg = FPT.slice(i - 50, i).reduce((s, b) => s + b.volume, 0) / 50;
    const at = (k: number) => day(FPT.map((b, j) => (j === i ? { ...b, volume: avg * k } : b))).bases[0].hv;
    expect([at(1.4000001), at(1.39)]).toEqual([true, false]);
  });
  it("VCP đòi MỌI nhịp co: MRNA Nền 1 có nhịp nở ra nên không phải VCP", () => {
    const b = d.bases[1], q = b.legs.map((l) => Math.round(l.depthPct));
    expect(b.label).toBe("Nền 1");
    expect(q.some((x, k) => k > 0 && x > q[k - 1])).toBe(true);
    expect([b.vcp, b.vcpTail]).toEqual([false, 2]);
  });
  it("đỉnh giữa của đáy W nằm hẳn giữa hai đáy", () => {
    let n = 0;
    for (let seed = 1; seed <= 60; seed++) for (const b of day(walk(600, seed, 0.001, 0.035)).bases) if (b.wBottom) {
      n++; const w = b.wBottom, lo = (i: number) => walk(600, seed, 0.001, 0.035)[i].low, hi = walk(600, seed, 0.001, 0.035)[w.midIndex].high;
      expect(w.midIndex > w.lo1Index && w.midIndex < w.lo2Index).toBe(true);
      expect((hi / Math.max(lo(w.lo1Index), lo(w.lo2Index)) - 1) * 100).toBeGreaterThanOrEqual(10);
      expect(Math.abs(lo(w.lo2Index) / lo(w.lo1Index) - 1) * 100).toBeLessThanOrEqual(6);
    }
    expect(n).toBeGreaterThan(20);
  });
  it("cấu hình hỏng về mặc định, số nến làm tròn: nền không biến mất, knownDate luôn có", () => {
    const list = (c: object) => day(FPT, { config: c }).bases.map((b) => [b.endDate, b.knownDate]);
    expect(list({ minWeeks: NaN })).toEqual(list({}));
    expect(list({ hvRatio: -1, atrLen: Infinity })).toEqual(list({}));
    expect(list({ minWeeks: 4.4 })).toEqual(list({}));
  });
  it("nền đang hình thành vừa đủ dài trên nến chưa đóng là tạm tính", () => {
    const known = day(FPT).bases[0].knownDate, cut = upTo(FPT, known);
    expect(day(cut, { lastClosed: false }).current?.provisional).toBe(true);
    expect(day(cut).current?.provisional).toBe(false);
  });
});

describe("Nền giá · chỗ hở giá nghi chưa điều chỉnh", () => {
  const at = "2024-09-11", scale = (k: number) => FPT.map((b) => (b.date < at ? { ...b, open: b.open * k, high: b.high * k, low: b.low * k, close: b.close * k } : b));
  it("chia tách 2:1 chưa điều chỉnh: báo đúng ngày, nền đi qua ngày đó bị nghi", () => {
    const split = upTo(scale(2), "2024-09-16"), RAW = { priceBasis: "NOMINAL_UNADJUSTED" }, d = day(split, { ...RAW, config: { maxDepthPct: 80 } });
    expect(datesOf(d, "PRICE_GAP")).toEqual([at]);
    expect(d.current?.startDate).toBe("2024-07-05");
    expect(d.current?.suspect).toBe(true);
    const ok = day(upTo(FPT, "2024-09-16"));
    expect(ok.current?.startDate).toBe("2024-07-05");
    expect(ok.current?.suspect).toBe(false);
    expect(day(split).current).toBeNull(); // ngưỡng gốc: sâu > 50% nên nền biến mất — vì thế phải có cảnh báo
  });
  it("gộp cổ phiếu 1:2 chưa điều chỉnh: phá vỡ giả ngay ngày đó bị nghi", () => {
    const b = day(upTo(scale(0.5), "2024-09-16"), { priceBasis: "NOMINAL_UNADJUSTED" }).bases[0];
    expect([b.endDate, b.suspect]).toEqual([at, true]);
  });
  it("giá đã điều chỉnh, không biết biên độ sàn: chỗ hở lớn chỉ cảnh báo (MRNA 19/08/2026 là tin thật)", () => {
    const b = day(MRNA).bases.find((x) => x.endDate === "2026-08-19")!;
    expect(datesOf(day(MRNA), "PRICE_GAP")).toEqual(["2026-08-19"]);
    expect(b.suspect).toBe(false);
    expect(buildBaseMap(MRNA, { tf: "D" }).bases.find((x) => x.endDate === "2026-08-19")!.suspect).toBe(true);
  });
  it("biết biên độ sàn: thưởng 5:1 chưa điều chỉnh (−16,7%) bị bắt dù cơ sở giá báo đã điều chỉnh; ngưỡng 40% thì lọt", () => {
    const bonus = upTo(scale(1.2), "2024-09-20"), opt = { priceBasis: "ADJUSTED_CUMULATIVE", lastClosed: true };
    const a = buildBaseMaps(bonus, { ...opt, dailyLimitPct: 7 }), b = buildBaseMaps(bonus, opt);
    expect([datesOf(a.D, "PRICE_GAP"), a.D.current?.suspect, a.W.current?.suspect]).toEqual([[at], true, true]);
    expect([codes(b.D), b.D.current?.suspect]).toEqual([[], false]);
  });
  it("chỗ hở ngay tại nến đỉnh trái không làm nền sau nó bị nghi", () => {
    const d = day(MRNA, { priceBasis: "NOMINAL_UNADJUSTED" }), after = d.bases.find((b) => b.startDate === "2026-08-19")!;
    expect(after.suspect).toBe(false);
  });
  it("hở quá biên độ qua một nến hỏng đã bỏ (hai phiên cộng lại) không bị coi là chưa điều chỉnh", () => {
    const i = FPT.findIndex((b) => b.date === "2024-09-11"), up = FPT.slice(0, i + 4).map((b, j) => { const k = j < i ? 1 : 1.065 ** (j - i + 1); return { ...b, open: b.open * k, high: b.high * k, low: b.low * k, close: b.close * k }; });
    const holed = up.map((b, j) => (j === i || j === i + 1 ? { ...b, close: NaN } : b));
    expect(codes(day(holed, { dailyLimitPct: 7 }))).toEqual(["BAD_BARS"]);
  });
  it("T-251: mã chuyển HNX -> HOSE: hở 9,8% khi còn biên độ 10% không bị nghi; cũng cú hở đó sau ngày chuyển thì có", () => {
    const at = FPT[400].date, up = FPT[400].open / FPT[399].close, k = (1.098 / up);
    const jump = FPT.map((b) => (b.date >= at ? { ...b, open: b.open * k, high: b.high * k, low: b.low * k, close: b.close * k } : b)), after = FPT[401].date;
    const gapsOf = (o: Record<string, unknown>) => datesOf(day(jump, { dailyLimitPct: 7, ...o }), "PRICE_GAP");
    expect(gapsOf({})).toEqual([at]);                                          // cách cũ: cả lịch sử theo 7%
    expect(gapsOf({ dailyLimitBefore: { until: after, pct: 10 } })).toBeUndefined();
    expect(gapsOf({ dailyLimitBefore: { until: at, pct: 10 } })).toEqual([at]); // từ ngày chuyển trở đi: 7%
    expect(gapsOf({ dailyLimitBefore: null })).toEqual(gapsOf({}));
  });
  it("chỗ hở thứ Hai (biên độ sàn) cũng chuyển sang khung Tuần", () => {
    const mon = "2024-09-16", raw = upTo(FPT, "2024-09-20").map((b) => (b.date < mon ? { ...b, open: b.open * 1.2, high: b.high * 1.2, low: b.low * 1.2, close: b.close * 1.2 } : b));
    const { W } = buildBaseMaps(raw, { priceBasis: "ADJUSTED_CUMULATIVE", dailyLimitPct: 7, lastClosed: true });
    expect(datesOf(W, "PRICE_GAP")).toEqual([mon]);
    expect(W.current?.suspect).toBe(true);
  });
  it("FPT thật (đã điều chỉnh) không có phiên nào hở quá biên độ HOSE", () => {
    expect(codes(day(FPT, { dailyLimitPct: 7 }))).toEqual([]);
  });
  it("chỗ hở giữa tuần vẫn tới được khung Tuần", () => {
    const { W } = buildBaseMaps(upTo(scale(2), "2024-09-20"), { config: { W: { maxDepthPct: 80 } } });
    expect(datesOf(W, "PRICE_GAP")).toEqual([at]);
    expect(W.current?.suspect).toBe(true);
    expect(buildBaseMaps(upTo(FPT, "2024-09-20")).W.current?.suspect).toBe(false);
  });
});

describe("Nền giá · nến cuối chưa đóng", () => {
  const toBreakout = upTo(FPT, "2024-10-10");
  it("phá vỡ trên nến đang chạy là tạm tính; cùng nến đó khi đã đóng thì không", () => {
    const open = day(toBreakout, { lastClosed: false }), closed = day(toBreakout);
    expect(datesOf(open, "LAST_BAR_OPEN")).toEqual(["2024-10-10"]);
    expect(open.bases.map((b) => [b.endDate, b.provisional])).toEqual([["2024-10-10", true]]);
    expect(open.events.filter((e) => e.date === "2024-10-10").map((e) => [e.type, e.provisional])).toEqual([["breakout", true]]);
    expect(open.events.filter((e) => e.date < "2024-10-10" && e.provisional)).toEqual([]);
    expect(closed.bases[0].provisional).toBe(false);
    expect(closed.events.some((e) => e.provisional)).toBe(false);
    expect(codes(closed)).not.toContain("LAST_BAR_OPEN");
  });
  it("nền đã xong từ trước không bị đổi thành tạm tính", () => expect(day(FPT, { lastClosed: false }).bases.map((b) => b.provisional)).toEqual([false, false]));
  it("LCP và chạm cắt lỗ trên nến đang chạy cũng tạm tính", () => {
    const d = day(upTo(MRNA, PICTURE_DAY), { lastClosed: false });
    expect(d.lcp.map((x) => x.provisional)).toEqual([false, false, false, false, false]);
    expect(day(upTo(MRNA, "2026-12-17"), { lastClosed: false }).lcp.map((x) => x.provisional)).toEqual([false, false, false, false, true]);
    const hit = day(MRNA).events.find((e) => e.type === "stop")!, h = day(upTo(MRNA, hit.date), { lastClosed: false });
    expect(h.events.filter((e) => e.type === "stop").map((e) => [e.date, e.provisional])).toEqual([[hit.date, true]]);
  });
  it("nến đang chạy bị hỏng và bị bỏ: nến cuối còn lại là phiên đã đóng", () => {
    const d = day([...toBreakout, { ...FPT[500], date: "2024-10-11", close: NaN }], { lastClosed: false });
    expect(d.lastClosed).toBe(true);
    expect(d.bases[0].provisional).toBe(false);
  });
});

describe("Nền giá · nền IPO", () => {
  // 100 -> 130 trong 10 phiên, đi ngang sâu ~12% trong 20 phiên, rồi vượt đỉnh
  const rise = Array.from({ length: 11 }, (_, i) => 100 + 3 * i), side = Array.from({ length: 20 }, (_, i) => 118 + (i % 4)), listing = "2024-01-08";
  const closes = [...rise, ...side, 135, 136], bars = fromCloses(closes, listing), forming = bars.slice(0, -2);
  const ipo = (b: Bar[], o: Partial<BaseMapOptions> = {}) => day(b, { listingDate: listing, ...o });
  it("đang hình thành rồi phá vỡ", () => {
    const f = ipo(forming).current;
    expect(f).toMatchObject({ kind: "ipo", number: null, label: "Nền IPO · 4 tuần · 10%", startIndex: 10, endIndex: null, bars: 20 });
    expect(f!.pivot).toBeCloseTo(130 * 1.005, 8);
    const d = ipo(bars);
    expect(d.bases.map((b) => [b.kind, b.startIndex, b.endIndex, b.knownIndex])).toEqual([["ipo", 10, 31, 25]]);
    expect(d.current).toBeNull();
    expect(d.events.map((e) => e.type)).toEqual(["breakout"]);
  });
  it("chỉ biết sau 15 phiên", () => {
    expect(ipo(bars.slice(0, 25)).current).toBeNull();
    expect(ipo(bars.slice(0, 26)).current?.knownIndex).toBe(25);
  });
  it("không vẽ khi: không có ngày niêm yết, lịch sử bị cắt, chưa tăng đủ, quá sâu, quá tuổi", () => {
    expect(day(forming).current).toBeNull();
    expect(ipo(forming, { listingDate: "2023-11-20" }).current).toBeNull();
    expect(ipo(forming, { listingDate: "2024-01-03" }).current?.kind).toBe("ipo");
    expect(ipo(fromCloses(closes.slice(0, -2).map((c, i) => (i < 5 ? 125 : c)), listing)).current).toBeNull();
    expect(ipo(fromCloses([...rise, ...side.map((c) => c * 0.78)], listing)).current).toBeNull(); // ~30% trong 20 phiên, trần 25%
    expect(ipo(fromCloses([...rise, ...side.map((c) => c * 0.78), 92, 92], listing)).current?.kind).toBe("ipo"); // quá 20 phiên: trần 35%
    expect(ipo(bars, { config: { ipo: { maxAgeBars: 28, minBars: 15, maxDepthPct: 35, shortBars: 20, maxDepthShortPct: 25, minRunUpPct: 15 } } }).bases).toEqual([]);
  });
  it("trùng điểm đầu với nền thường -> chỉ một nền; khác điểm đầu -> hai nền riêng", () => {
    const S2 = (from: number) => forming.map((_, i): Stage4 => (i < from ? "NA" : "S2"));
    const same = ipo(forming, { stages: S2(1) });
    expect([same.current?.kind, same.current?.startIndex, same.currentIpo]).toEqual(["base", 10, null]);
    const longer = fromCloses([...rise, ...side, ...side], listing), both = ipo(longer, { stages: longer.map((_, i): Stage4 => (i < 20 ? "NA" : "S2")) });
    expect(both.current?.kind).toBe("base");
    expect(both.current!.startIndex).toBeGreaterThanOrEqual(20);
    expect([both.currentIpo?.kind, both.currentIpo?.startIndex]).toEqual(["ipo", 10]);
  });
});

describe("Nền giá · giai đoạn tính sẵn và cấu hình", () => {
  it("đưa lại đúng giai đoạn của chính nó thì mọi thứ khác không đổi", () => {
    const a = day(FPT), b = day(FPT, { stages: a.stage.series });
    expect(b.stage.source).toBe("external");
    expect({ ...b, stage: null }).toEqual({ ...a, stage: null });
  });
  it("ánh xạ theo chỉ số gốc khi có nến bị bỏ", () => {
    const a = day(FPT), dirty = [...FPT], st = [...a.stage.series];
    dirty.splice(200, 0, { ...FPT[200], date: "2024-06-01", high: NaN }); st.splice(200, 0, "S4");
    expect(day(dirty, { stages: st }).stage.series).toEqual(a.stage.series);
  });
  it("về GĐ1 / GĐ4 thì đánh số nền lại từ đầu", () => {
    // hai chu kỳ giống nhau: đỉnh 110, đi ngang 32 phiên, vượt 111; giữa hai chu kỳ là một phiên ở giai đoạn `mid`
    const cycle = [105, 110, ...Array.from({ length: 32 }, () => 104), 112, 106], bars = fromCloses([...cycle, 100, ...cycle]);
    const labels = (mid: Stage4) => day(bars, { stages: bars.map((_, i): Stage4 => (i === cycle.length ? mid : "S2")) }).bases.map((b) => b.label);
    expect(labels("S4")).toEqual(["Nền 1", "Nền 1"]);
    expect(labels("S1")).toEqual(["Nền 1", "Nền 1"]);
  });
  it("toàn GĐ4: không nền, không cắt lỗ; lệch độ dài: báo lỗi rõ", () => {
    const d = day(FPT, { stages: FPT.map((): Stage4 => "S4") });
    expect([d.bases.length, d.current, d.stop.now, d.lcp.length]).toEqual([0, null, null, 0]);
    expect(() => day(FPT, { stages: ["S2"] })).toThrow(/stages.*1 phần tử.*846 nến/);
  });
  it("GĐ2 ngay từ nến đầu (chưa có ATR): không sinh NaN", () => {
    const d = day(FPT.slice(0, 60), { stages: FPT.slice(0, 60).map((): Stage4 => "S2") });
    expect(d.stop.series.slice(0, 13).every((x) => x === null)).toBe(true);
    expect(d.stop.series[13]).toBeGreaterThan(0);
    expect(JSON.stringify(d.bases) + JSON.stringify(d.current)).not.toContain("NaN");
  });
  it("cắt lỗ 2 × ATR: FPT chạm 14 lần thay vì 41; giá trị undefined không đè mặc định", () => {
    expect(day(FPT).stop.hits).toBe(41);
    expect(day(FPT, { config: { stopAtrK: 2 } }).stop.hits).toBe(14);
    expect(day(FPT, { config: { stopAtrK: undefined } }).stop.hits).toBe(41);
  });
  it("đỉnh / đáy quan trọng: đáy chữ V ra một mức; giá bằng nhau giữ đủ các mức trùng như bộ máy mẫu", () => {
    const v = fromCloses(Array.from({ length: 61 }, (_, i) => 100 + Math.abs(i - 30)));
    expect(day(v).keyLevels.map((k) => [k.kind, k.index])).toEqual([["L", 30], ["L", 31]]); // mở cửa hôm sau = đáy hôm trước
    const twin = day(FPT).keyLevels.filter((k) => k.price === 61.36);
    expect(twin.length).toBeGreaterThan(1);
    expect(new Set(twin.map((k) => k.brokenDate))).toEqual(new Set(["2026-07-15"]));
  });
});

it("Nền giá · hiệu năng: 5.000 nến ngày < 50 ms, kể cả cổ phiếu có hàng nghìn mức trùng giá", () => {
  const saw = weekdays(5000, "2004-01-05").map((date, i): Bar => { const c = 100 + (i % 42 < 21 ? i % 42 : 42 - (i % 42)); return { date, open: c, high: c + 0.5, low: c - 0.5, close: c, volume: 1000 }; });
  const flat = saw.map((b): Bar => ({ ...b, open: 10, high: 10, low: 10, close: 10 }));
  for (const bars of [walk(5000), saw, flat]) {
    let best = Infinity;
    for (let k = 0; k < 8; k++) { const t0 = performance.now(); day(bars); best = Math.min(best, performance.now() - t0); }
    expect(best).toBeLessThan(50);
  }
});

describe("Nền giá · sửa sau đợt rà ngược từ ảnh (T-238)", () => {
  const m = day(upTo(MRNA, PICTURE_DAY));
  it("nền nông = không nến nào có đáy dưới TB50: tách đúng cả năm nền của ảnh, kể cả nền đang mở", () => {
    const under = (b: BmBase) => { let k = 0; for (let i = b.startIndex; i < (b.endIndex ?? m.dates.length); i++) if (MRNA[i].low < m.lines.mid[i]!) k++; return k; };
    expect([...m.bases, m.current!].map((b) => [b.short, under(b)])).toEqual([[true, 0], [false, 39], [false, 15], [true, 0], [false, 9]]);
  });
  it("nền đang mở không đổi tên khi phá vỡ ngay phiên sau", () => {
    const last = m.dates.length - 1, next = { ...MRNA[last], date: "2026-12-21", open: 285, high: 300, low: 284, close: 299 }, d = day([...upTo(MRNA, PICTURE_DAY), next]);
    expect(d.bases[d.bases.length - 1]).toMatchObject({ label: "Nền 3", number: 3, short: false, endDate: "2026-12-21" });
  });
  it("đường cổ đáy W: đúng một đường trong cả chuỗi MRNA (8/10/2025 giá 29,45, vượt 11/12), không có ở FPT", () => {
    expect(m.necks).toEqual([{ lo1Date: "2025-09-12", midDate: "2025-10-08", lo2Date: "2025-11-21", price: 29.45, endIndex: m.dates.indexOf("2025-12-11"), endDate: "2025-12-11", provisional: false }]);
    expect(day(FPT).necks).toEqual([]);
  });
  it("đường cổ chỉ hiện từ phiên vượt và không đổi về sau (chạy trên tiền tố)", () => {
    const end = m.dates.indexOf("2025-12-11");
    expect(day(MRNA.slice(0, end)).necks).toEqual([]);
    for (let n = end + 1; n <= MRNA.length; n += 7) expect(day(MRNA.slice(0, n)).necks).toEqual(m.necks);
  });
  it("phiên đang chạy không nâng cũng không đặt lại mức cắt lỗ", () => {
    const closed = upTo(MRNA, "2026-12-17"), prev = day(closed).stop.now!, day18 = MRNA[closed.length];
    const at = (b: Partial<(typeof MRNA)[number]>) => day([...closed, { ...day18, ...b }], { lastClosed: false }).stop.now;
    expect(at({ open: 260, high: 262, low: 259, close: 261 })).toBe(prev);
    expect(at({ open: 200, high: 205, low: 190, close: 195 })).toBe(prev);
    expect(day([...closed, { ...day18, open: 200, high: 205, low: 190, close: 195 }], { lastClosed: false }).events.some((e) => e.type === "stop" && e.provisional && e.level === prev)).toBe(true);
  });
  it("phá vỡ trong phiên: khối lượng mới có một phần nên chưa ghi LV; đủ lớn thì ghi HV ngay", () => {
    const i = m.bases[3].endIndex!, open = day(MRNA.slice(0, i + 1), { lastClosed: false }).bases[3], hv = day(MRNA.slice(0, m.bases[0].endIndex! + 1), { lastClosed: false }).bases[0];
    expect([open.provisional, open.hv, open.volRatio != null]).toEqual([true, null, true]);
    expect(hv.hv).toBe(true);
  });
  it("khối lượng 0 ở nến phá vỡ = thiếu số, không phải LV", () => {
    const i = m.bases[3].endIndex!, d = day(MRNA.slice(0, i + 1).map((b, k) => (k === i ? { ...b, volume: 0 } : b)));
    expect([d.bases[3].volRatio, d.bases[3].hv]).toEqual([null, null]);
  });
  it("mọi câu cảnh báo là chữ hoàn chỉnh: không lộ ${…}, NaN, undefined", () => {
    const split = FPT.map((b, i) => (i < 400 ? b : { ...b, open: b.open / 2, high: b.high / 2, low: b.low / 2, close: b.close / 2 }));
    const all = [day(split, { dailyLimitPct: 7 }), day(split, { priceBasis: null }), day(split, { priceBasis: "SSI_LATEST_EVENT_ADJUSTED" }), day(split.slice(380, 420), { lastClosed: false }), day([])].flatMap((d) => d.warnings.map((w) => w.text));
    expect(all.some((t) => t.includes("vượt biên độ ngày 7% của sàn hiện tại"))).toBe(true);
    for (const t of all) expect(t).not.toMatch(/\$\{|NaN|undefined|Infinity/);
  });
  it("cơ sở giá chưa điều chỉnh đủ thì có cảnh báo và không được tin", () => {
    expect(codes(day(FPT, { priceBasis: "SSI_LATEST_EVENT_ADJUSTED" }))).toContain("BASIS_UNKNOWN");
    expect(codes(day(FPT, { priceBasis: "ADJUSTED_CUMULATIVE" }))).not.toContain("BASIS_UNKNOWN");
  });
});
