// @gq/quant-core · Chu kỳ 3D v1.2 — kiểu dữ liệu dùng chung.
import type { Bar } from "../../math";

export type { Bar };

/** 0 = chưa đủ dữ liệu (khởi động), 1–4 = giai đoạn Weinstein, "D" = ngừng giao dịch / huỷ niêm yết. */
export type Stage = 0 | 1 | 2 | 3 | 4 | "D";
export type SubPhase = "1A" | "1B" | "1C" | "2A" | "2B" | "2C" | "3A" | "3B" | "4A" | "4B" | "4C";
/** Góc phần tư trên mặt Y–Z, xoay theo chiều kim đồng hồ như RRG: 1 trên-trái, 2 trên-phải, 3 dưới-phải, 4 dưới-trái; 0 = chưa có. */
export type Quadrant = 0 | 1 | 2 | 3 | 4;
export type Exchange = "HOSE" | "HNX" | "UPCOM";

/** Chuỗi chỉ báo theo NGÀY (cùng độ dài với bars ngày). NaN khi chưa đủ dữ liệu. */
export interface DailySeries {
  ema10: number[]; sma20: number[]; sma50: number[]; sma100: number[]; sma150: number[]; sma200: number[];
  atr14: number[]; volMa50: number[]; vr: number[];
  alignment: number[]; p: number[]; y: number[];
  hi52: number[]; lo52: number[];
  /** Số điều kiện giá của Trend Template đạt (0–7); NaN khi thiếu dữ liệu. */
  tt: number[];
}

/** Một tuần đã gộp, kèm mọi đại lượng v1.2. Tuần cuối có thể chưa đóng (closed=false). */
export interface WeekRow {
  i: number; date: string; closed: boolean;
  /** chỉ số phiên ngày cuối của tuần trong mảng bars ngày */
  dayIndex: number; nDays: number;
  open: number; high: number; low: number; close: number; volume: number;
  ma10w: number; ma30w: number; ma40w: number; atr14w: number;
  /** độ dốc chuẩn hoá MA30w: (MA30w_t − MA30w_{t−4}) / ATR14 tuần */
  s30: number;
  /** Mansfield RS tuần (NaN nếu không có chỉ số so sánh) */
  rs: number;
  /** VR tuần = KL tuần / TB KL 10 tuần (≈ VolMA50 ngày × 5) */
  vrW: number;
  /** VR ngày lớn nhất trong tuần và phiên ứng với nó */
  vrMaxDay: number; vrMaxDayRet: number;
  y: number; z6: number; z13: number; z: number;
  alignment: number; p: number; tt: number;
  hi52: number; lo52: number; ma50: number; ma150: number; ma200: number;
}

export interface RuleCheck { name: string; ok: boolean }
export interface RuleEval { sub: SubPhase; stage: 1 | 2 | 3 | 4; ok: boolean; confidence: number; checks: RuleCheck[] }

export interface StageRow {
  i: number; date: string;
  /** giai đoạn đã xác nhận (2 tuần) */
  stage: Stage;
  /** giai đoạn ứng viên của riêng tuần này (chưa xác nhận) */
  candidate: Stage;
  sub: SubPhase | null;
  /** tỉ lệ điều kiện đạt của quy tắc pha con được chọn (0–1) */
  confidence: number;
  /** cờ: "jump:2→4", "blocked:4→2", "fallback" (không quy tắc nào khớp đủ), "warmup" */
  flags: string[];
  quadrant: Quadrant; quadrantRaw: Quadrant;
}

export type ZoneType = "A" | "R" | "T" | "F";
export type ZoneOutcome = "UP" | "DN" | "HOLD" | "D" | "CENS";

export interface Box3d { yMin: number; yMax: number; zMin: number; zMax: number }

export interface Zone {
  id: string; type: ZoneType;
  /** tuần đầu tiên vùng được nhận ra (chỉ số xác nhận, như confirmedIndex của quant-core): trước tuần này vùng CHƯA tồn tại */
  openedWeek: number;
  startWeek: number; endWeek: number; startDate: string; endDate: string;
  /** biên giá của vùng = cao nhất / thấp nhất của các tuần tạo hộp lúc vùng mở (đóng băng sau đó, để giá không "bò" qua biên) */
  top: number; bottom: number;
  /** râu nến vượt biên mà tuần vẫn đóng trong dải: đáy spring / đỉnh upthrust thấp nhất / cao nhất (NaN nếu chưa có) */
  springLow: number; upthrustHigh: number;
  /** mức kích hoạt phá lên: đỉnh hộp (A/T/F) hoặc pivot = đỉnh nhịp co hẹp cuối (R) */
  pivot: number;
  depth: number; weeks: number;
  /** độ sâu từng nhịp điều chỉnh trong vùng (từ trái sang phải) và cờ co hẹp dần (mỗi nhịp ≤ 0,75 nhịp trước) */
  contractions: number[]; contracting: boolean;
  /** 15 phiên cuối có biên độ ≤ 12% (HG-v1) */
  tight: boolean;
  /** KL 4 tuần gần nhất / KL 26 tuần (< 0,7 = cạn cung) */
  volDry: number;
  box3d: Box3d;
  stageAtStart: Stage; subAtStart: SubPhase | null;
  status: "open" | "broke_up" | "broke_down" | "expired";
  exitWeek: number | null;
}

/** Một dòng sổ ghi tiến: tuần t khi vùng đang mở, kèm đặc trưng và kết cục trong H tuần. */
export interface LedgerRow {
  symbol: string; zoneId: string; type: ZoneType; t: number; date: string;
  /** biên hộp và pivot TẠI tuần t (dùng cho lệnh chờ / dừng lỗ mà không nhìn trước) */
  top: number; bottom: number; pivot: number;
  age: number; depth: number; pos: number; contr: number; volDry: number; rs13: number;
  y: number; z: number; s30: number; d52h: number; regime: 1 | 2 | 3 | 4;
  stage: Stage; quadrant: Quadrant;
  outcome: ZoneOutcome;
  /** số tuần tới kết cục (≤ H) */
  weeksToOutcome: number;
  /** lợi suất từ mở cửa tuần t+1 tới đóng cửa tuần t+H (NaN nếu chưa đủ) */
  fwdRet: number;
}

export interface ScenarioBranch {
  name: string; kind: "forward" | "extend" | "reverse";
  transition: string; trigger: string[]; invalidation: string[];
  /** mức giá kích hoạt / vô hiệu (nếu có) */
  triggerPrice?: number; invalidationPrice?: number;
  /** xác suất từ mô hình đã huấn luyện; undefined khi chưa có mô hình */
  probability?: number;
}

export interface Scenario { checkpoint: string; zoneId?: string; branches: ScenarioBranch[] }
