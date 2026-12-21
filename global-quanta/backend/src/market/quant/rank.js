// RANK-r1 G4 — xếp hạng mã bằng logistic L2 trên nhãn cắt ngang (docs/quant-models/21_PREREG_RANK-r1.md). Hàm thuần trên prepareAlpha.
//   Đặc trưng tại ce (chỉ dữ liệu tới hết ce), đổi sang phân vị cắt ngang trong universe cùng ngày (−0,5..0,5).
//   Nhãn: lợi suất ce+1 -> ce+21 của mã > trung vị universe cùng ngày.
//   Danh mục, phí, placebo, momentum 6-1 và universe như Radar A-r1, để cổng G1–G6 so được với A-r1.
import { universeAt } from "../radar/radarEngine.js";
import { forwardReturns, pickPortfolio, portfolioReturn, turnover, universeReturn } from "../radar/radarPortfolio.js";
import { momentumRanked, placeboPick } from "../radar/radarSim.js";
import { blockBootstrap, deflatedSharpe, spearman } from "../alpha/validate.js";
import { fitLogistic, rng } from "../structure/ml.js";
import { RANK, RANK_PORTFOLIO, RANK_PREREG } from "./rankDefs.js";

const ln = Math.log, fin = Number.isFinite;
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const r4 = (x) => (fin(x) ? Math.round(x * 1e4) / 1e4 : null);
const median = (xs) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : NaN; };
const NF = RANK.features.length;

function robustZ(x, ref) {
  const v = ref.filter(fin);
  if (!fin(x) || v.length < 40) return null;
  const m = median(v), mad = median(v.map((u) => Math.abs(u - m)));
  return mad > 0 ? (x - m) / (1.4826 * mad) : null;
}

/** Đặc trưng thô của mã tại chỉ số e (ngày lịch ce). sectorMom20 điền sau (cắt ngang). NaN khi thiếu. */
export function rawFeatures(data, it, e, ce) {
  if (e < 126) return null;
  const c = it.c, h = it.h, l = it.l, v = it.val; // h, l: prepareAlpha thay 0 bằng close
  const ret = (a, b) => (c[b] > 0 && c[a] > 0 ? ln(c[a] / c[b]) : NaN);
  let ma = 0; for (let i = e - 49; i <= e; i++) ma += c[i]; ma /= 50;
  let q = 0, pk = 0; for (let i = e - 21; i <= e; i++) { q += it.ret[i] ** 2; pk += h[i] > l[i] && l[i] > 0 ? ln(h[i] / l[i]) ** 2 / (4 * Math.LN2) : it.ret[i] ** 2; }
  let v5 = 0, v60 = 0; for (let i = e - 4; i <= e; i++) v5 += v[i] / 5; for (let i = e - 59; i <= e; i++) v60 += v[i] / 60;
  // (không dùng RS so VN-Index: sau khi đổi sang phân vị cắt ngang nó trùng hệt mom20)
  let hi = 0; for (let i = Math.max(0, e - 249); i <= e; i++) if (h[i] > hi) hi = h[i];
  // điểm bất thường rút gọn tại e so với 60 phiên trước
  const W = RANK.anomWindow, lv = [], lr = [], ex = [];
  for (let i = e - W; i <= e; i++) { lv.push(v[i] > 0 ? ln(v[i]) : NaN); lr.push(h[i] > l[i] && l[i] > 0 ? ln(h[i] / l[i]) : NaN); ex.push(it.ret[i] - (data.cal.mktRet[it.cal[i]] ?? NaN)); }
  const zs = [robustZ(lv[W], lv.slice(0, W)), robustZ(lr[W], lr.slice(0, W)), (() => { const z = robustZ(ex[W], ex.slice(0, W)); return z == null ? null : Math.abs(z); })()].filter((z) => z != null);
  const mom20 = ret(e, e - 20);
  const x = [mom20, ret(e, e - 63), ret(e - 21, e - 126), ln(c[e] / ma), ln(Math.max(Math.sqrt(q / 22), 1e-4)), ln(Math.max(Math.sqrt(pk / 22), 1e-4)),
    v60 > 0 && v5 > 0 ? ln(v5 / v60) : NaN, hi > 0 ? ln(c[e] / hi) : NaN, NaN, zs.length ? Math.max(...zs) : NaN];
  return x;
}

