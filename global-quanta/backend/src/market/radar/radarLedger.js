// Radar A-r1 — sổ ghi tiến (bằng chứng chính, docs/radar-a/01_PREREG_A-r1.md §3). Mỗi kỳ cân bằng (20 phiên) ghi 1 bản:
// danh mục A1 (có trần trụ), A0, momentum 6-1, Top 20 M1 cùng ngày, universe [mã, ngành]. Chấm lại mỗi lần dựng từ chuỗi mới
// (cùng phép chấm với kiểm định lịch sử). Placebo dựng lại tất định từ seed trên chuỗi bản ghi -> không lưu 200 đường.
import { PORTFOLIO, PREREG, RADAR_ENGINE, RADAR_PREREG_HASH } from "./radarDefs.js";
import { forwardReturns, portfolioReturn, turnover, universeReturn } from "./radarPortfolio.js";
import { evaluateGates } from "./radarSim.js";

export const LEDGER_MAX = 400;
const fin = Number.isFinite;
const r4 = (x) => (fin(x) ? Math.round(x * 1e4) / 1e4 : null);

export const emptyLedger = () => ({ prereg: PREREG.id, engine: RADAR_ENGINE, hash: RADAR_PREREG_HASH, startedAt: null, records: [] });

/** Đến kỳ cân bằng? (bản đầu tiên, hoặc ≥ 20 phiên lịch kể từ bản cuối). */
export function rebalanceDue(ledger, cal, ce) {
  const last = ledger.records.at(-1);
  if (!last) return true;
  if (last.date >= cal.dates[ce]) return false;
  const c0 = cal.calOf.get(last.date);
  return c0 == null ? true : ce - c0 >= PORTFOLIO.rebalance;
}

export function appendRecord(ledger, rec) {
  const out = { ...ledger, records: [...ledger.records] };
  if (out.records.some((r) => r.date === rec.date)) return out;
  out.startedAt ??= rec.date;
  out.records.push(rec);
  if (out.records.length > LEDGER_MAX) out.records = out.records.slice(-LEDGER_MAX);
  return out;
}

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function shuffle(rand, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/**
 * Chấm các bản ghi đã đủ 21 phiên trên chuỗi `data` (prepareAlpha mới nhất).
 * @returns {{ windows: object[], pending: number, m1Net: Map<string, number> }}
 */
export function scoreLedger(ledger, data, { placeboPaths = PREREG.placebo.paths, cost = PORTFOLIO.costPerTurnover } = {}) {
  const rand = rng(PREREG.placebo.seed), plHeld = Array.from({ length: placeboPaths }, () => []);
  const prev = { A1: null, A0: null, mom: null, M1: null };
  const windows = [], m1Net = new Map();
  let pending = 0;
  for (const rec of ledger.records) {
    const ce = data.cal.calOf.get(rec.date);
    const tickers = rec.universe.map((u) => u[0]);
    const rets = ce == null ? null : forwardReturns(data, ce, [...new Set([...tickers, ...(rec.M1 ?? [])])]);
    const w = { date: rec.date, n: rec.universe.length, regime: rec.regime ?? null };
    for (const k of ["A1", "A0", "mom", "M1"]) {
      const picks = rec[k] ?? null;
      const to = picks ? turnover(prev[k], picks) : null;
      if (picks) prev[k] = picks;
      w[k] = { picks, to: r4(to) };
      if (rets && picks) { const g = portfolioReturn(picks, rets); w[k].gross = r4(g); w[k].net = r4(g - cost * to); }
    }
    // placebo luôn được dựng (kể cả bản chưa đủ kỳ) để chuỗi ngẫu nhiên không phụ thuộc thời điểm chấm
    const kNew = Math.round((w.A1.to ?? 1) * PORTFOLIO.size);
    const bySecU = rec.universe.map(([ticker, sector]) => ({ ticker, sector }));
    let pl = 0;
    for (let p = 0; p < placeboPaths; p++) {
      const inU = new Set(tickers), keep = shuffle(rand, plHeld[p].filter((t) => inU.has(t))).slice(0, Math.max(0, PORTFOLIO.size - (plHeld[p].length ? kNew : PORTFOLIO.size)));
      const picks = [], cnt = new Map(), secOf = new Map(bySecU.map((u) => [u.ticker, u.sector ?? "__none__"]));
      const add = (t) => { const s = secOf.get(t); if ((cnt.get(s) ?? 0) >= PORTFOLIO.perSector || picks.includes(t)) return; picks.push(t); cnt.set(s, (cnt.get(s) ?? 0) + 1); };
      keep.forEach(add);
      for (const u of shuffle(rand, [...bySecU])) { if (picks.length >= PORTFOLIO.size) break; add(u.ticker); }
      if (rets) pl += portfolioReturn(picks, rets) - cost * (w.A1.to ?? 1);
      plHeld[p] = picks;
    }
    if (!rets) { pending++; continue; }
    w.uni = r4(universeReturn(tickers, rets));
    w.placebo = r4(pl / Math.max(1, placeboPaths));
    if (fin(w.M1.net)) m1Net.set(rec.date, w.M1.net);
    windows.push(w);
  }
  return { windows, pending, m1Net };
}

/** Tóm tắt cho giao diện: số kỳ, trung bình, cổng (phase forward). */
export function summarizeLedger(ledger, data) {
  const { windows, pending, m1Net } = scoreLedger(ledger, data);
  const ev = evaluateGates(windows, { phase: "forward", m1Net });
  return {
    prereg: PREREG.id, hash: ledger.hash, startedAt: ledger.startedAt, records: ledger.records.length, matured: windows.length, pending,
    verdict: windows.length >= PREREG.gates.G1.forwardWindows ? ev.verdict : "ĐANG GHI",
    gates: Object.fromEntries(Object.entries(ev.gates).map(([k, g]) => [k, { pass: g.pass, mean: g.mean ?? null, lo: g.lo ?? null, hi: g.hi ?? null }])),
    diag: ev.diag,
    recent: windows.slice(-12).map((w) => ({ date: w.date, A1: w.A1.net, A0: w.A0.net, mom: w.mom.net, M1: w.M1.net ?? null, uni: w.uni, placebo: w.placebo, toA1: w.A1.to })),
  };
}
