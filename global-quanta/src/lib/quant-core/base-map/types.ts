// @gq/quant-core · Nền giá (base-map) — hợp đồng dữ liệu. Bộ tính (engine.ts) trả BaseMapDoc; lớp vẽ (chart/baseMapScene.ts) và bảng chỉ ĐỌC tài liệu này.
// Mọi giá trị tại nến t chỉ dùng bars[0..t]. Công thức suy ra từ một ảnh mẫu (MRNA 18/12/2026), CHƯA phải công thức gốc và CHƯA kiểm định.
import type { Stage4 } from "../mtf3/structure";

export type BmTf = "D" | "W";

export interface BmConfig {
  /** Giai đoạn: SMA `stageMa`, độ dốc % so với `slopeLen` nến trước. */
  stageMa: number; slopeLen: number; slopeUpPct: number; slopeDownPct: number;
  /** Đang GĐ2/3 mà MA còn dốc lên: giữ GĐ2 khi đóng cửa > `stage2HoldRatio` × MA. */
  stage2HoldRatio: number;
  /** Số nến của một tuần (Ngày 5, Tuần 1) — mọi ngưỡng "tuần" nhân với số này. */
  weekBars: number;
  minWeeks: number; /** Nền nông ngắn hơn số này chỉ gọi là "Pivot". */ nameMinWeeks: number; maxDepthPct: number;
  volAvg: number; hvRatio: number;
  atrLen: number; stopAtrK: number;
  targetPcts: readonly [number, number];
  /** null = khung này không tính LCP (khung Tuần chiếu LCP của khung Ngày). */
  lcp: { periods: readonly [number, number, number]; maxSpreadPct: number; minGapBars: number } | null;
  /** Đỉnh / đáy quan trọng: số nến mỗi bên (biết muộn đúng `pivotSide` nến). */
  pivotSide: number;
  zigzagAtrK: number; vcpRatio: number; vcpMinLegs: number;
  wBottom: { tolPct: number; minGapBars: number; reboundPct: number };
  rtBars: number;
  hl52Bars: number;
  ipo: { maxAgeBars: number; minBars: number; maxDepthPct: number; shortBars: number; maxDepthShortPct: number; minRunUpPct: number };
  ma: { fast: number; mid: number; long: number };
  /** |mở cửa / đóng cửa trước − 1| vượt mức này -> nghi giá chưa điều chỉnh (khi không biết biên độ sàn). */
  gapSuspectPct: number;
}
export type BmConfigPatch = { [K in keyof BmConfig]?: BmConfig[K] };

export interface BaseMapOptions {
  tf: BmTf;
  config?: BmConfigPatch;
  /** false = nến cuối CHƯA đóng (phiên đang chạy, tuần chưa hết): mọi tín hiệu tại nến đó mang provisional = true. Mặc định true. */
  lastClosed?: boolean;
  /** Cơ sở giá do Gateway báo (VD "ADJUSTED_CUMULATIVE"); null / undefined = không rõ. */
  priceBasis?: string | null;
  /** Biên độ ngày của sàn, % (HOSE 7, HNX 10). Có biên độ thì chỗ hở vượt biên độ + 2 điểm % làm nền đi qua bị nghi, kể cả khi Gateway báo giá đã điều chỉnh. KHÔNG truyền cho UPCoM: giá tham chiếu ở đó là bình quân phiên trước nên hở so với đóng cửa có thể vượt biên độ hợp lệ. */
  dailyLimitPct?: number | null;
  /** Mã đổi sàn giữa chuỗi (HNX -> HOSE 28/12/2026): biên độ (%) của các phiên TRƯỚC ngày `until`. Chỉ có tác dụng khi có `dailyLimitPct`. */
  dailyLimitBefore?: { until: string; pct: number } | null;
  /** Ngày niêm yết nếu biết; cần để vẽ nền IPO. null = không xét nền IPO (không đoán từ nến đầu của chuỗi). */
  listingDate?: string | null;
  /** Giai đoạn tính sẵn ở nơi khác (VD MTF v3), dài đúng bằng bars — dùng thay quy tắc MA của module này. */
  stages?: readonly Stage4[] | null;
}

