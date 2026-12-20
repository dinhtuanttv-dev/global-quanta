// T-093 (20/12/2026, docs/reviews/T-093-mtf-nang-cap-chuan-hoa.md) — lớp ĐỐI CHIẾU SÁCH + thị trường Việt Nam cho bảng Cấu trúc MTF.
// Chạy SONG SONG với engine mtf3 (không đổi công thức engine). Mọi thứ ở đây là MÔ TẢ, chưa kiểm định.
import type { OhlcvBar } from "../ta-command-center/types";
import type { Structure3Doc } from "../../hooks/useStructure3";
import type { Mtf3SpaceInput, PreparedBars } from "../ta-command-center/chart/mtf3Space/types";
import type { Venue } from "../price-action/market";

/** ok = đủ; partial = hạn chế; na = chưa có / chưa đo. */
export type QualityLevel = "ok" | "partial" | "na";

/** Ba trục chất lượng giống Trung tâm Thời gian v2. validation: ok = đã kiểm định ĐẠT; partial = đã kiểm định nhưng KHÔNG ĐẠT; na = chưa kiểm định. */
export interface QualityAxes {
  readonly data: QualityLevel;
  readonly sample: QualityLevel;
  readonly validation: QualityLevel;
  readonly dataReason: string;
  readonly sampleReason: string;
  readonly validationReason: string;
}

export type BookTemplateKey = "t1" | "t2" | "t3" | "t4" | "t5" | "t6" | "t7" | "t8";
export interface BookTemplateItem {
  readonly key: BookTemplateKey;
  /** null = chưa đo / thiếu dữ liệu. */
  readonly ok: boolean | null;
  readonly label: string;
  readonly note: string;
  readonly partialWindow?: boolean;
}
export interface BookTemplateResult {
  readonly items: readonly BookTemplateItem[];
  /** Số tiêu chí GIÁ (#1–#7) đạt / đã đánh giá được. #8 (RS IBD) không bao giờ tính. */
  readonly pricePassed: number;
  readonly priceEvaluated: number;
  /** Dốc MA200 ~5 tháng (100 phiên) — tham chiếu phụ cho tiêu chí #3 (sách tr. 102: "tối thiểu 4–5 tháng"). */
  readonly slope5mPct: number | null;
  readonly slope1mPct: number | null;
  readonly windowBars: number;
  readonly partialWindow: boolean;
}

export interface Transition12Item { readonly key: "g1" | "g2" | "g3" | "g4" | "g5" | "g6"; readonly ok: boolean | null; readonly label: string; readonly note: string }
export interface Transition12Result {
  readonly items: readonly Transition12Item[];
  readonly passed: number;
  readonly evaluated: number;
  /** Thoát đáy 52 tuần ≥ 25% (sách tr. 90: 25%–30%). */
  readonly escaped25: boolean | null;
  readonly weeks: number;
}

export interface ClimaxPoint { readonly date: string; readonly ret: number; readonly volRatio: number | null }
export interface ClimaxFlags {
  /** Ngày giảm mạnh nhất kể từ đầu GĐ2 (sách tr. 114). */
  readonly maxDownDay: ClimaxPoint | null;
  /** Tuần giảm mạnh nhất kể từ đầu GĐ2. */
  readonly maxDownWeek: ClimaxPoint | null;
  /** Các phiên giảm ≤ −2% kèm KL ≥ 2× TB50 — tham số MÔ TẢ bổ sung, không phải hằng số sách. */
  readonly highVolDown: readonly ClimaxPoint[];
  /** Các phiên tăng ≥ +2% kèm KL ≥ 3× TB50 (cầu lớn, sách tr. 265) — tham số mô tả bổ sung. */
  readonly bigDemand: readonly ClimaxPoint[];
  readonly since: string | null;
}

export interface RatioRow {
  readonly label: string;
  readonly depthPct: number;
  readonly ratioToPrev: number | null;
  readonly meetsEngine: boolean | null;
  readonly meetsBookHalf: boolean | null;
}

export interface RsPeriod { readonly sessions: number; readonly stock: number | null; readonly bench: number | null; readonly diff: number | null }
export interface RelativeStrength {
  readonly periods: readonly RsPeriod[];
  readonly commonBars: number;
  /** Đường RS = close / VNINDEX nằm trên MA50 của chính nó? */
  readonly rsAboveMa50: boolean | null;
  readonly note: string;
}

export interface VnMarketFlags {
  readonly venue: Venue | null;
  readonly limitPct: number | null;
  /** Số phiên nghi trần/sàn (ước lượng theo prevClose) trong cửa sổ đang xét. */
  readonly limitHitBars: number;
  readonly limitWindow: { readonly from: string | null; readonly to: string | null; readonly bars: number };
  readonly avgValue20: number | null;
  readonly lowLiquidity: boolean;
  readonly maxTwoDayLimitLossPct: number | null;
  readonly crossedExchangeChange: boolean;
  readonly warnings: readonly string[];
}

export interface ExchangePeriodLite { readonly from: string; readonly exchange: string }

export interface Mtf3Answer {
  readonly id: "stage" | "book-tt" | "base" | "pivot" | "align" | "missing";
  readonly title: string;
  readonly text: string;
  readonly n: number;
  readonly basis: string;
  readonly quality: QualityAxes;
  readonly details: readonly string[];
}

export interface Mtf3PanelV2Input {
  readonly doc: Structure3Doc;
  readonly ticker: string;
  readonly dailyBars?: readonly OhlcvBar[];
  readonly dailyPriceBasis?: Mtf3SpaceInput["dailyPriceBasis"];
  readonly replayDate?: string | null;
  readonly benchmarkBars?: readonly OhlcvBar[] | null;
  readonly exchange?: string | null;
  readonly exchangeHistory?: readonly ExchangePeriodLite[];
}

export interface Mtf3PanelV2Model {
  readonly prep: PreparedBars;
  readonly book: BookTemplateResult | null;
  readonly transition: Transition12Result | null;
  readonly climax: ClimaxFlags | null;
  readonly ratiosD: readonly RatioRow[];
  readonly ratiosW: readonly RatioRow[];
  readonly rs: RelativeStrength | null;
  readonly vn: VnMarketFlags;
  readonly answers: readonly Mtf3Answer[];
  readonly basisLabel: string | null;
  readonly validationLine: string;
}
