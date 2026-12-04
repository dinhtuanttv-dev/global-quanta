// Wyckoff Pro · thư viện CẤU TRÚC MẪU (sơ đồ chuẩn) + nhận dạng "cấu trúc engine gần mẫu nào" — CHỈ MÔ TẢ.
//   Nguồn khái niệm: sơ đồ tích luỹ / phân phối #1 và #2 (Pruden, "The Three Skills of Top Trading"; Wyckoff Analytics),
//   "Anatomy of a Trading Range" (Jim Forte, MTA Journal 1994), các biến thể tái tích luỹ / tái phân phối thường gặp.
//   Ở đây chỉ lưu CHUỖI SỰ KIỆN + PHA + MỨC GIÁ TƯƠNG ĐỐI (0 = hỗ trợ, 1 = kháng cự), không lưu hình ảnh.
//   Dùng cho: nhãn "gần mẫu …" trên lớp chart Wyckoff Pro; bộ lọc Smart Note theo mẫu (bước sau, docs/wyckoff-pro/19 §5).
//   KHÔNG phải tín hiệu: WY-r1 không đạt (docs/wyckoff-pro/18). Ngay bộ nhãn chuẩn chỉ 4–6% cấu trúc đủ chuỗi như sơ đồ.
import type { ProEventType, ProKind, ProPhase, ProSide, ProStructure } from "./engine";

export type SchematicId = "acc-1" | "acc-2" | "dist-1" | "dist-2" | "reacc-1" | "reacc-2" | "reacc-3" | "reacc-4" | "redist-1";

/** Sự kiện trong sơ đồ chưa có trong từ vựng engine wy-pro-1.0 (chỉ để vẽ mẫu / phát triển sau). */
export type SchematicOnlyEvent = "PS" | "PSY" | "Creek" | "JAC" | "BU" | "Local-SC";

export interface SchematicStep {
  /** Tên sự kiện: trùng tên engine khi engine nhận ra được; ngược lại là sự kiện chỉ có trong sơ đồ. */
  type: ProEventType | SchematicOnlyEvent;
  /** Nhãn hiển thị như trên sơ đồ (VD "SOW trong B" — engine gọi là ST-B). */
  label: string;
  phase: ProPhase;
  /** Mức giá tương đối trong range: 0 = hỗ trợ, 1 = kháng cự (có thể < 0 / > 1 khi vượt biên). */
  level: number;
  /** Không bắt buộc để coi là "khớp mẫu" (VD ST trong B, UA). */
  optional?: boolean;
}

export interface SchematicTemplate {
  id: SchematicId;
  name: string;
  short: string;
  kind: Exclude<ProKind, "undetermined">;
  side: Exclude<ProSide, null>;
  /** #1 có Spring / UTAD; #2 không. */
  schematic: 1 | 2;
  /** Xu hướng TRƯỚC điểm dừng mà engine dùng để mở cấu trúc ("down" = climax ở đáy). */
  stopped: "down" | "up";
  steps: SchematicStep[];
  note: string;
}

const s = (type: SchematicStep["type"], label: string, phase: ProPhase, level: number, optional?: boolean): SchematicStep =>
  ({ type, label, phase, level, ...(optional ? { optional } : {}) });

