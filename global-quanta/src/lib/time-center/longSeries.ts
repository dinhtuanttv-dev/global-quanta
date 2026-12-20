
import type { Bar } from "../quant-core/math";
import { aggregate, closedIndex } from "../quant-core/mtf3/series";
import { dayNumberToIso, toDayNumber } from "../quant-cotuc";
import {
  calendarOf,
  covered,
  isHalted,
  validDate,
} from "./timeContext";
import {
  last,
  quantile,
  type InputBar,
  type Quality,
  type TimeCenterInput,
  type TimeContext,
} from "./types";
import { metric } from "./qualityV2";

export interface RejectedBars {
  readonly invalidDate: number;
  readonly invalidPrice: number;
  readonly invalidVolume: number;
  readonly incomplete: number;
  readonly nonTrading: number;
  readonly duplicates: number;
  readonly conflicts: number;
  readonly total: number;
}

export interface NormalizedDaily {
  readonly bars: Bar[];
  readonly rejected: RejectedBars;
  readonly outsideCalendar: number;
}

export interface BasisResult {
  readonly status: "ok" | "suspect" | "mismatch";
  readonly overlapDays: number;
  readonly comparedReturns: number;
  readonly matchedDayRatio: number;
  readonly matchedReturnRatio: number;
  readonly medianAbsDiff: number | null;
  readonly p95AbsDiff: number | null;
  readonly maxAbsDiff: number | null;
  readonly jumpDates: readonly string[];
  readonly medianPriceRatio: number | null;
  readonly reason: string;
}

export interface LongHistory {
  readonly source: "TA" | "ELLIOTT_D";
  readonly used: boolean;
  readonly basis: BasisResult;
  readonly nD: number;
  readonly nW: number;
  readonly nM: number;
  readonly from: string | null;
  readonly through: string | null;
  readonly rejected: RejectedBars;
  readonly outsideCalendar: number;
  readonly dataQuality: Quality;
  readonly warnings: readonly string[];
}

/**
 * Ngưỡng kỹ thuật cố định trước khi quan sát kết quả.
 * Lợi suất ở dạng thập phân. 0,001 tương ứng 10 điểm cơ bản.
 * Không hiệu chỉnh bằng dữ liệu 2025 trở đi.
 *
 * Cho phép hệ số đơn vị giá cố định, chẳng hạn đồng và nghìn đồng.
 * Không ghép hai chuỗi giá tuyệt đối tại một điểm nối.
 */
export const BASIS_LIMITS = {
  minimumReturns: 60,
  minimumCoverage: 0.95,
  minimumMatchedReturns: 0.95,
  matchedReturn: 0.001,
  median: 0.0002,
  p95: 0.001,
  maximum: 0.005,
  jump: 0.01,
  hardMedian: 0.002,
  hardP95: 0.005,
  hardMaximum: 0.02,
} as const;

function same(a: Bar, b: Bar): boolean {
  return a.open === b.open &&
    a.high === b.high &&
    a.low === b.low &&
    a.close === b.close &&
    a.volume === b.volume;
}

/**
 * Phần đuôi thuộc tương lai không được tham gia bất kỳ bộ đếm nào.
 * Ngày trùng giống hệt giữ một nến.
 * Ngày trùng khác OHLCV bị loại toàn bộ, không phụ thuộc thứ tự đầu vào.
 */
