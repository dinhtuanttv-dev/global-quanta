// @gq/quant-core · Cổng 0 v0.4 — đỉnh / đáy swing fractal SWING_K (mục 7.4): nến i là đỉnh khi cao hơn SWING_K nến bên trái và không
// thấp hơn SWING_K nến bên phải; chỉ BIẾT tại nến i + SWING_K (confirmedIndex). Khi tính lịch sử chỉ dùng swing đã biết tại thời điểm đó.
import type { Bar, SwingPoint } from "./types";

export function fractalSwings(bars: Bar[], k: number): SwingPoint[] {
  const out: SwingPoint[] = [];
  for (let i = k; i + k < bars.length; i++) {
    let hi = true, lo = true;
    for (let j = 1; j <= k; j++) {
      if (!(bars[i].high > bars[i - j].high && bars[i].high >= bars[i + j].high)) hi = false;
      if (!(bars[i].low < bars[i - j].low && bars[i].low <= bars[i + j].low)) lo = false;
    }
    if (hi) out.push({ kind: "H", index: i, confirmedIndex: i + k, price: bars[i].high });
    if (lo) out.push({ kind: "L", index: i, confirmedIndex: i + k, price: bars[i].low });
  }
  return out.sort((a, b) => a.confirmedIndex - b.confirmedIndex || a.index - b.index);
}

/** Đỉnh / đáy swing gần nhất đã biết tại nến t (theo nến cực trị mới nhất). */
export function lastKnown(sw: readonly SwingPoint[], t: number, kind: "H" | "L"): SwingPoint | null {
  let best: SwingPoint | null = null;
  for (const s of sw) {
    if (s.confirmedIndex > t) break;
    if (s.kind === kind && (!best || s.index > best.index)) best = s;
  }
  return best;
}

/** Mọi swing đã biết tại t (giữ thứ tự theo nến cực trị). */
export function knownAt(sw: readonly SwingPoint[], t: number): SwingPoint[] {
  return sw.filter((s) => s.confirmedIndex <= t).sort((a, b) => a.index - b.index);
}
