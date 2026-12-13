// @gq/quant-core · Chu kỳ 3D v1.2 — chiến lược mẫu S1 (tiếp diễn sau vùng tích luỹ). CHỈ ĐỂ MÔ TẢ VÀ BACKTEST, không phải khuyến nghị.
// Setup: pha 1C/2A hoặc vùng R/A đang mở; RS > 0; Trend Template ≥ ttMin/7. Kích hoạt: tuần đóng trên pivot với VR tuần ≥ 1,5.
// Vào: mở cửa tuần kế tiếp. Dừng lỗ: max(đáy vùng, giá vào − 2 ATR ngày), không xa hơn 8%. Thoát: đóng dưới MA10w, pha 3B, đóng dưới MA30w.
import type { Cycle3dResult } from "./engine";

export interface S1Options { ttMin?: number; vrTrigger?: number; maxStopPct?: number; atrStop?: number; feeRoundTrip?: number; minUpProb?: number }
export interface S1Trade {
  symbol: string; zoneId: string; signalDate: string; entryDate: string; entry: number; stop: number;
  exitDate: string | null; exit: number | null; reason: "stop" | "below_ma10w" | "phase_3B" | "below_ma30w" | "open";
  /** lợi suất sau phí (NaN khi lệnh còn mở) */
  ret: number; weeksHeld: number; pUp?: number;
}

export function simulateS1(r: Cycle3dResult, opt: S1Options & { pUpByWeek?: Map<number, number> } = {}): S1Trade[] {
  const ttMin = opt.ttMin ?? 5, vrT = opt.vrTrigger ?? 1.5, maxStop = opt.maxStopPct ?? 0.08, atrK = opt.atrStop ?? 2, fee = opt.feeRoundTrip ?? 0.006;
  const w = r.weeks, st = r.stages, trades: S1Trade[] = [];
  // vùng mở tại mỗi tuần, lấy từ SỔ GHI TIẾN (giá trị tại đúng tuần đó) => không nhìn trước pivot / biên của tương lai
  const ledgerAt = new Map<number, (typeof r.ledger)[number]>();
  for (const l of r.ledger) ledgerAt.set(l.t, l);
  let t = 1;
  while (t < w.length - 1) {
    const x = w[t], s = st[t], prev = ledgerAt.get(t - 1);
    const setup = (s.sub === "1C" || s.sub === "2A" || (prev && (prev.type === "R" || prev.type === "A")))
      && (!Number.isFinite(x.rs) || x.rs > 0) && Number.isFinite(x.tt) && x.tt >= ttMin;
    const pivot = prev ? prev.pivot : NaN;
    const pUp = opt.pUpByWeek?.get(t - 1);
    const probOk = opt.minUpProb === undefined || (pUp !== undefined && pUp >= opt.minUpProb);
    if (!(setup && prev && x.closed && x.close > pivot && x.vrW >= vrT && probOk)) { t++; continue; }
    const e = w[t + 1], entry = e.open, atrD = r.daily.atr14[x.dayIndex];
    let stop = Math.max(prev.bottom, Number.isFinite(atrD) ? entry - atrK * atrD : -Infinity);
    stop = Math.max(stop, entry * (1 - maxStop));
    let exit: number | null = null, exitDate: string | null = null, reason: S1Trade["reason"] = "open", k = t + 1;
    for (; k < w.length; k++) {
      const q = w[k];
      if (q.low <= stop) { exit = Math.min(q.open, stop); exitDate = q.date; reason = "stop"; break; }
      if (!q.closed) break;
      if (st[k].sub === "3B") { exit = q.close; exitDate = q.date; reason = "phase_3B"; break; }
      if (Number.isFinite(q.ma30w) && q.close < q.ma30w) { exit = q.close; exitDate = q.date; reason = "below_ma30w"; break; }
      if (Number.isFinite(q.ma10w) && q.close < q.ma10w) { exit = q.close; exitDate = q.date; reason = "below_ma10w"; break; }
    }
    trades.push({ symbol: r.symbol, zoneId: prev.zoneId, signalDate: x.date, entryDate: e.date, entry, stop, exitDate, exit, reason,
      ret: exit === null ? NaN : exit / entry - 1 - fee, weeksHeld: Math.min(k, w.length - 1) - (t + 1) + 1, pUp });
    t = exit === null ? w.length : k + 1;
  }
  return trades;
}