export const WYCKOFF_SCHEMATICS: readonly SchematicTemplate[] = [
  {
    id: "acc-1", name: "Tích luỹ #1 (có Spring)", short: "Tích luỹ #1", kind: "accumulation", side: "long", schematic: 1, stopped: "down",
    steps: [s("PS", "PS", "A", 0.15), s("SC", "SC", "A", 0), s("AR", "AR", "A", 1), s("ST", "ST", "A", 0.08),
      s("UA", "UA trong B", "B", 1.05, true), s("ST-B", "ST trong B", "B", -0.04, true), s("Spring", "Spring", "C", -0.12),
      s("Test", "Test", "C", 0.05, true), s("Creek", "Creek", "D", 0.85), s("SOS", "SOS", "D", 1.12), s("LPS", "LPS", "D", 0.9),
      s("BU", "BU/LPS", "E", 1.02, true)],
    note: "Sau nhịp giảm: SC → AR → ST tạo range; Phase B kéo dài; Spring thủng hỗ trợ rồi đóng cửa lại trong range; SOS vượt kháng cự, LPS kiểm lại.",
  },
  {
    id: "acc-2", name: "Tích luỹ #2 (không Spring)", short: "Tích luỹ #2", kind: "accumulation", side: "long", schematic: 2, stopped: "down",
    steps: [s("PS", "PS", "A", 0.2), s("SC", "SC", "A", 0), s("AR", "AR", "A", 1), s("ST", "ST", "A", 0.1),
      s("ST-B", "ST trong B (đáy thấp hơn)", "B", -0.08, true), s("UA", "UA trong B", "B", 1.06, true),
      s("LPS", "LPS (Phase C, đáy cao dần)", "C", 0.25, true), s("SOS", "SOS", "D", 1.1), s("LPS", "BU/LPS", "D", 0.95)],
    note: "Không có Spring: Phase C là LPS với đáy cao dần; SOS vượt kháng cự, BU/LPS kiểm lại biên trên.",
  },
  {
    id: "dist-1", name: "Phân phối #1 (có UTAD)", short: "Phân phối #1", kind: "distribution", side: "short", schematic: 1, stopped: "up",
    steps: [s("PSY", "PSY", "A", 0.85), s("BC", "BC", "A", 1), s("AR", "AR", "A", 0), s("ST", "ST", "A", 0.92),
      s("ST-B", "SOW trong B", "B", -0.05, true), s("UT", "UT trong B", "B", 1.06, true), s("UTAD", "UTAD", "C", 1.12),
      s("LPSY", "LPSY", "D", 0.45, true), s("SOW", "SOW", "D", -0.1), s("LPSY", "LPSY", "D", 0.05)],
    note: "Sau nhịp tăng: BC → AR → ST tạo range; UTAD vượt kháng cự rồi đóng cửa lại trong range; SOW thủng hỗ trợ, LPSY hồi yếu.",
  },
  {
    id: "dist-2", name: "Phân phối #2 (không UTAD)", short: "Phân phối #2", kind: "distribution", side: "short", schematic: 2, stopped: "up",
    steps: [s("PSY", "PSY", "A", 0.85), s("BC", "BC", "A", 1), s("AR", "AR", "A", 0), s("ST", "ST", "A", 0.92),
      s("ST-B", "SOW trong B", "B", -0.05, true), s("UT", "UT trong B", "B", 1.08, true),
      s("LPSY", "LPSY (Phase C, đỉnh thấp dần)", "C", 0.95, true), s("SOW", "SOW", "D", -0.1), s("LPSY", "LPSY", "D", 0.05)],
    note: "Không có UTAD: Phase C là LPSY đỉnh thấp dần sát kháng cự; SOW thủng hỗ trợ, LPSY hồi yếu dưới biên dưới.",
  },
  {
    id: "reacc-1", name: "Tái tích luỹ · sau phân phối nhỏ (SC địa phương)", short: "Tái tích luỹ (SC địa phương)", kind: "re-accumulation", side: "long", schematic: 2, stopped: "up",
    steps: [s("PSY", "PSY", "A", 0.7), s("BC", "BC", "A", 1), s("AR", "AR", "A", 0.55), s("ST", "ST", "A", 0.95),
      s("Local-SC", "SC địa phương", "B", -0.6), s("ST-B", "Vùng ST", "B", -0.55, true), s("Creek", "Creek", "C", -0.1),
      s("SOS", "Nhảy qua Creek (SOS)", "D", 0.05), s("LPS", "LPS", "D", -0.05), s("SOS", "SOS", "E", 0.6, true)],
    note: "Đỉnh phân phối nhỏ rồi rơi vào SC địa phương, tích luỹ ở mức thấp hơn rồi vượt lên. wy-pro-1.0 tách thành 2 cấu trúc (phân phối nhỏ → tích luỹ).",
  },
  {
    id: "reacc-2", name: "Tái tích luỹ · Shakeout + Spring", short: "Tái tích luỹ (Spring)", kind: "re-accumulation", side: "long", schematic: 1, stopped: "up",
    steps: [s("PSY", "PSY", "A", 0.3), s("BC", "BC", "A", 1), s("AR", "AR", "A", 0.35), s("ST-B", "Shakeout", "B", -0.05),
      s("ST", "Vùng ST", "B", 0.1, true), s("Creek", "Creek", "C", 0.75), s("Spring", "Spring", "C", -0.05),
      s("SOS", "Nhảy qua Creek (SOS)", "D", 1.05), s("LPS", "LPS", "D", 0.95), s("SOS", "SoS", "E", 1.5, true)],
    note: "Nhịp tăng dừng ở BC, rũ bỏ (Shakeout) dưới PSY, đi ngang; Spring cuối range rồi vượt Creek.",
  },
  {
    id: "reacc-3", name: "Tái tích luỹ · Shakeout, không Spring", short: "Tái tích luỹ (không Spring)", kind: "re-accumulation", side: "long", schematic: 2, stopped: "up",
    steps: [s("PSY", "PSY", "A", 0.2), s("BC", "BC", "A", 1), s("AR", "AR", "A", 0.3), s("ST-B", "Shakeout", "B", -0.05, true),
      s("ST", "Vùng ST", "B", 0.1, true), s("Creek", "Creek", "C", 0.7), s("SOS", "Nhảy qua Creek (SOS)", "D", 1.05),
      s("LPS", "LPS", "D", 0.95), s("SOS", "SoS", "E", 1.5, true)],
    note: "Như dạng Spring nhưng không thủng đáy cuối range: đáy cao dần rồi nhảy qua Creek.",
  },
  {
    id: "reacc-4", name: "Tái tích luỹ · SOS trong range, hai bậc", short: "Tái tích luỹ (hai bậc)", kind: "re-accumulation", side: "long", schematic: 2, stopped: "up",
    steps: [s("PSY", "PSY", "A", 0.2), s("BC", "BC", "A", 1), s("AR", "AR", "A", 0.3), s("ST-B", "Shakeout", "B", -0.05, true),
      s("LPS", "LPS", "C", 0.35), s("SOS", "SoS", "D", 1.25), s("LPS", "LPS", "D", 1.05), s("SOS", "SoS", "E", 1.6, true)],
    note: "SOS đầu tiên tạo bậc nghỉ thứ hai ngay trên kháng cự; LPS bậc hai rồi đi tiếp.",
  },
  {
    id: "redist-1", name: "Tái phân phối (sau nhịp giảm)", short: "Tái phân phối", kind: "re-distribution", side: "short", schematic: 2, stopped: "down",
    steps: [s("PS", "PS", "A", 0.4), s("SC", "SC", "A", 0), s("AR", "AR", "A", 1), s("ST", "ST", "B", 0.3),
      s("UA", "UT trong B", "B", 1.03, true), s("LPSY", "LPSY", "C", 0.95, true), s("SOW", "SOW (phá Ice)", "D", -0.1),
      s("LPSY", "LPSY", "D", 0.05, true)],
    note: "Nhịp giảm dừng ở SC, hồi ngang với đỉnh thấp dần rồi phá Ice (đường hỗ trợ) đi tiếp xuống.",
  },
];

