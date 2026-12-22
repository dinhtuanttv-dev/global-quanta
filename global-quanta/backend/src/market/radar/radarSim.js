// Radar A-r1 — mô phỏng các kỳ cân bằng 20 phiên + cổng prereg (docs/radar-a/01_PREREG_A-r1.md §2–§4). Hàm thuần.
import { PORTFOLIO, PREREG } from "./radarDefs.js";
import { computeRadar, universeAt } from "./radarEngine.js";
import { forwardReturns, pickPortfolio, portfolioReturn, turnover, universeReturn } from "./radarPortfolio.js";
import { blockBootstrap, deflatedSharpe, spearman } from "../alpha/validate.js";

const ln = Math.log;
const fin = Number.isFinite;
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const r4 = (x) => (fin(x) ? Math.round(x * 1e4) / 1e4 : null);

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Momentum 6-1 trên universe A (cùng trần ngành 3 mã, không trần trụ). */
export function momentumRanked(data, ce) {
  return universeAt(data, ce).map(({ it, e }) => ({ ticker: it.ticker, sector: it.sector ?? null, m: e >= 126 ? ln(it.c[e - 21] / it.c[e - 126]) : NaN }))
    .filter((r) => fin(r.m)).sort((a, b) => b.m - a.m || a.ticker.localeCompare(b.ticker));
}

/** Placebo (RANK-r1 G4 dùng chung): giữ ngẫu nhiên (size − kMới) mã cũ còn trong universe, thêm ngẫu nhiên theo trần ngành. */
export function placeboPick(rand, universe, held, kNew, size = PORTFOLIO.size, perSector = PORTFOLIO.perSector) {
  const inU = new Map(universe.map((r) => [r.ticker, r]));
  const keepPool = held.filter((t) => inU.has(t));
  for (let i = keepPool.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [keepPool[i], keepPool[j]] = [keepPool[j], keepPool[i]]; }
  const picks = [], bySec = new Map();
  const add = (r) => { const s = r.sector ?? "__none__"; if ((bySec.get(s) ?? 0) >= perSector || picks.includes(r.ticker)) return; picks.push(r.ticker); bySec.set(s, (bySec.get(s) ?? 0) + 1); };
  for (const t of keepPool.slice(0, Math.max(0, size - kNew))) add(inU.get(t));
  const pool = [...universe];
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  for (const r of pool) { if (picks.length >= size) break; add(r); }
  return picks;
}

/**
 * Mô phỏng các kỳ (ces = ngày lịch quyết định, cách nhau ≥ 20 phiên). Không có trần trụ (lịch sử quyền số không theo thời điểm).
 * @returns {{ windows: object[] }}
 */
export function simulate(data, ces, { placeboPaths = PREREG.placebo.paths, seed = PREREG.placebo.seed, cost = PORTFOLIO.costPerTurnover } = {}) {
  const rand = rng(seed);
  const prev = { A1: null, A0: null, mom: null }, plHeld = Array.from({ length: placeboPaths }, () => []);
  const windows = [];
  for (const ce of ces) {
    const rad = computeRadar(data, ce, { withFund: false });
    if (rad.n < PREREG.gates.G1.minNames) continue;
    const rets = forwardReturns(data, ce, rad.rows.map((r) => r.ticker));
    if (!rets) break;
    const byA0 = [...rad.rows].sort((a, b) => b.A0 - a.A0 || a.ticker.localeCompare(b.ticker));
    const book = {
      A1: pickPortfolio(rad.rows, { held: prev.A1 ?? [], maxPillars: null }).picks,
      A0: pickPortfolio(byA0, { held: prev.A0 ?? [], maxPillars: null }).picks,
      mom: pickPortfolio(momentumRanked(data, ce), { held: prev.mom ?? [], maxPillars: null }).picks,
    };
    const uni = universeReturn(rad.rows.map((r) => r.ticker), rets);
    const w = { date: data.cal.dates[ce], ce, n: rad.n, regime: rad.context.regime, uni: r4(uni) };
    for (const k of ["A1", "A0", "mom"]) {
      const to = turnover(prev[k], book[k]), gross = portfolioReturn(book[k], rets);
      w[k] = { gross: r4(gross), net: r4(gross - cost * to), to: r4(to), picks: book[k] };
      prev[k] = book[k];
    }
    const kNew = Math.round(w.A1.to * PORTFOLIO.size);
    let pl = 0;
    for (let p = 0; p < placeboPaths; p++) {
      const picks = placeboPick(rand, rad.rows, plHeld[p], plHeld[p].length ? kNew : PORTFOLIO.size);
      pl += portfolioReturn(picks, rets) - cost * w.A1.to; plHeld[p] = picks;
    }
    w.placebo = r4(pl / Math.max(1, placeboPaths));
    const ys = rad.rows.map((r) => rets.get(r.ticker) ?? NaN), ok = ys.map(fin);
    w.icA1 = r4(spearman(rad.rows.filter((_, i) => ok[i]).map((r) => r.A1), ys.filter(fin)));
    w.icA0 = r4(spearman(rad.rows.filter((_, i) => ok[i]).map((r) => r.A0), ys.filter(fin)));
    windows.push(w);
  }
  return { windows };
}