export function normalizeDaily(
  input: readonly InputBar[],
  ctx: TimeContext,
  options: { ignoreHalts?: boolean } = {},
): NormalizedDaily {
  const cal = calendarOf(ctx);
  const rows = new Map<string, Bar>();
  const conflicts = new Set<string>();
  const multiplicity = new Map<string, number>();

  let invalidDate = 0;
  let invalidPrice = 0;
  let invalidVolume = 0;
  let incomplete = 0;
  let nonTrading = 0;
  let duplicates = 0;
  let conflictingRows = 0;

  for (const b of input) {
    if (b.knownAt !== undefined && (
      !Number.isFinite(b.knownAt) || b.knownAt > ctx.observedAt
    )) continue;

    if (!validDate(b.date)) {
      invalidDate++;
      continue;
    }

    if (b.date > ctx.asOfSession) continue;

    if (b.partial || b.complete === false) {
      incomplete++;
      continue;
    }

    if (
      !Number.isFinite(b.open) ||
      !Number.isFinite(b.high) ||
      !Number.isFinite(b.low) ||
      !Number.isFinite(b.close) ||
      b.open <= 0 ||
      b.high <= 0 ||
      b.low <= 0 ||
      b.close <= 0 ||
      b.high < Math.max(b.open, b.close, b.low) ||
      b.low > Math.min(b.open, b.close, b.high)
    ) {
      invalidPrice++;
      continue;
    }

    if (!Number.isFinite(b.volume) || b.volume < 0) {
      invalidVolume++;
      continue;
    }

    const day = toDayNumber(b.date)!;
    const weekday = new Date(day * 86_400_000).getUTCDay();
    const verified = covered(ctx, b.date, b.date);

    // Ngoài lịch Gateway, giữ nến ngày thường thực quan sát được.
    // Không xóa nến chỉ vì quy tắc nghỉ ước tính khác nguồn giá.
    if (
      weekday === 0 ||
      weekday === 6 ||
      (verified && !cal.isTradingDay(day)) ||
      (!options.ignoreHalts && isHalted(ctx, b.date))
    ) {
      nonTrading++;
      continue;
    }

    if (conflicts.has(b.date)) {
      conflictingRows++;
      continue;
    }

    const clean: Bar = {
      date: b.date,
      open: b.open,
      high: b.high,
      low: b.low,
      close: b.close,
      volume: b.volume,
    };

    const old = rows.get(b.date);

    if (old) {
      if (same(old, clean)) {
        duplicates++;
        multiplicity.set(b.date, (multiplicity.get(b.date) ?? 1) + 1);
      } else {
        const count = multiplicity.get(b.date) ?? 1;
        duplicates -= count - 1;
        conflictingRows += count + 1;
        conflicts.add(b.date);
        rows.delete(b.date);
        multiplicity.delete(b.date);
      }
      continue;
    }

    rows.set(b.date, clean);
  }

  const bars = [...rows.values()].sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : 0,
  );

  let outsideCalendar = 0;

  for (const b of bars) {
    if (!covered(ctx, b.date, b.date)) outsideCalendar++;
  }

  const total = invalidDate + invalidPrice + invalidVolume +
    incomplete + nonTrading + duplicates + conflictingRows;

  return {
    bars,
    outsideCalendar,
    rejected: {
      invalidDate,
      invalidPrice,
      invalidVolume,
      incomplete,
      nonTrading,
      duplicates,
      conflicts: conflictingRows,
      total,
    },
  };
}

export function closedFromDaily(
  daily: Bar[],
  tf: "W" | "M",
): Bar[] {
  const higher = aggregate(daily, tf);
  const index = last(closedIndex(daily, higher, tf)) ?? -1;

  return higher.slice(0, index + 1);
}

/**
 * Hai đầu vào phải được chuẩn hóa và đã cắt tại cùng mốc quan sát.
 * Một cặp lợi suất chỉ được so khi ngày đầu và ngày cuối giống nhau
 * trong cả hai nguồn, đồng thời hai nến đứng liền nhau ở cả hai nguồn.
 */