/** Bước engine nhận ra được (wy-pro-1.0). */
const ENGINE_EVENTS = new Set<string>(["SC", "BC", "AR", "ST", "ST-B", "UA", "UT", "Spring", "UTAD", "SOS", "SOW", "LPS", "LPSY", "Test"]);
export const isEngineStep = (st: SchematicStep) => ENGINE_EVENTS.has(st.type);

/** Đường giá lý tưởng của mẫu: [x 0..1, mức giá tương đối] — dùng vẽ mẫu thu nhỏ / so khớp đường giá (bước sau). */
export function schematicPath(t: SchematicTemplate): [number, number][] {
  const pre = t.stopped === "down" ? 1.6 : -0.6;
  const pts: [number, number][] = [[0, pre], ...t.steps.map((st, i) => [(i + 1) / (t.steps.length + 1), st.level] as [number, number])];
  pts.push([1, t.side === "long" ? Math.max(1.6, pts[pts.length - 1][1] + 0.4) : Math.min(-0.6, pts[pts.length - 1][1] - 0.4)]);
  return pts;
}

export interface SchematicMatch {
  id: SchematicId;
  name: string;
  short: string;
  /** Số bước BẮT BUỘC (engine nhận ra được) xuất hiện đúng thứ tự trong cấu trúc. */
  matched: number;
  total: number;
  /** matched / total. */
  score: number;
  /** Số bước QUYẾT ĐỊNH (Phase C/D/E, bắt buộc) khớp — 0 = cấu trúc còn ở Phase A/B so với mẫu này. */
  decisive: number;
}

