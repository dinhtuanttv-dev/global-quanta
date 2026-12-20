
import type { Bar } from "../quant-core/math";
import type { Analysis3 } from "../quant-core/mtf3/frame";
import {
  STRUCT,
  stageSeries,
  swings3,
  type Stage4,
  type Swing3,
} from "../quant-core/mtf3/structure";
import { ribbonSeries } from "../quant-core/mtf3/ribbon";
import { stagesMa30 } from "../quant-core/phaseCore/weinstein";
import { toDayNumber } from "../quant-cotuc";
import { calendarOf, covered } from "./timeContext";
import {
  frameBars,
  last,
  na,
  priceWarning,
  type Distribution,
  type Field,
  type Quality,
  type TimeContext,
} from "./types";
import { distributionV2, metric } from "./qualityV2";
import type {
  StructureTime,
  SwingTime,
  CompletedLeg,
} from "./structureTime";
import {
  MTF_MIN_BARS,
  stageReading,
  type StageReading,
  type StageTime,
} from "./stageTime";
import { cycleReading, type CycleTime } from "./cycleTime";

export interface SwingUnits {
  readonly candles: Field<number>;
  readonly marketSessions: Field<number>;
  readonly calendarDays: Field<number>;
  readonly missingSessions: Field<number>;
  readonly confirmedAgo: Field<number>;
  readonly confirmationLag: Field<number>;
}

export interface SwingReference {
  readonly completed: readonly CompletedLeg[];
  /** Đường lợi suất tích luỹ theo tuổi của các nhịp cùng loại đã hoàn tất (cho 3D "Nhịp cùng pha"). */
  readonly paths: readonly SwingPath[];
  readonly durations: readonly number[];
  readonly confirmationLags: readonly number[];
  readonly lagHistory: Distribution;
  readonly atRisk: number;
  readonly censored: 0 | 1;
  readonly currentLag: Field<number>;
}

export interface HistoricalReadings {
  readonly structure: StructureTime;
  readonly stage: StageTime;
  readonly cycle: CycleTime;
  readonly swings: {
    readonly D: {
      readonly minor: SwingReference;
      readonly major: SwingReference;
    };
    readonly W: {
      readonly minor: SwingReference;
      readonly major: SwingReference;
    };
  };
  readonly units: SwingUnits;
}

function dateAfter(
  bars: readonly Readonly<Bar>[],
  date: string,
): string | null {
  let lo = 0;
  let hi = bars.length;

  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (bars[mid].date <= date) lo = mid + 1;
    else hi = mid;
  }

  return bars[lo]?.date ?? null;
}

function known(
  ctx: TimeContext,
  tf: "D" | "W",
  date: string,
): string | null {
  return tf === "D" ? date : dateAfter(ctx.closedDaily, date);
}

export interface SwingPath {
  readonly from: string;
  readonly to: string;
  readonly knownAt: string;
  readonly duration: number;
  readonly values: readonly number[];
}

/**
 * Mốc 0 là giá đóng cửa tại cực trị.
 * Chỉ gọi sau khi nhịp vượt qua bộ lọc của swingReference.
 * Mỗi nhịp chỉ giữ lợi suất tích lũy theo tuổi nến.
 */
function makeSwingPath(
  bars: readonly Readonly<Bar>[],
  start: number,
  end: number,
  knownAt: string,
): SwingPath | null {
  if (start < 0 || end <= start || end >= bars.length) return null;

  const initial = bars[start].close;

  if (!Number.isFinite(initial) || initial <= 0) return null;

  const values: number[] = [];

  for (let i = start; i <= end; i++) {
    const value = bars[i].close / initial - 1;

    if (!Number.isFinite(value)) return null;

    values.push(value);
  }

  return {
    from: bars[start].date,
    to: bars[end].date,
    knownAt,
    duration: end - start,
    values,
  };
}

