// IH5: dữ liệu giả cho test giao diện Vai đầu vai ngược (không phải test).
import type { OhlcvBar } from "../types";
import type { IhsGeometry, IhsResult } from "./ihsTypes";

const day = (i: number) => new Date(Date.UTC(2026, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
/** 160 nến: vai trái đáy 90 (phiên 40), đầu 80 (phiên 70), vai phải 90 (phiên 100), đường cổ 100, phá vỡ 103,5 phiên 120. */
export function ihsBars(): OhlcvBar[] {
  const leg = (a: number, b: number, n: number) => Array.from({ length: n }, (_, k) => a + ((b - a) * (k + 1)) / n);
  const closes = [...Array(30).fill(100), ...leg(100, 90, 10), ...leg(90, 100, 15), ...leg(100, 80, 15), ...leg(80, 100, 15), ...leg(100, 90, 15), ...leg(90, 100, 19), 103.5, ...Array(39).fill(104)];
  return closes.map((c, i) => ({ date: day(i), open: i ? closes[i - 1] : c, high: Math.max(c, i ? closes[i - 1] : c) + 0.3, low: Math.min(c, i ? closes[i - 1] : c) - 0.3, close: c, volume: i === 120 ? 3e6 : 1e6 }));
}
const pt = (i: number, price: number) => ({ date: day(i), price, idx: i });
export function ihsGeometry(over: Partial<IhsGeometry> = {}): IhsGeometry {
  return {
    engine: "ihs-1.0.0", status: "BREAKOUT", statusLabel: "Phá vỡ", label: "Mô tả, chưa kiểm định", kind: "CONTINUATION", kindLabel: "Tiếp diễn",
    variant: "SIMPLE", rsShape: null, level: "mid",
    leftShoulder: pt(40, 90), neckA: pt(55, 100), head: pt(70, 80), neckB: pt(85, 100), rightShoulder: pt(100, 90),
    neckline: { from: pt(30, 100), to: pt(120, 100), flat: true, slopePct: 0, touches: [pt(55, 100), pt(85, 100)] },
    headDepthPct: 20, patternBars: 70, months: 3, timeRatio: 1, caption: "", neck: 100, trigger: 103, buyZoneTop: 108.15, target: 120,
    stops: { type2: 100, type3: 99, type3Date: day(118), type3Fallback: false, type4: 90 }, targetBars: 60,
    stages: [{ n: 1, key: "left", label: "Vai trái", from: day(30), to: day(55) }, { n: 2, key: "head", label: "Đầu", from: day(55), to: day(85) }, { n: 3, key: "right", label: "Vai phải", from: day(85), to: day(120) }],
    breakout: { date: day(120), idx: 120, close: 103.5, volRatio: 3 },
    checklist: [{ key: "neckTouches", label: "Đường cổ ≥ 2 lần chạm", norm: "≥ 2", ok: true, value: 2 }],
    std: 100, daysSinceBreakout: 0,
    ...over,
  };
}
export function ihsResult(ticker = "DGC", over: Partial<IhsGeometry> = {}): IhsResult {
  const g = ihsGeometry(over);
  return {
    ticker, name: "Hoá chất Đức Giang", sector: "Hoá chất", status: g.status, statusLabel: g.statusLabel, date: day(120), kind: g.kind, variant: g.variant,
    metrics: { score: 80, std: g.std, close: 103.5, neck: 100, trigger: 103, headDepthPct: 20, patternBars: 70, volRatio: 3 },
    ihs: g, liquidity: { price: 103.5, avgValue20: 12e9 },
  };
}
