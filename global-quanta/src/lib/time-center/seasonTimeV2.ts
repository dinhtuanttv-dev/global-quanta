
import { weekKey } from "../quant-core/mtf/align";
import { dayNumberToIso, toDayNumber } from "../quant-cotuc";
import { calendarOf, covered, isHalted } from "./timeContext";
import {
  priceWarning,
  type Quality,
  type TimeContext,
} from "./types";
import type { SeasonBucket, SeasonTime } from "./seasonTime";
import {
  distributionV2,
  metric,
  sampleQuality,
} from "./qualityV2";
import {
  resampleFamily,
  SEASON_V2,
  wilson90,
  type ResampledBucket,
  type SeasonObservation,
} from "./seasonStats";
import type {
  Interval,
  SeasonInference,
  Significance,
} from "./v2Types";

export interface MonthEndWarning {
  readonly month: string;
  readonly observed: string;
  readonly expected: string;
  readonly missingSessions: number;
  readonly verified: boolean;
}

export interface SeasonTimeV2 extends SeasonTime {
  readonly monthEndWarnings: readonly MonthEndWarning[];
  /** Lợi suất từng tháng hoàn tất (block = năm, g = tháng 0–11): dữ liệu cho heatmap tháng × năm. */
  readonly observations: readonly SeasonObservation[];
  readonly seasCompletedMonths: number;
  readonly excludedIncompleteMonths: number;
  readonly inferenceMode: "worker" | "descriptive";
}

function previousMonth(ym: string): string {
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7));

  return m === 1
    ? `${y - 1}-12`
    : `${y}-${String(m - 1).padStart(2, "0")}`;
}

function nextMonthStart(ym: string): number {
  return Date.UTC(
    Number(ym.slice(0, 4)),
    Number(ym.slice(5, 7)),
    1,
  ) / 86_400_000;
}

function consecutive(
  a: number,
  b: number,
  cal: ReturnType<typeof calendarOf>,
): boolean {
  if (b <= a) return false;

  for (let d = a + 1; d < b; d++) {
    if (cal.isTradingDay(d)) return false;
  }

  return true;
}

export function seasonBucketV2(
  key: number,
  label: string,
  values: readonly number[],
  dataQuality: Quality,
  allow: boolean,
  inference?: ResampledBucket,
  warning?: string,
): SeasonBucket {
  const xs = values.filter(Number.isFinite);
  const n = xs.length;
  const positive = xs.reduce((sum, x) => sum + Number(x > 0), 0);

  const small = allow ? sampleQuality(n) : "na";
  const full = allow ? sampleQuality(n, 20, 20) : "na";

  const limit = !allow
    ? "Cần ít nhất 30 nến D để công bố thống kê"
    : `Có ${n} quan sát, cần ít nhất 20`;

  const dist = distributionV2(
    allow ? xs : [],
    undefined,
    dataQuality,
    warning,
  );

  const observationCount = metric(
    n,
    `${label}, số quan sát hợp lệ`,
    dataQuality,
  );

  const wilson = full === "ok" ? wilson90(positive, n) : null;

  const canDescribe = small !== "na";
  const hasCI = canDescribe && inference?.medianCI95 != null;
  const hasTest = full === "ok" && inference?.q != null;

  const missingCI = !canDescribe
    ? `Có ${n} mẫu, cần ít nhất 10 để mô tả`
    : !inference
      ? "Chưa chạy bootstrap trong worker"
      : "Chưa đủ cụm độc lập hoặc vượt ngân sách lấy mẫu";

  const testReason = !hasTest
    ? full !== "ok" ? limit : missingCI
    : `Hoán vị theo cụm, n=${n}, ${inference!.permutations} lượt`;

  const q = metric<number>(
    hasTest ? inference!.q : null,
    hasTest ? "BH theo họ kiểm định đã định trước" : testReason,
    dataQuality,
    hasTest ? "ok" : "na",
  );

  const effectCI = inference?.effectCI95 ?? null;

  const significance: Significance = !hasTest
    ? "chua-du-mau"
    : q.value !== null &&
      q.value <= SEASON_V2.qLimit &&
      effectCI !== null &&
      (effectCI[0] > 0 || effectCI[1] < 0)
      ? "goi-y"
      : "chua-co-y-nghia";

  const stats: SeasonInference = {
    wilson90: metric<Interval>(
      wilson,
      wilson ? `KTC Wilson 90%, ${positive}/${n} quan sát dương` : limit,
      dataQuality,
      full,
    ),
    medianCI95: metric<Interval>(
      hasCI ? inference!.medianCI95 : null,
      hasCI
        ? `KTC 95% trung vị, bootstrap ${inference!.bootstrapN} lượt`
        : missingCI,
      dataQuality,
      hasCI ? small : "na",
    ),
    effect: metric<number>(
      hasCI ? inference!.effect : null,
      hasCI ? "Trung vị nhóm trừ trung vị toàn mẫu cùng kỳ đo" : missingCI,
      dataQuality,
      hasCI ? small : "na",
    ),
    effectCI95: metric<Interval>(
      hasCI ? effectCI : null,
      hasCI ? "KTC 95% của chênh lệch trung vị theo cùng mẫu bootstrap" : missingCI,
      dataQuality,
      hasCI ? small : "na",
    ),
    p: metric<number>(
      hasTest ? inference!.p : null,
      testReason,
      dataQuality,
      hasTest ? "ok" : "na",
    ),
    q,
    significance,
    clusters: inference?.clusters ?? 0,
    bootstrapN: inference?.bootstrapN ?? 0,
    permutations: inference?.permutations ?? 0,
  };

  return {
    key,
    label,
    n: observationCount,
    mean: metric<number>(
      full === "ok" ? xs.reduce((sum, x) => sum + x, 0) / n : null,
      full === "ok" ? `Lợi suất trung bình, n=${n}` : limit,
      dataQuality,
      full,
    ),
    positiveShare: metric<number>(
      full === "ok" ? positive / n : null,
      full === "ok" ? `Tỷ lệ dương ${positive}/${n}` : limit,
      dataQuality,
      full,
    ),
    distribution: { ...dist, n: observationCount },
    inference: stats,
    q,
    significance,
  };
}

