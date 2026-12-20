
/**
 * Hai mô-đun JavaScript thuần dùng chung với Gateway.
 * Khai báo đúng phần giao diện được Trung tâm Thời gian sử dụng.
 * Không thêm export {} ở cấp tệp vì đây là khai báo module môi trường.
 */

declare module "*/backend/src/market/seasonality/monthly.js" {
  export interface MonthlyBar {
    readonly date: string;
    readonly close: number;
    readonly partial?: boolean;
  }

  export interface MonthlyResult {
    returns: Map<string, number>;
    mtd: {
      ym: string;
      r: number;
      from: string;
      to: string;
    } | null;
    firstDate: string | null;
    lastDate: string | null;
  }

  export function monthlyReturns(
    bars: readonly MonthlyBar[],
    options: { asOf: string; minDay?: number },
  ): MonthlyResult;

  export function describe(values: readonly number[]): {
    n: number;
    mean: number | null;
    median: number | null;
    min: number | null;
    max: number | null;
    positive: number;
    positiveCi: [number, number] | null;
  };
}

declare module "*/backend/src/market/flowDefs.js" {
  export type FlowPhase =
    | "PRE"
    | "ATO"
    | "LO"
    | "BREAK"
    | "ATC"
    | "PLO"
    | "AFTER";

  export function phaseOf(
    exchange: string,
    minute: number,
    date?: string | null,
  ): FlowPhase | null;

  export function isAuctionPhase(phase: string): boolean;
}
