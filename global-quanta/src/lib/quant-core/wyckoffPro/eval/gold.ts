// Wyckoff Pro · WP0 (04/12/2026): kiểu dữ liệu BỘ NHÃN CHUẨN Wyckoff + kiểm tra theo bảng tiêu chí (docs/wyckoff-pro/02).
//   Một "cấu trúc" = một trading range có kiểu (tích luỹ / tái tích luỹ / phân phối / tái phân phối), biên hỗ trợ / kháng cự,
//   các pha A–E theo ngày bắt đầu, và các sự kiện (PS, SC, AR, ST, Spring, SOS, LPS …). Nhãn gán SAU KHI đã thấy kết cục
//   (hindsight) — engine phải suy ra nhân quả; thước đo ở score.ts tính đến điều đó (hướng chỉ chấm từ Phase C trở đi).

export const WY_PHASES = ["A", "B", "C", "D", "E"] as const;
export type WyPhase = (typeof WY_PHASES)[number];
export type WyKind = "accumulation" | "re-accumulation" | "distribution" | "re-distribution" | "undetermined";
export type WySide = "long" | "short" | null;

/** Sự kiện theo sơ đồ Wyckoff (StockCharts ChartSchool / Pruden) + sự kiện thất bại (Spring / UT bị phá). */
export const WY_EVENTS = [
  "PS", "SC", "AR", "ST", "ST-B", "UA", "Spring", "Shakeout", "Test", "SOS-minor", "SOS", "JAC", "BU", "LPS",
  "PSY", "BC", "UT", "UTAD", "SOW-minor", "SOW", "ICE-break", "LPSY",
  "Spring-fail", "UT-fail",
] as const;
export type WyEventType = (typeof WY_EVENTS)[number];

/** Nhóm sự kiện để chấm (khác tên nhưng cùng vai trò trong sơ đồ). */
export const EVENT_GROUP: Record<WyEventType, string> = {
  PS: "prelim", PSY: "prelim", SC: "climax", BC: "climax", AR: "AR", ST: "ST", "ST-B": "ST", UA: "ST",
  Spring: "C", Shakeout: "C", UT: "C", UTAD: "C", Test: "test",
  "SOS-minor": "minorBreak", "SOW-minor": "minorBreak", SOS: "breakout", SOW: "breakout", JAC: "breakout", "ICE-break": "breakout",
  BU: "LPS", LPS: "LPS", LPSY: "LPS", "Spring-fail": "fail", "UT-fail": "fail",
};

/** Sự kiện chỉ thuộc một phía (dùng kiểm tra kiểu cấu trúc). */
const LONG_ONLY: WyEventType[] = ["PS", "SC", "Spring", "Shakeout", "SOS", "JAC", "BU", "LPS", "Spring-fail"];
const SHORT_ONLY: WyEventType[] = ["PSY", "BC", "UT", "UTAD", "SOW", "ICE-break", "LPSY", "UT-fail"];
/** Pha phải chứa sự kiện (nếu sự kiện có mặt). */
const PHASE_OF: Partial<Record<WyEventType, WyPhase[]>> = {
  PS: ["A"], PSY: ["A"], SC: ["A"], BC: ["A"], AR: ["A"], ST: ["A", "B"], "ST-B": ["B"], UA: ["B"],
  Spring: ["C"], Shakeout: ["C"], UT: ["B", "C"], UTAD: ["C"], Test: ["C", "D"],
  SOS: ["D", "E"], JAC: ["D"], "ICE-break": ["D"], SOW: ["D", "E"], BU: ["D", "E"], LPS: ["D", "E"], LPSY: ["D", "E"],
};

export type Confidence = "high" | "medium" | "low";
export interface GoldEvent { type: WyEventType; date: string; price: number; note?: string }
export interface GoldPhaseMark { phase: WyPhase; from: string }
export interface GoldStructure {
  id: string;
  kind: WyKind;
  /** Sơ đồ #1 (có Spring / UTAD) hoặc #2 (không có). null = chưa rõ. */
  schematic: 1 | 2 | null;
  slope: "flat" | "up" | "down";
  /** Nến đầu của cấu trúc (thường là PS / SC / BC hoặc nến đầu Phase A). */
  start: string;
  /** Nến cuối của Phase E (hết nhịp xu hướng / cấu trúc mới bắt đầu). null = còn đang chạy tới asOf. */
  end: string | null;
  /** Biên range theo AR / ST (không theo râu climax). */
  support: number;
  resistance: number;
  creek?: number | null;
  ice?: number | null;
  phases: GoldPhaseMark[];
  events: GoldEvent[];
  /** Kết cục: phá lên / phá xuống / thất bại (phá vỡ rồi quay lại) / còn mở. */
  outcome: "up" | "down" | "failed" | "open";
  confidence: Confidence;
  note?: string;
  /** G4 (R13, chỉ khung Ngày): cấu trúc Tuần chứa tuần bắt đầu của cấu trúc này + pha Tuần lúc đó; null = không nằm trong cấu trúc Tuần nào. */
  parentW?: { id: string; kind: WyKind; phase: WyPhase } | null;
}
export interface GoldFrame {
  tf: "D" | "W";
  /** Ngày bắt đầu phạm vi gán nhãn (ngoài cấu trúc = "không có cấu trúc", engine báo cấu trúc ở đây là dương tính giả). */
  from: string;
  /** Trong mẫu tới hết ngày này; sau đó là ngoài mẫu (chỉ tinh chỉnh tham số trên phần trong mẫu). */
  inSampleUntil: string;
  structures: GoldStructure[];
}
export interface GoldSymbol { symbol: string; frames: { D: GoldFrame; W: GoldFrame } }
export interface WyGoldSet {
  version: string;
  /** Giai đoạn 1: 10 mã; giai đoạn 2: thêm 20 mã (docs/wyckoff-pro/02 §2). */
  stage: 1 | 2 | 3;
  status: "draft" | "approved";
  approvedBy: string | null;
  approvedAt: string | null;
  /** SHA-256 của khối symbols lúc duyệt (khoá — engine không được nhìn nhãn khi chạy). */
  sha256: string | null;
  rubric: string;
  /** Cách dựng bản nháp (khác engine được chấm, để tránh vòng lặp). */
  draftMethod: string;
  asOf: string;
  /** Phiên bản bị thay thế (khi duyệt lại sau kiểm toán), kèm mã băm của nó. */
  previous?: { version: string; sha256: string | null; approvedAt: string | null };
  symbols: GoldSymbol[];
}

