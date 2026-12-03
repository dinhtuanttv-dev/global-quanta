// Elliott Pro v4 · EW3: bậc tuyệt đối theo thang biên độ, cây từ trên xuống (ew-v4.1), phân tích chung Tuần -> Ngày.
import { describe, expect, it } from "vitest";
import { aggregateWeekly, toCandles } from "../eval/baseline";
import { nestedOk, treeRuleViolations } from "../eval/score";
import { generateSynthetic } from "../eval/synthetic";
import type { WaveNode, WaveTree } from "../v3/waveTree";
import { degreeOfRung, rungOf, rungPct } from "./degree";
import { buildJoint, weeklyFromDaily } from "./jointParse";
import { buildScaleTree, WAVE_TREE_V41_VERSION } from "./scaleTree";

const isStruct = (n: WaveNode) => n.kind === "motive" || n.kind === "corrective";

/** Mỗi bậc phủ kín cửa sổ: nút nối tiếp nhau, con của nút bậc l ở bậc l − 1 và phủ đúng [đầu, cuối] của nút cha. */
function checkTiling(t: WaveTree) {
  for (const lv of t.levels) for (let k = 1; k < lv.length; k++) expect(lv[k].start.i).toBe(lv[k - 1].end.i);
  for (const lv of t.levels.slice(1)) for (const n of lv) {
    expect(n.children.length).toBeGreaterThan(0);
    for (const ch of n.children) expect(ch.level).toBe(n.level - 1);
    expect(n.children[0].start.i).toBe(n.start.i);
    expect(n.children[n.children.length - 1].end.i).toBe(n.end.i);
  }
}

/** Chuỗi ngày giả dài hơn (ghép 3 chuỗi) để có đủ tuần. */
function longSynthetic(seed: number, noise: number) {
  const parts = [0, 1, 2].map((k) => generateSynthetic({ seed: seed * 10 + k, noise, leafBars: [4, 9] }).candles);
  const out = [...parts[0]];
  for (const p of parts.slice(1)) {
    const k = out[out.length - 1].close / p[0].close;
    for (const c of p.slice(1)) out.push({ ...c, open: c.open * k, high: c.high * k, low: c.low * k, close: c.close * k });
  }
  const day = new Date(Date.UTC(2000, 0, 3));
  return out.map((c) => { do day.setUTCDate(day.getUTCDate() + 1); while ([0, 6].includes(day.getUTCDay())); return { ...c, time: day.toISOString().slice(0, 10) }; });
}

describe("thang bậc", () => {
  it("1% · 2^k, thang gần nhất theo log, tên bậc tăng theo thang", () => {
    expect(rungPct(0)).toBeCloseTo(0.01);
    expect(rungPct(5)).toBeCloseTo(0.32);
    expect(rungOf(0.037)).toBe(2);
    expect(rungOf(0.0012)).toBe(0);
    expect(rungOf(5)).toBe(7);
    expect(degreeOfRung(5)).toBe("primary");
    expect(degreeOfRung(4)).toBe("intermediate");
  });
});

describe("cây v4.1 từ trên xuống", () => {
  it("phiên bản riêng; mỗi bậc phủ kín cửa sổ; không vi phạm luật cứng (60 chuỗi giả)", () => {
    let bad = 0;
    for (let k = 1; k <= 60; k++) {
      const t = buildScaleTree(generateSynthetic({ seed: k, noise: [0.005, 0.01, 0.02][k % 3] }).candles);
      expect(t).not.toBeNull();
      expect(t!.version).toBe(WAVE_TREE_V41_VERSION);
      checkTiling(t!);
      bad += treeRuleViolations(t!);
    }
    expect(bad).toBe(0);
  });

  it("chuỗi giả nhiễu thấp: bậc trên cùng nhận ra chu kỳ đẩy + điều chỉnh, sóng đẩy chia đủ 5 sóng", () => {
    const t = buildScaleTree(generateSynthetic({ seed: 5, noise: 0.005 }).candles)!;
    const motives = t.levels.flat().filter((n) => n.kind === "motive" && n.children.length === 5 && n.complete);
    expect(motives.length).toBeGreaterThan(5);
    expect(motives.every((n) => n.childLabels.length === 5)).toBe(true);
  });
});

describe("phân tích chung Tuần -> Ngày", () => {
  it("gộp tuần giống bộ chấm", () => {
    const d = longSynthetic(1, 0.01);
    const { weekly } = weeklyFromDaily(d);
    const ref = aggregateWeekly(d.map((c) => ({ date: String(c.time), open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume ?? 0 })));
    expect(weekly.map((w) => [w.time, w.high, w.low, w.close])).toEqual(ref.map((w) => [w.date, w.high, w.low, w.close]));
  });

  it("Ngày giữ nguyên bậc và nhãn của Tuần; sóng Ngày lồng trong sóng Tuần ở mọi điểm cắt", () => {
    let built = 0, nested = 0;
    for (const seed of [1, 2, 3]) {
      const d = longSynthetic(seed, 0.01);
      for (const cut of [0.7, 0.85, 1]) {
        const slice = d.slice(0, Math.floor(d.length * cut));
        const j = buildJoint(slice);
        if (!j.weekly || !j.daily) continue;
        built++;
        const off = j.weekly.kMin - j.daily.kMin;
        expect(j.daily.levels.length).toBe(j.weekly.levels.length + off);
        // Cùng chuỗi nhãn ở mọi bậc Tuần
        for (let l = 1; l < j.weekly.levels.length; l++) {
          const wl = j.weekly.levels[l].filter(isStruct).map((n) => `${n.pattern}:${n.childLabels.join("")}`);
          const dl = j.daily.levels[l + off].filter(isStruct).map((n) => `${n.pattern}:${n.childLabels.join("")}`);
          expect(dl).toEqual(wl);
        }
        checkTiling(j.daily);
        const idx = new Map(slice.map((c, i) => [String(c.time), i]));
        const r = nestedOk(j.dailyOnly, j.weekly, idx);
        if (r != null) { expect(r).toBe(true); nested++; }
      }
    }
    expect(built).toBe(9);
    expect(nested).toBeGreaterThanOrEqual(7);
  });

  it("chuỗi thật dạng nến: đầu vào ngắn trả null an toàn", () => {
    expect(buildJoint(toCandles([{ date: "2026-01-05", open: 1, high: 1, low: 1, close: 1, volume: 1 }])).daily).toBeNull();
  });
});
