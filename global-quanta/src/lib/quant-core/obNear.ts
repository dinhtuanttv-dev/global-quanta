// @gq/quant-core · SM4b (05/12/2026, docs/smc-ob-probability/00 §3.4): "OB gần nhất" cho Bộ lọc Hợp lưu — MÔ TẢ, KHÔNG vào điểm.
//   • OBP-r1 KHÔNG ĐẠT (#491): không có xác suất; chỉ vị trí vùng so với giá + khoảng cách theo ATR(14).
//   • Cùng engine với chart (computeStructure → detectOrderBlocks) và cùng quy tắc chọn với Smart Note (ta-command-center/obNote.ts):
//     OB còn hiệu lực = ACTIVE hoặc MITIGATED (chưa thủng, chưa hết hạn); gần giá nhất, hoà -> OB xác nhận muộn hơn.
import { computeStructure } from "./structure";
import { detectOrderBlocks } from "./zones";
import { atrSeries, type Bar, type Dir } from "./math";

export const OB_NEAR_VERSION = "ob-near-1";
/** Cửa sổ như chart: tối đa 750 nến Ngày. */
const LIMIT = 750;

export interface ObNear {
  dir: Dir;
  top: number;
  bottom: number;
  /** Ngày nến gốc / nến xác nhận (phá cấu trúc). */
  date: string;
  confirmedDate: string;
  status: "ACTIVE" | "MITIGATED";
  /** Vùng so với giá đóng cửa cuối. */
  position: "inside" | "below" | "above";
  /** Khoảng cách tới mép gần, đơn vị ATR(14); 0 khi giá trong vùng. */
  distAtr: number;
  /** Số OB còn hiệu lực của mã. */
  activeCount: number;
  version: typeof OB_NEAR_VERSION;
}

export function obNearScreen(input: Bar[]): ObNear | null {
  const bars = input.slice(-LIMIT);
  if (bars.length < 30) return null;
  const close = bars[bars.length - 1].close;
  const atr = atrSeries(bars, 14)[bars.length - 1];
  if (!(atr > 0) || !Number.isFinite(close)) return null;
  const st = computeStructure(bars);
  const live = detectOrderBlocks(bars, st.events, st.atr).filter((z) => z.status === "ACTIVE" || z.status === "MITIGATED");
  let best: ObNear | null = null;
  let bestConfirmed = -1;
  for (const z of live) {
    const position = close > z.top ? "below" : close < z.bottom ? "above" : "inside";
    const distAtr = (position === "below" ? close - z.top : position === "above" ? z.bottom - close : 0) / atr;
    if (best && (distAtr > best.distAtr || (distAtr === best.distAtr && z.confirmedIndex <= bestConfirmed))) continue;
    best = {
      dir: z.dir, top: z.top, bottom: z.bottom, date: z.date, confirmedDate: bars[z.confirmedIndex].date,
      status: z.status as "ACTIVE" | "MITIGATED", position, distAtr, activeCount: live.length, version: OB_NEAR_VERSION,
    };
    bestConfirmed = z.confirmedIndex;
  }
  return best;
}
