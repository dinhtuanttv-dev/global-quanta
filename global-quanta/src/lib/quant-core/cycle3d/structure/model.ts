// @gq/quant-core · Chu kỳ 3D v1.2 — mô hình xác suất ba nhánh của vùng củng cố và các thước đo kiểm chứng.
// Hồi quy logistic đa lớp (softmax, L2) trên sổ ghi tiến; ĐỐI CHỨNG = mô hình "chỉ hình học hộp" (hằng số, tuổi, độ sâu, vị trí).
// Mọi xác suất ở đây là MÔ TẢ tới khi CY-r1 ĐẠT ngoài mẫu.
import type { LedgerRow, ZoneOutcome } from "./types";

export const CLASSES: ZoneOutcome[] = ["UP", "DN", "HOLD", "D"];
export const FEATURES = ["age", "depth", "pos", "contr", "volDry", "rs13", "y", "z", "s30", "d52h", "reg2", "reg4", "typeA", "typeR"] as const;
export const GEOMETRY = ["age", "depth", "pos"] as const;
export type Feature = (typeof FEATURES)[number];

export interface SoftmaxModel { features: Feature[]; mu: number[]; sd: number[]; W: number[][]; classes: ZoneOutcome[]; n: number }
export interface FitOptions { l2?: number; iterations?: number; lr?: number }

export function featureValue(r: LedgerRow, f: Feature): number {
  switch (f) {
    case "reg2": return r.regime === 2 ? 1 : 0;
    case "reg4": return r.regime === 4 ? 1 : 0;
    case "typeA": return r.type === "A" ? 1 : 0;
    case "typeR": return r.type === "R" ? 1 : 0;
    default: { const v = r[f]; return Number.isFinite(v) ? v : 0; }
  }
}

const rowsX = (rows: LedgerRow[], feats: readonly Feature[]) => rows.map((r) => feats.map((f) => featureValue(r, f)));

function standardize(X: number[][], mu?: number[], sd?: number[]): { Z: number[][]; mu: number[]; sd: number[] } {
  const d = X[0]?.length ?? 0;
  if (!mu || !sd) {
    mu = new Array(d).fill(0); sd = new Array(d).fill(0);
    for (const x of X) x.forEach((v, j) => (mu![j] += v / X.length));
    for (const x of X) x.forEach((v, j) => (sd![j] += (v - mu![j]) ** 2 / X.length));
    sd = sd.map((s) => Math.sqrt(s) + 1e-9);
  }
  const m = mu, s = sd;
  return { Z: X.map((x) => [1, ...x.map((v, j) => (v - m[j]) / s[j])]), mu: m, sd: s };
}

function softmaxRow(z: number[]): number[] {
  const m = Math.max(...z), e = z.map((v) => Math.exp(v - m)), s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
}

/** Huấn luyện softmax bằng gradient descent (như harness Python: lr 0,1; 600 vòng; L2 = 1). Bỏ dòng CENS. */
export function fitSoftmax(rows: LedgerRow[], feats: readonly Feature[] = FEATURES, opt: FitOptions = {}): SoftmaxModel {
  const l2 = opt.l2 ?? 1, it = opt.iterations ?? 600, lr = opt.lr ?? 0.1;
  const data = rows.filter((r) => r.outcome !== "CENS");
  if (!data.length) throw new Error("cycle3d.fitSoftmax: không có dòng nào đã có kết cục");
  const { Z, mu, sd } = standardize(rowsX(data, feats));
  const y = data.map((r) => CLASSES.indexOf(r.outcome));
  const n = Z.length, d = Z[0].length, k = CLASSES.length;
  const W = Array.from({ length: d }, () => new Array<number>(k).fill(0));
  const G = Array.from({ length: d }, () => new Array<number>(k).fill(0));
  for (let iter = 0; iter < it; iter++) {
    for (const g of G) g.fill(0);
    for (let i = 0; i < n; i++) {
      const zi = Z[i], logits = new Array<number>(k).fill(0);
      for (let j = 0; j < d; j++) { const v = zi[j]; if (v !== 0) for (let c = 0; c < k; c++) logits[c] += v * W[j][c]; }
      const pr = softmaxRow(logits);
      pr[y[i]] -= 1;
      for (let j = 0; j < d; j++) { const v = zi[j]; if (v !== 0) for (let c = 0; c < k; c++) G[j][c] += v * pr[c]; }
    }
    for (let j = 0; j < d; j++) for (let c = 0; c < k; c++) W[j][c] -= lr * (G[j][c] / n + (l2 * W[j][c]) / n);
  }
  return { features: [...feats], mu, sd, W, classes: [...CLASSES], n };
}

