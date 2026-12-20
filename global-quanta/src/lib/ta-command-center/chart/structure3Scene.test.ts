// MTF v3 · S6 — lớp vẽ: mọi mốc thời gian là nến có thật của khung đang xem (Ngày / Tuần / Tháng), chế độ tăng dần chi tiết, phát lại.
import { describe, expect, it } from "vitest";
import type { OhlcvBar } from "../types";
import { aggregateToWeekly } from "../TimeframeController";
import { buildStructure3 } from "../../quant-core/mtf3/doc";
import type { Structure3Doc } from "../../../hooks/useStructure3";
import { LEVEL_V2, readableLevels, structure3Levels, structure3Markers, structure3SceneItems } from "./structure3Scene";
import type { Level3View } from "../../../hooks/useStructure3";

function walk(n: number, seed = 5): OhlcvBar[] {
  let s = seed, p = 20000;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const out: OhlcvBar[] = [];
  for (let k = 0; out.length < n; k++) {
    const dt = new Date(Date.UTC(2020, 0, 6) + k * 86400000);
    if (dt.getUTCDay() % 6 === 0) continue;
    const r = 0.0007 + 0.018 * (rnd() + rnd() + rnd() - 1.5);
    const o = p, c = p * (1 + r);
    out.push({ date: dt.toISOString().slice(0, 10), open: o, high: Math.max(o, c) * 1.006, low: Math.min(o, c) * 0.994, close: c, volume: 1e6 * (0.5 + rnd()) });
    p = c;
  }
  return out;
}
const daily = walk(1250);
const doc = { ...buildStructure3(daily, { elliott: false }), symbol: "TST", priceBasis: null, evidence: { label: "", note: "" } } as unknown as Structure3Doc;

function times(items: ReturnType<typeof structure3SceneItems>): string[] {
  return items.flatMap((it) => {
    switch (it.kind) {
      case "zone": return [it.t1, ...(it.t2 ? [it.t2] : [])];
      case "band": return [it.t1, it.t2];
      case "hline": return [it.t1, ...(it.t2 ? [it.t2] : [])];
      case "poly": return it.points.map((p) => p.t);
      case "ring": return [it.t];
      default: return [];
    }
  });
}

