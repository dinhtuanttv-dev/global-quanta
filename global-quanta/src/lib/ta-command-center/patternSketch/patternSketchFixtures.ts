// SN5-C (16/12/2026): mẫu tổng hợp cho kiểm thử "bảng bộ lọc = chart" của PatternSketch (CAN SLIM cũ + Base Breakout) —
// nến + dòng kết quả theo đúng dạng KV Gateway (/api/market/strategies/camslim | base-breakout).
import type { OhlcvBar } from "../types";
import type { TechnicalFilterResult, TechnicalFilterStrategy } from "../../../hooks/useTechnicalFilter";

export const day = (i: number) => new Date(Date.UTC(2026, 0, 5) + i * 86_400_000).toISOString().slice(0, 10);
/** 260 phiên: tăng tới 120, cốc 120–200 (đáy 160), tay cầm 200–230, nền chặt 245–259. */
export function sketchBars(): OhlcvBar[] {
  return Array.from({ length: 260 }, (_, i) => {
    const base = i < 120 ? 60 + i * 0.4 : i < 200 ? 108 - 20 * Math.sin(((i - 120) / 80) * Math.PI) : i < 230 ? 108 - 4 * Math.sin(((i - 200) / 30) * Math.PI) : 106 + (i % 4) * 0.5;
    const close = Math.round(base * 100) / 100, open = Math.round((close - (i % 3 === 0 ? 0.6 : -0.4)) * 100) / 100;
    return { date: day(i), open, high: Math.max(open, close) + 0.8, low: Math.min(open, close) - 0.8, close, volume: 1_000_000 + (i % 7) * 50_000 };
  });
}
const plan = { entry: 109, stop: 100, target: 131, riskPct: 8.3, rr: 2.4, buyZoneTop: 114 };
const pattern = {
  status: "SETUP", leftLipIdx: 120, cupLowIdx: 160, rightLipIdx: 200, handleLowIdx: 215,
  leftLipDate: day(120), cupLowDate: day(160), rightLipDate: day(200), handleLowDate: day(215),
  leftLip: 108.8, cupLow: 87.2, rightLip: 108.4, handleLow: 103.2, pivot: 109,
  depthPct: 19.9, handleDepthPct: 4.8, cupBars: 80, handleBars: 30, uShape: true, handleVolDry: true, belowPivotPct: -2.1,
};
const handle = {
  rightLeg: { from: { date: day(160), price: 87.2 }, to: { date: day(200), price: 108.4 } }, retracePct: 24.5,
  fib: [{ ratio: 0.236, price: 103.4 }, { ratio: 0.382, price: 100.3 }],
  wave: { count: "0-1-2-3", points: [{ date: day(160), price: 87.2 }, { date: day(175), price: 97 }, { date: day(183), price: 92 }, { date: day(200), price: 108.4 }], wave4Zone: [{ ratio: 0.382, price: 100.3 }], overlapLimit: 97 },
  abc: { A: { date: day(208), price: 104 }, B: { date: day(211), price: 106.5 }, bRatio: 0.57, cTarget: 102.1 },
  avwap: 101.8, poc: 103, clusters: [{ price: 103.3, low: 102.8, high: 103.8, weight: 3, sources: ["fib", "abc"] }],
  best: { price: 103.3, low: 102.8, high: 103.8, weight: 3, sources: ["fib", "abc"] }, handleAtConfluence: true,
  earlyEntry: { price: 104.2, stop: 101.5, riskPct: 2.6 },
};
const metrics = { score: 72, pivot: 109, close: 106.7 } as Record<string, unknown>;

export const SKETCH_CASES: Record<string, { bars: OhlcvBar[]; result: TechnicalFilterResult; strategy: TechnicalFilterStrategy }> = {
  /** CAN SLIM cũ (chưa có pattern.cup) đầy đủ: tay cầm + hợp lưu + đếm sóng + A-B + mua sớm. */
  camslimFull: { bars: sketchBars(), strategy: "camslim",
    result: { ticker: "ABC", status: "SETUP", date: day(259), plan, pattern, handle, metrics, checks: {} } as unknown as TechnicalFilterResult },
  /** CAN SLIM cũ chưa có tay cầm, không có hợp lưu. */
  camslimBare: { bars: sketchBars(), strategy: "camslim",
    result: { ticker: "ABC", status: "SETUP", date: day(259), plan: { ...plan, buyZoneTop: undefined }, pattern: { ...pattern, handleLow: null, handleLowDate: null, handleLowIdx: null }, handle: null, metrics, checks: {} } as unknown as TechnicalFilterResult },
  /** Base Breakout: hộp nền 10 phiên + POC / VAH, kế hoạch trong metrics. */
  base: { bars: sketchBars(), strategy: "base-breakout",
    result: { ticker: "ABC", status: "BREAKOUT", date: day(259), base: { fromDate: day(248), toDate: day(257), high: 108.3, low: 105.2 },
      metrics: { score: 66, basePivot: 108.3, plan: { entry: 108.8, stop: 104.9, target: 116.6, riskPct: 3.6, rr: 2 }, vp: { poc: 106.4, vah: 107.6, val: 105.6 } }, checks: {} } as unknown as TechnicalFilterResult },
};