/** Phân vị cắt ngang (hạng trung bình khi hoà) đưa về −0,5..0,5. */
function pctRank(vals) {
  const n = vals.length, idx = vals.map((_, i) => i).sort((a, b) => vals[a] - vals[b]), out = new Array(n);
  for (let k = 0; k < n;) { let j = k; while (j + 1 < n && vals[idx[j + 1]] === vals[idx[k]]) j++; for (let t = k; t <= j; t++) out[idx[t]] = ((k + j) / 2 + 0.5) / n - 0.5; k = j + 1; }
  return out;
}

/** Bảng cắt ngang của ngày ce: [{ ticker, sector, x }]. Mã thiếu đặc trưng bị bỏ. */
export function crossSection(data, ce) {
  const rows = [];
  for (const { it, e } of universeAt(data, ce)) {
    const raw = rawFeatures(data, it, e, ce);
    if (raw && raw.every((v, j) => j === 8 || fin(v))) rows.push({ ticker: it.ticker, sector: it.sector ?? null, raw });
  }
  const bySec = new Map();
  for (const r of rows) if (r.sector) { if (!bySec.has(r.sector)) bySec.set(r.sector, []); bySec.get(r.sector).push(r.raw[0]); }
  const all = median(rows.map((r) => r.raw[0]));
  for (const r of rows) { const s = r.sector ? bySec.get(r.sector) : null; r.raw[8] = s && s.length >= 3 ? median(s) : all; }
  const cols = Array.from({ length: NF }, (_, j) => pctRank(rows.map((r) => r.raw[j])));
  rows.forEach((r, i) => { r.x = cols.map((col) => col[i]); });
  return rows.sort((a, b) => (a.ticker < b.ticker ? -1 : 1));
}

/** Nhãn cắt ngang của ngày ce: 1 khi lợi suất 20 phiên > trung vị universe. null khi lịch chưa đủ. */
export function labelRows(data, ce, rows) {
  const rets = forwardReturns(data, ce, rows.map((r) => r.ticker), RANK.horizon);
  if (!rets) return null;
  const med = median([...rets.values()]);
  return rows.filter((r) => rets.has(r.ticker)).map((r) => ({ ...r, ret: rets.get(r.ticker), y: rets.get(r.ticker) > med ? 1 : 0 }));
}

/** Bộ nhớ cắt ngang theo ngày (dùng chung giữa các λ và các kỳ). */
export function createCache(data) {
  const xs = new Map(), ys = new Map();
  return {
    rows: (ce) => { if (!xs.has(ce)) xs.set(ce, crossSection(data, ce)); return xs.get(ce); },
    labeled: (ce) => { if (!ys.has(ce)) ys.set(ce, labelRows(data, ce, xs.get(ce) ?? (xs.set(ce, crossSection(data, ce)), xs.get(ce)))); return ys.get(ce); },
  };
}

/** Mẫu huấn luyện ở kỳ ce: ngày c = c0, c0 + 5, … với c + 21 + 5 < ce. */
export function trainingRows(cache, c0, ce) {
  const out = []; let days = 0, lastC = null;
  for (let c = c0; c + RANK.purge + RANK.embargo < ce; c += RANK.trainStride) {
    const L = cache.labeled(c);
    if (!L?.length) continue;
    days++; lastC = c; for (const r of L) out.push(r);
  }
  return { rows: out, days, lastC };
}

export function fitRank(rows, lambda) {
  const m = fitLogistic(rows.map((r) => r.x), rows.map((r) => r.y), { lambda });
  return { lambda, w: m.w };
}
export const scoreRank = (model, x) => { let z = model.w[0]; for (let j = 1; j < model.w.length; j++) z += model.w[j] * x[j - 1]; return 1 / (1 + Math.exp(-Math.max(-35, Math.min(35, z)))); };

/** Kỳ đầu của lưới: phiên lịch đầu tiên (từ 252) có ≥ 100 mã trong universe (như radar-a-validate). */
export function firstDecision(data) {
  const last = data.cal.dates.length - 1;
  let ce0 = RANK.universe.minHistory;
  while (ce0 <= last && universeAt(data, ce0).length < RANK_PREREG.gates.G1.minNames) ce0++;
  return ce0;
}