export const sideOf = (k: WyKind): WySide => (k === "accumulation" || k === "re-accumulation" ? "long" : k === "distribution" || k === "re-distribution" ? "short" : null);

/** Pha của cấu trúc tại ngày d (null nếu d ngoài cấu trúc). */
export function phaseAt(s: GoldStructure, d: string): WyPhase | null {
  if (d < s.start || (s.end != null && d > s.end)) return null;
  let cur: WyPhase | null = null;
  for (const p of s.phases) if (p.from <= d) cur = p.phase;
  return cur;
}

/** Vi phạm bảng tiêu chí (docs/wyckoff-pro/02 §3). Rỗng = hợp lệ. */
export function goldViolations(f: GoldFrame): string[] {
  const out: string[] = [];
  const ss = [...f.structures].sort((a, b) => (a.start < b.start ? -1 : 1));
  ss.forEach((s, i) => {
    const tag = `${f.tf} ${s.id}`;
    if (!(s.support > 0 && s.resistance > s.support)) out.push(`${tag}: hỗ trợ phải < kháng cự`);
    if (s.end != null && s.end < s.start) out.push(`${tag}: ngày kết thúc trước ngày bắt đầu`);
    if (s.start < f.from) out.push(`${tag}: bắt đầu trước phạm vi gán nhãn ${f.from}`);
    if (!s.phases.length || s.phases[0].phase !== "A" || s.phases[0].from !== s.start) out.push(`${tag}: pha đầu phải là A, bắt đầu đúng ngày bắt đầu cấu trúc`);
    for (let k = 1; k < s.phases.length; k++) {
      if (WY_PHASES.indexOf(s.phases[k].phase) <= WY_PHASES.indexOf(s.phases[k - 1].phase)) out.push(`${tag}: pha phải tăng dần (A→E)`);
      if (s.phases[k].from <= s.phases[k - 1].from) out.push(`${tag}: ngày bắt đầu pha ${s.phases[k].phase} phải sau pha trước`);
    }
    const side = sideOf(s.kind);
    for (const e of s.events) {
      if (e.date < s.start || (s.end != null && e.date > s.end)) out.push(`${tag}: ${e.type} ${e.date} nằm ngoài cấu trúc`);
      if (side === "long" && SHORT_ONLY.includes(e.type)) out.push(`${tag}: ${e.type} không thuộc cấu trúc ${s.kind}`);
      if (side === "short" && LONG_ONLY.includes(e.type)) out.push(`${tag}: ${e.type} không thuộc cấu trúc ${s.kind}`);
      const allowed = PHASE_OF[e.type];
      const ph = phaseAt(s, e.date);
      if (allowed && ph && !allowed.includes(ph)) out.push(`${tag}: ${e.type} ${e.date} ở pha ${ph}, phải thuộc ${allowed.join("/")}`);
    }
    for (const p of s.phases) if (s.end != null && p.from > s.end) out.push(`${tag}: pha ${p.phase} bắt đầu ${p.from} sau ngày kết thúc ${s.end}`);
    for (const e of s.events) {
      if ((e.type === "Spring" || e.type === "Spring-fail") && e.price >= s.support) out.push(`${tag}: Spring ${e.date} (${e.price}) không thủng hỗ trợ ${s.support}`);
      if (e.type === "UTAD" && e.price <= s.resistance) out.push(`${tag}: UTAD ${e.date} (${e.price}) không vượt kháng cự ${s.resistance}`);
    }
    if (s.outcome === "open" && s.end != null) out.push(`${tag}: cấu trúc còn mở thì end = null`);
    const next = ss[i + 1];
    if (next && (s.end == null || next.start <= s.end)) out.push(`${tag}: chồng lên cấu trúc ${next.id} (giai đoạn 1 không nhận cấu trúc lồng)`);
  });
  return out;
}