export function predict(model: SoftmaxModel, rows: LedgerRow[]): number[][] {
  if (!rows.length) return [];
  const { Z } = standardize(rowsX(rows, model.features), model.mu, model.sd);
  return Z.map((z) => softmaxRow(model.classes.map((_, c) => z.reduce((s, v, j) => s + v * model.W[j][c], 0))));
}

/** Xác suất ba nhánh cho một dòng: UP / DN / HOLD (và D tách riêng). */
export function predictOne(model: SoftmaxModel, row: LedgerRow): Record<ZoneOutcome, number> {
  const p = predict(model, [row])[0];
  return { UP: p[0], DN: p[1], HOLD: p[2], D: p[3], CENS: 0 };
}

// ---------------------------------------------------------------------------------------------------- thước đo
export function brier(P: number[][], y: number[]): number {
  if (!P.length) return NaN;
  let s = 0;
  P.forEach((p, i) => p.forEach((v, c) => (s += (v - (c === y[i] ? 1 : 0)) ** 2)));
  return s / P.length;
}
export function brierRows(P: number[][], y: number[]): number[] {
  return P.map((p, i) => p.reduce((s, v, c) => s + (v - (c === y[i] ? 1 : 0)) ** 2, 0));
}
/** ECE của một xác suất nhị phân theo 10 ngăn. */
export function ece(p: number[], hit: boolean[], bins = 10): number {
  let e = 0;
  for (let b = 0; b < bins; b++) {
    const idx = p.map((v, i) => [v, i] as const).filter(([v]) => v >= b / bins && (b === bins - 1 ? v <= 1 : v < (b + 1) / bins)).map(([, i]) => i);
    if (!idx.length) continue;
    const mp = idx.reduce((s, i) => s + p[i], 0) / idx.length, mh = idx.reduce((s, i) => s + (hit[i] ? 1 : 0), 0) / idx.length;
    e += (idx.length / p.length) * Math.abs(mp - mh);
  }
  return e;
}

/** Kaplan–Meier: xác suất vùng CHƯA hoàn thành (chưa phá lên) sau k tuần; sự kiện khác = kiểm duyệt. */
export function kaplanMeier(rows: LedgerRow[], horizon: number): { survival: number[]; median: number | null } {
  const data = rows.filter((r) => r.outcome !== "CENS");
  const survival: number[] = [];
  let S = 1, median: number | null = null;
  for (let k = 1; k <= horizon; k++) {
    const atRisk = data.filter((r) => r.weeksToOutcome >= k).length;
    const ev = data.filter((r) => r.weeksToOutcome === k && r.outcome === "UP").length;
    if (atRisk) S *= 1 - ev / atRisk;
    survival.push(S);
    if (median === null && S <= 0.5) median = k;
  }
  return { survival, median };
}

/** RNG có hạt giống (mulberry32) để bootstrap lặp lại được. */
export function rng(seed = 7): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Bootstrap theo cụm (cụm = ngày) cho trung bình; khoảng tin cậy 95%. */
export function clusterBootstrap(x: number[], clusters: string[], B = 2000, seed = 7): { n: number; mean: number; lo: number; hi: number; pLeq0: number } {
  const ok = x.map((v, i) => [v, clusters[i]] as const).filter(([v]) => Number.isFinite(v));
  if (ok.length < 10) return { n: ok.length, mean: NaN, lo: NaN, hi: NaN, pLeq0: NaN };
  const groups = new Map<string, number[]>();
  for (const [v, c] of ok) { const g = groups.get(c) ?? []; g.push(v); groups.set(c, g); }
  const keys = [...groups.keys()], r = rng(seed), means: number[] = [];
  for (let b = 0; b < B; b++) {
    let s = 0, m = 0;
    for (let i = 0; i < keys.length; i++) { const g = groups.get(keys[Math.floor(r() * keys.length)])!; for (const v of g) s += v; m += g.length; }
    means.push(s / m);
  }
  means.sort((a, b) => a - b);
  const q = (f: number) => means[Math.min(means.length - 1, Math.max(0, Math.floor(f * means.length)))];
  return { n: ok.length, mean: ok.reduce((s, [v]) => s + v, 0) / ok.length, lo: q(0.025), hi: q(0.975), pLeq0: means.filter((v) => v <= 0).length / B };
}
