
import type { Bar } from "../quant-core/math";
import {
  analyze3,
  type Analysis3,
} from "../quant-core/mtf3/frame";
import {
  DESCRIPTION,
  TIME_CENTER_VERSION,
  field,
  type Field,
  type TimeCenterInput,
  type TimeContext,
} from "./types";
import { buildTimeContext } from "./timeContext";
import { structureTime, type StructureTime } from "./structureTime";
import { stageTime, type StageTime } from "./stageTime";
import { cycleTime, type CycleTime } from "./cycleTime";
import { seasonTime, type SeasonTime } from "./seasonTime";
import { calendarTime, type CalendarTime } from "./calendarTime";
import { sessionTime, type SessionTime } from "./sessionTime";
import {
  convergeTime,
  technicalMarks,
  type ConvergeTime,
} from "./convergeTime";
import { summary, type TimeSummary } from "./summary";

export * from "./types";
export * from "./timeContext";
export * from "./structureTime";
export * from "./stageTime";
export * from "./cycleTime";
export * from "./seasonTime";
export * from "./calendarTime";
export * from "./sessionTime";
export * from "./convergeTime";
export * from "./summary";

export interface TimeCenterModel {
  readonly version: typeof TIME_CENTER_VERSION;
  readonly evidence: Field<typeof DESCRIPTION>;
  readonly context: TimeContext;
  readonly structure: StructureTime;
  readonly stage: StageTime;
  readonly cycle: CycleTime;
  readonly season: SeasonTime;
  readonly calendar: CalendarTime;
  readonly session: SessionTime;
  readonly convergence: ConvergeTime;
  readonly summary: TimeSummary;
}

function sameBar(a: Readonly<Bar>, b: Readonly<Bar>): boolean {
  return a.date === b.date &&
    a.open === b.open &&
    a.high === b.high &&
    a.low === b.low &&
    a.close === b.close &&
    a.volume === b.volume;
}

function samePrefix(
  expected: readonly Readonly<Bar>[],
  actual: readonly Readonly<Bar>[],
): boolean {
  return actual.length >= expected.length &&
    expected.every((b, i) => sameBar(b, actual[i]));
}

/**
 * Chỉ tái sử dụng tài liệu MTF3 đã tính cho đúng chuỗi D và cơ sở giá.
 * Tài liệu có phần đuôi tương lai sẽ bị từ chối ngay cả khi cùng mã.
 */
export function analysisFor(
  ctx: TimeContext,
  input: TimeCenterInput,
): Analysis3 {
  const cached = input.mtf3;
  const a = cached?.analysis;
  const n = ctx.closedDaily.length;

  if (
    cached &&
    a &&
    cached.ticker.trim().toUpperCase() === ctx.ticker &&
    cached.priceBasis === ctx.priceBasis &&
    a.D.r.bars.length === n &&
    samePrefix(ctx.closedDaily, a.D.r.bars) &&
    samePrefix(ctx.closedWeekly, a.W.r.bars) &&
    samePrefix(ctx.closedMonthly, a.M.r.bars) &&
    (n === 0 || (
      a.ribbon.wIdx[n - 1] === ctx.closedWeekly.length - 1 &&
      a.ribbon.mIdx[n - 1] === ctx.closedMonthly.length - 1
    ))
  ) {
    return a;
  }

  return analyze3(ctx.closedDaily.map(b => ({ ...b })));
}

/**
 * Điểm vào duy nhất của lớp logic thuần.
 * Không gọi mạng, không đọc giờ hệ thống, không tạo timer hoặc worker.
 * Lớp giao diện chỉ gọi khi tính năng được bật và dock đang hiển thị.
 */
export function buildTimeCenter(input: TimeCenterInput): TimeCenterModel {
  const context = buildTimeContext(input);
  const analysis = analysisFor(context, input);

  const structure = structureTime(context, analysis);
  const stage = stageTime(context, analysis);
  const cycle = cycleTime(context);
  const season = seasonTime(context);
  const calendar = calendarTime(context, input);
  const session = sessionTime(context);

  const convergence = convergeTime(context, [
    ...technicalMarks(context, structure, stage),
    ...calendar.marks,
  ]);

  const result = summary({
    context,
    structure,
    stage,
    calendar,
    session,
  });

  return {
    version: TIME_CENTER_VERSION,
    evidence: field(DESCRIPTION, "Không công bố dự báo ngày giao dịch"),
    context,
    structure,
    stage,
    cycle,
    season,
    calendar,
    session,
    convergence,
    summary: result,
  };
}
