// CH3 (05/12/2026): nến hội tụ CHỌN LỌC cho cốc tay cầm — chỉ ở 3 vị trí của sơ đồ O'Neil:
//   (1) đáy tay cầm ±1 (nến tăng — lực cầu quay lại), (2) nến phá vỡ pivot ±1 (nến tăng, KL ≥ 1,2× TB20),
//   (3) kiểm định lại pivot sau phá vỡ (râu chạm pivot ± 0,5×ATR14, nến tăng). Tối đa 3, cách nhau ≥ 3 nến. Mô tả, chưa kiểm định.
import type { CompactBar } from "../../../hooks/usePatterns";
import { CANDLE_LABEL, candleAt, type ConfluenceSignal } from "../patterns/candleConfluence";
import type { CupGeometry } from "./cupGeometry";

const fmt = (v: number) => Math.round(v).toLocaleString("vi-VN");

function avgVol(bars: readonly CompactBar[], k: number, n = 20): number {
  let s = 0, m = 0;
  for (let j = Math.max(0, k - n); j < k; j++) { s += bars[j][5]; m++; }
  return m ? s / m : 0;
}
function atr(bars: readonly CompactBar[], k: number, n = 14): number {
  let s = 0, m = 0;
  for (let j = Math.max(1, k - n + 1); j <= k; j++) { const pc = bars[j - 1][4]; s += Math.max(bars[j][2] - bars[j][3], Math.abs(bars[j][2] - pc), Math.abs(bars[j][3] - pc)); m++; }
  return m ? s / m : 0;
}

export function cupConfluence(cup: CupGeometry, bars: readonly CompactBar[], { max = 3, gap = 3, volMin = 1.2 } = {}): ConfluenceSignal[] {
  const at = new Map(bars.map((b, i) => [b[0], i]));
  const out: ConfluenceSignal[] = [];
  const push = (k: number, where: ConfluenceSignal["where"], level: string, levelPrice: number, needVol: boolean) => {
    const c = candleAt(bars, k);
    if (!c || c.direction !== "bull") return;
    if (needVol) { const a = avgVol(bars, k); if (!(a > 0 && bars[k][5] >= volMin * a)) return; }
    if (out.some((s) => Math.abs((at.get(s.date) ?? -99) - k) < gap)) return;
    out.push({ date: bars[k][0], price: bars[k][3], high: bars[k][2], low: bars[k][3], kind: c.kind, direction: "bull", label: CANDLE_LABEL[c.kind][0], level, levelPrice, where });
  };
  const hl = cup.handleLow ? at.get(cup.handleLow.date) : undefined;
  if (hl != null && cup.handleLow) for (const k of [hl, hl + 1, hl - 1]) if (k > 0 && k < bars.length) push(k, "pivot", `Đáy tay cầm ${fmt(cup.handleLow.price)}`, cup.handleLow.price, false);
  const bo = cup.breakout ? at.get(cup.breakout.date) : undefined;
  if (bo != null) {
    for (const k of [bo, bo + 1, bo - 1]) if (k > 0 && k < bars.length) push(k, "breakout", `Pivot ${fmt(cup.pivot)}`, cup.pivot, true);
    for (let k = bo + 2; k < bars.length && out.length < max; k++) {
      const tol = Math.max(0.5 * atr(bars, k), cup.pivot * 0.005);
      if (Math.abs(bars[k][3] - cup.pivot) <= tol) push(k, "retest", `Kiểm định pivot ${fmt(cup.pivot)}`, cup.pivot, false);
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date)).slice(0, max);
}
