// @vitest-environment node
// Bước 4 — bản JS trên Gateway (backend/src/market/strategies/patternQuality.js) PHẢI cho cùng số sao / điểm / Form-Fit / Top-Fit
// với bản TS của giao diện, để cảnh báo "mô hình đúng mẫu nhất" trên máy chủ khớp đúng huy hiệu ⚡ trong Smart Note.
import { describe, expect, it } from "vitest";
import { ratePattern } from "./patternRating";
import { developingFit } from "./developingFit";
import { day, flatBars, pattern } from "./fixtures";
// @ts-expect-error -- module JS của Gateway (không có khai báo kiểu).
import { developingFit as gwFit, patternKey as gwKey, ratePattern as gwRate, topFitPatterns } from "../../../../backend/src/market/strategies/patternQuality.js";
import { patternKeyOf } from "./milestones";
import { insightOf } from "./patternInsights";

const coil = flatBars(40, (i) => { const w = 2 - (1.5 * i) / 39; return { h: 100 + w, l: 100 - w, v: 2000 - (1500 * i) / 39 }; });
const loose = flatBars(40, (i) => ({ h: 101 + i * 0.1, l: 99 - i * 0.1, v: 1000 + i * 50 }));
const lines = [
  { name: "Biên trên", i0: 0, p0: 104, i1: 30, p1: 101, d0: day(0), d1: day(30) },
  { name: "Biên dưới", i0: 2, p0: 96, i1: 32, p1: 99, d0: day(2), d1: day(32) },
];
const pts = [[0, 104], [8, 96.6], [16, 102.4], [24, 98.2], [30, 101]].map(([d, price], k) => ({ name: String(k + 1), i: d, date: day(d), price }));
const ok = (key: string, v: boolean | null) => ({ key, label: key, ok: v });

const CASES = [
  pattern({ points: pts, lines, heightPct: 8, distancePct: 1.2, apexBarsAhead: 12, width: 40, checks: [ok("touches", true), ok("volContract", true), ok("apex", null)],
    plan: { entry: 1, stop: 0.9, target: 1.4, rr: 3.5, basis: "x" }, barSignals: { warn: [], confirm: [{ kind: "x", label: "x", date: "d", dir: "bull" }] } }),
  pattern({ points: pts.slice(0, 2), lines: [], distancePct: 9, checks: [ok("a", true), ok("b", false)] }),
  pattern({ state: "BREAKOUT", type: "HS_BOTTOM", breakout: { date: day(30), price: 104, volRatio: 1.3, confirmDate: null }, checks: [ok("rsVol", true)],
    context: { majorTrend: -1, withTrend: false, counterTrend: true, divergence: true, trianglePosition: null, priorMove: null, priorOk: false },
    plan: { entry: 1, stop: 0.9, target: 1.2, rr: 2, basis: "x" }, barSignals: { warn: [{ kind: "x", label: "x", date: "d", dir: "bear" }], confirm: [] } }),
  pattern({ dir: "bear", points: pts, lines, heightPct: 8, distancePct: -2.5, type: "DESC_TRIANGLE",
    context: { majorTrend: -1, withTrend: true, counterTrend: false, divergence: false, trianglePosition: 0.8, priorMove: null, priorOk: true } }),
];

describe("Gateway ↔ giao diện: cùng công thức", () => {
  it("điểm + sao giống hệt", () => {
    for (const p of CASES) {
      const ts = ratePattern(p), gw = gwRate(p);
      expect([gw.score, gw.stars]).toEqual([ts.score, ts.stars]);
    }
  });
  it("Form-Fit + Top-Fit + điểm dự kiến giống hệt (cả nến nén và nến loãng)", () => {
    for (const p of CASES) for (const bars of [coil, loose]) for (const stars of [3, 4, 5]) {
      const ts = developingFit(p, bars, stars), gw = gwFit(p, bars, stars);
      if (!ts) { expect(gw).toBeNull(); continue; }
      expect({ score: gw.score, isTopFit: gw.isTopFit, projected: gw.projected }).toEqual({ score: ts.score, isTopFit: ts.isTopFit, projected: ts.projected });
    }
  });
  it("khoá mô hình giống hệt; topFitPatterns chỉ trả mô hình Top-Fit", () => {
    const ins = insightOf(CASES[0], { bars: { daily: coil, weekly: [] } });
    expect(gwKey(CASES[0])).toBe(patternKeyOf(ins));
    const tf = topFitPatterns({ daily: CASES, weekly: [], bars: { daily: coil, weekly: [] } });
    expect(tf.map((x: { key: string }) => x.key)).toEqual([patternKeyOf(ins)]);
  });
});
