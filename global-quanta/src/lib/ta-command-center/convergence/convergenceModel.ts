// SN5-D (16/12/2026): mô hình Hợp lưu v2 tính trên trình duyệt — MỘT hàm cho bảng phụ chuyên sâu (ConvergenceDeepPanel) và chart
// (Smart Note "Vẽ lên chart") -> hai nơi cùng một kết quả. Cùng engine + cùng cửa sổ 400 nến với Gateway; bỏ nến chưa đóng phiên.
import type { OhlcvBar } from "../types";
import { convergenceAt } from "../../quant-core/convergence";
import { wyckoffFor, WYCKOFF_DEFAULT_ENGINE } from "../../quant-core";
import { computeStructure } from "../../quant-core/structure";
import { detectFVG, detectOrderBlocks } from "../../quant-core/zones";

export function convergenceModel(allBars: readonly OhlcvBar[], benchBars: readonly OhlcvBar[] | null, fallbackBuy: boolean) {
  const bars = allBars.filter((b) => !(b as { partial?: boolean }).partial);
  if (bars.length < 60) return null;
  const window = bars.slice(-400);
  const bm = benchBars?.length ? (benchBars as OhlcvBar[]) : null;
  const conv = convergenceAt(window, bm);
  const w = wyckoffFor(window, WYCKOFF_DEFAULT_ENGINE, "D", false, bm);
  const buy = conv ? conv.side === "buy" : fallbackBuy;
  const dir = buy ? "bullish" : "bearish";
  const st = computeStructure(window);
  const obs = detectOrderBlocks(window, st.events, st.atr).filter((z) => z.dir === dir && z.status === "ACTIVE").slice(-3);
  const fvgs = detectFVG(window, st.atr, { limitPct: 0.07 }).filter((g) => g.dir === dir && (g.state === "OPEN" || g.state === "PARTIAL")).slice(-3);
  return { window, conv, w, obs, fvgs, buy };
}
export type ConvergenceModel = NonNullable<ReturnType<typeof convergenceModel>>;
