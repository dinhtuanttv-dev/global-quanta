// Cổng 1 · mô hình thực thi Việt Nam (mục 10, AC-26): vào lệnh giá mở cửa t+1; bỏ khi t+1 mở và đóng ở giá trần; T+2,5 (bán từ phiên T+3);
// thoát sau HORIZON phiên; phiên thoát kẹt sàn biên độ 0 thì dời sang phiên kế; chi phí COST_RT khứ hồi. Không bán khống.
import type { Cong0Config } from "../config";
import type { Limits } from "../quality";
import type { Cong0Bar } from "../types";

export const T_PLUS_MIN_HOLD = 3; // T+2,5 trong backtest D1: bán được từ phiên T+3

export interface Trade { event: number; entry: number; exit: number; entryPrice: number; exitPrice: number; gross: number; net: number }
export type TradeResult = { ok: true; trade: Trade } | { ok: false; reason: "khong_du_phien" | "tran_t1" };

/** Phiên kẹt trần không mua được: mở cửa và đóng cửa đều ở giá trần (theo giá danh nghĩa). */
export const cannotBuy = (b: Cong0Bar, lim: Limits, i: number) => lim.ketTran[i] && b.open >= b.close * (1 - 1e-9);
/** Phiên kẹt sàn không bán được: đóng ở giá sàn và biên độ trong phiên bằng 0. */
export const cannotSell = (b: Cong0Bar, lim: Limits, i: number) => lim.ketSan[i] && b.high - b.low <= b.close * 1e-9;

export function simulateTrade(bars: readonly Cong0Bar[], lim: Limits, t: number, cfg: Cong0Config, costRt = cfg.COST_RT): TradeResult {
  const entry = t + 1;
  if (entry >= bars.length) return { ok: false, reason: "khong_du_phien" };
  if (cannotBuy(bars[entry], lim, entry)) return { ok: false, reason: "tran_t1" };
  let exit = entry + Math.max(cfg.HORIZON, T_PLUS_MIN_HOLD) - 1;
  if (exit >= bars.length) return { ok: false, reason: "khong_du_phien" };
  while (exit < bars.length && cannotSell(bars[exit], lim, exit)) exit++;
  if (exit >= bars.length) return { ok: false, reason: "khong_du_phien" };
  const entryPrice = bars[entry].open, exitPrice = bars[exit].close;
  const gross = exitPrice / entryPrice - 1;
  return { ok: true, trade: { event: t, entry, exit, entryPrice, exitPrice, gross, net: gross - costRt } };
}

/** Lợi nhuận chỉ số cùng cửa sổ (mở cửa phiên vào -> đóng cửa phiên ra), ghép theo ngày. null nếu thiếu ngày. */
export function indexReturn(index: Map<string, Cong0Bar>, entryDate: string, exitDate: string): number | null {
  const a = index.get(entryDate.slice(0, 10)), b = index.get(exitDate.slice(0, 10));
  if (!a || !b) return null;
  const p0 = a.open > 0 ? a.open : a.close;
  return b.close / p0 - 1;
}

export const indexMap = (index: readonly Cong0Bar[]) => new Map(index.map((b) => [b.date.slice(0, 10), b]));

/**
 * Thoát theo quy tắc mục 8.3 (CHỈ cho backtest mô tả; TC-1 vẫn dùng kỳ hạn cố định HORIZON): thoát ở giá đóng cửa của phiên đầu tiên
 * (từ phiên T+3) gặp một trong: nhãn B1–B3 trên D1; pha chuyển sang P4 hoặc P5; đóng cửa dưới đáy swing D1 đã biết trước phiên vào − BREAK_BUF × ATR D1.
 * Phiên thoát kẹt sàn biên độ 0 thì dời sang phiên kế. Không gặp điều kiện nào: đóng ở phiên cuối, `mo = true` (vị thế còn mở).
 */
export interface RuleExit { entry: number; exit: number; reason: "B1_B3" | "P4_P5" | "THUNG_DAY" | "HET_DU_LIEU"; gross: number; net: number; mo: boolean }
export function exitByRules(
  bars: readonly Cong0Bar[], lim: Limits, t: number, cfg: Cong0Config,
  x: { label: readonly (string | null)[]; phase: readonly string[]; atr: readonly number[]; swingLowBefore: number | null },
  costRt = cfg.COST_RT,
): RuleExit | null {
  const entry = t + 1;
  if (entry >= bars.length || cannotBuy(bars[entry], lim, entry)) return null;
  const stop = x.swingLowBefore !== null && Number.isFinite(x.atr[entry]) ? x.swingLowBefore - cfg.BREAK_BUF * x.atr[entry] : -Infinity;
  let exit = -1, reason: RuleExit["reason"] = "HET_DU_LIEU";
  for (let i = entry + T_PLUS_MIN_HOLD - 1; i < bars.length; i++) {
    const l = x.label[i];
    if (l === "B1" || l === "B2" || l === "B3") { exit = i; reason = "B1_B3"; break; }
    if ((x.phase[i] === "P4" || x.phase[i] === "P5") && x.phase[i] !== x.phase[i - 1]) { exit = i; reason = "P4_P5"; break; }
    if (bars[i].close < stop) { exit = i; reason = "THUNG_DAY"; break; }
  }
  const mo = exit < 0;
  if (mo) exit = bars.length - 1;
  while (exit < bars.length - 1 && cannotSell(bars[exit], lim, exit)) exit++;
  if (exit <= entry) return null;
  const gross = bars[exit].close / bars[entry].open - 1;
  return { entry, exit, reason, gross, net: gross - costRt, mo };
}