function swingReference(
  ctx: TimeContext,
  tf: "D" | "W",
  pivots: readonly Swing3[],
  current: SwingTime,
): { swing: SwingTime; reference: SwingReference } {
  const bars = frameBars(ctx, tf);
  const direction = current.direction.value;
  const age = current.age.value;
  const activeDate = current.pivotDate.value;

  const valid = pivots.filter(p =>
    Number.isInteger(p.index) &&
    Number.isInteger(p.confirmedIndex) &&
    p.index >= 0 &&
    p.confirmedIndex >= p.index &&
    p.confirmedIndex < bars.length,
  );

  const completed: CompletedLeg[] = [];
  const durations: number[] = [];
  const paths: SwingPath[] = [];
  const lags: number[] = [];

  for (let i = 1; i < valid.length; i++) {
    const a = valid[i - 1];
    const b = valid[i];

    if (
      a.kind === b.kind ||
      b.index <= a.index ||
      b.confirmedIndex < a.confirmedIndex
    ) continue;

    const knownAt = known(ctx, tf, bars[b.confirmedIndex].date);

    if (!knownAt || knownAt > ctx.asOfSession) continue;

    const leg: CompletedLeg = {
      direction: a.kind === "L" ? "UP" : "DOWN",
      from: bars[a.index].date,
      to: bars[b.index].date,
      knownAt,
      duration: b.index - a.index,
    };

    completed.push(leg);

    // Bỏ đoạn đầu có thể bị cắt và đoạn chưa biết trước mốc xét.
    // Không lấy nhịp bắt đầu tại pivot hiện hành của chuỗi TA.
    if (
      completed.length === 1 ||
      leg.direction !== direction ||
      knownAt >= ctx.asOfSession ||
      (activeDate !== null && leg.from >= activeDate)
    ) continue;

    durations.push(leg.duration);

    const path = makeSwingPath(bars, a.index, b.index, knownAt);

    if (path) paths.push(path);
  }

  // Độ trễ so cùng loại cực trị, cùng khung và cùng cấp.
  for (let i = 1; i < valid.length; i++) {
    const p = valid[i];
    const d = p.kind === "L" ? "UP" : "DOWN";
    const pivotDate = bars[p.index].date;
    const confirmedDate = known(ctx, tf, bars[p.confirmedIndex].date);

    if (
      !direction ||
      d !== direction ||
      !activeDate ||
      pivotDate >= activeDate ||
      !confirmedDate ||
      confirmedDate >= ctx.asOfSession
    ) continue;

    lags.push(p.confirmedIndex - p.index);
  }

  const currentLag = current.age.value !== null &&
    current.knownAge.value !== null
    ? current.age.value - current.knownAge.value
    : null;

  const history = distributionV2(
    durations,
    age ?? undefined,
    ctx.quality,
    priceWarning(ctx),
  );

  return {
    swing: {
      ...current,
      history,
    },
    reference: {
      completed,
      paths,
      durations,
      confirmationLags: lags,
      lagHistory: distributionV2(
        lags,
        currentLag ?? undefined,
        ctx.quality,
        priceWarning(ctx),
      ),
      atRisk: age === null ? 0 : durations.filter(x => x > age).length,
      censored: age === null ? 0 : 1,
      currentLag: metric(
        currentLag,
        "Số khoảng nến từ cực trị tới xác nhận",
        current.age.quality,
      ),
    },
  };
}

/**
 * Khác với countSessions dùng cho lịch sự kiện, khoảng nhịp
 * có thể dài hơn 400 ngày lịch.
 */
export function swingUnits(
  ctx: TimeContext,
  swing: SwingTime,
): SwingUnits {
  const start = swing.pivotDate.value;
  const confirmed = swing.confirmedDate.value;
  const end = ctx.dataThrough;
  const age = swing.age.value;

  const empty = (reason: string): SwingUnits => ({
    candles: na(reason),
    marketSessions: na(reason),
    calendarDays: na(reason),
    missingSessions: na(reason),
    confirmedAgo: na(reason),
    confirmationLag: na(reason),
  });

  if (!start || !confirmed || !end || age === null) {
    return empty("Chưa có nhịp và ngày xác nhận hợp lệ");
  }

  const a = toDayNumber(start);
  const b = toDayNumber(end);
  const c = toDayNumber(confirmed);

  if (a === null || b === null || c === null || a > c || c > b) {
    return empty("Thứ tự ngày cực trị, xác nhận hoặc quan sát không hợp lệ");
  }

  const cal = calendarOf(ctx);
  const quality: Quality = covered(ctx, start, end) ? "ok" : "partial";

  let sessions = 0;
  let lag = 0;

  for (let d = a + 1; d <= b; d++) {
    if (!cal.isTradingDay(d)) continue;
    sessions++;
    if (d <= c) lag++;
  }

  const gap = sessions - age;
  const reason = quality === "ok"
    ? "Theo lịch thị trường đã cấp"
    : "Một phần lịch được ước tính theo quy tắc Việt Nam";

  return {
    candles: metric(age, "Số khoảng nến D từ cực trị", swing.age.quality),
    marketSessions: metric(sessions, reason, quality),
    calendarDays: metric(b - a, "Số ngày lịch từ cực trị"),
    missingSessions: metric(
      gap >= 0 ? gap : null,
      gap < 0
        ? "Số nến thực có vượt số phiên theo lịch, cần kiểm tra lịch"
        : "Phiên thị trường không có nến của mã, gồm cả tạm ngừng",
      gap < 0 ? "na" : quality,
    ),
    confirmedAgo: metric(
      sessions - lag,
      "Số phiên thị trường từ ngày xác nhận tới nến cuối",
      quality,
    ),
    confirmationLag: metric(
      lag,
      "Số phiên thị trường từ cực trị tới xác nhận",
      quality,
    ),
  };
}

