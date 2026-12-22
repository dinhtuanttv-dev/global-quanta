// ANOM-r1 G2 — điểm bất thường theo z-score bền của chính mã (docs/quant-models/11_PREREG_ANOM-r1.md). Hàm thuần, không mạng.
//   Thước đo tại t (chỉ dữ liệu tới hết t), so với trung vị + MAD của 60 phiên TRƯỚC t:
//     volume = ln(KL), range = ln(H/L), gap = |ln(O_t / C_{t−1})|, excess = r_t − r_VNI (cùng khoảng giữa hai phiên của mã).
//   Điểm = max(z_volume, z_range, z_gap, |z_excess|); cờ khi điểm ≥ 4. Mốc: chỉ z_volume ≥ 4.
//   Kết cục tại t: có phiên t+1..t+5 với |excess| > 2σ (σ = độ lệch chuẩn excess 60 phiên trước t).
import { universeAt } from "../research/universeAt.js";
import { rng } from "../structure/ml.js";
import { ANOM, ANOM_PREREG } from "./anomDefs.js";
import { movingBlocks } from "./sessions.js";
import { cleanBars } from "./riskFeatures.js";

const fin = Number.isFinite;
const median = (xs) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** z bền của x so với mảng tham chiếu (bỏ NaN). null khi thiếu dữ liệu hoặc MAD = 0. */
export function robustZ(x, ref) {
  const v = ref.filter(fin);
  if (!fin(x) || v.length < ANOM.minWindow) return null;
  const m = median(v), mad = median(v.map((u) => Math.abs(u - m)));
  return mad > 0 ? (x - m) / (ANOM.madScale * mad) : null;
}

/** Chuỗi thước đo của một mã. bench: Map ngày -> close VN-Index. */
export function measureSeries(bars, benchClose) {
  const xs = cleanBars(bars), n = xs.length;
  const volume = new Float64Array(n).fill(NaN), range = new Float64Array(n).fill(NaN), gap = new Float64Array(n).fill(NaN), excess = new Float64Array(n).fill(NaN);
  for (let i = 0; i < n; i++) {
    const b = xs[i];
    if (fin(b.volume) && b.volume > 0) volume[i] = Math.log(b.volume);
    if (fin(b.high) && fin(b.low) && b.low > 0 && b.high > b.low) range[i] = Math.log(b.high / b.low);
    if (!i) continue;
    const p = xs[i - 1];
    if (fin(b.open) && b.open > 0) gap[i] = Math.abs(Math.log(b.open / p.close));
    const b1 = benchClose.get(b.date), b0 = benchClose.get(p.date);
    if (b1 > 0 && b0 > 0) excess[i] = Math.log(b.close / p.close) - Math.log(b1 / b0);
  }
  return { bars: xs, dates: xs.map((b) => b.date), n, volume, range, gap, excess };
}

const slice = (a, lo, hi) => Array.prototype.slice.call(a, Math.max(0, lo), hi);

/** Điểm tại chỉ số e. null khi thiếu lịch sử. */
export function scoreAt(m, e) {
  if (e < ANOM.window) return null;
  const lo = e - ANOM.window, z = {};
  for (const k of ANOM.measures) z[k] = robustZ(m[k][e], slice(m[k], lo, e));
  const parts = ANOM.measures.map((k) => (z[k] == null ? null : ANOM.upperOnly.includes(k) ? z[k] : Math.abs(z[k]))).filter((v) => v != null);
  if (!parts.length) return null;
  const score = Math.max(...parts);
  const bz = z[ANOM.baseline.measure];
  return { z, score, flag: score >= ANOM.threshold, base: bz != null && bz >= ANOM.baseline.threshold };
}

/** Kết cục tại e: dùng đúng phiên e+1..e+5 của mã và σ của 60 phiên trước e. null khi chưa đủ. */
export function outcomeAt(m, e, calOf, c) {
  const H = ANOM.outcome.horizon, end = e + H;
  if (end >= m.n || e < ANOM.window) return null;
  const ce = calOf.get(m.dates[end]);
  if (ce == null || ce - c > ANOM.maxLabelSpan) return null;
  const ref = slice(m.excess, e - ANOM.window, e).filter(fin);
  if (ref.length < ANOM.minWindow) return null;
  const mu = ref.reduce((a, b) => a + b, 0) / ref.length;
  const sd = Math.sqrt(ref.reduce((a, b) => a + (b - mu) ** 2, 0) / (ref.length - 1));
  if (!(sd > 0)) return null;
  let hit = 0;
  for (let i = e + 1; i <= end; i++) if (fin(m.excess[i]) && Math.abs(m.excess[i]) > ANOM.outcome.k * sd) { hit = 1; break; }
  return { hit, endDate: m.dates[end], sd };
}

/** Bảng mẫu (ngày × mã) trong universe theo thời điểm. */
export function buildAnomPanel({ benchBars, seriesOf }, { fromDate = null, toDate = null } = {}) {
  const bench = cleanBars(benchBars), cal = bench.map((b) => b.date), calOf = new Map(cal.map((d, i) => [d, i]));
  const benchClose = new Map(bench.map((b) => [b.date, b.close]));
  const M = new Map(), univ = new Map();
  for (const t of [...seriesOf.keys()].sort()) {
    const m = measureSeries(seriesOf.get(t), benchClose);
    if (!m.n) continue;
    M.set(t, m); univ.set(t, { dates: m.dates, values: m.bars.map((b) => (fin(b.value) ? b.value : NaN)) });
  }
  const listings = [...M.keys()].map((code) => ({ code }));
  const pos = new Map([...M].map(([t, m]) => [t, new Map(m.dates.map((d, i) => [d, i]))]));
  const samples = [];
  for (let c = 0; c < cal.length; c++) {
    const date = cal[c];
    if ((fromDate && date < fromDate) || (toDate && date > toDate)) continue;
    for (const { code } of universeAt(date, { listings, series: univ }, ANOM.universe)) {
      const m = M.get(code), e = pos.get(code).get(date);
      if (e == null) continue;
      const s = scoreAt(m, e);
      if (!s) continue;
      samples.push({ c, date, ticker: code, ...s, y: outcomeAt(m, e, calOf, c) });
    }
  }
  return { calendar: cal, calOf, samples };
}

