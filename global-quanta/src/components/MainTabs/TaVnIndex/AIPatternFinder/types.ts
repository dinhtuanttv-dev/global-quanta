import type { AnalogFan, FanTarget } from "./fan";
import type { MarketFeatures } from "../../../../hooks/useMarketFeatures";

export const names: Record<string, string> = {
  vcp: "VCP",
  up: "Xu hướng tăng",
  breakout: "Phá vỡ",
  cup: "Cốc tay cầm",
  double: "Hai đáy",
  flag: "Cờ tăng",
  recovery: "Hồi chữ V",
  round: "Đáy tròn",
  shoulders: "Vai đầu vai",
  down: "Xu hướng giảm",
};
/** Mẫu hướng giảm: nhãn bối cảnh so theo chiều giảm. */
export const BEAR = ["shoulders", "down"];
export const labels: Record<string, string> = {
  C10: "Giá > EMA10",
  C20: "Giá > EMA20",
  C50: "Giá > EMA50",
  C200: "Giá > EMA200",
  "10>20": "EMA10 > EMA20",
  "20>50": "EMA20 > EMA50",
  "50>200": "EMA50 > EMA200",
  rising: "EMA20 đang tăng",
  retest: "Chạm lại EMA20",
  cross: "Cắt lên EMA20",
  near: "Cách EMA20 ≤ 2%",
  cluster: "EMA 10/20/50 chụm ≤ 3%",
  rvol: "Khối lượng ≥ 1,5 lần TB20",
  rsi: "RSI14 (TB đơn) > 50",
  obv: "OBV 20 phiên tăng",
  cmf: "CMF20 dương",
  roc: "Giá cao hơn 20 phiên trước",
  liquid: "GTGD trung vị 20 phiên ≥ 5 tỷ",
};
export type ProOptions = { multiScale?: boolean; volumeWeight?: number; radar?: boolean };
export type Query = {
  proOptions?: ProOptions;
  window: number;
  min: number;
  where: string;
  mode: string;
  logic: string;
  filters: string[];
  scope: string[] | null;
  preset?: string;
  series?: number[];
  symbol?: string;
  from?: string;
  to?: string;
};
export type Hit = {
  coiling?: { state: string; coilingScore: number } | null;
  microFlags?: string[];
  matchedWindow?: number;
  volScore?: number | null;
  volumeSlope?: number | null;
  excess5?: number | null;
  excess10?: number | null;
  excess20?: number | null;
  excess60?: number | null;
  fallbackDates?: string[];
  name?: string;
  before?: number[];
  symbol: string;
  exchange: string;
  sector: string;
  price: number;
  change: number;
  /** Giá đóng cửa phiên gần nhất trong kho (khác `price` khi mẫu đã kết thúc từ trước). */
  last?: number;
  rs?: number | null;
  value20?: number | null;
  /** Chỉ có khi mẫu kết thúc đúng phiên chốt. */
  fan?: AnalogFan;
  score: number;
  parts: Record<string, number | null>;
  checks: Record<string, string>;
  depths: number[];
  reasons: string[];
  start: string;
  end: string;
  bars: number[][];
  after: number[];
  future: ({ h: number; ret: number; mae: number; mfe: number } | null)[];
};
export type Result = {
  sourceFan?: AnalogFan | null;
  fanFound?: number;
  fanNeed?: number;
  beatVniRate?: Record<number, number | null>;
  baseRate?: Record<number, number | null>;
  sampleSize?: Record<number, number>;
  volumeIgnored?: boolean;
  template: number[];
  asOf: string;
  target?: string;
  pending?: string[];
  unsupported?: string[];
  total: number;
  skipped: number;
  scanned: number;
  near: boolean;
  rows: Hit[];
  sourceEnd?: string;
  version: string;
};
export type Saved = {
  baseline?: boolean;
  pending?: number;
  sourceEnd?: string;
  attempt?: string;
  id: string;
  name: string;
  query: Query;
  watch: boolean;
  asOf?: string;
  events?: { symbol: string; type: string }[];
};
export type Props = {
  source?: { symbol: string };
  features: MarketFeatures;
  open: (s: string, h: { start: string; end: string; label: string; fan?: FanTarget }) => void;
  vision: (s: string) => void;
  visible: boolean;
};
export const initial: Query = {
  preset: "vcp",
  window: 63,
  min: 65,
  where: "now",
  mode: "original",
  logic: "all",
  filters: [],
  scope: null,
};
/** Đọc mẫu dán từ bộ nhớ tạm. Ném lỗi khi sai dạng hoặc dùng chế độ đang tắt. */
export function parseShared(text: string, f: MarketFeatures): Query {
  if (text.length > 24000) throw Error();
  const a = JSON.parse(text);
  const pro = a.proOptions;
  if (
    pro !== undefined &&
    (!f.finderAdvanced ||
      !pro ||
      typeof pro !== "object" ||
      Array.isArray(pro) ||
      Object.entries(pro).some(([k, v]) =>
        k === "volumeWeight"
          ? typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1
          : !["radar", "multiScale"].includes(k) || typeof v !== "boolean",
      ))
  )
    throw Error();
  const { window, min, where, mode, logic, filters, preset, symbol, from, to, series } = a;
  const own = (o: object, k: unknown) => typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k);
  if (
    ![21, 63, 126, 252].includes(window) ||
    !Number.isFinite(min) ||
    min < 0 ||
    min > 100 ||
    !["now", "history"].includes(where) ||
    !["original", "advanced"].includes(mode) ||
    !["any", "all"].includes(logic) ||
    (where === "history" && !f.finderHistory) ||
    (mode === "advanced" && !f.finderAdvanced) ||
    !Array.isArray(filters) ||
    filters.length > 18 ||
    !filters.every((v) => own(labels, v)) ||
    [preset, symbol, series].filter((v) => v != null).length !== 1 ||
    (preset != null && !own(names, preset)) ||
    (symbol != null && (typeof symbol !== "string" || !/^[A-Z][A-Z0-9]{2}$/.test(symbol))) ||
    [from, to].some((v) => v != null && (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v))) ||
    (series != null &&
      (!Array.isArray(series) ||
        series.length < 3 ||
        series.length > 512 ||
        !series.every((v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1) ||
        Math.max(...series) === Math.min(...series)))
  )
    throw Error();
  return { proOptions: pro, window, min, where, mode, logic, filters, preset, symbol, from, to, series, scope: null };
}