/**
 * Mô phỏng các kỳ cân bằng 20 phiên. Mỗi λ có danh mục riêng (để tính phương sai SR cho DSR); placebo theo turnover của λ chọn.
 * @returns {{ windows: object[] }}  w.R[λ] = { net, to, ic }
 */
export function simulateRank(data, ces, { select = RANK.lambdas[1], c0 = null, cache = createCache(data), placeboPaths = RANK_PREREG.placebo.paths, seed = RANK_PREREG.placebo.seed, cost = RANK_PORTFOLIO.costPerTurnover } = {}) {
  const rand = rng(seed), prev = Object.fromEntries(RANK.lambdas.map((l) => [l, null]));
  let prevMom = null; const plHeld = Array.from({ length: placeboPaths }, () => []);
  const windows = [], start = c0 ?? ces[0];
  for (const ce of ces) {
    const tr = trainingRows(cache, start, ce);
    if (tr.days < RANK.minTrainDates || tr.rows.length < RANK.minTrainSamples) continue;
    const rows = cache.rows(ce);
    if (rows.length < RANK_PREREG.gates.G1.minNames) continue;
    const rets = forwardReturns(data, ce, rows.map((r) => r.ticker), RANK.horizon);
    if (!rets) break;
    const w = { date: data.cal.dates[ce], ce, n: rows.length, uni: r4(universeReturn(rows.map((r) => r.ticker), rets)), R: {} };
    const okIdx = rows.map((r) => fin(rets.get(r.ticker)));
    for (const lam of RANK.lambdas) {
      const model = fitRank(tr.rows, lam);
      const ranked = rows.map((r) => ({ ticker: r.ticker, sector: r.sector, p: scoreRank(model, r.x) })).sort((a, b) => b.p - a.p || (a.ticker < b.ticker ? -1 : 1));
      const picks = pickPortfolio(ranked, { held: prev[lam] ?? [], maxPillars: null, size: RANK_PORTFOLIO.size, perSector: RANK_PORTFOLIO.perSector, keepTop: RANK_PORTFOLIO.keepTop }).picks;
      const to = turnover(prev[lam], picks), gross = portfolioReturn(picks, rets);
      const pByT = new Map(ranked.map((x) => [x.ticker, x.p]));
      const ic = spearman(rows.filter((_, i) => okIdx[i]).map((r) => pByT.get(r.ticker)), rows.filter((_, i) => okIdx[i]).map((r) => rets.get(r.ticker)));
      w.R[lam] = { gross: r4(gross), net: r4(gross - cost * to), to: r4(to), ic: r4(ic), picks };
      prev[lam] = picks;
    }
    const mom = pickPortfolio(momentumRanked(data, ce), { held: prevMom ?? [], maxPillars: null }).picks;
    const toM = turnover(prevMom, mom); w.mom = { net: r4(portfolioReturn(mom, rets) - cost * toM), to: r4(toM) }; prevMom = mom;
    const kNew = Math.round(w.R[select].to * RANK_PORTFOLIO.size);
    let pl = 0;
    for (let p = 0; p < placeboPaths; p++) { const picks = placeboPick(rand, rows, plHeld[p], plHeld[p].length ? kNew : RANK_PORTFOLIO.size); pl += portfolioReturn(picks, rets) - cost * w.R[select].to; plHeld[p] = picks; }
    w.placebo = r4(pl / Math.max(1, placeboPaths));
    windows.push(w);
  }
  return { windows };
}

/** Chọn λ theo IC trung bình trên DEV (hoà -> λ đứng trước). */
export function selectLambda(windows) {
  let best = null;
  for (const lam of RANK.lambdas) { const ic = mean(windows.map((w) => w.R[lam]?.ic).filter(fin)); if (best == null || ic > best.ic) best = { lambda: lam, ic: r4(ic) }; }
  return best;
}

