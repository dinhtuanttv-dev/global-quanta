// Kiểu cho phần dùng chung với trình duyệt (backtest C6 trong src/lib/watchlistPulseBacktest.ts). Chỉ khai báo hàm thuần.
export interface FlowStateMinute {
  minute: number;
  buy: number;
  sell: number;
  unknown: number;
  volume: number;
  close: number | null;
  vwap: number | null;
  cumVolume: number | null;
}
export interface FlowState {
  date: string;
  through: number;
  source: 'LEE_READY' | 'BVC';
  coverage: number;
  vwap: number | null;
  minutes: FlowStateMinute[];
}
export function buildFlowState(p: {
  date: string;
  bars: { date: string; open?: number; high?: number; low?: number; close?: number; volume?: number }[];
  refPrice?: number | null;
  tickFlow?: { date: string; minutes: { minute: number; buy: number; sell: number; unknown: number }[] } | null;
  closedThrough: number;
}): FlowState | null;
