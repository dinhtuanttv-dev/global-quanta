// RISK-r1 G1 — mô hình và độ đo (docs/quant-models/01_PREREG_RISK-r1.md §4, §7). Thuần JS, không thư viện ngoài.
//   Biến động: RV22, EWMA (đặc trưng có sẵn trong mẫu), HAR (OLS 3 đặc trưng), HAR-X (ridge 9 đặc trưng chuẩn hoá).
//   Sụt mạnh: tỷ lệ nền theo chế độ, logistic L2 + isotonic (structure/ml.js).
//   Độ đo: QLIKE, Diebold–Mariano với Newey–West, Brier skill + KTC bootstrap khối ngày, ECE, AUC, bao phủ conformal.
import { auc, ece, fitIsotonic, fitLogistic, applyIsotonic, rng } from "../structure/ml.js";
import { movingBlocks } from "./sessions.js";
import { HAR_FEATURES, FEATURES, PREREG, RISK, WALK } from "./riskDefs.js";

const fin = Number.isFinite;
const HAR_COLS = HAR_FEATURES.map((f) => FEATURES.indexOf(f));

// ------------------------------------------------------------------ đại số nhỏ

/** Giải A x = b (A đối xứng xác định dương, d nhỏ) bằng Cholesky; rơi về khử Gauss có chọn trụ nếu suy biến. */
export function solveSym(A, b) {
  const n = b.length, L = Array.from({ length: n }, () => new Float64Array(n));
  let ok = true;
  for (let i = 0; i < n && ok; i++) for (let j = 0; j <= i; j++) {
    let s = A[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
    if (i === j) { if (!(s > 1e-12)) { ok = false; break; } L[i][i] = Math.sqrt(s); } else L[i][j] = s / L[j][j];
  }
  if (ok) {
    const z = new Float64Array(n), x = new Float64Array(n);
    for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L[i][k] * z[k]; z[i] = s / L[i][i]; }
    for (let i = n - 1; i >= 0; i--) { let s = z[i]; for (let k = i + 1; k < n; k++) s -= L[k][i] * x[k]; x[i] = s / L[i][i]; }
    return [...x];
  }
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const v = M[c][c] || 1e-12;
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / v; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / (r[i] || 1e-12));
}

/** Trung bình / độ lệch chuẩn từng cột (cột hằng: sd = 1). */
export function colStats(X, cols) {
  const d = cols.length, mu = new Array(d).fill(0), sd = new Array(d).fill(0), n = X.length;
  for (const x of X) for (let j = 0; j < d; j++) mu[j] += x[cols[j]] / n;
  for (const x of X) for (let j = 0; j < d; j++) sd[j] += (x[cols[j]] - mu[j]) ** 2 / n;
  for (let j = 0; j < d; j++) sd[j] = Math.sqrt(sd[j]) || 1;
  return { mu, sd };
}

/**
 * Hồi quy ridge có chặn trên các cột `cols` đã chuẩn hoá (λ = 0 là OLS). Không phạt chặn.
 * Trả { cols, mu, sd, w (w[0] = chặn), s2 (phương sai phần dư huấn luyện), n }.
 */
export function fitRidge(X, y, { cols, lambda = 0 }) {
  const { mu, sd } = colStats(X, cols), d = cols.length + 1, n = X.length;
  const A = Array.from({ length: d }, () => new Array(d).fill(0)), b = new Array(d).fill(0), z = new Array(d);
  z[0] = 1;
  for (let i = 0; i < n; i++) {
    const x = X[i];
    for (let j = 1; j < d; j++) z[j] = (x[cols[j - 1]] - mu[j - 1]) / sd[j - 1];
    for (let j = 0; j < d; j++) { b[j] += z[j] * y[i]; for (let k = 0; k <= j; k++) A[j][k] += z[j] * z[k]; }
  }
  for (let j = 0; j < d; j++) for (let k = j + 1; k < d; k++) A[j][k] = A[k][j];
  for (let j = 1; j < d; j++) A[j][j] += lambda;
  const w = solveSym(A, b);
  const m = { cols: [...cols], mu, sd, w, s2: 0, n };
  let ss = 0; for (let i = 0; i < n; i++) ss += (y[i] - linPredict(m, X[i])) ** 2;
  m.s2 = n > d ? ss / (n - d) : ss / Math.max(1, n);
  return m;
}

/** ŷ của mô hình tuyến tính đã chuẩn hoá. */
export function linPredict(m, x) {
  let s = m.w[0];
  for (let j = 0; j < m.cols.length; j++) s += m.w[j + 1] * (x[m.cols[j]] - m.mu[j]) / m.sd[j];
  return s;
}