/** Cổng G1–G7 trên các kỳ đã chấm. m1Net: Map(date -> lợi suất ròng M1) chỉ có ở sổ ghi tiến. */
export function evaluateGates(windows, { phase, m1Net = null } = {}) {
  const G = PREREG.gates, bs = { iters: PREREG.bootstrap.reps, block: PREREG.bootstrap.block, seed: PREREG.bootstrap.seed };
  const n = windows.length;
  const series = (f) => windows.map(f).filter(fin);
  const vsUni = series((w) => w.A1.net - w.uni), vsPl = series((w) => w.A1.net - w.placebo), a1a0 = series((w) => w.A1.net - w.A0.net);
  const a0Uni = series((w) => w.A0.net - w.uni);
  const b2 = blockBootstrap(vsUni, bs), b3 = blockBootstrap(vsPl, bs), b7 = blockBootstrap(a1a0, bs);
  const meanA1 = mean(series((w) => w.A1.net)), meanMom = mean(series((w) => w.mom.net));
  const m1 = m1Net ? windows.map((w) => m1Net.get(w.date)).filter(fin) : [];
  const meanM1 = m1.length === n && n ? mean(m1) : null;
  const sr = (x) => { const m = mean(x), sd = Math.sqrt(mean(x.map((v) => (v - m) ** 2))); return sd > 0 ? m / sd : 0; };
  const srs = [sr(vsUni), sr(a0Uni)], mSr = mean(srs);
  const dsr = vsUni.length > 2 ? deflatedSharpe(vsUni, { nTrials: PREREG.nTrials, srVariance: mean(srs.map((s) => (s - mSr) ** 2)) * 2 }) : null;
  const meanTo = mean(series((w) => w.A1.to));
  const minWin = phase === "forward" ? G.G1.forwardWindows : G.G1.oosWindows;
  const gates = {
    G1: { pass: n >= minWin && windows.every((w) => w.n >= G.G1.minNames), n, need: minWin },
    G2: { pass: b2.lo != null && b2.mean > 0 && b2.lo > G.G2.lowerCi, ...b2 },
    G3: { pass: b3.lo != null && b3.lo > G.G3.lowerCi, ...b3 },
    G4: { pass: fin(meanA1) && meanA1 > meanMom && (phase !== "forward" || (meanM1 != null && meanA1 > meanM1)), meanA1: r4(meanA1), meanMom: r4(meanMom), meanM1: r4(meanM1), m1Available: meanM1 != null },
    G5: { pass: dsr != null && dsr.prob >= G.G5.dsrProb, ...(dsr ?? {}) },
    G6: { pass: fin(meanTo) && meanTo <= G.G6.maxTurnover, meanTurnover: r4(meanTo) },
    G7: { pass: b7.lo != null && b7.lo > G.G7.lowerCi, ...b7 },
  };
  const verdict = ["G1", "G2", "G3", "G4", "G5", "G6"].every((k) => gates[k].pass) ? "ĐẠT" : "KHÔNG ĐẠT";
  const diag = {
    icA1: r4(mean(series((w) => w.icA1))), icA0: r4(mean(series((w) => w.icA0))),
    byRegime: Object.fromEntries(["TĂNG", "TÍCH LUỸ", "YẾU"].map((g) => { const ws = windows.filter((w) => w.regime === g); return [g, { n: ws.length, meanVsUni: r4(mean(ws.map((w) => w.A1.net - w.uni).filter(fin))), conclusive: ws.length >= 6 }]; })),
  };
  return { phase, gates, verdict, sectorLayerProven: gates.G7.pass, diag };
}
