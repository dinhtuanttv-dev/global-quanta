// Kiểu cho phần dùng chung với trình duyệt (backtest C6 trong src/lib/watchlistPulseBacktest.ts). Chỉ khai báo hàm thuần.
export interface DailyBaseline { asOf: string | null; sessions: number; avgVol20: number | null; atr14Pct: number | null }
export interface ExchangeCurve { exchange: string; tickers?: number; f: number[] }
export function dailyBaseline(
  bars: { date: string; high: number; low: number; close: number; volume: number }[],
  opts?: { closedThrough?: string; avgVolN?: number; atrN?: number },
): DailyBaseline;
export function exchangeCurves(
  perTicker: { exchange: string; bars: { date: string; volume: number }[] }[],
  opts?: { closedThrough?: string; minDays?: number; minTickers?: number },
): { HOSE: ExchangeCurve | null; HNX: ExchangeCurve | null; UPCOM: ExchangeCurve | null };