export function reconcileBasis(
  daily750: readonly Readonly<Bar>[],
  longDaily: readonly Readonly<Bar>[],
): BasisResult {
  const cfg = BASIS_LIMITS;
  const lookup = new Map<string, number>();

  for (let j = 0; j < longDaily.length; j++) {
    lookup.set(longDaily[j].date, j);
  }

  const diffs: number[] = [];
  const ratios: number[] = [];
  const jumpDates: string[] = [];

  let overlapDays = 0;
  let matched = 0;
  let previousRatio: number | undefined;

  for (let i = 0; i < daily750.length; i++) {
    const a = daily750[i];
    const j = lookup.get(a.date);

    if (j === undefined) continue;

    const b = longDaily[j];

    if (!(a.close > 0 && b.close > 0)) continue;

    const ratio = b.close / a.close;
    if (!Number.isFinite(ratio) || ratio <= 0) continue;

    overlapDays++;
    ratios.push(ratio);

    if (
      previousRatio !== undefined &&
      Math.abs(ratio / previousRatio - 1) >= cfg.jump
    ) {
      jumpDates.push(a.date);
    }

    previousRatio = ratio;

    if (i === 0 || j === 0) continue;

    const pa = daily750[i - 1];
    const pb = longDaily[j - 1];

    if (pa.date !== pb.date || pa.close <= 0 || pb.close <= 0) {
      continue;
    }

    const diff = Math.abs(a.close / pa.close - b.close / pb.close);

    if (!Number.isFinite(diff)) continue;

    diffs.push(diff);
    if (diff <= cfg.matchedReturn) matched++;
  }

  diffs.sort((a, b) => a - b);
  ratios.sort((a, b) => a - b);

  const n = diffs.length;
  const medianAbsDiff = n ? quantile(diffs, 0.5) : null;
  const p95AbsDiff = n ? quantile(diffs, 0.95) : null;
  const maxAbsDiff = n ? diffs[n - 1] : null;
  const matchedDayRatio = daily750.length
    ? overlapDays / daily750.length
    : 0;

  const matchedReturnRatio = n ? matched / n : 0;

  let status: BasisResult["status"];
  let reason: string;

  if (
    jumpDates.length ||
    (medianAbsDiff !== null && medianAbsDiff > cfg.hardMedian) ||
    (p95AbsDiff !== null && p95AbsDiff > cfg.hardP95) ||
    (maxAbsDiff !== null && maxAbsDiff > cfg.hardMaximum)
  ) {
    status = "mismatch";
    reason = jumpDates.length
      ? `Phát hiện ${jumpDates.length} điểm nhảy tỷ lệ giá giữa hai nguồn`
      : "Sai lệch lợi suất vượt ngưỡng không tương thích";
  } else if (n < cfg.minimumReturns) {
    status = "suspect";
    reason = `Có ${n} cặp lợi suất, cần ${cfg.minimumReturns} cặp`;
  } else if (
    matchedDayRatio < cfg.minimumCoverage ||
    matchedReturnRatio < cfg.minimumMatchedReturns ||
    medianAbsDiff === null ||
    medianAbsDiff > cfg.median ||
    p95AbsDiff === null ||
    p95AbsDiff > cfg.p95 ||
    maxAbsDiff === null ||
    maxAbsDiff > cfg.maximum
  ) {
    status = "suspect";
    reason = "Độ phủ hoặc sai lệch lợi suất chưa đạt ngưỡng đối chiếu";
  } else {
    status = "ok";
    reason = "Phần chồng đạt ngưỡng đối chiếu lợi suất và cơ sở giá";
  }

  return {
    status,
    overlapDays,
    comparedReturns: n,
    matchedDayRatio,
    matchedReturnRatio,
    medianAbsDiff,
    p95AbsDiff,
    maxAbsDiff,
    jumpDates,
    medianPriceRatio: ratios.length ? quantile(ratios, 0.5) : null,
    reason,
  };
}

export interface LongSeriesResult {
  readonly history: LongHistory;
  readonly reference: TimeContext;
}

/**
 * Ngữ cảnh tham chiếu chỉ dùng trong lượt tính.
 * Không trả lại toàn bộ chuỗi dài hoặc ma trận MTF3 trong model worker.
 */