/**
 * SEAS cũ coi cuối tháng từ ngày 20 là đủ.
 * V2 giữ riêng số tháng theo SEAS và ghi rõ các tháng bị loại thêm
 * khi lịch đã xác minh cho thấy thiếu phiên cuối kỳ.
 *
 * Không sử dụng tháng của nến cuối làm tháng hoàn tất.
 */
export function seasonTimeV2(
  ctx: TimeContext,
  worker = false,
): SeasonTimeV2 {
  const bars = ctx.closedDaily;
  const cal = calendarOf(ctx);
  const allow = bars.length >= 30;
  const currentMonth = (ctx.dataThrough ?? ctx.asOfSession).slice(0, 7);

  const monthValues = Array.from({ length: 12 }, () => [] as number[]);
  const weekdayValues = Array.from({ length: 5 }, () => [] as number[]);

  const monthRows: SeasonObservation[] = [];
  const weekdayRows: SeasonObservation[] = [];

  const monthWarnings: MonthEndWarning[] = [];

  const ends = new Map<string, {
    date: string;
    close: number;
    valid: boolean;
    complete: boolean;
    verified: boolean;
  }>();

  for (const b of bars) {
    const ym = b.date.slice(0, 7);

    ends.set(ym, {
      date: b.date,
      close: b.close,
      valid: Number(b.date.slice(8, 10)) >= 20,
      complete: true,
      verified: false,
    });
  }

  for (const [ym, end] of ends) {
    if (ym >= currentMonth) continue;

    const lastDay = nextMonthStart(ym) - 1;
    const observed = toDayNumber(end.date)!;
    const monthLast = dayNumberToIso(lastDay);

    end.verified = covered(ctx, end.date, monthLast);

    let expected = lastDay;
    while (expected > observed && !cal.isTradingDay(expected)) expected--;

    let missingSessions = 0;

    for (let d = observed + 1; d <= lastDay; d++) {
      if (cal.isTradingDay(d)) missingSessions++;
    }

    if (missingSessions) {
      monthWarnings.push({
        month: ym,
        observed: end.date,
        expected: dayNumberToIso(expected),
        missingSessions,
        verified: end.verified,
      });

      if (end.verified) end.complete = false;
    }
  }

  let seasCompletedMonths = 0;
  let excludedIncompleteMonths = 0;

  const uncertainMonths = new Set<number>();
  const uncertainWeekdays = new Set<number>();

  for (const [ym, end] of ends) {
    if (ym >= currentMonth || !end.valid) continue;

    const prev = ends.get(previousMonth(ym));

    if (!prev?.valid) continue;

    const x = end.close / prev.close - 1;
    if (!Number.isFinite(x)) continue;

    seasCompletedMonths++;

    if (!end.complete || !prev.complete) {
      excludedIncompleteMonths++;
      continue;
    }

    const g = Number(ym.slice(5, 7)) - 1;

    if (g < 0 || g >= 12) continue;

    monthValues[g].push(x);
    monthRows.push({
      g,
      block: Number(ym.slice(0, 4)),
      x,
    });

    if (!end.verified || !prev.verified) uncertainMonths.add(g);
  }

  const weekIds = new Map<string, number>();

  for (let i = 1; i < bars.length; i++) {
    const a = bars[i - 1];
    const b = bars[i];

    if (b.date.slice(0, 7) >= currentMonth) continue;

    const previous = toDayNumber(a.date)!;
    const current = toDayNumber(b.date)!;

    if (!consecutive(previous, current, cal)) continue;
    if (isHalted(ctx, a.date) || isHalted(ctx, b.date)) continue;

    const g = new Date(current * 86_400_000).getUTCDay() - 1;

    if (g < 0 || g >= 5) continue;

    const x = b.close / a.close - 1;

    if (!Number.isFinite(x)) continue;

    const week = weekKey(b.date);

    if (!weekIds.has(week)) weekIds.set(week, weekIds.size);

    weekdayValues[g].push(x);
    weekdayRows.push({
      g,
      block: weekIds.get(week)!,
      x,
    });

    if (!covered(ctx, a.date, b.date)) uncertainWeekdays.add(g);
  }

  const monthStats = worker && allow
    ? resampleFamily(monthRows, 12, SEASON_V2.monthSeed)
    : undefined;

  const weekdayStats = worker && allow
    ? resampleFamily(weekdayRows, 5, SEASON_V2.weekdaySeed)
    : undefined;

  const days = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu"];

  const quality = (uncertain: boolean): Quality =>
    !bars.length ? "na" :
    uncertain || ctx.replay || ctx.quality === "partial"
      ? "partial"
      : "ok";

  return {
    months: monthValues.map((xs, i) =>
      seasonBucketV2(
        i + 1,
        `Tháng ${i + 1}`,
        xs,
        quality(uncertainMonths.has(i)),
        allow,
        monthStats?.[i],
        uncertainMonths.has(i)
          ? "Một phần cuối tháng nằm ngoài lịch xác minh"
          : priceWarning(ctx),
      ),
    ),
    weekdays: weekdayValues.map((xs, i) =>
      seasonBucketV2(
        i + 1,
        days[i],
        xs,
        quality(uncertainWeekdays.has(i)),
        allow,
        weekdayStats?.[i],
        uncertainWeekdays.has(i)
          ? "Một phần khoảng cách phiên dùng lịch ước tính"
          : priceWarning(ctx),
      ),
    ),
    completedMonths: metric(
      monthRows.length,
      "Số lợi suất tháng hoàn tất sau kiểm tra hai đầu kỳ",
      quality(uncertainMonths.size > 0),
    ),
    eligibleDailyReturns: metric(
      weekdayRows.length,
      "Số lợi suất của hai phiên liên tiếp thuộc tháng đã hoàn tất",
      quality(uncertainWeekdays.size > 0),
    ),
    excludedMTD: metric<string>(
      bars.length ? currentMonth : null,
      "Tháng đang diễn ra được loại khỏi mẫu",
      bars.length ? "ok" : "na",
    ),
    method: metric(
      "Mô tả, chưa kiểm định",
      "Lợi suất đơn. Bootstrap theo năm hoặc tuần ISO. BH riêng cho 12 tháng và 5 thứ",
    ),
    monthEndWarnings: monthWarnings,
    observations: monthRows,
    seasCompletedMonths,
    excludedIncompleteMonths,
    inferenceMode: worker ? "worker" : "descriptive",
  };
}