/** Khoảng Wilson cho tỷ lệ k/n. */
export function wilson(k, n, z = ANOM_PREREG.gates.A1.wilsonZ) {
  if (!n) return null;
  const p = k / n, d = 1 + (z * z) / n, c = p + (z * z) / (2 * n), h = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [(c - h) / d, (c + h) / d];
}

const r4 = (x) => (fin(x) ? Math.round(x * 1e4) / 1e4 : null);

/** Gom theo ngày: [cờ n, cờ trúng, không cờ n, không cờ trúng, mốc n, mốc trúng, không mốc n, không mốc trúng]. */
export function dayStats(samples) {
  const by = new Map();
  for (const s of samples) {
    if (!s.y) continue;
    const a = by.get(s.c) ?? { c: s.c, date: s.date, v: [0, 0, 0, 0, 0, 0, 0, 0] };
    const h = s.y.hit;
    if (s.flag) { a.v[0]++; a.v[1] += h; } else { a.v[2]++; a.v[3] += h; }
    if (s.base) { a.v[4]++; a.v[5] += h; } else { a.v[6]++; a.v[7] += h; }
    by.set(s.c, a);
  }
  return [...by.values()].sort((a, b) => a.c - b.c);
}

/** Chấm cổng A1 từ thống kê theo ngày (dùng chung cho kiểm định PC và sổ tiến Gateway). */
export function evaluateDays(days, { bootstrap = ANOM_PREREG.bootstrap } = {}) {
  const g = ANOM_PREREG.gates.A1;
  const sum = (j) => days.reduce((a, d) => a + d.v[j], 0);
  const [fN, fH, oN, oH, bN, bH, boN, boH] = [0, 1, 2, 3, 4, 5, 6, 7].map(sum);
  const rate = (k, n) => (n ? k / n : null);
  const rc = rate(fH, fN) != null && rate(oH, oN) > 0 ? rate(fH, fN) / rate(oH, oN) : null;
  const rb = rate(bH, bN) != null && rate(boH, boN) > 0 ? rate(bH, bN) / rate(boH, boN) : null;
  const wf = wilson(fH, fN), wo = wilson(oH, oN);
  const clusters = new Set(days.filter((d) => d.v[0] > 0).map((d) => Math.floor(d.c / g.clusterSessions))).size;
  let ci = null;
  // T-181: khối bootstrap = `block` PHIÊN liên tiếp (theo chỉ số phiên c), không phải `block` phần tử của mảng: ngày khuyết không làm khối trải rộng hơn.
  const mb = days.every((d) => Number.isFinite(d.c)) ? movingBlocks(days, bootstrap.block) : null;
  if (mb) {
    const r = rng(bootstrap.seed), vals = [], starts = mb.starts;
    for (let k = 0; k < bootstrap.reps; k++) {
      const acc = [0, 0, 0, 0]; let got = 0;
      while (got < days.length) { const st = Math.floor(r() * starts); const end = mb.end(st); for (let i = st; i < end && got < days.length; i++, got++) for (let j = 0; j < 4; j++) acc[j] += days[i].v[j]; }
      if (acc[0] && acc[2] && acc[3]) vals.push((acc[1] / acc[0]) / (acc[3] / acc[2]));
    }
    vals.sort((a, b) => a - b);
    if (vals.length) ci = [vals[Math.floor(0.025 * vals.length)], vals[Math.min(vals.length - 1, Math.floor(0.975 * vals.length))]];
  }
  const pass = fN >= g.minFlags && clusters >= g.minClusters && rc != null && rc >= g.minRatio && wf != null && wo != null && wf[0] > wo[1]
    && (!g.beatBaseline || rb == null || rc > rb) && ci != null && ci[0] > g.ratioLowerCi;
  return {
    n: fN + oN, dates: days.length, clusters,
    candidate: { flags: fN, hits: fH, rate: r4(rate(fH, fN)), other: oN, otherHits: oH, otherRate: r4(rate(oH, oN)), ratio: r4(rc), wilson: wf?.map(r4) ?? null, otherWilson: wo?.map(r4) ?? null, ratioCi: ci?.map(r4) ?? null },
    baseline: { flags: bN, hits: bH, rate: r4(rate(bH, bN)), other: boN, otherHits: boH, otherRate: r4(rate(boH, boN)), ratio: r4(rb) },
    gates: { A1: pass },
  };
}

/** Chấm cổng A1 trên các mẫu đã có kết cục. */
export const evaluateAnom = (samples, opt) => evaluateDays(dayStats(samples), opt);

/** Mẫu của một giai đoạn (đủ kết cục). */
export function anomPhase(samples, phase) {
  const P = ANOM_PREREG.phases;
  return samples.filter((s) => s.y && (phase === "dev" ? s.date >= P.dev.from && s.y.endDate <= P.dev.lastOutcome : s.date >= P.oos.from && s.date <= P.oos.lastForecast));
}