export function buildLongSeries(
  recent: TimeContext,
  input: TimeCenterInput,
): LongSeriesResult {
  const meta = input.longProvenance;

  const validSource = !meta || (
    meta.ticker.trim().toUpperCase() === recent.ticker &&
    meta.tf === "D" &&
    !meta.stale &&
    (meta.knownAt === undefined || (
      Number.isFinite(meta.knownAt) &&
      meta.knownAt <= recent.observedAt
    ))
  );

  const normalized = normalizeDaily(
    validSource ? input.longDaily ?? [] : [],
    recent,
  );

  const daily = normalized.bars;
  const weekly = closedFromDaily(daily, "W");
  const monthly = closedFromDaily(daily, "M");

  const basis = reconcileBasis(recent.closedDaily, daily);
  const from = daily[0]?.date ?? null;
  const through = last(daily)?.date ?? null;
  const warnings: string[] = [];

  if (!validSource) {
    warnings.push("Nguồn dài sai mã, sai khung, quá hạn hoặc chưa được biết");
  }

  if (normalized.rejected.total) {
    warnings.push(`Đã loại ${normalized.rejected.total} dòng không hợp lệ hoặc trùng`);
  }

  if (normalized.outsideCalendar) {
    warnings.push(
      `${normalized.outsideCalendar} nến ngoài phạm vi lịch Gateway`,
    );
  }

  if (input.replay && meta?.pointInTime !== true) {
    warnings.push("Chưa xác minh giá dài đúng tại thời điểm hồi phát");
  }

  const aligned = !!through && through === recent.dataThrough;
  const extendsHistory = !!from &&
    !!recent.closedDaily.length &&
    from < recent.closedDaily[0].date;

  if (daily.length && !aligned) {
    warnings.push("Ngày cuối nguồn dài khác ngày cuối chuỗi biểu đồ");
  }

  if (daily.length && !extendsHistory) {
    warnings.push("Nguồn bổ sung không mở rộng lịch sử");
  }

  if (basis.status !== "ok") warnings.push(basis.reason);

  const used = validSource &&
    basis.status === "ok" &&
    aligned &&
    extendsHistory &&
    daily.length > recent.closedDaily.length;

  const dataQuality: Quality = !daily.length
    ? "na"
    : warnings.length ? "partial" : "ok";

  const history: LongHistory = {
    source: used ? "ELLIOTT_D" : "TA",
    used,
    basis,
    nD: daily.length,
    nW: weekly.length,
    nM: monthly.length,
    from,
    through,
    rejected: normalized.rejected,
    outsideCalendar: normalized.outsideCalendar,
    dataQuality,
    warnings,
  };

  if (!used) return { history, reference: recent };

  const reason = warnings.join(". ") || "Lịch sử dài đã đối chiếu";

  // X2. Không thay thế context hiện tại bằng context dài.
  // Phiên thiếu ngoài vùng lịch xác minh không được suy thành lỗi toàn mã.
  let missing = 0;
  let halted = 0;
  let elapsed = 0;

  const cal = calendarOf(recent);
  const dates = new Set(daily.map(b => b.date));
  const verifiedFrom = recent.calendar.from;
  const verifiedTo = recent.calendar.to;

  if (from && through && verifiedFrom && verifiedTo) {
    const start = toDayNumber(from > verifiedFrom ? from : verifiedFrom)!;
    const end = toDayNumber(through < verifiedTo ? through : verifiedTo)!;

    for (let d = start + 1; d <= end; d++) {
      if (!cal.isTradingDay(d)) continue;

      elapsed++;
      const date = dayNumberToIso(d);

      if (isHalted(recent, date)) halted++;
      else if (!dates.has(date)) missing++;
    }
  }

  const coverageQuality: Quality = !verifiedFrom || !verifiedTo
    ? "na"
    : normalized.outsideCalendar ? "partial" : "ok";

  const localQuality: Quality = missing || warnings.length
    ? "partial"
    : "ok";

  const localReason = missing
    ? `${reason}. Thiếu ${missing} phiên trong vùng lịch xác minh`
    : reason;

  const reference: TimeContext = {
    ...recent,
    closedDaily: daily,
    closedWeekly: weekly,
    closedMonthly: monthly,
    dataThrough: through,
    nD: metric(daily.length, "Số nến D dài đã đóng", localQuality),
    nW: metric(weekly.length, "Số tuần dài đã đóng theo MTF3", localQuality),
    nM: metric(monthly.length, "Số tháng dài đã đóng theo MTF3", localQuality),
    elapsedSessions: metric(
      coverageQuality === "na" ? null : elapsed,
      "Chỉ đếm trong phần lịch đã xác minh",
      coverageQuality,
    ),
    missingSessions: metric(
      coverageQuality === "na" ? null : missing,
      "Số phiên thiếu trong phần lịch đã xác minh",
      coverageQuality,
    ),
    haltedSessions: metric(
      coverageQuality === "na" ? null : halted,
      "Số phiên tạm ngừng đã biết trong phần lịch đã xác minh",
      coverageQuality,
    ),
    quality: localQuality,
    reason: localReason,
    warnings: missing ? [...warnings, localReason] : warnings,
  };

  return {
    history: { ...history, dataQuality: localQuality },
    reference,
  };
}
