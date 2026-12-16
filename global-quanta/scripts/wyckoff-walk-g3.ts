// Wyckoff Pro · đi tiến theo thời gian có bối cảnh Tuần (G3d). Tách NGUYÊN VĂN từ wyckoff-g3-eval.ts để G3 (chỉnh)
//   và WY-r2 (kiểm cuối, backend/src/market/wyckoff/WY-r2-prereg.md) dùng CÙNG một hàm.
import { wyckoffPro, type ProContext, type ProParams, type ProResult } from "../src/lib/quant-core/wyckoffPro/engine";
import { weekKey, weekSideFn } from "../src/lib/quant-core/wyckoffPro/dw";
import { EVENT_GROUP, type WyEventType } from "../src/lib/quant-core/wyckoffPro/eval/gold";
import type { Bar } from "../src/lib/quant-core/math";
import type { PredEvent, PredStep, Prediction } from "../src/lib/quant-core/wyckoffPro/eval/score";

type Tf = "D" | "W";
export const SERIES_LIMIT = 750, STEP = { D: 5, W: 2 } as const;
export const GROUP: Record<string, string> = { ...EVENT_GROUP, "SOS-fail": "fail", "SOW-fail": "fail" } as Record<WyEventType | string, string>;

/** Như stepOf (wyckoff-pro-eval): phía chỉ tính từ Phase C. */
export function stepOf(r: ProResult, date: string): PredStep {
  const c = r.current;
  if (!c) return { date, active: false, phase: null, side: null, range: null };
  const sideKnown = c.phase === "C" || c.phase === "D" || c.phase === "E";
  return { date, active: true, phase: c.phase, side: sideKnown ? c.side : null, range: { start: c.start, end: date, support: c.support, resistance: c.resistance } };
}

/** Như walkPro (wyckoff-pro-eval) nhưng cho phép bối cảnh Tuần (G3d): phía Tuần từ một lượt chạy Tuần trên nến đã đóng. */
export function walk(b: Bar[], from: string, until: string, tf: Tf, params: Partial<ProParams>, wk?: { bars: Bar[]; params: Partial<ProParams> }): Prediction {
  const steps: PredStep[] = [];
  const evs = new Map<string, PredEvent>();
  let checked = 0, changed = 0;
  let prev: { start: string | null; keys: Set<string> } | null = null;
  // T-008 #2: mỗi bước chỉ dùng ≤ 750 nến Tuần ĐÃ ĐÓNG trước tuần của bước (như chart), cache theo tuần.
  const wCache = new Map<string, { res: ProResult; bars: Bar[] }>();
  const weekCtx = (d: string) => {
    const key = weekKey(d);
    if (!wCache.has(key)) {
      let k = wk!.bars.length;
      while (k > 0 && weekKey(wk!.bars[k - 1].date) >= key) k--;
      const wb = wk!.bars.slice(Math.max(0, k - SERIES_LIMIT), k);
      wCache.set(key, { res: wyckoffPro(wb, "W", wk!.params), bars: wb });
    }
    return wCache.get(key)!;
  };
  for (let t = 0; t < b.length; t++) {
    if (b[t].date < from || b[t].date > until || (t % STEP[tf] !== 0 && t !== b.length - 1)) continue;
    const lo = Math.max(0, t - SERIES_LIMIT + 1);
    const win = b.slice(lo, t + 1);
    const wc = wk && params.g3Week ? weekCtx(b[t].date) : null;
    const ctx: ProContext = wc ? { weekSide: weekSideFn(wc.res, wc.bars, win) } : {};
    const r = wyckoffPro(win, tf, params, ctx);
    steps.push(stepOf(r, b[t].date));
    const keys = new Set<string>();
    for (const s of r.structures) for (const e of s.events) {
      if (e.confirmedDate > b[t].date) continue;
      const k = `${e.type}|${e.date}`;
      if (s === r.current) keys.add(k);
      if (!evs.has(k) && GROUP[e.type]) evs.set(k, { group: GROUP[e.type], date: e.date });
    }
    const start = r.current?.start ?? null;
    if (prev && start && prev.start === start) { checked += prev.keys.size; for (const k of prev.keys) if (!keys.has(k)) changed++; }
    prev = { start, keys };
  }
  return { steps, events: [...evs.values()], repaint: { checked, changed } };
}