const lcs = (a: string[], b: string[]) => {
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  return dp[a.length][b.length];
};

/**
 * Chuỗi loại sự kiện theo thứ tự nến, sau khi áp sự kiện thất bại: SOS-fail huỷ SOS gần nhất (tương tự SOW / Spring / UTAD),
 * rồi bỏ chính sự kiện thất bại. Dùng chung cho rankSchematics và "Mẫu Wyckoff" (screen.ts) để hai bên luôn khớp nhau.
 */
export function eventSeq(events: ProStructure["events"]): string[] {
  const UNDO: Record<string, string> = { "SOS-fail": "SOS", "SOW-fail": "SOW", "Spring-fail": "Spring", "UT-fail": "UTAD" };
  const seq: string[] = [];
  for (const e of [...events].sort((x, y) => x.index - y.index)) {
    const undo = UNDO[e.type];
    if (undo) { const j = seq.lastIndexOf(undo); if (j >= 0) seq.splice(j, 1); continue; }
    if (!e.type.endsWith("-fail")) seq.push(e.type);
  }
  return seq;
}

/**
 * Xếp hạng mẫu cho một cấu trúc wy-pro (chỉ dùng sự kiện ĐÃ xác nhận, bỏ sự kiện thất bại).
 * Lọc cứng: cùng chiều điểm dừng; nếu cấu trúc đã khẳng định phía / sơ đồ #1-#2 thì mẫu phải cùng phía / cùng số.
 * Điểm = số bước bắt buộc (engine nhận ra được) xuất hiện ĐÚNG THỨ TỰ / tổng số bước đó. Mô tả, không phải xác suất.
 */
export function rankSchematics(st: Pick<ProStructure, "stopped" | "side" | "schematic" | "events">): SchematicMatch[] {
  const seq = eventSeq(st.events);
  return WYCKOFF_SCHEMATICS
    .filter((t) => t.stopped === st.stopped && (!st.side || t.side === st.side) && (!st.schematic || t.schematic === st.schematic))
    .map((t) => {
      const reqSteps = t.steps.filter((x) => !x.optional && isEngineStep(x));
      const req = reqSteps.map((x) => x.type as string);
      const matched = lcs(req, seq);
      const decisive = lcs(reqSteps.filter((x) => x.phase !== "A" && x.phase !== "B").map((x) => x.type as string), seq);
      return { id: t.id, name: t.name, short: t.short, matched, total: req.length, score: req.length ? matched / req.length : 0, decisive };
    })
    .sort((x, y) => y.score - x.score || y.matched - x.matched);
}

/**
 * Mẫu gần nhất nếu khớp ≥ minScore (mặc định ½ số bước bắt buộc) VÀ đã có ≥ 1 bước quyết định (Phase C/D) còn hiệu lực;
 * null nếu chưa đủ — cấu trúc còn ở Phase A/B chưa phân biệt được tích luỹ hay phân phối, nên không gán mẫu.
 */
export function matchSchematic(st: Pick<ProStructure, "stopped" | "side" | "schematic" | "events">, minScore = 0.5): SchematicMatch | null {
  const best = rankSchematics(st).filter((m) => m.decisive > 0)[0];
  return best && best.score >= minScore ? best : null;
}
