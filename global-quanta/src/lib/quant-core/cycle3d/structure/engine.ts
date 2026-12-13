// @gq/quant-core · Chu kỳ 3D v1.2 — điểm vào chính: một mã → chỉ báo ngày, khung tuần, giai đoạn/pha con, góc Y–Z, vùng củng cố,
// sổ ghi tiến và kịch bản ba nhánh. Hàm thuần, không gọi mạng; kết quả tại tuần t chỉ dùng dữ liệu ≤ t.
import type { Bar } from "../../math";
import { dailySeries, buildWeeks } from "./indicators";
import { predictOne, type SoftmaxModel } from "./model";
import { withParams, type Cycle3dParams } from "./params";
import type { RegimeRow } from "./regime";
import { zoneScenario } from "./scenarios";
import { runStages } from "./stage";
import { detectZones } from "./zones";
import { STRUCTURE_EVIDENCE, STRUCTURE_VERSION } from "./version";
import type { DailySeries, Exchange, LedgerRow, RuleEval, Scenario, StageRow, WeekRow, Zone, ZoneOutcome } from "./types";

export interface AnalyzeInput {
  symbol: string;
  /** OHLCV ngày ĐÃ ĐIỀU CHỈNH cộng dồn (không dùng chuỗi chỉ áp hệ số đợt quyền gần nhất) */
  bars: Bar[];
  /** chỉ số so sánh cho RS: VN-Index (HOSE), HNX-Index (HNX), UPCoM-Index (UPCOM) */
  index?: Bar[];
  exchange?: Exchange;
  /** ngày đánh giá "YYYY-MM-DD" (để nhận ra tuần chưa đóng và mã ngừng giao dịch) */
  asOf?: string;
  delisted?: boolean;
  /** chế độ thị trường đã tính sẵn bằng marketRegime */
  regime?: RegimeRow[];
  params?: Partial<Cycle3dParams>;
  /** mô hình đã huấn luyện bằng fitSoftmax / evaluateCyR1; không có => kịch bản không có xác suất */
  model?: SoftmaxModel;
}

export interface Cycle3dResult {
  version: string; evidence: typeof STRUCTURE_EVIDENCE; symbol: string; exchange?: Exchange; params: Cycle3dParams;
  bars: Bar[]; daily: DailySeries; weeks: WeekRow[]; stages: StageRow[];
  /** điều kiện của 11 quy tắc theo từng tuần (rỗng ở tuần khởi động) */
  evals: RuleEval[][];
  zones: Zone[]; ledger: LedgerRow[];
  latest: {
    week: WeekRow | null; stage: StageRow | null; rules: RuleEval[];
    openZone: Zone | null; ledger: LedgerRow | null;
    probabilities: Record<ZoneOutcome, number> | null;
  };
  scenarios: Scenario[];
  warnings: string[];
}

/** Làm sạch đầu vào: sắp theo ngày, bỏ ngày trùng (giữ bản sau), bỏ nến không hợp lệ. */
export function sanitizeBars(bars: Bar[]): { bars: Bar[]; dropped: number } {
  const byDate = new Map<string, Bar>();
  let dropped = 0;
  for (const b of bars) {
    const ok = b && typeof b.date === "string" && [b.open, b.high, b.low, b.close, b.volume].every(Number.isFinite)
      && b.close > 0 && b.high >= b.low && b.volume >= 0;
    if (!ok) { dropped++; continue; }
    const k = b.date.slice(0, 10);
    if (byDate.has(k)) dropped++;
    byDate.set(k, { ...b, date: k, high: Math.max(b.high, b.open, b.close), low: Math.min(b.low, b.open, b.close) });
  }
  return { bars: [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)), dropped };
}

export function analyzeStructure(input: AnalyzeInput): Cycle3dResult {
  const p = withParams(input.params);
  const warnings: string[] = [];
  const cut = (b: Bar[]) => (input.asOf ? b.filter((x) => x.date <= input.asOf!.slice(0, 10)) : b);
  const clean = sanitizeBars(input.bars ?? []), dropped = clean.dropped;
  const bars = cut(clean.bars);
  if (dropped) warnings.push(`bỏ ${dropped} nến không hợp lệ hoặc trùng ngày`);
  if (bars.length < clean.bars.length) warnings.push(`bỏ ${clean.bars.length - bars.length} phiên sau ngày đánh giá ${input.asOf}`);
  const index = input.index ? cut(sanitizeBars(input.index).bars) : undefined;
  if (!index || !index.length) warnings.push("không có chỉ số so sánh: RS bị bỏ, Z chỉ dùng giá và khối lượng");
  if (bars.length < p.warmupDays) warnings.push(`chưa đủ ${p.warmupDays} phiên: giai đoạn = 0 (khởi động)`);
  const daily = dailySeries(bars, p);
  const weeks = buildWeeks(bars, daily, p, index, input.asOf);
  const { rows: stages, evals } = runStages(weeks, bars, daily, p, { asOf: input.asOf, delisted: input.delisted });
  const ended = stages.length > 0 && stages[stages.length - 1].stage === "D";
  const { zones, ledger } = detectZones(weeks, stages, bars, p, { symbol: input.symbol, regime: input.regime, ended });
  const lastW = weeks.length ? weeks[weeks.length - 1] : null;
  const lastS = stages.length ? stages[stages.length - 1] : null;
  const openZone = zones.length && zones[zones.length - 1].status === "open" && lastW && zones[zones.length - 1].endWeek === lastW.i ? zones[zones.length - 1] : null;
  const lastL = openZone && ledger.length && ledger[ledger.length - 1].t === lastW!.i ? ledger[ledger.length - 1] : null;
  const probabilities = input.model && lastL ? predictOne(input.model, lastL) : null;
  if (lastW && !lastW.closed) warnings.push("tuần cuối chưa đóng: nhãn tuần này có thể đổi");
  const scenarios: Scenario[] = openZone && lastW ? [zoneScenario(openZone, lastW, p, probabilities ?? undefined)] : [];
  return {
    version: STRUCTURE_VERSION, evidence: STRUCTURE_EVIDENCE, symbol: input.symbol, exchange: input.exchange, params: p,
    bars, daily, weeks, stages, evals, zones, ledger,
    latest: { week: lastW, stage: lastS, rules: evals.length ? evals[evals.length - 1] : [], openZone, ledger: lastL, probabilities },
    scenarios, warnings,
  };
}

/** Điểm cho khung 3D: X = số thứ tự phiên (không dùng ngày lịch), Y, Z, màu theo giai đoạn đã xác nhận. */
export function toPlotPoints(r: Cycle3dResult): { x: number; date: string; y: number; z: number; stage: StageRow["stage"]; sub: StageRow["sub"]; quadrant: number }[] {
  return r.weeks.filter((w) => Number.isFinite(w.y) && Number.isFinite(w.z))
    .map((w) => ({ x: w.dayIndex, date: w.date, y: w.y, z: w.z, stage: r.stages[w.i].stage, sub: r.stages[w.i].sub, quadrant: r.stages[w.i].quadrant }));
}