/** Phương sai dự báo từ ŷ = ln RV20f: exp(2ŷ + 2s²). */
export const varFromLog = (yhat, s2) => Math.exp(2 * yhat + 2 * s2);

export const fitHar = (X, y) => fitRidge(X, y, { cols: HAR_COLS, lambda: 0 });
export const fitHarX = (X, y, lambda) => fitRidge(X, y, { cols: FEATURES.map((_, j) => j), lambda });

// ------------------------------------------------------------------ sụt mạnh

/** Tỷ lệ D = 1 theo chế độ VN-Index (và chung), từ mẫu huấn luyện. */
export function fitBaseRate(samples) {
  const acc = new Map(); let all = 0, pos = 0;
  for (const s of samples) { const a = acc.get(s.regime) ?? [0, 0]; a[0]++; a[1] += s.y.d; acc.set(s.regime, a); all++; pos += s.y.d; }
  const overall = all ? pos / all : 0;
  return { rates: Object.fromEntries([...acc].map(([k, [n, p]]) => [k, n ? p / n : overall])), overall };
}
export const baseRateAt = (m, regime) => m.rates[regime] ?? m.overall;

/**
 * Logistic L2 + isotonic. samples sắp theo c tăng dần. Ngày tách = phân vị (1 − calibFrac) của các ngày khác nhau;
 * logistic huấn luyện trên mẫu có c + purge < c_tách, isotonic trên mẫu có c ≥ c_tách.
 */
export function fitDown(samples, lambda) {
  const days = [...new Set(samples.map((s) => s.c))];
  const cSplit = days[Math.min(days.length - 1, Math.floor(days.length * (1 - WALK.calibFrac)))];
  const fitSet = samples.filter((s) => s.c + WALK.purge < cSplit), cal = samples.filter((s) => s.c >= cSplit);
  if (fitSet.length < 100 || cal.length < 100) return null;
  const cols = FEATURES.map((_, j) => j);
  const { mu, sd } = colStats(fitSet.map((s) => s.x), cols);
  const std = (x) => x.map((v, j) => (v - mu[j]) / sd[j]);
  const lg = fitLogistic(fitSet.map((s) => std(s.x)), fitSet.map((s) => s.y.d), { lambda });
  const iso = fitIsotonic(cal.map((s) => lg.predict(std(s.x))), cal.map((s) => s.y.d));
  return { lambda, mu, sd, w: lg.w, iso: iso.steps, nFit: fitSet.length, nCal: cal.length };
}

/** Xác suất sụt ≥ 10% từ mô hình đã lưu (chỉ số, dùng được trên Gateway sau khi đọc từ KV). */
export function downProb(m, x) {
  let z = m.w[0];
  for (let j = 1; j < m.w.length; j++) z += m.w[j] * (x[j - 1] - m.mu[j - 1]) / m.sd[j - 1];
  const p = 1 / (1 + Math.exp(-Math.max(-35, Math.min(35, z))));
  return applyIsotonic(m.iso, p);
}

// ------------------------------------------------------------------ độ đo

/** QLIKE(σ², h) = σ²/h − ln(σ²/h) − 1 (Patton 2011, chuẩn 0 khi h = σ²). */
export const qlike = (s2, h) => { const q = s2 / h; return q - Math.log(q) - 1; };

/** Hàm phân phối chuẩn tắc (Abramowitz–Stegun 7.1.26 cho erf, sai số < 1,5e−7). */
export function normCdf(z) {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const e = 1 - t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-(z * z) / 2);
  return z >= 0 ? 0.5 * (1 + e) : 0.5 * (1 - e);
}

/** Phương sai dài hạn của chuỗi d, độ trễ L: nhân Bartlett (Newey–West) hoặc chữ nhật (Diebold–Mariano 1995, có thể ≤ 0). */
export function longRunVar(d, L, kernel = "bartlett", cs = null) {
  const n = d.length, m = d.reduce((a, b) => a + b, 0) / n;
  // T-181: có `cs` (chỉ số phiên của từng phần tử) thì tự hiệp phương sai độ trễ k tính trên các CẶP cách nhau đúng k PHIÊN (ngày khuyết không bị nén
  // lại). Không khuyết ngày: trùng khít công thức theo vị trí.
  const at = cs ? new Map(cs.map((c, i) => [c, d[i]])) : null;
  const g = (k) => { let s = 0; if (at) { for (let t = 0; t < n; t++) { const u = at.get(cs[t] - k); if (u !== undefined) s += (d[t] - m) * (u - m); } return s / n; } for (let t = k; t < n; t++) s += (d[t] - m) * (d[t - k] - m); return s / n; };
  let v = g(0);
  for (let k = 1; k <= Math.min(L, n - 1); k++) v += 2 * (kernel === "rect" ? 1 : 1 - k / (L + 1)) * g(k);
  return v;
}
export const neweyWest = (d, L, cs = null) => Math.max(longRunVar(d, L, "bartlett", cs), 0);

