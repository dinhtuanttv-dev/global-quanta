// @gq/quant-core · Nhật ký giao dịch (J2, 13/12/2026) — kiểu dữ liệu dùng chung giữa lõi tính, API và giao diện.
// Giá tính bằng ĐỒNG / cổ phiếu (95.500 chứ không phải 95,5). Ngày dạng YYYY-MM-DD theo giờ Việt Nam.

export type Side = "B" | "S";
export type FillSource = "csv" | "manual" | "vps";

/** Một lệnh khớp (một dòng trong sổ lệnh của công ty chứng khoán). */
export interface Fill {
  id: string;
  ticker: string;
  side: Side;
  date: string;
  time?: string | null;
  qty: number;
  price: number;
  /** Phí môi giới thực trả (đồng). null = file không có -> ước theo feeRate (nếu đã nhập) và đánh dấu "ước". */
  fee: number | null;
  /** Thuế bán (đồng). null = ước theo taxRate (0,1% giá trị bán). */
  tax: number | null;
  /** Giá cắt lỗ dự kiến khi vào lệnh — định nghĩa 1R. Không có -> không tính R (không tự giả định 7%). */
  stop: number | null;
  orderNo?: string | null;
  setup?: string | null;
  note?: string | null;
  tags?: string[];
  source?: FillSource;
}

export interface JournalRules {
  requireStop: boolean;
  /** Rủi ro tối đa mỗi lệnh / vốn (0,02 = 2%). */
  maxRiskPct: number;
  maxOpenPositions: number;
  /** Không mua thêm khi giá thấp hơn giá vốn bình quân của vị thế (bình quân giá xuống). */
  noAveragingDown: boolean;
}

export interface JournalSettings {
  feeRate: number | null;
  taxRate: number;
  capital: number | null;
  rules: JournalRules;
}

export const DEFAULT_JOURNAL_SETTINGS: JournalSettings = Object.freeze({
  feeRate: null, taxRate: 0.001, capital: null,
  rules: Object.freeze({ requireStop: true, maxRiskPct: 0.02, maxOpenPositions: 10, noAveragingDown: true }),
}) as JournalSettings;

export type WarningCode = "T2" | "OVERSELL" | "FEE_ESTIMATED" | "FEE_MISSING" | "TAX_ESTIMATED" | "STOP_ABOVE_ENTRY" | "PRICE_BAND" | "ODD_LOT";

export interface EpisodeWarning { code: WarningCode; fillId?: string; textVi: string }

/** Một vòng giao dịch của một mã: từ lúc vị thế rời 0 đến lúc về lại 0 (hoặc đang mở). */
export interface Episode {
  key: string;
  ticker: string;
  status: "closed" | "open";
  entryDate: string;
  exitDate: string | null;
  fillIds: string[];
  buyQty: number;
  sellQty: number;
  openQty: number;
  avgBuy: number;
  avgSell: number | null;
  /** Giá vốn bình quân (kèm phí mua) của phần còn mở. */
  openCostPerShare: number | null;
  /** Lãi / lỗ đã chốt sau phí và thuế (đồng). */
  realizedPnl: number;
  fees: number;
  taxes: number;
  /** Lãi / lỗ đã chốt / giá vốn (kèm phí) của phần đã bán. */
  returnPct: number | null;
  holdingDays: number | null;
  stop: number | null;
  /** 1R = (giá mua bình quân − cắt lỗ) × KL mua. */
  initialRisk: number | null;
  rMultiple: number | null;
  setup: string | null;
  tags: string[];
  warnings: EpisodeWarning[];
}
