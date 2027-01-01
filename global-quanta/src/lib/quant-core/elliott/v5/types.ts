// Elliott Pro v5 · EV1 — kiểu dữ liệu của "Bản đồ cấu trúc sóng" (docs/elliott-pro-v5/04_DAC_TA.md §4).
//   Cấu trúc tham chiếu pivot theo NGÀY + giá (không theo chỉ số nến) để lưu được trên Gateway và dùng lại khi cửa sổ nến đổi.
import type { Degree, Token } from "../eval/gold";
import type { PatternTag } from "../patterns";
import type { EwScenario, ScenarioState } from "../v3/scenarios";

export const ELLIOTT_V5_VERSION = "ew-v5.0";

export interface Pt { time: string; price: number }
export type StructKind = "motive" | "corrective" | "leg";

/** Một nút cấu trúc (sóng), lồng theo bậc. `label` = nhãn trong cấu trúc cha (VD "(3)", "iv"); `token` = ký hiệu chuẩn. */
export interface StructNode {
  level: number;
  degree: Degree;
  kind: StructKind;
  pattern: PatternTag | null;
  label: string;
  token: Token | null;
  dir: 1 | -1;
  start: Pt;
  end: Pt;
  complete: boolean;
  /** Điểm cuối là pivot CHƯA xác nhận (EW-51). Chỉ có khi đúng; vắng = đã xác nhận hoặc không rõ. */
  provisional?: true;
  children: StructNode[];
}

export type CountSource = "engine" | "user";
export type CountStatus = "developing" | "finished" | "stretched" | "invalidated" | "archived";

export interface HardLevel { price: number; side: "below" | "above"; text: string; /** Chạm đúng mức cũng là sai (EW-55); bỏ trống = phải vượt qua. */ touch?: true }

export type ProjForm = "straight" | "impulse" | "diagonal" | "zigzag" | "flat" | "triangle";
export interface ProjStep {
  wave: Token;
  form: ProjForm;
  end: { kind: "ratio"; ratio: number } | { kind: "price"; price: number };
  price: number;
  /** Tỉ lệ tương ứng với mức giá (để so với dải VN). */
  ratio: number;
  band: { kind: string; p25: number; p75: number; n: number; coverage: number | null } | null;
}
export interface Projection {
  id: string; createdAt: string; source: CountSource; visible: boolean;
  /** Cấu trúc đang làm việc (bậc + điểm đầu) — ngày của điểm đầu. */
  workStart: string;
  steps: ProjStep[];
  // I-2 (tệp 07 §4.2): cùng vòng đời ew-scn-1.0 — kích hoạt theo GIÁ ĐÓNG CỬA, mục tiêu / vô hiệu theo cao / thấp.
  trigger: { price: number } | null;
  invalidation: HardLevel | null;
  state: ScenarioState;
  ledger?: { loggedAt: string; triggerPrice: number | null; outcome: "hit" | "invalid" | "open" | null };
}

export interface WaveCount {
  id: string;
  symbol: string;
  frame: "D";
  source: CountSource;
  title: string;
  rootDegree: Degree;
  structure: StructNode;
  createdAt: string;
  keptAt: string;
  status: CountStatus;
  statusReason?: string;
  rank: number | null;
  /** EW-59: điểm khớp hình dạng của bộ đếm v5.3, chỉ để nói hai cách đếm có gần ngang nhau không. */
  score?: number;
  pinned: boolean;
  hardInvalidation: HardLevel | null;
  projections: Projection[];
}

/** Kịch bản ew-scn-1.0 của một cách đếm, kèm trạng thái vòng đời đã tính (I-1). */
export interface CountScenario { countId: string; scenario: EwScenario; state: ScenarioState; triggerPrice: number | null }
