// @gq/quant-core · Nhật ký (J2/J5): thống kê vòng giao dịch đã đóng. Dưới 30 vòng: chỉ báo số lượng (n), không báo tỷ lệ — mẫu quá nhỏ
// để tỷ lệ thắng, kỳ vọng hay hệ số lợi nhuận có nghĩa thống kê (giao diện ẩn các số đó, lõi vẫn tính để test).
import type { Episode } from "./types";

export const MIN_TRADES_FOR_RATES = 30;

export interface JournalStats {
  n: number;
  nOpen: number;
  wins: number;
  losses: number;
  enough: boolean;
  winRate: number | null;
  avgWin: number | null;
  avgLoss: number | null;
  /** Lãi TB / |lỗ TB|. */
  payoff: number | null;
  /** Lãi / lỗ trung bình mỗi vòng (đồng). */
  expectancy: number | null;
  /** Tổng lãi / |tổng lỗ|. */
  profitFactor: number | null;
  totalPnl: number;
  /** Số vòng có R (có giá cắt lỗ). */
  nR: number;
  avgR: number | null;
  maxDrawdown: number;
  avgHoldingDays: number | null;
  totalFees: number;
  totalTaxes: number;
}

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

export function journalStats(episodes: readonly Episode[]): JournalStats {
  const closed = episodes.filter((e) => e.status === "closed" && e.buyQty > 0);
  const pnl = closed.map((e) => e.realizedPnl);
  const winsA = pnl.filter((x) => x > 0), lossA = pnl.filter((x) => x < 0);
  const grossWin = winsA.reduce((a, b) => a + b, 0), grossLoss = -lossA.reduce((a, b) => a + b, 0);
  const rs = closed.map((e) => e.rMultiple).filter((x): x is number => x != null && Number.isFinite(x));
  const avgWin = mean(winsA), avgLoss = mean(lossA);
  return {
    n: closed.length,
    nOpen: episodes.filter((e) => e.status === "open").length,
    wins: winsA.length,
    losses: lossA.length,
    enough: closed.length >= MIN_TRADES_FOR_RATES,
    winRate: closed.length ? winsA.length / closed.length : null,
    avgWin, avgLoss,
    payoff: avgWin != null && avgLoss != null && avgLoss < 0 ? avgWin / -avgLoss : null,
    expectancy: mean(pnl),
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : null,
    totalPnl: pnl.reduce((a, b) => a + b, 0),
    nR: rs.length,
    avgR: mean(rs),
    maxDrawdown: maxDrawdown(equityCurve(closed).map((p) => p.equity)),
    avgHoldingDays: mean(closed.map((e) => e.holdingDays).filter((x): x is number => x != null)),
    totalFees: episodes.reduce((a, e) => a + e.fees, 0),
    totalTaxes: episodes.reduce((a, e) => a + e.taxes, 0),
  };
}

/** Lãi / lỗ đã chốt cộng dồn theo ngày đóng vòng. */
export function equityCurve(episodes: readonly Episode[]): { date: string; equity: number }[] {
  const closed = episodes.filter((e) => e.status === "closed" && e.exitDate).sort((a, b) => a.exitDate!.localeCompare(b.exitDate!));
  const out: { date: string; equity: number }[] = [];
  let eq = 0;
  for (const e of closed) {
    eq += e.realizedPnl;
    if (out.length && out[out.length - 1].date === e.exitDate) out[out.length - 1].equity = eq;
    else out.push({ date: e.exitDate!, equity: eq });
  }
  return out;
}

/** Sụt giảm lớn nhất (đồng, số âm hoặc 0) của chuỗi tích luỹ, tính từ 0. */
export function maxDrawdown(equity: readonly number[]): number {
  let peak = 0, dd = 0;
  for (const v of equity) { peak = Math.max(peak, v); dd = Math.min(dd, v - peak); }
  return dd;
}

export interface Excursion { maePct: number; mfePct: number; maeR: number | null; mfeR: number | null; bars: number }
/**
 * MAE / MFE: giá thấp nhất / cao nhất từ ngày vào đến ngày ra (hoặc hôm nay nếu còn mở) so với giá mua bình quân.
 * Dùng giá DANH NGHĨA (chưa điều chỉnh) để cùng thước đo với giá khớp trong file.
 */
export function excursion(ep: Episode, bars: readonly { date: string; high: number; low: number }[]): Excursion | null {
  const end = ep.exitDate ?? "9999-12-31";
  const win = bars.filter((b) => b.date >= ep.entryDate && b.date <= end && b.high > 0 && b.low > 0);
  if (!win.length || !(ep.avgBuy > 0)) return null;
  const lo = Math.min(...win.map((b) => b.low)), hi = Math.max(...win.map((b) => b.high));
  const r = ep.stop != null && ep.stop < ep.avgBuy ? ep.avgBuy - ep.stop : null;
  return { maePct: lo / ep.avgBuy - 1, mfePct: hi / ep.avgBuy - 1, maeR: r ? (lo - ep.avgBuy) / r : null, mfeR: r ? (hi - ep.avgBuy) / r : null, bars: win.length };
}

export interface GroupStat { key: string; n: number; enough: boolean; totalPnl: number; avgR: number | null; nR: number; winRate: number | null }
/** Thống kê theo nhóm (thiết lập, nhãn, tín hiệu...). Một vòng có thể thuộc nhiều nhóm. */
export function groupStats(episodes: readonly Episode[], keysOf: (e: Episode) => string[]): GroupStat[] {
  const groups = new Map<string, Episode[]>();
  for (const e of episodes) {
    if (e.status !== "closed" || !e.buyQty) continue;
    for (const k of new Set(keysOf(e))) { const l = groups.get(k) ?? []; l.push(e); groups.set(k, l); }
  }
  return [...groups].map(([key, list]) => {
    const rs = list.map((e) => e.rMultiple).filter((x): x is number => x != null);
    return { key, n: list.length, enough: list.length >= MIN_TRADES_FOR_RATES, totalPnl: list.reduce((a, e) => a + e.realizedPnl, 0),
      avgR: mean(rs), nR: rs.length, winRate: list.filter((e) => e.realizedPnl > 0).length / list.length };
  }).sort((a, b) => b.n - a.n || a.key.localeCompare(b.key));
}
