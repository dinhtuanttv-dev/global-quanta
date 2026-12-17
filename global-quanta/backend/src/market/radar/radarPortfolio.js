// Radar A-r1 — danh mục có ràng buộc + chấm 20 phiên (docs/radar-a/00_DAC_TA.md §4). Hàm thuần, dùng chung cho sổ ghi tiến
// (radarService) và kiểm định lịch sử (scripts/radar-a-validate.mjs).
import { PORTFOLIO } from "./radarDefs.js";

const ln = Math.log;
const fin = Number.isFinite;
const UNCLASSIFIED = "__none__";

/**
 * Chọn danh mục: giữ mã đang nắm nếu còn trong top keepTop và không vi phạm trần; thêm theo điểm giảm dần; thiếu -> tiền mặt.
 * @param {{ticker:string, sector:string|null}[]} ranked  đã sắp theo điểm giảm dần
 * @param {{ held?: string[], isPillar?: (t:string)=>boolean, size?: number, perSector?: number, maxPillars?: number|null, keepTop?: number }} [opt]
 * @returns {{ picks: string[], excluded: {ticker:string, reason:"sector"|"pillar"}[] }}
 */
export function pickPortfolio(ranked, { held = [], isPillar = () => false, size = PORTFOLIO.size, perSector = PORTFOLIO.perSector, maxPillars = PORTFOLIO.maxPillars, keepTop = PORTFOLIO.keepTop } = {}) {
  const picks = [], bySec = new Map(), excluded = [];
  let pillars = 0;
  const heldSet = new Set(held);
  const tryAdd = (r, record) => {
    if (picks.includes(r.ticker)) return false;
    const sec = r.sector ?? UNCLASSIFIED;
    if ((bySec.get(sec) ?? 0) >= perSector) { if (record) excluded.push({ ticker: r.ticker, reason: "sector" }); return false; }
    const p = isPillar(r.ticker);
    if (p && maxPillars != null && pillars >= maxPillars) { if (record) excluded.push({ ticker: r.ticker, reason: "pillar" }); return false; }
    picks.push(r.ticker); bySec.set(sec, (bySec.get(sec) ?? 0) + 1); if (p) pillars++;
    return true;
  };
  ranked.slice(0, keepTop).forEach((r) => { if (heldSet.has(r.ticker) && picks.length < size) tryAdd(r, false); });
  for (const r of ranked) { if (picks.length >= size) break; tryAdd(r, true); }
  return { picks, excluded: excluded.filter((x) => !picks.includes(x.ticker)) };
}

/** Turnover theo tỷ trọng (mỗi mã 1/size, tiền mặt phần còn lại): ½·Σ|w_mới − w_cũ|. Kỳ đầu = tỷ trọng cổ phiếu mới. */
export function turnover(prev, next, size = PORTFOLIO.size) {
  if (!prev) return next.length / size;
  const a = new Set(prev), b = new Set(next);
  let d = 0; for (const t of a) if (!b.has(t)) d += 1 / size; for (const t of b) if (!a.has(t)) d += 1 / size;
  d += Math.abs((size - prev.length) - (size - next.length)) / size; // tiền mặt
  return d / 2;
}

/**
 * Lợi suất log từ đóng cửa ce+1 tới ce+1+h (theo phiên lịch), mã thiếu giá cuối kỳ lấy giá cuối có (vẫn trong mẫu số).
 * @returns {Map<string, number>|null} null nếu lịch chưa đủ ce+1+h.
 */
export function forwardReturns(data, ce, tickers, h = PORTFOLIO.horizon) {
  const a = ce + 1, b = ce + 1 + h;
  if (b >= data.cal.dates.length) return null;
  const byT = data.byTicker ?? (data.byTicker = new Map(data.items.map((it) => [it.ticker, it])));
  const out = new Map();
  for (const t of tickers) {
    const it = byT.get(t); if (!it) continue;
    let ea = null; for (let c = a; c <= b && ea == null; c++) { const e = it.pos.get(c); if (e != null) ea = e; }
    if (ea == null) continue;
    let eb = null; for (let c = b; c >= a && eb == null; c--) { const e = it.pos.get(c); if (e != null) eb = e; }
    if (eb == null || !(it.c[ea] > 0)) continue;
    out.set(t, ln(it.c[eb] / it.c[ea]));
  }
  return out;
}

/** Lợi suất danh mục tỷ trọng đều 1/size (tiền mặt = 0) — mã thiếu lợi suất tính 0 nhưng vẫn chiếm tỷ trọng. */
export function portfolioReturn(picks, rets, size = PORTFOLIO.size) {
  let s = 0; for (const t of picks) { const r = rets.get(t); if (fin(r)) s += r; }
  return s / size;
}

/** Bình quân đều universe. */
export function universeReturn(tickers, rets) {
  const v = tickers.map((t) => rets.get(t)).filter(fin);
  return v.length ? v.reduce((p, q) => p + q, 0) / v.length : NaN;
}

/** Lịch cân bằng cố định: ce0, ce0+20, ... ≤ ceMax. */
export function rebalanceDates(ce0, ceMax, step = PORTFOLIO.rebalance) {
  const out = []; for (let c = ce0; c <= ceMax; c += step) out.push(c); return out;
}
