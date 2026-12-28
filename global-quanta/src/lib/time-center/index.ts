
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
import {
  availableHalts,
  buildTimeContext,
  vnClock,
} from "./timeContext";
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

import { buildLongSeries, type LongHistory } from "./longSeries";
import {
  historicalReadings,
  type HistoricalReadings,
} from "./historyV2";
import { seasonTimeV2, type SeasonTimeV2 } from "./seasonTimeV2";
import { calendarV2, type EventAgenda } from "./calendarV2";
import { benchmark, type BenchmarkResult } from "./benchmark";
import { drawdownTime, type DrawdownTime } from "./drawdownTime";
import { answers, type TimeAnswer } from "./answers";
import { detailed } from "./qualityV2";

import { buildSeasonLedger, seasonAnswer, type SeasonLedger } from "./seasonLedger";

export * from "./types";
export * from "./timeContext";
export * from "./structureTime";
export * from "./stageTime";
export * from "./cycleTime";
export * from "./seasonTime";
export * from "./calendarTime";
export * from "./corpFacts";
export * from "./sessionTime";
export * from "./convergeTime";
export * from "./summary";
export * from "./v2Types";
export * from "./qualityV2";
export * from "./longSeries";
export * from "./historyV2";
export * from "./seasonStats";
export * from "./seasonTimeV2";
export * from "./calendarV2";
export * from "./benchmark";
export * from "./drawdownTime";
export * from "./answers";
export * from "./seasonLedger";

export interface TimeCenterV2 {
  readonly version: "tc-v2.0.0";
  readonly longHistory: LongHistory;
  readonly swings: HistoricalReadings["swings"];
  readonly units: HistoricalReadings["units"];
  readonly season: SeasonTimeV2;
  readonly agenda: EventAgenda;
  readonly benchmark: BenchmarkResult | null;
  readonly drawdown: DrawdownTime;
  readonly answers: readonly TimeAnswer[];
  /** T-257: chỉ có khi input.seasonCheck. */
  readonly seasonLedger?: SeasonLedger;
}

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
  readonly v2?: TimeCenterV2;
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
 * Giữ nguyên trình tự và hình dạng đối tượng của v1.
 * Không thêm thuộc tính v2: undefined vào kết quả.
 */
