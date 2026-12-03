// Elliott Pro v4 · EW4: điểm theo hướng dẫn (guidelines.ts) + engine v4.2.
import { describe, expect, it } from "vitest";
import type { ElliottCandle } from "../elliottGet.js";
import { generateSynthetic } from "../eval/synthetic";
import type { TreePivot, WaveNode } from "../v3/waveTree";
import { buildTreeV42, GUIDE_LAMBDA, WAVE_TREE_V42_VERSION } from "./engineV42";
import { ewoSeries, GUIDE_WEIGHTS_V1, guidelineFeatures, guidelineScorer } from "./guidelines";
import { buildScaleTree } from "./scaleTree";

/** Nến tuyến tính qua các điểm (i, giá) với khối lượng theo từng chặng; 40 nến phẳng đầu để EWO có dữ liệu. */
function candlesThrough(pts: [number, number][], vols: number[]): ElliottCandle[] {
  const out: ElliottCandle[] = [];
  for (let i = 0; i < 40; i++) out.push({ time: `t${i}`, open: pts[0][1], high: pts[0][1], low: pts[0][1], close: pts[0][1], volume: 100 });
  for (let k = 1; k < pts.length; k++) {
    const [i0, p0] = pts[k - 1], [i1, p1] = pts[k];
    for (let i = i0 + 1; i <= i1; i++) {
      const p = p0 + ((p1 - p0) * (i - i0)) / (i1 - i0);
      out.push({ time: `t${i + 40}`, open: p, high: p, low: p, close: p, volume: vols[k - 1] });
    }
  }
  return out;
}
const pivot = (c: ElliottCandle[], i: number, type: "H" | "L"): TreePivot => ({ i, price: c[i].close, time: String(c[i].time), type, confirmed: true, ci: null });
function motive(c: ElliottCandle[], idx: number[]): WaveNode {
  const P = idx.map((i, k) => pivot(c, i, k % 2 ? "H" : "L"));
  const children: WaveNode[] = P.slice(1).map((p, k) => ({ level: 0, kind: "leg", pattern: null, complete: true, provisional: false, dir: p.price >= P[k].price ? 1 : -1, start: P[k], end: p, children: [], childLabels: [], sig: 1, score: 0, fit: null }));
  return { level: 1, kind: "motive", pattern: "IM", complete: true, provisional: false, dir: 1, start: P[0], end: P[5], children, childLabels: ["1", "2", "3", "4", "5"], sig: 5, score: 0, fit: null };
}

describe("hướng dẫn Elliott", () => {
  // Sóng 1: 100→120 (20 nến), 2: →110, 3: →160 (nhanh, khối lượng lớn), 4: →145 (lâu, nông), 5: →165 (chậm).
  const pts: [number, number][] = [[0, 100], [20, 120], [28, 110], [48, 160], [78, 145], [108, 165]];
  const c = candlesThrough(pts, [100, 80, 300, 80, 120]);
  const node = motive(c, pts.map(([i]) => i + 39));

  it("đặc trưng sóng đẩy: động lượng đỉnh ở sóng 3, phân kỳ sóng 5, khối lượng sóng 3, xen kẽ", () => {
    const f = guidelineFeatures(c, node);
    expect(f.momentumPeak3).toBe(1);
    expect(f.divergence5).toBe(1);
    expect(f.volume3).toBe(1);
    expect(f.alternation).toBe(1);
    expect(f.equality15).toBe(1); // sóng 3 kéo dài (log 0,375 > 1,618 × 0,182); sóng 5 / sóng 1 ≈ 0,71
  });

  it("khối lượng sóng 3 nhỏ hơn sóng 1 -> −1; khối lượng hằng số -> không chấm", () => {
    expect(guidelineFeatures(candlesThrough(pts, [300, 80, 100, 80, 120]), node).volume3).toBe(-1);
    expect(guidelineFeatures(candlesThrough(pts, [100, 100, 100, 100, 100]), node).volume3).toBeUndefined();
  });

  it("bộ chấm = λ · Σ trọng số · đặc trưng; nút không phải cấu trúc -> 0", () => {
    const f = guidelineFeatures(c, node);
    const sum = (Object.keys(f) as (keyof typeof GUIDE_WEIGHTS_V1)[]).reduce((s, k) => s + GUIDE_WEIGHTS_V1[k] * (f[k] ?? 0), 0);
    expect(guidelineScorer(GUIDE_WEIGHTS_V1, 2)(c, node)).toBeCloseTo(2 * sum);
    expect(guidelineScorer()(c, { ...node, kind: "leg" })).toBe(0);
  });

  it("EWO: NaN trước 35 nến, có giá trị sau đó; lưu đệm theo mảng nến", () => {
    const e = ewoSeries(c);
    expect(Number.isNaN(e[10])).toBe(true);
    expect(Number.isNaN(e[80])).toBe(false);
    expect(ewoSeries(c)).toBe(e);
  });
});

describe("engine v4.2", () => {
  it("khoá phiên bản; λ = 0 cho đúng cây v4.1 (chỉ khác nhãn phiên bản)", () => {
    expect(GUIDE_LAMBDA).toBe(0.5);
    for (const seed of [2, 7, 11]) {
      const s = generateSynthetic({ seed, noise: 0.01 }).candles;
      const t = buildTreeV42(s);
      expect(t!.version).toBe(WAVE_TREE_V42_VERSION);
      const strip = (x: unknown) => JSON.stringify(x, (k, v) => (k === "version" ? undefined : v));
      expect(strip(buildTreeV42(s, 0))).toBe(strip(buildScaleTree(s)));
    }
  });
});