describe("structure3Scene", () => {
  it("khung Ngày: mọi mốc là nến có thật; chi tiết tăng dần Tổng quan < Giao dịch < Chuyên sâu", () => {
    const dates = new Set(daily.map((b) => b.date));
    const ov = structure3SceneItems(daily, "D", doc, "overview"), tr = structure3SceneItems(daily, "D", doc, "trade"), dp = structure3SceneItems(daily, "D", doc, "deep");
    for (const t of times(dp)) expect(dates.has(t)).toBe(true);
    expect(ov.length).toBeLessThanOrEqual(tr.length);
    expect(tr.length).toBeLessThanOrEqual(dp.length);
    expect(ov.some((x) => x.kind === "band")).toBe(true);
    expect(structure3Markers(daily, "D", doc, "overview")).toHaveLength(0);
    for (const m of structure3Markers(daily, "D", doc, "deep")) expect(dates.has(m.time)).toBe(true);
  });

  it("khung Tuần / Tháng: mốc quy về khoá nến tuần (thứ Hai) / phiên đầu tháng của biểu đồ", () => {
    const weekly = aggregateToWeekly(daily), wd = new Set(weekly.map((b) => b.date));
    for (const t of times(structure3SceneItems(weekly, "W", doc, "deep"))) expect(wd.has(t)).toBe(true);
    const firsts = new Map<string, string>();
    for (const b of daily) if (!firsts.has(b.date.slice(0, 7))) firsts.set(b.date.slice(0, 7), b.date);
    const monthly = [...firsts.values()].map((d) => ({ ...daily.find((b) => b.date === d)! }));
    const md = new Set(monthly.map((b) => b.date));
    for (const t of times(structure3SceneItems(monthly, "M", doc, "deep"))) expect(md.has(t)).toBe(true);
  });

  it("nền chưa đạt chuẩn: không vẽ ở Giao dịch, chỉ khung mờ không nhịp co ở Chuyên sâu", () => {
    const bad = { ...doc, bases: { ...doc.bases!, D: { ...(doc.bases!.D ?? { from: daily[900].date, to: daily[1249].date, bars: 350, weeks: 70, leftHigh: 30000, low: 15000, lowDate: daily[1000].date, depthPct: 50, contractions: [{ hiDate: daily[900].date, hi: 30000, loDate: daily[1000].date, lo: 15000, depthPct: 50 }], vcp: false, footprint: "70W 50/50 1T", pivot: 30000, pivotDate: daily[900].date, dryUp: 1, dry: false, undercuts: [], vShape: false, pattern: "GENERIC", patternLabel: "Nền giá", baseCount: null, breakout: null }), valid: false, reasons: ["sâu 50%"] } } } as Structure3Doc;
    const tr = structure3SceneItems(daily, "D", bad, "trade"), dp = structure3SceneItems(daily, "D", bad, "deep");
    expect(tr.some((x) => x.kind === "zone" && x.label?.text.includes("chưa đạt chuẩn"))).toBe(false);
    expect(dp.some((x) => x.kind === "zone" && x.label?.text.includes("chưa đạt chuẩn"))).toBe(true);
    expect(dp.some((x) => x.kind === "poly" && x.color.includes("34, 211, 238") && x.nodeLabels?.some((l) => l.startsWith("−")))).toBe(false);
  });

  it("khung trong ngày chỉ có mức giá; không có tài liệu -> rỗng; thang giá trục phải", () => {
    const items = structure3SceneItems(daily.slice(-50), "15m", doc, "deep");
    expect(items.every((x) => x.kind === "zone")).toBe(true);
    expect(structure3SceneItems(daily, "D", null, "deep")).toEqual([]);
    const close = daily[daily.length - 1].close;
    for (const l of structure3Levels(doc, "trade", close)) expect(Number.isFinite(l.price)).toBe(true);
    expect(structure3Levels(doc, "overview", close)).toEqual([]);
  });
});