function buildLegacy(input: TimeCenterInput): TimeCenterModel {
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

function buildV2(
  input: TimeCenterInput,
  worker: boolean,
): TimeCenterModel {
  const context = buildTimeContext(input);
  const analysis = analysisFor(context, input);
  const structure = structureTime(context, analysis);
  const stage = stageTime(context, analysis);
  const cycle = cycleTime(context);

  const { history, reference } = buildLongSeries(context, input);

  const readings = historicalReadings(
    context,
    reference,
    analysis,
    structure,
    stage,
    cycle,
  );

  const season = seasonTimeV2(reference, worker);
  const { calendar, agenda } = calendarV2(context, input);
  const ledger = input.seasonCheck === true ? buildSeasonLedger(reference) : null;
  const session = sessionTime(context);

  const convergence = convergeTime(context, [
    ...technicalMarks(context, readings.structure, readings.stage),
    ...calendar.marks,
  ]);

  const result = summary({
    context,
    structure: readings.structure,
    stage: readings.stage,
    calendar,
    session,
  });

  const comparison = input.benchmarkDaily && context.ticker !== "VNINDEX"
    ? benchmark(context, input.benchmarkDaily, input.benchmarkProvenance)
    : null;

  const drawdown = drawdownTime(context.closedDaily, context.quality);

  const quickAnswers = answers({
    context,
    structure: readings.structure,
    stage: readings.stage,
    season,
    longHistory: history,
    swings: readings.swings,
    units: readings.units,
    agenda,
  });

  return {
    version: TIME_CENTER_VERSION,
    evidence: detailed(
      field(DESCRIPTION, "Không công bố dự báo ngày giao dịch"),
      "ok",
    ),
    context,
    structure: readings.structure,
    stage: readings.stage,
    cycle: readings.cycle,
    season,
    calendar,
    session,
    convergence,
    summary: result,
    v2: {
      version: "tc-v2.0.0",
      longHistory: history,
      swings: readings.swings,
      units: readings.units,
      season,
      agenda,
      benchmark: comparison,
      drawdown,
      answers: ledger
        ? [...quickAnswers, seasonAnswer(ledger, reference.quality)]
        : quickAnswers,
      ...(ledger ? { seasonLedger: ledger } : {}),
    },
  };
}

/**
 * Điểm vào đồng bộ tương thích v1.
 * Khi không có worker, v2 vẫn trả thống kê mô tả và Wilson.
 * Không chạy bootstrap hoặc hoán vị trên luồng giao diện.
 */
export function buildTimeCenter(input: TimeCenterInput): TimeCenterModel {
  return input.v2 === true
    ? buildV2(input, false)
    : buildLegacy(input);
}

/**
 * Điểm vào cho module worker và test tính toán thuần.
 * Không đọc đồng hồ máy, không gọi mạng và không tạo timer.
 */
export function buildTimeCenterInWorker(
  input: TimeCenterInput,
): TimeCenterModel {
  return input.v2 === true
    ? buildV2(input, true)
    : buildLegacy(input);
}

export type TimeCenterRefresh = Pick<
  TimeCenterInput,
  "observedAt" | "purchaseDate" | "eventSnapshots" |
  "sourceSnapshots" | "halts" | "haltCoverage" | "coreFix"
>;

/**
 * Ghép nhẹ sau worker.
 * Chỉ sử dụng trong cùng ngày VN và cùng phía của mốc đóng 15:15.
 * Khi qua mốc đóng phải tạo job mới để cắt lại tiền tố.
 *
 * CLAUDE-KIỂM: Trong useTimeCenter.ts:355–390 bổ sung v2, longDaily,
 * longProvenance, benchmarkDaily và benchmarkProvenance vào job.
 * Tại useTimeCenter.ts:271–320 dùng liveEventSnapshots cho từng nguồn.
 * Tại useTimeCenter.ts:403–439 gọi hàm này cho base.v2.
 * Cờ FEATURE_TIME_CENTER_V2 thuộc lớp tích hợp của Claude.
 */
export function refreshTimeCenter(
  base: TimeCenterModel,
  input: TimeCenterRefresh,
): TimeCenterModel {
  const clock = vnClock(input.observedAt);

  if (
    clock.date !== base.context.today ||
    (clock.minute >= 915) !== (base.context.minuteVN >= 915)
  ) {
    throw new RangeError("Mốc đóng nến đã thay đổi, cần tính lại chuỗi giá");
  }

  if (input.observedAt < base.context.observedAt) {
    throw new RangeError("Không dùng kết quả worker tương lai cho mốc trước đó");
  }

  const context: TimeContext = {
    ...base.context,
    observedAt: input.observedAt,
    observedAtVN: clock.iso,
    minuteVN: clock.minute,
    // T-291: ngày tạm ngừng tải về sau worker vẫn phải có hiệu lực ngay.
    ...(input.coreFix && input.halts ? { halts: availableHalts(input) } : {}),
  };

  const session = sessionTime(context);

  const extra = base.v2 ? calendarV2(context, input) : null;
  const calendar = extra?.calendar ?? calendarTime(context, input);

  const convergence = convergeTime(context, [
    ...technicalMarks(context, base.structure, base.stage),
    ...calendar.marks,
  ]);

  const next = {
    ...base,
    context,
    calendar,
    session,
    convergence,
  };

  const result = summary(next);

  if (!base.v2 || !extra) {
    return { ...next, summary: result };
  }

  const quickAnswers = answers({
    context,
    structure: base.structure,
    stage: base.stage,
    season: base.season,
    longHistory: base.v2.longHistory,
    swings: base.v2.swings,
    units: base.v2.units,
    agenda: extra.agenda,
  });

  return {
    ...next,
    summary: result,
    v2: {
      ...base.v2,
      agenda: extra.agenda,
      // Sổ kiểm chỉ đổi khi có nến đóng mới, nên giữ câu trả lời của worker.
      answers: base.v2.seasonLedger
        ? [
            ...quickAnswers,
            ...base.v2.answers.filter(answer => answer.id === "season"),
          ]
        : quickAnswers,
    },
  };
}