/** Cổng G1–G6 (chép A-r1; G7 tầng ngành không áp dụng). phase: "dev" | "oos" | "forward". */
export function evaluateRank(windows, { phase, lambda, srVariance = null }) {
  const G = RANK_PREREG.gates, bs = { iters: RANK_PREREG.bootstrap.reps, block: RANK_PREREG.bootstrap.block, seed: RANK_PREREG.bootstrap.seed };
  const n = windows.length, R = (w) => w.R[lambda].net;
  const vsUni = windows.map((w) => R(w) - w.uni).filter(fin), vsPl = windows.map((w) => R(w) - w.placebo).filter(fin);
  const b2 = blockBootstrap(vsUni, bs), b3 = blockBootstrap(vsPl, bs);
  const meanR = mean(windows.map(R).filter(fin)), meanMom = mean(windows.map((w) => w.mom.net).filter(fin));
  const sr = (x) => { const m = mean(x), sd = Math.sqrt(mean(x.map((v) => (v - m) ** 2))); return sd > 0 ? m / sd : 0; };
  const srs = RANK.lambdas.filter((l) => windows.every((w) => w.R[l])).map((l) => sr(windows.map((w) => w.R[l].net - w.uni).filter(fin))), mSr = mean(srs);
  // sổ tiến chỉ có λ đã chọn: dùng phương sai SR của 3 λ đo trên DEV (lưu trong rankModel)
  const srVar = srVariance ?? mean(srs.map((s) => (s - mSr) ** 2)) * (srs.length / Math.max(1, srs.length - 1));
  const dsr = vsUni.length > 2 ? deflatedSharpe(vsUni, { nTrials: RANK_PREREG.nTrials, srVariance: srVar }) : null;
  const meanTo = mean(windows.map((w) => w.R[lambda].to).filter(fin));
  const minWin = phase === "forward" ? G.G1.forwardWindows : G.G1.oosWindows;
  const gates = {
    G1: { pass: n >= minWin && windows.every((w) => w.n >= G.G1.minNames), n, need: minWin },
    G2: { pass: b2.lo != null && b2.mean > 0 && b2.lo > G.G2.lowerCi, ...b2 },
    G3: { pass: b3.lo != null && b3.lo > G.G3.lowerCi, ...b3 },
    G4: { pass: fin(meanR) && meanR > meanMom, meanR: r4(meanR), meanMom: r4(meanMom) },
    G5: { pass: dsr != null && dsr.prob >= G.G5.dsrProb, ...(dsr ?? {}) },
    G6: { pass: fin(meanTo) && meanTo <= G.G6.maxTurnover, meanTurnover: r4(meanTo) },
  };
  const verdict = phase === "dev" ? "DEV — chỉ mô tả, không phải phán quyết" : Object.values(gates).every((g) => g.pass) ? "ĐẠT" : "KHÔNG ĐẠT";
  return { phase, lambda, gates, verdict, ic: r4(mean(windows.map((w) => w.R[lambda].ic).filter(fin))) };
}

/** Phương sai SR (R − universe) giữa 3 λ, dùng cho DSR của sổ tiến. */
export function srVarianceOf(windows) {
  const sr = (x) => { const m = mean(x), sd = Math.sqrt(mean(x.map((v) => (v - m) ** 2))); return sd > 0 ? m / sd : 0; };
  const srs = RANK.lambdas.map((l) => sr(windows.map((w) => w.R[l].net - w.uni).filter(fin))), m = mean(srs);
  return mean(srs.map((s) => (s - m) ** 2)) * (srs.length / Math.max(1, srs.length - 1));
}

/** Hệ số đóng băng cho sổ tiến Gateway: huấn luyện trên mọi mẫu đã đủ nhãn tới cuối dữ liệu với λ đã chọn trên DEV. */
export function exportModel(data, { lambda, c0, srVariance, cache = createCache(data) }) {
  const end = data.cal.dates.length;
  const tr = trainingRows(cache, c0, end);
  if (tr.days < RANK.minTrainDates || tr.rows.length < RANK.minTrainSamples) return null;
  const m = fitRank(tr.rows, lambda);
  return { lambda, w: m.w.map((v) => Number(v.toPrecision(8))), features: [...RANK.features], srVariance: Number(srVariance.toPrecision(6)), trainedTo: tr.lastC != null ? data.cal.dates[tr.lastC] : null, days: tr.days, samples: tr.rows.length };
}
