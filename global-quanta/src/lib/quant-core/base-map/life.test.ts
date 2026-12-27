// Hạn sống và sổ đời nền (T-269): phải khớp bộ tính engine.ts, không phải một công thức gần đúng.
import { describe, expect, it } from "vitest";
import type { Bar } from "../math";
import { buildBaseMap } from "./engine";
import { LIFE_CAP, baseLedger, baseLife, keepPrice } from "./life";
import { FPT, MRNA } from "./testkit";

const day = (d: string, k: number) => new Date(Date.parse(d) + k * 864e5).toISOString().slice(0, 10);
/** Nối `n` nến phẳng rồi hỏi thẳng bộ tính: nền mất ở phiên thứ mấy. */
const byEngine = (bars: Bar[], price: number, n = LIFE_CAP): number | null => {
  const last = bars[bars.length - 1].date, flat = Array.from({ length: n }, (_, k) => ({ date: day(last, k + 1), open: price, high: price, low: price, close: price, volume: 1e6 }));
  const s = buildBaseMap([...bars, ...flat], { tf: "D" }).stage.series, k = s.findIndex((x, i) => i >= bars.length && x !== "S2" && x !== "S3");
  return k < 0 ? null : k - bars.length + 1;
};
const cuts = (all: Bar[]) => { const out: { bars: Bar[]; doc: ReturnType<typeof buildBaseMap> }[] = []; for (let n = 200; n <= all.length; n += 9) { const bars = all.slice(0, n), doc = buildBaseMap(bars, { tf: "D" }); if (doc.current) out.push({ bars, doc }); } return out; };

describe("hạn sống của nền", () => {
  it.each([["MRNA", MRNA], ["FPT", FPT]] as const)("%s: khớp bộ tính khi nối nến phẳng, ở nhiều phiên và nhiều mức giá", (_, all) => {
    const list = cuts(all); let dead = 0;
    expect(list.length).toBeGreaterThan(3);
    for (const { bars, doc } of list) {
      const b = doc.current!, close = bars.map((x) => x.close), last = close[close.length - 1];
      for (const p of [b.low, last, (b.low + b.pivot) / 2]) { const l = baseLife(close, p, doc.config); expect(l).toBe(byEngine(bars, p)); if (l != null) dead++; }
    }
    expect(dead).toBeGreaterThan(0); // có cả trường hợp nền mất, không chỉ "quá 150 phiên"
  });
  it("giá càng cao thì hạn càng dài; giá giữ nền là mức thấp nhất còn sống đủ số phiên", () => {
    const found = [...cuts(MRNA), ...cuts(FPT)].map(({ bars, doc }) => ({ c: bars.map((x) => x.close), doc })).filter(({ c, doc }) => { const l = baseLife(c, doc.current!.low, doc.config); return l != null && l <= 20 && keepPrice(c, doc.current!.pivot, 20, doc.config) != null; });
    expect(found.length).toBeGreaterThan(0);
    for (const { c, doc } of found) {
      const k = keepPrice(c, doc.current!.pivot, 20, doc.config)!;
      expect(baseLife(c, k * 1.0001, doc.config, 20)).toBeNull(); expect(baseLife(c, k * 0.999, doc.config, 20)).not.toBeNull();
      const lives = [0.9, 1, 1.1].map((x) => baseLife(c, k * x, doc.config) ?? 999); expect(lives).toEqual([...lives].sort((p, q) => p! - q!));
    }
  });
  it("thiếu nến hoặc giá hỏng: không đoán", () => { const r = { stageMa: 150, slopeLen: 20, slopeDownPct: 2 }; expect([baseLife(Array(169).fill(10), 10, r), baseLife(Array(170).fill(10), 0, r), baseLife(Array(170).fill(10), 10, r)]).toEqual([undefined, undefined, null]); });
});

describe("sổ đời nền", () => {
  it.each([["MRNA", MRNA], ["FPT", FPT]] as const)("%s: nền phá lên trùng bộ tính cả ngày lẫn độ sâu; nền đang có là dòng cuối", (_, all) => {
    const doc = buildBaseMap(all, { tf: "D" }), rows = baseLedger(doc, all)!, ups = rows.filter((r) => r.fate === "up"), engine = doc.bases.filter((b) => b.kind === "base");
    expect(ups.length).toBeGreaterThan(0);
    expect(ups.map((r) => [r.start, r.end, r.weeks, r.pivot, r.depthPct])).toEqual(engine.map((b) => [b.startDate, b.endDate, b.weeks, b.pivot, b.depthPct]));
    const open = rows.filter((r) => r.fate === "open"); expect(open.map((r) => r.start)).toEqual(doc.current?.kind === "base" ? [doc.current.startDate] : []);
  });
  it("ghi nền đã mất mà bộ tính bỏ im lặng, kèm ngày mất và khoảng cách tới đỉnh nền", () => {
    const up = Array.from({ length: 300 }, (_, k) => 100 + k * 0.5), all = [...up, ...Array.from({ length: 160 }, (_, k) => 249 - k * 0.6)].map((c, k) => ({ date: day("2020-01-01", k), open: c, high: c + 0.2, low: c - 0.2, close: c, volume: 1e6 }));
    const doc = buildBaseMap(all, { tf: "D" }), rows = baseLedger(doc, all)!, lost = rows.filter((r) => r.fate === "lost");
    expect(doc.bases.length + (doc.current ? 1 : 0)).toBe(0); // bộ tính không để lại dấu vết
    expect(lost).toHaveLength(1); expect(lost[0].gapPct).toBeLessThan(-10); expect(lost[0].after).toBeNull();
    expect(doc.stage.series[doc.dates.indexOf(lost[0].end)]).toBe("S4");
  });
  it("lệch ngày với bộ tính thì không trả sổ sai; phiên sau không sửa dòng đã kết thúc", () => {
    const doc = buildBaseMap(MRNA, { tf: "D" }); expect(baseLedger(doc, MRNA.slice(1))).toBeNull();
    const n = MRNA.length - 80, past = baseLedger(buildBaseMap(MRNA.slice(0, n), { tf: "D" }), MRNA.slice(0, n))!.filter((r) => r.fate === "up" && (r.after?.bars ?? 0) >= 60 || r.fate === "lost"), now = baseLedger(doc, MRNA)!;
    expect(past.length).toBeGreaterThan(0); for (const r of past) expect(now).toContainEqual(r);
  });
});