/**
 * Diebold–Mariano một phía, H1: E[d] < 0 (ứng viên lỗ thấp hơn). d = chuỗi chênh lệch lỗ theo ngày.
 * Theo prereg V1: nhân chữ nhật độ trễ dmLag (= kỳ hạn − 1), hiệu chỉnh Harvey–Leybourne–Newbold với h = dmLag + 1;
 * phương sai ≤ 0 -> Newey–West Bartlett nwLag. p = Φ(stat).
 */
export function dmTest(d, { kernel = PREREG.gates.V1.dmKernel, lag = PREREG.gates.V1.dmLag, hln = PREREG.gates.V1.hln, nwLag = PREREG.gates.V1.nwLag, cs = null } = {}) {
  const n = d.length;
  if (n < 3) return { n, mean: null, stat: null, p: null, kernel: null };
  const mean = d.reduce((a, b) => a + b, 0) / n;
  let lrv = longRunVar(d, lag, kernel, cs), used = kernel;
  if (!(lrv > 0)) { lrv = neweyWest(d, nwLag, cs); used = "bartlett"; }
  if (!(lrv > 0)) return { n, mean, stat: null, p: mean < 0 ? 0 : 1, kernel: used };
  const h = lag + 1, k = hln ? Math.sqrt(Math.max(0, (n + 1 - 2 * h + (h * (h - 1)) / n) / n)) : 1;
  const stat = (mean / Math.sqrt(lrv / n)) * k;
  return { n, mean, stat, p: normCdf(stat), kernel: used };
}

/**
 * KTC bootstrap khối ngày cho Brier skill: cộng theo ngày (Σ lỗ ứng viên, Σ lỗ mốc), lấy lại khối `block` ngày liên tiếp có hoàn lại.
 * @param {{ cand: number, base: number }[]} byDay  theo thứ tự ngày
 */
export function bssBootstrap(byDay, { block = PREREG.bootstrap.block, reps = PREREG.bootstrap.reps, seed = PREREG.bootstrap.seed } = {}) {
  const n = byDay.length;
  // T-181: có chỉ số phiên `c` ở mọi phần tử thì khối = `block` PHIÊN liên tiếp (không phải `block` phần tử); không có thì như cũ.
  const mb = byDay.every((x) => Number.isFinite(x.c)) ? movingBlocks(byDay, block) : null;
  if (!mb && (byDay.every((x) => Number.isFinite(x.c)) || n < block)) return null;
  const r = rng(seed), vals = [], starts = mb ? mb.starts : n - block + 1;
  for (let k = 0; k < reps; k++) {
    let c = 0, b = 0, got = 0;
    while (got < n) { const s = Math.floor(r() * starts), end = mb ? mb.end(s) : s + block; for (let i = s; i < end && got < n; i++, got++) { c += byDay[i].cand; b += byDay[i].base; } }
    if (b > 0) vals.push(1 - c / b);
  }
  vals.sort((a, b) => a - b);
  return vals.length ? [vals[Math.floor(0.025 * vals.length)], vals[Math.min(vals.length - 1, Math.floor(0.975 * vals.length))]] : null;
}

/** Phân vị conformal của |phần dư|: phần tử thứ ⌈(n+1)(1−α)⌉ (tính từ 1) của dãy đã sắp. */
export function conformalQ(absRes, alpha = WALK.conformal.alpha) {
  if (!absRes.length) return null;
  const s = [...absRes].sort((a, b) => a - b);
  const k = Math.min(s.length, Math.ceil((s.length + 1) * (1 - alpha))) - 1;
  return s[Math.max(0, k)];
}

export { auc, ece };

const round = (x, d = 4) => (fin(x) ? Math.round(x * 10 ** d) / 10 ** d : null);
export { round };

/** Năm hoá RV ngày ra % (√250). */
export const annualPct = (rvDaily) => round(rvDaily * Math.sqrt(RISK.annualize) * 100, 2);
