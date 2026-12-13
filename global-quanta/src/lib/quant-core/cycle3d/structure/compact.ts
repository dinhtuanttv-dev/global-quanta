// @gq/quant-core · cycle3d · lớp cấu trúc — bản gọn cho giao diện (Gateway gửi kèm chi tiết một mã khi bật FEATURE_CYCLE3D_PHA).
// Chỉ gửi tuần ĐÃ ĐÓNG (trùng tuần của quỹ đạo 3D), các vùng củng cố chạm cửa sổ đó, điều kiện của pha con tuần cuối và kịch bản.
// Mọi nhãn là MÔ TẢ, chưa kiểm định.
import type { Bar } from "../../math";
import { analyzeStructure, type AnalyzeInput, type Cycle3dResult } from "./engine";
import type { Exchange, Quadrant, RuleCheck, Scenario, Stage, SubPhase, ZoneType } from "./types";
import { STRUCTURE_EVIDENCE, STRUCTURE_VERSION } from "./version";

export interface StructureWeek {
  date: string;
  stage: Stage; sub: SubPhase | null; conf: number;
  /** số tuần liên tiếp đã ở giai đoạn hiện tại, tính cả tuần này (0 khi khởi động) */
  age: number;
  /** góc Y–Z đã xác nhận (2 tuần) và góc thô của riêng tuần này */
  quad: Quadrant; quadRaw: Quadrant;
  /** Y cấu trúc, Z động lượng (−1..1); null khi chưa đủ dữ liệu */
  y: number | null; z: number | null;
  /** Mansfield RS tuần, VR tuần (KL tuần / TB 10 tuần), độ dốc chuẩn hoá MA30w */
  rs: number | null; vr: number | null; s30: number | null;
  flags: string[];
}
export interface StructureZone {
  id: string; type: ZoneType;
  /** tuần vùng được nhận ra (trước tuần này vùng chưa tồn tại), tuần đầu và tuần cuối của hộp */
  openedDate: string; startDate: string; endDate: string;
  top: number; bottom: number; pivot: number;
  springLow: number | null; upthrustHigh: number | null;
  status: "open" | "broke_up" | "broke_down" | "expired"; exitDate: string | null;
}
export interface StructureView {
  version: string; evidence: string; asOf: string | null;
  /** RS có tính được không (cần chuỗi VN-Index); không có thì các điều kiện RS bị bỏ khỏi cả tử và mẫu */
  hasIndex: boolean;
  weeks: StructureWeek[];
  zones: StructureZone[];
  latest: { date: string; stage: Stage; sub: SubPhase | null; conf: number; age: number; checks: RuleCheck[] } | null;
  scenario: Scenario | null;
  warnings: string[];
}

const fin = (x: number, k = 4): number | null => (Number.isFinite(x) ? Math.round(x * 10 ** k) / 10 ** k : null);
const day = (s: string) => s.slice(0, 10);

/** Rút gọn kết quả analyzeStructure: `weeks` tuần đã đóng gần nhất. */
export function compactStructure(r: Cycle3dResult, o: { weeks?: number; lastClosed?: string | null } = {}): StructureView {
  const n = o.weeks ?? 104;
  // lastClosed: tuần đã đóng cuối theo quỹ đạo 3D (trajectory3d), để hai lớp cùng một mốc tuần và không gửi tuần quỹ đạo còn coi là đang chạy.
  const cut = o.lastClosed ?? null;
  const closed = r.weeks.filter((w) => w.closed && (cut == null || day(w.date) <= cut));
  const ages: number[] = [];
  r.stages.forEach((s, i) => { const prev = i > 0 ? r.stages[i - 1] : null; ages.push(s.stage === 0 ? 0 : prev && prev.stage === s.stage ? ages[i - 1] + 1 : 1); });
  const keep = closed.slice(-n);
  const weeks: StructureWeek[] = keep.map((w) => {
    const s = r.stages[w.i];
    return { date: day(w.date), stage: s.stage, sub: s.sub, conf: fin(s.confidence, 3) ?? 0, age: ages[w.i], quad: s.quadrant, quadRaw: s.quadrantRaw,
      y: fin(w.y), z: fin(w.z), rs: fin(w.rs, 3), vr: fin(w.vrW, 3), s30: fin(w.s30, 4), flags: s.flags.slice() };
  });
  const first = keep.length ? keep[0].i : Infinity, lastI = keep.length ? keep[keep.length - 1].i : -1;
  const dateOf = (i: number) => (i >= 0 && i < r.weeks.length ? day(r.weeks[i].date) : "");
  // Vùng chạm cửa sổ và đã được nhận ra trước hoặc trong tuần đã đóng cuối (không gửi vùng của tuần đang chạy).
  const zones: StructureZone[] = r.zones.filter((z) => z.openedWeek <= lastI && z.endWeek >= first).map((z) => ({
    id: z.id, type: z.type, openedDate: dateOf(z.openedWeek), startDate: day(z.startDate), endDate: day(z.endDate),
    top: fin(z.top) ?? 0, bottom: fin(z.bottom) ?? 0, pivot: fin(z.pivot) ?? 0,
    springLow: fin(z.springLow), upthrustHigh: fin(z.upthrustHigh),
    status: z.exitWeek != null && z.exitWeek > lastI ? "open" : z.status, exitDate: z.exitWeek != null && z.exitWeek <= lastI ? dateOf(z.exitWeek) : null,
  }));
  let latest: StructureView["latest"] = null, scenario: Scenario | null = null;
  const lw = keep[keep.length - 1];
  if (lw) {
    const s = r.stages[lw.i];
    // Điều kiện của pha con được chọn ở tuần đã đóng cuối (r.latest.rules là của tuần cuối chuỗi, có thể chưa đóng).
    const chosen = s.sub ? (ruleOf(r, lw.i, s.sub) ?? []) : [];
    latest = { date: day(lw.date), stage: s.stage, sub: s.sub, conf: fin(s.confidence, 3) ?? 0, age: ages[lw.i], checks: chosen };
    const last = r.weeks[r.weeks.length - 1];
    if (r.scenarios.length && last && last.i === lw.i) scenario = r.scenarios[0];
  }
  return { version: STRUCTURE_VERSION, evidence: STRUCTURE_EVIDENCE, asOf: r.bars.length ? day(r.bars[r.bars.length - 1].date) : null,
    hasIndex: r.weeks.some((w) => Number.isFinite(w.rs)), weeks, zones, latest, scenario, warnings: r.warnings.slice() };
}

function ruleOf(r: Cycle3dResult, i: number, sub: SubPhase): RuleCheck[] | null {
  return r.evals[i]?.find((e) => e.sub === sub)?.checks.map((c) => ({ ...c })) ?? null;
}

export interface StructureInput { symbol: string; daily: Bar[]; index?: Bar[]; exchange?: Exchange; asOf?: string; weeks?: number; lastClosed?: string | null }

/** Một bước: phân tích + rút gọn. Lỗi bất kỳ trả null để Gateway vẫn gửi phần còn lại. */
export function structureView(input: StructureInput): StructureView | null {
  const a: AnalyzeInput = { symbol: input.symbol, bars: input.daily, index: input.index, exchange: input.exchange, asOf: input.asOf };
  const r = analyzeStructure(a);
  return compactStructure(r, { weeks: input.weeks, lastClosed: input.lastClosed });
}
