// Dữ liệu mẫu cho kiểm thử Bước 1 (chấm sao, Form-Fit, hội tụ nến) — dạng PatternFull / CompactBar giống Gateway.
import type { CompactBar, PatternFull } from "../../../hooks/usePatterns";

export const day = (i: number) => new Date(Date.UTC(2026, 0, 5) + i * 864e5).toISOString().slice(0, 10);

/** n nến: mặc định đi ngang quanh 100, biên độ 2, KL 1000. */
export function flatBars(n: number, f?: (i: number) => Partial<{ o: number; h: number; l: number; c: number; v: number }>): CompactBar[] {
  return Array.from({ length: n }, (_, i) => {
    const x = { o: 100, h: 101, l: 99, c: 100, v: 1000, ...(f?.(i) ?? {}) };
    return [day(i), x.o, x.h, x.l, x.c, x.v] as CompactBar;
  });
}

export function pattern(over: Partial<PatternFull> = {}): PatternFull {
  return {
    timeframe: "D", type: "SYM_TRIANGLE", label: "Tam giác đối xứng", family: "triangle", familyLabel: "Tam giác", subLabel: null, dir: "bull", role: "continuation", degree: "minor",
    state: "FORMING", stateLabel: "Đang hình thành", score: 70, startDate: day(0), endDate: day(39), width: 40, heightPct: 10,
    levelNow: 104, levelAtBreakout: null, opposite: 96, invalidation: 95,
    breakout: null, pullbackDate: null, failure: null, failLevel: 98, targets: [110, 115], targetsHit: [],
    events: [], points: [], lines: [], apexDate: null, apexBarsAhead: null, curve: null,
    checks: [], barSignals: { warn: [], confirm: [] },
    context: { majorTrend: 1, withTrend: true, counterTrend: false, divergence: false, trianglePosition: null, priorMove: null, priorOk: true },
    plan: null, distancePct: 2,
    ...over,
  };
}