describe("structure3Scene v2 (T-094): mức hỗ trợ / kháng cự và đường sóng dễ đọc", () => {
  const L = (role: "support" | "resistance", price: number, strength = 4, extra: Partial<Level3View> = {}): Level3View =>
    ({ price, lo: price * 0.998, hi: price * 1.002, strength, touches: 3, frames: ["D"], role, flipped: false, lastTouch: "2026-03-27", ...extra });
  // mô phỏng số liệu VNINDEX thật 18/12/2026: giá 1643,33 và 8 mức (3 mức cách giá < 3%, 3 mức dưới −20%)
  const real = [L("resistance", 1927.25, 9), L("resistance", 1798.47, 5), L("resistance", 1686.83, 4), L("resistance", 1651.2, 3), L("support", 1577.62, 7), L("support", 1297.41, 10), L("support", 1251.46, 8), L("support", 1154.53, 9)];

  it("chỉ mức trong cửa sổ giá, gộp mức gần nhau, tối đa perSide mỗi phía, gần giá trước", () => {
    const r = readableLevels(real, 1643.33, [], 3);
    for (const l of r) { expect(l.price).toBeGreaterThanOrEqual(1643.33 * LEVEL_V2.below); expect(l.price).toBeLessThanOrEqual(1643.33 * LEVEL_V2.above); }
    expect(r.filter((l) => l.role === "support").map((l) => l.price)).toEqual([1577.62]);                 // 1297 / 1251 / 1154 nằm dưới −20% → bỏ
    expect(r.filter((l) => l.role === "resistance").map((l) => l.price)).toEqual([1651.2, 1686.83, 1798.47]); // 1927 nằm ngoài +25%? (1927/1643 = +17%) → nhưng chỉ giữ 3 mức gần nhất
    expect(r.filter((l) => l.role === "resistance")).toHaveLength(3);
  });
  it("gộp các mức cách nhau < 1,2% (giữ mức mạnh hơn) và bỏ mức trùng đường đã có nhãn riêng", () => {
    const merged = readableLevels([L("resistance", 1700, 3), L("resistance", 1710, 9)], 1643.33, [], 3);
    expect(merged).toHaveLength(1);
    expect(merged[0].strength).toBe(9);
    const avoided = readableLevels([L("resistance", 1798.47, 5), L("resistance", 1686.83, 4)], 1643.33, [1799], 3);
    expect(avoided.map((l) => l.price)).toEqual([1686.83]);                                             // 1798,47 trùng Pivot 1799 (≤ 0,4%)
  });
  it("Chuyên sâu v2: ít phần tử mức giá hơn bản cũ, mức bắt đầu từ lần chạm gần nhất (không từ nến đầu), chỉ mức gần giá nhất mỗi phía có dải", () => {
    const old = structure3SceneItems(daily, "D", doc, "deep");
    const neu = structure3SceneItems(daily, "D", doc, "deep", { v2: true });
    const lvOf = (xs: typeof old) => xs.filter((x) => (x.kind === "zone" || x.kind === "hline") && /Hỗ trợ|Kháng cự/.test((x as { label?: { text: string } }).label?.text ?? ""));
    expect(lvOf(neu).length).toBeLessThanOrEqual(6);
    expect(lvOf(neu).length).toBeLessThanOrEqual(lvOf(old).length);
    expect(lvOf(neu).filter((x) => x.kind === "zone").length).toBeLessThanOrEqual(2);
    const first = daily[0].date;
    const starts = lvOf(neu).map((x) => (x as { t1: string }).t1);
    if (doc.bases?.levels?.length) expect(starts.some((t) => t > first)).toBe(true);                       // có ít nhất một mức bắt đầu sau nến đầu (lastTouch)
  });
  it("đường sóng v2: poly SÓNG CHÍNH có nhãn giá, không còn đường chấm nối mọi sóng nhỏ; cờ tắt = đúng như cũ", () => {
    const deep = structure3SceneItems(daily, "D", doc, "deep", { v2: true });
    const waves = deep.filter((x) => x.kind === "poly" && x.nodeLabels?.some((t) => /^[▲▼]/.test(t)));
    expect(waves.length).toBe(1);
    const w = waves[0] as Extract<(typeof deep)[number], { kind: "poly" }>;
    expect(w.points.length).toBeGreaterThanOrEqual(2);
    expect(w.points.length).toBeLessThanOrEqual(8);
    expect(w.nodeLabels).toHaveLength(w.points.length);
    expect(deep.some((x) => x.kind === "poly" && x.dash?.[0] === 1 && x.dash?.[1] === 3)).toBe(false);   // dấu vết của đường chấm cũ
    const off = structure3SceneItems(daily, "D", doc, "deep", { v2: false });
    expect(JSON.stringify(off)).toBe(JSON.stringify(structure3SceneItems(daily, "D", doc, "deep")));
    expect(off.some((x) => x.kind === "poly" && x.dash?.[0] === 1 && x.dash?.[1] === 3)).toBe(true);
  });
  it("Tổng quan / Giao dịch v2: ≤ 1 / ≤ 2 mức mỗi phía; mọi mốc vẫn là nến có thật", () => {
    const dates = new Set(daily.map((b) => b.date));
    for (const [mode, per] of [["overview", 1], ["trade", 2]] as const) {
      const items = structure3SceneItems(daily, "D", doc, mode, { v2: true });
      const sr = items.filter((x) => (x.kind === "zone" || x.kind === "hline") && /Hỗ trợ|Kháng cự/.test((x as { label?: { text: string } }).label?.text ?? ""));
      expect(sr.filter((x) => /Hỗ trợ/.test((x as { label: { text: string } }).label.text)).length).toBeLessThanOrEqual(per);
      expect(sr.filter((x) => /Kháng cự/.test((x as { label: { text: string } }).label.text)).length).toBeLessThanOrEqual(per);
      for (const t of times(items)) expect(dates.has(t)).toBe(true);
    }
  });
});