function stageDurations(
  states: readonly Stage4[],
  ages: readonly number[],
  target: Stage4 | null,
  bars: readonly Readonly<Bar>[],
  ctx: TimeContext,
  tf: "D" | "W",
): number[] {
  if (!target || target === "NA") return [];

  const result: number[] = [];
  let previous: Stage4 | null = null;
  let start = -1;
  let clipped = true;
  let first = true;

  for (let i = 0; i < bars.length; i++) {
    const stage = states[i];
    const age = ages[i];

    if (
      !stage ||
      stage === "NA" ||
      !Number.isInteger(age) ||
      age < 1 ||
      age > i + 1
    ) {
      previous = null;
      start = -1;
      first = true;
      continue;
    }

    if (previous === stage) continue;

    const nextStart = i - age + 1;
    const confirmed = known(ctx, tf, bars[i].date);

    if (
      previous === target &&
      !clipped &&
      start >= 0 &&
      nextStart > start &&
      confirmed &&
      confirmed < ctx.asOfSession
    ) {
      result.push(nextStart - start);
    }

    start = nextStart;
    previous = stage;
    clipped = first;
    first = false;
  }

  return result;
}

function stageWithHistory(
  current: StageReading,
  states: readonly Stage4[],
  ages: readonly number[],
  ctx: TimeContext,
  tf: "D" | "W",
): StageReading {
  const durations = stageDurations(
    states,
    ages,
    current.stage.value,
    frameBars(ctx, tf),
    ctx,
    tf,
  );

  return {
    ...current,
    history: distributionV2(
      durations,
      current.age.value ?? undefined,
      ctx.quality,
      priceWarning(ctx),
    ),
  };
}

function monthReading(ctx: TimeContext): StageReading {
  const bars = ctx.closedMonthly;
  const n = bars.length;

  if (n < MTF_MIN_BARS) {
    const reason = `Cần ${MTF_MIN_BARS} tháng đã đóng, hiện ${n}`;
    const empty = stageReading(ctx, "M", "MTF3_MA200", [], []);

    return {
      ...empty,
      stage: metric<Exclude<Stage4, "NA">>(
        null, reason, ctx.quality, "na",
      ),
      label: metric<string>(null, reason, ctx.quality, "na"),
      age: metric<number>(null, reason, ctx.quality, "na"),
      start: na(reason),
      knownAt: na(reason),
      knownAge: na(reason),
      segments: na(reason),
    };
  }

  const r = ribbonSeries(bars.map(b => ({ ...b })), "M");
  const s = stageSeries(r);

  return stageReading(ctx, "M", "MTF3_MA200", s.stage, s.stageAge);
}

/**
 * Giữ nguyên tuổi nhịp, nền, Dow, Stage D và Weinstein W30 gần đây.
 * Với MTF3-W chưa đủ khởi động trên TA, dùng toàn bộ tuần đóng
 * của nguồn dài đã đối chiếu và ghi rõ số tuần của phương pháp.
 */
export function historicalReadings(
  recent: TimeContext,
  reference: TimeContext,
  analysis: Analysis3,
  structure: StructureTime,
  stage: StageTime,
  cycle: CycleTime,
): HistoricalReadings {
  const extended = recent !== reference;

  function read(tf: "D" | "W") {
    const current = structure[tf];
    const bars = frameBars(reference, tf);

    const r = extended
      ? ribbonSeries(bars.map(b => ({ ...b })), tf)
      : analysis[tf].r;

    const minor = extended
      ? swings3(r.bars, r.atr, STRUCT.kMinor)
      : analysis[tf].minor;

    const major = extended
      ? swings3(r.bars, r.atr, STRUCT.kMajor)
      : analysis[tf].major;

    const small = swingReference(reference, tf, minor, current.minor);
    const large = swingReference(reference, tf, major, current.major);

    const s = extended ? stageSeries(r) : analysis[tf].stage;

    const currentStage = tf === "W" &&
      stage.W.stage.value === null &&
      extended
      ? stageReading(
          reference, "W", "MTF3_MA200", s.stage, s.stageAge,
        )
      : stage[tf];

    const withHistory = stageWithHistory(
      currentStage, s.stage, s.stageAge, reference, tf,
    );

    return {
      structure: {
        ...current,
        minor: small.swing,
        major: large.swing,
      },
      swings: {
        minor: small.reference,
        major: large.reference,
      },
      stage: tf === "W" && extended
        ? {
            ...withHistory,
            availableBars: metric(
              bars.length,
              "Số tuần đóng của nguồn tham chiếu dài",
              reference.quality,
            ),
          }
        : withHistory,
    };
  }

  const D = read("D");
  const W = read("W");

  const weekly = stagesMa30(
    reference.closedWeekly.map(b => ({ ...b })),
  );

  const w30 = stageWithHistory(
    stage.W30,
    weekly.stage,
    weekly.age,
    reference,
    "W",
  );

  return {
    structure: {
      D: D.structure,
      W: W.structure,
    },
    stage: {
      D: D.stage,
      W: W.stage,
      M: monthReading(reference),
      W30: w30,
    },
    cycle: {
      D: cycle.D,
      W: extended ? cycleReading(reference, "W") : cycle.W,
    },
    swings: {
      D: D.swings,
      W: W.swings,
    },
    units: swingUnits(recent, structure.D.minor),
  };
}