export interface BmLeg { hiIndex: number; hiDate: string; hi: number; loIndex: number; loDate: string; lo: number; depthPct: number; open: boolean }
export interface BmTarget { pct: number; price: number; hitIndex: number | null; hitDate: string | null }
export interface BmBase {
  id: string;
  kind: "base" | "ipo";
  startIndex: number; startDate: string;
  /** Nến phá vỡ; null = nền đang hình thành. */
  endIndex: number | null; endDate: string | null;
  /** Nến đầu tiên mà nền đủ dài để được gọi là nền (trước đó người xem chưa thể biết). */
  knownIndex: number; knownDate: string;
  pivot: number; low: number; lowDate: string; depthPct: number; bars: number; weeks: number;
  /** short = nền NÔNG: không nến nào có đáy dưới TB trung hạn. */ short: boolean; named: boolean; number: number | null;
  /** "Nền 3 · 5 tuần · 32%", "Nền 1 (nông)", "Pivot (nông)", "Nền IPO …" — lớp vẽ dùng nguyên văn. */
  label: string;
  volRatio: number | null; hv: boolean | null;
  provisional: boolean; suspect: boolean;
  legs: BmLeg[]; vcp: boolean; vcpTail: number;
  wBottom: { lo1Index: number; lo1Date: string; midIndex: number; midDate: string; lo2Index: number; lo2Date: string } | null;
  rt: { index: number; fromDate: string; toDate: string; price: number; rangePct: number } | null;
  targets: BmTarget[];
}
export interface BmStageSegment { stage: Stage4; from: string; to: string; bars: number }
export interface BmKeyLevel { index: number; date: string; confirmedDate: string; price: number; kind: "H" | "L"; brokenDate: string | null }
export type BmEvent =
  | { type: "stage"; index: number; date: string; from: Stage4; to: Stage4; provisional: boolean }
  | { type: "breakout"; index: number; date: string; baseId: string; hv: boolean | null; provisional: boolean }
  | { type: "target"; index: number; date: string; baseId: string; pct: number; provisional: boolean }
  | { type: "lcp"; index: number; date: string; spreadPct: number; provisional: boolean }
  | { type: "stop"; index: number; date: string; level: number; provisional: boolean };
export type BmWarningCode = "SHORT_HISTORY" | "NO_52W" | "PRICE_GAP" | "BASIS_UNKNOWN" | "LAST_BAR_OPEN" | "BAD_BARS" | "NO_VOLUME" | "UNSORTED" | "EMPTY";
export interface BmWarning { code: BmWarningCode; text: string; dates?: string[] }

export interface BaseMapDoc {
  version: string; tf: BmTf; asOf: string | null; lastClosed: boolean;
  config: BmConfig;
  /** Nến đã lọc và dùng để tính — mọi index trong tài liệu trỏ vào mảng ngày này. */
  dates: string[];
  warnings: BmWarning[];
  stage: { source: "ma" | "external"; series: Stage4[]; now: Stage4; since: string | null; segments: BmStageSegment[] };
  lines: { fast: (number | null)[]; mid: (number | null)[]; stage: (number | null)[]; long: (number | null)[]; stageRising: (boolean | null)[] };
  bases: BmBase[];
  current: BmBase | null;
  /** Nền IPO đang hình thành CÙNG LÚC với một nền thường khác điểm đầu (khi đó `current` là nền thường); còn lại null. */
  currentIpo?: BmBase | null;
  lcp: { index: number; date: string; spreadPct: number; provisional: boolean }[];
  stop: { series: (number | null)[]; now: number | null; pct: number | null; hits: number };
  hl52: { hi: number; hiDate: string; hiPct: number; lo: number; loDate: string; loPct: number; full: boolean } | null;
  keyLevels: BmKeyLevel[];
  /** Đường cổ đáy W đã vượt, từ đỉnh giữa tới phiên đóng cửa vượt. */
  necks: { lo1Date: string; midDate: string; lo2Date: string; price: number; endIndex: number; endDate: string; provisional: boolean }[];
  metrics: { close: number | null; atrPct: number | null; midPct: number | null; atrMultiple: number | null };
  events: BmEvent[];
}
