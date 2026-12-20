<!-- T-077 · GPT (Codex CLI) · 2026-12-20 06:10 UTC -->

| Tệp | Mới/sửa | Mục đích | API repo đã dùng (file:dòng) | Hạng mục |
|---|---|---|---|---|
| `src/lib/time-center/v2Types.ts` | Mới | Mở rộng kiểu bằng declaration merging, giữ nguyên hợp đồng v1 | `types.ts:17–21,64–69,90–136,175–183` | 1–9 |
| `src/lib/time-center/qualityV2.ts` | Mới | Tách chất lượng dữ liệu, cỡ mẫu và trạng thái kiểm định | `types.ts:23–47,202–259` | 9 |
| `src/lib/time-center/longSeries.ts` | Mới | Chuẩn hóa D dài, đối chiếu cơ sở giá, dựng W/M và kiểm tra độ phủ lịch cục bộ | `timeContext.ts:48–50,105–139,203–211,226–234`; `quant-core/mtf3/series.ts:47–75` | 1, 2, 5, 9 |
| `src/lib/time-center/historyV2.ts` | Mới | Phân bố nhịp, độ trễ, Stage dài và Cycle3D-W | `structureTime.ts:116–229`; `stageTime.ts:24–25,97–267`; `cycleTime.ts:75–189`; `quant-core/mtf3/structure.ts:7–39,180–209` | 2, 4, 9 |
| `src/lib/time-center/seasonStats.ts` | Mới | Wilson 90%, bootstrap theo cụm, hoán vị, BH | `backend/src/market/seasonality/monthly.js:46–65`; `strength.js:39–70`; `types.ts:185–196` | 3, 9 |
| `src/lib/time-center/seasonTimeV2.ts` | Mới | Mùa vụ tháng/thứ có kiểm tra cuối kỳ, hiệu ứng và KTC | `seasonTime.ts:39–92,112–204`; `backend/src/market/seasonality/monthly.js:13–44` | 2, 3, 5, 9 |
| `src/lib/time-center/calendarV2.ts` | Mới | Snapshot độc lập, ĐHĐCĐ, quyền, khoảng sự kiện, tạm ngừng và xuất ICS | `calendarTime.ts:58–157,171–223,248–413`; `events/calendar.ts:2–10,59–70`; `kqkd/types.ts:10–29` | 4, 5, 6 |
| `src/lib/time-center/benchmark.ts` | Mới | Căn ngày VNINDEX, tuổi Stage, tương quan 60 phiên và pha | `quant-core/mtf3/ribbon.ts:41–89`; `quant-core/mtf3/structure.ts:180–209`; `quant-core/cycle3d/schools/timeCycleCore.ts:159–172` | 7 |
| `src/lib/time-center/drawdownTime.ts` | Mới | Các đợt dưới đỉnh đã hoàn tất và đang diễn ra | `types.ts:202–259`; `timeContext.ts:105–125` | 8, 9 |
| `src/lib/time-center/answers.ts` | Mới | Sáu câu trả lời có điều kiện và ba đơn vị tuổi nhịp | `structureTime.ts:193–229`; `stageTime.ts:246–266`; `summary.ts:29–126` | 4, 5 |
| `src/lib/time-center/index.ts` | Sửa toàn bộ | Điểm vào v1/v2, ghép kết quả worker và lịch nhẹ | `index.ts:40–145`; `convergeTime.ts:130–149,266–330` | 1–9 |
| `src/components/MainTabs/TaVnIndex/timeCenter/timeCenter.worker.ts` | Sửa toàn bộ | Chạy lấy mẫu nặng trong worker | `timeCenter.worker.ts:2–25`; `useTimeCenter.ts:85–162` | 3 |
| `src/lib/time-center/longSeries.test.ts` | Mới | Chuẩn hóa, đối chiếu, tiền tố, lịch nghỉ và MTF3 | `timeContext.test.ts`; `quant-core/mtf3/series.ts:51–75` | 1, 2, 5 |
| `src/lib/time-center/seasonV2.test.ts` | Mới | Biên mẫu, Wilson, BH, bootstrap và tháng thiếu cuối kỳ | `types.test.ts:28–64`; `seasonTime.test.ts` | 3, 9 |
| `src/lib/time-center/calendarV2.test.ts` | Mới | Hồi quy X3–X6, replay, sự kiện họp, ICS | `calendarTime.test.ts:11–131` | 4, 5, 6 |
| `src/lib/time-center/modelV2.test.ts` | Mới | Tương thích v1, lịch sử dài, benchmark, drawdown, ngân sách | `index.ts:108–145`; `cycleTime.test.ts`; `stageTime.test.ts` | 1–9 |

```ts
// FILE: global-quanta/src/lib/time-center/v2Types.ts

import type { CorpEvent } from "../events/calendar";
import type {
  CorpRow,
  EarningsRow,
  EventSnapshot,
  Field,
  InputBar,
  Quality,
} from "./types";

export type ValidationStatus = "mo-ta";

export interface QualityDetail {
  readonly dataQuality: Quality;
  readonly sampleQuality: Quality;
  readonly validationStatus: ValidationStatus;
}

export type CorporateRowV2 = CorpRow & Partial<Pick<
  CorpEvent,
  "meeting" | "end" | "type" | "cat" | "group" | "label" |
  "title" | "period" | "year" | "cash" | "ratio"
>>;

interface SnapshotBaseV2 {
  readonly ticker: string;
  readonly knownAt: number;
  readonly archived: boolean;
}

export type SourceSnapshot =
  | (SnapshotBaseV2 & {
      readonly source: "corporate";
      readonly rows: readonly CorporateRowV2[];
    })
  | (SnapshotBaseV2 & {
      readonly source: "earnings";
      readonly rows: readonly EarningsRow[];
    });

export interface HaltCoverage {
  readonly from: string;
  readonly to: string;
  readonly knownAt: number;
  readonly archived: boolean;
}

export interface LongProvenance {
  readonly ticker: string;
  readonly tf: "D";
  readonly stale?: boolean;
  readonly knownAt?: number;
  readonly pointInTime?: boolean;
}

export interface BenchmarkProvenance {
  readonly ticker: "VNINDEX";
  readonly stale?: boolean;
  readonly knownAt?: number;
}

export type Interval = readonly [number, number];

export type Significance =
  | "chua-co-y-nghia"
  | "goi-y"
  | "chua-du-mau";

export interface SeasonInference {
  readonly wilson90: Field<Interval>;
  readonly medianCI95: Field<Interval>;
  readonly effect: Field<number>;
  readonly effectCI95: Field<Interval>;
  readonly p: Field<number>;
  readonly q: Field<number>;
  readonly significance: Significance;
  readonly clusters: number;
  readonly bootstrapN: number;
  readonly permutations: number;
}

declare module "./types" {
  interface Field<T> {
    readonly detail?: QualityDetail;
  }

  interface TimeCenterInput {
    readonly v2?: boolean;
    readonly longDaily?: readonly InputBar[];
    readonly longProvenance?: LongProvenance;
    readonly benchmarkDaily?: readonly InputBar[];
    readonly benchmarkProvenance?: BenchmarkProvenance;
    readonly sourceSnapshots?: readonly SourceSnapshot[];
    readonly haltCoverage?: HaltCoverage;
  }
}

declare module "./seasonTime" {
  interface SeasonBucket {
    readonly inference?: SeasonInference;
    readonly q?: Field<number>;
    readonly significance?: Significance;
  }
}

/**
 * Chuyển bản lưu v1 đầy đủ thành hai bản độc lập.
 * Mảng rỗng trong bản lưu hợp lệ có nghĩa nguồn đã trả về rỗng.
 * Không dùng mảng rỗng để đại diện cho lỗi tải nguồn.
 */
export function splitSnapshot(
  snapshot: EventSnapshot,
): readonly SourceSnapshot[] {
  const common = {
    ticker: snapshot.ticker,
    knownAt: snapshot.knownAt,
    archived: snapshot.archived,
  };

  return [
    {
      ...common,
      source: "corporate",
      rows: snapshot.corporate,
    },
    {
      ...common,
      source: "earnings",
      rows: snapshot.earnings,
    },
  ];
}
```

```ts
// FILE: global-quanta/src/lib/time-center/qualityV2.ts

import {
  distribution,
  field,
  na,
  type Distribution,
  type Field,
  type Quality,
} from "./types";
import type { QualityDetail } from "./v2Types";

export function worst(...values: readonly Quality[]): Quality {
  if (values.includes("na")) return "na";
  return values.includes("partial") ? "partial" : "ok";
}

export function sampleQuality(
  n: number,
  minimum = 10,
  full = 20,
): Quality {
  if (!Number.isFinite(n) || n < minimum) return "na";
  return n < full ? "partial" : "ok";
}

export function qualityDetail(
  dataQuality: Quality,
  sample: Quality = "ok",
): QualityDetail {
  return {
    dataQuality,
    sampleQuality: sample,
    validationStatus: "mo-ta",
  };
}

export function detailed<T>(
  source: Field<T>,
  dataQuality: Quality,
  sample: Quality = "ok",
): Field<T> {
  const quality = source.value === null
    ? "na"
    : worst(source.quality, dataQuality, sample);

  return {
    ...source,
    quality,
    detail: qualityDetail(dataQuality, sample),
  };
}

export function metric<T>(
  value: T | null,
  reason: string,
  dataQuality: Quality = "ok",
  sample: Quality = "ok",
): Field<T> {
  if (value === null || dataQuality === "na" || sample === "na") {
    return detailed(na<T>(reason), dataQuality, sample);
  }

  return detailed(field(value, reason), dataQuality, sample);
}

export function distributionV2(
  values: readonly number[],
  current?: number,
  dataQuality: Quality = "ok",
  warning?: string,
): Distribution {
  const d = distribution(values, current, warning);
  const n = d.n.value ?? 0;
  const small = sampleQuality(n);
  const full = sampleQuality(n, 20, 20);

  return {
    n: detailed(d.n, dataQuality, "ok"),
    median: detailed(d.median, dataQuality, small),
    min: detailed(d.min, dataQuality, small),
    max: detailed(d.max, dataQuality, small),
    p25: detailed(d.p25, dataQuality, full),
    p75: detailed(d.p75, dataQuality, full),
    percentile: detailed(d.percentile, dataQuality, full),
  };
}
```

```ts
// FILE: global-quanta/src/lib/time-center/longSeries.ts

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
```

```ts
// FILE: global-quanta/src/lib/time-center/historyV2.ts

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
```

```ts
// FILE: global-quanta/src/lib/time-center/seasonStats.ts

import { quantile } from "./types";
import type { Interval } from "./v2Types";

/**
 * Các tham số được cố định trước khi xem kết quả.
 * Không chỉnh seed, cỡ khối, ngưỡng q hoặc số lượt theo dữ liệu 2025+.
 * UI sử dụng toàn bộ tiền tố hợp lệ đến thời điểm quan sát.
 */
export const SEASON_V2 = {
  monthSeed: 0x74630121,
  weekdaySeed: 0x74630122,
  permutations: 2000,
  maxBootstrap: 999,
  bootstrapWork: 1_200_000,
  minimumBootstrap: 199,
  maximumRows: 6000,
  minimumDescription: 10,
  minimumInference: 20,
  qLimit: 0.1,
} as const;

export interface SeasonObservation {
  readonly g: number;
  readonly block: number;
  readonly x: number;
}

export interface ResampledBucket {
  readonly medianCI95: Interval | null;
  readonly effect: number | null;
  readonly effectCI95: Interval | null;
  readonly p: number | null;
  readonly q: number | null;
  readonly clusters: number;
  readonly bootstrapN: number;
  readonly permutations: number;
}

/** Port hàm Wilson thuần từ monthly.js:46–55. */
export function wilson90(k: number, n: number): Interval | null {
  if (
    !Number.isInteger(n) ||
    !Number.isInteger(k) ||
    n <= 0 ||
    k < 0 ||
    k > n
  ) return null;

  const z = 1.6448536269514722;
  const z2 = z * z;
  const p = k / n;
  const den = 1 + z2 / n;
  const mid = (p + z2 / (2 * n)) / den;
  const half = z * Math.sqrt(
    p * (1 - p) / n + z2 / (4 * n * n),
  ) / den;

  return [
    Math.max(0, mid - half),
    Math.min(1, mid + half),
  ];
}

/**
 * BH với số giả thuyết cố định của họ.
 * Ô chưa đủ mẫu giữ null và tương đương p=1 khi tính hệ số m.
 * Không thu nhỏ họ sau khi xem dữ liệu.
 */
export function benjaminiHochberg(
  values: readonly (number | null)[],
  familySize = values.length,
): (number | null)[] {
  if (!Number.isInteger(familySize) || familySize < values.length) {
    throw new RangeError("Kích thước họ kiểm định không hợp lệ");
  }

  const entries: { p: number; i: number }[] = [];

  values.forEach((p, i) => {
    if (p === null) return;

    if (!Number.isFinite(p) || p < 0 || p > 1) {
      throw new RangeError("Giá trị p nằm ngoài khoảng từ 0 tới 1");
    }

    entries.push({ p, i });
  });

  entries.sort((a, b) => a.p - b.p || a.i - b.i);

  const output = new Array<number | null>(values.length).fill(null);
  let running = 1;

  for (let i = entries.length - 1; i >= 0; i--) {
    running = Math.min(
      running,
      entries[i].p * familySize / (i + 1),
    );

    output[entries[i].i] = running;
  }

  return output;
}

function random(seed: number): () => number {
  let state = (seed >>> 0) || 0x6d2b79f5;

  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

function interval95(values: number[]): Interval | null {
  if (!values.length) return null;

  values.sort((a, b) => a - b);

  return [
    quantile(values, 0.025),
    quantile(values, 0.975),
  ];
}

function emptyBucket(clusters = 0): ResampledBucket {
  return {
    medianCI95: null,
    effect: null,
    effectCI95: null,
    p: null,
    q: null,
    clusters,
    bootstrapN: 0,
    permutations: 0,
  };
}

/**
 * Một họ gồm 12 tháng hoặc 5 thứ.
 *
 * Tháng dùng cụm năm dương lịch.
 * Thứ dùng cụm tuần ISO.
 *
 * Biến đích là trung vị nhóm trừ trung vị toàn mẫu cùng họ.
 * Mỗi lượt bootstrap lấy lại nguyên cụm với hoàn lại.
 * Hai trung vị được tính trên cùng một mẫu bootstrap.
 *
 * Phép kiểm hai phía dịch vòng nhãn trong từng cụm độc lập.
 * Chỉ dịch trên các ô có dữ liệu, giữ nguyên vị trí ô thiếu.
 *
 * Sắp xếp lợi suất một lần, dùng trọng số nguyên để tìm trung vị.
 * Không tạo và sắp xếp lại chuỗi giá trong từng lượt.
 */
export function resampleFamily(
  rows: readonly SeasonObservation[],
  k: 5 | 12,
  seed: number,
): ResampledBucket[] {
  const N = rows.length;
  const empty = () => Array.from({ length: k }, () => emptyBucket());

  if (N === 0 || N > SEASON_V2.maximumRows) return empty();

  const clusterIds = new Map<number, number>();
  const normalized: SeasonObservation[] = [];
  const clusterSets = Array.from({ length: k }, () => new Set<number>());

  for (const row of rows) {
    if (
      !Number.isFinite(row.x) ||
      !Number.isInteger(row.g) ||
      row.g < 0 ||
      row.g >= k ||
      !Number.isInteger(row.block)
    ) {
      throw new RangeError("Quan sát mùa vụ không hợp lệ");
    }

    if (!clusterIds.has(row.block)) {
      clusterIds.set(row.block, clusterIds.size);
    }

    const block = clusterIds.get(row.block)!;
    clusterSets[row.g].add(block);
    normalized.push({ ...row, block });
  }

  normalized.sort((a, b) => a.block - b.block || a.g - b.g);

  const blocks = clusterIds.size;

  if (blocks < SEASON_V2.minimumDescription) {
    return clusterSets.map(s => emptyBucket(s.size));
  }

  const order = normalized.slice().sort((a, b) => a.x - b.x);
  const first = new Int32Array(blocks + 1);
  const group = new Uint8Array(N);
  const ids = new Int32Array(N);
  const data = new Float64Array(N);
  const counts = new Int32Array(k);

  const index = new Map(
    normalized.map((r, i) => [r, i] as const),
  );

  for (let i = 0; i < N; i++) {
    const r = normalized[i];

    first[r.block + 1]++;
    group[i] = r.g;
    counts[r.g]++;
    ids[i] = index.get(order[i])!;
    data[i] = order[i].x;
  }

  for (let i = 1; i <= blocks; i++) {
    first[i] += first[i - 1];
  }

  const pool = (data[(N - 1) >> 1] + data[N >> 1]) / 2;

  const work = new Int32Array(k);
  const med = new Float64Array(k);
  const delta = new Float64Array(k);
  const hits = new Int32Array(k);
  const labels = group.slice();
  const weight = new Int32Array(blocks);

  const intervals = Array.from({ length: k }, () => ({
    median: [] as number[],
    effect: [] as number[],
  }));

  const eligible = Array.from({ length: k }, (_, g) =>
    counts[g] >= SEASON_V2.minimumInference &&
    clusterSets[g].size >= SEASON_V2.minimumInference &&
    counts[g] < N,
  );

  const permutations = eligible.some(Boolean)
    ? SEASON_V2.permutations
    : 0;

  const permutationRandom = random(seed);
  const bootstrapRandom = random(seed ^ 0x9e3779b9);

  for (let b = 0; b <= permutations; b++) {
    if (b > 0) {
      for (let j = 0; j < blocks; j++) {
        const start = first[j];
        const end = first[j + 1];
        const length = end - start;

        let p = start + Math.floor(permutationRandom() * length);

        for (let i = start; i < end; i++) {
          labels[i] = group[p++];
          if (p === end) p = start;
        }
      }
    }

    work.set(counts);

    // t giảm hai đơn vị cho mỗi quan sát.
    // t=1 là trung vị lẻ, t=2 và t=0 là hai phần tử giữa.
    for (let i = 0; i < N; i++) {
      const g = labels[ids[i]];
      const t = work[g];

      work[g] = t - 2;

      if (t === 1 || t === 2) {
        med[g] = data[i];
      } else if (t === 0) {
        med[g] = (med[g] + data[i]) / 2;
      }
    }

    for (let g = 0; g < k; g++) {
      const d = med[g] - pool;

      if (b === 0) {
        delta[g] = d;
      } else if (Math.abs(d) >= Math.abs(delta[g]) - 1e-15) {
        hits[g]++;
      }
    }
  }

  const B = Math.min(
    SEASON_V2.maxBootstrap,
    Math.floor(SEASON_V2.bootstrapWork / N),
  );

  if (B < SEASON_V2.minimumBootstrap) {
    return clusterSets.map(s => emptyBucket(s.size));
  }

  for (let b = 0; b < B; b++) {
    weight.fill(0);
    work.fill(0);

    let total = 0;

    for (let j = 0; j < blocks; j++) {
      const c = Math.floor(bootstrapRandom() * blocks);
      weight[c]++;
      total += first[c + 1] - first[c];

      for (let i = first[c]; i < first[c + 1]; i++) {
        work[group[i]]++;
      }
    }

    let reference = 0;
    med.fill(NaN);

    for (let i = 0; i < N; i++) {
      const w = 2 * weight[order[i].block];
      if (w === 0) continue;

      const g = order[i].g;
      const t = work[g];

      if (t === 0) {
        med[g] = (med[g] + data[i]) / 2;
      } else if (t > 0 && t <= w) {
        med[g] = data[i];
      }

      work[g] -= w;

      if (total === 0) {
        reference = (reference + data[i]) / 2;
      } else if (total > 0 && total <= w) {
        reference = data[i];
      }

      total -= w;
    }

    for (let g = 0; g < k; g++) {
      if (!Number.isFinite(med[g])) continue;

      intervals[g].median.push(med[g]);
      intervals[g].effect.push(med[g] - reference);
    }
  }

  const ps = eligible.map((valid, g) =>
    valid ? (1 + hits[g]) / (1 + permutations) : null,
  );

  const qs = benjaminiHochberg(ps, k);

  return intervals.map((values, g) => {
    const enough = counts[g] >= SEASON_V2.minimumDescription &&
      clusterSets[g].size >= SEASON_V2.minimumDescription &&
      values.median.length >= Math.ceil(B * 0.9);

    return {
      medianCI95: enough ? interval95(values.median) : null,
      effect: enough && counts[g] < N ? delta[g] : null,
      effectCI95: enough && counts[g] < N
        ? interval95(values.effect)
        : null,
      p: enough ? ps[g] : null,
      q: enough ? qs[g] : null,
      clusters: clusterSets[g].size,
      bootstrapN: enough ? values.median.length : 0,
      permutations: enough && eligible[g] ? permutations : 0,
    };
  });
}
```

```ts
// FILE: global-quanta/src/lib/time-center/seasonTimeV2.ts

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
    seasCompletedMonths,
    excludedIncompleteMonths,
    inferenceMode: worker ? "worker" : "descriptive",
  };
}
```

```ts
// FILE: global-quanta/src/lib/time-center/calendarV2.ts

import type { CorpEvent } from "../events/calendar";
import type { KqkdCalendar } from "../kqkd/types";
import { dayNumberToIso, toDayNumber } from "../quant-cotuc";
import {
  countSessions,
  isHalted,
  validDate,
} from "./timeContext";
import {
  settlementTime,
  type CalendarEvent,
  type CalendarTime,
  type EventKind,
  type Settlement,
} from "./calendarTime";
import {
  field,
  na,
  type Field,
  type Quality,
  type TimeCenterInput,
  type TimeContext,
  type TimeMark,
} from "./types";
import {
  splitSnapshot,
  type CorporateRowV2,
  type SourceSnapshot,
} from "./v2Types";
import { metric } from "./qualityV2";

export type EventKindV2 = EventKind | "MEETING";
export type SourceState = "available" | "missing" | "not-applicable";
export type SettlementPosition = "BEFORE" | "INSIDE" | "AFTER";

export interface CalendarEventV2 extends Omit<CalendarEvent, "kind"> {
  readonly ticker: string;
  readonly kind: EventKindV2;
  readonly conflict: boolean;
  readonly checkLevel?: NonNullable<CorpEvent["check"]>["level"];
  readonly rightType?: string;
  readonly category?: string;
  readonly period?: number | null;
  readonly year?: number | null;
  readonly fiscal?: string;
  readonly jumpDate?: string;
  readonly sessionsToStart: Field<number>;
  readonly countdown: Field<number>;
  readonly settlementPosition: Field<SettlementPosition>;
  readonly countdownText: Field<string>;
}

export interface EventAgenda {
  readonly corporate: SourceState;
  readonly earnings: SourceState;
  readonly corporateKnownAt: number | null;
  readonly earningsKnownAt: number | null;
  readonly events: readonly CalendarEventV2[];
  readonly upcoming: readonly CalendarEventV2[];
  readonly nearest: Field<CalendarEventV2>;
  readonly conflicts: number;
  readonly settlement: Settlement;
}

export interface CalendarV2Result {
  readonly agenda: EventAgenda;
  readonly calendar: CalendarTime;
}

export interface LiveEventSources {
  readonly ticker: string;
  readonly corporate?: {
    readonly ticker: string;
    readonly events: readonly CorpEvent[];
    readonly receivedAt: number;
  } | null;
  readonly earnings?: {
    readonly data: KqkdCalendar;
    readonly receivedAt: number;
  } | null;
}

/**
 * Adapter thuần cho useTimeCenter.
 * receivedAt do lớp tích hợp cấp độc lập cho từng nguồn.
 * Không gọi Date.now(), không dùng thời điểm của nguồn kia.
 */
export function liveEventSnapshots(
  input: LiveEventSources,
): SourceSnapshot[] {
  const ticker = input.ticker.trim().toUpperCase();
  const out: SourceSnapshot[] = [];
  const corp = input.corporate;
  const earnings = input.earnings;

  if (
    corp &&
    corp.ticker.trim().toUpperCase() === ticker &&
    Number.isFinite(corp.receivedAt) &&
    Array.isArray(corp.events)
  ) {
    const rows: CorporateRowV2[] = corp.events
      .filter(e => e.t.trim().toUpperCase() === ticker)
      .map(e => ({
        id: e.id,
        t: e.t,
        ex: e.ex,
        record: e.record,
        pay: e.pay,
        meeting: e.meeting,
        end: e.end,
        disclosed: e.disclosed,
        changed: e.changed,
        check: e.check,
        type: e.type,
        cat: e.cat,
        group: e.group,
        label: e.label,
        title: e.title,
        period: e.period,
        year: e.year,
        cash: e.cash,
        ratio: e.ratio,
      }));

    out.push({
      source: "corporate",
      ticker,
      knownAt: corp.receivedAt,
      archived: false,
      rows,
    });
  }

  if (
    earnings &&
    Number.isFinite(earnings.receivedAt) &&
    earnings.data?.current?.quarter &&
    earnings.data?.next?.quarter &&
    Array.isArray(earnings.data.current.rows) &&
    Array.isArray(earnings.data.next.rows)
  ) {
    const rows = [
      earnings.data.current,
      earnings.data.next,
    ].flatMap(season =>
      season.rows
        .filter(e => e.t.trim().toUpperCase() === ticker)
        .map(e => ({
          t: e.t,
          fiscal: season.quarter.fiscal,
          status: e.status,
          date: e.date,
          source: e.source,
          expected: e.expected,
          band: e.band,
          ownN: e.ownN,
        })),
    );

    out.push({
      source: "earnings",
      ticker,
      knownAt: earnings.receivedAt,
      archived: false,
      rows,
    });
  }

  return out;
}

export function selectSources(
  ctx: TimeContext,
  input: Pick<TimeCenterInput, "sourceSnapshots" | "eventSnapshots">,
) {
  let corporate: Extract<SourceSnapshot, { source: "corporate" }> | null = null;
  let earnings: Extract<SourceSnapshot, { source: "earnings" }> | null = null;

  const snapshots = [
    ...(input.eventSnapshots ?? []).flatMap(splitSnapshot),
    ...(input.sourceSnapshots ?? []),
  ];

  for (const s of snapshots) {
    if (
      s.ticker.trim().toUpperCase() !== ctx.ticker ||
      !Number.isFinite(s.knownAt) ||
      s.knownAt > ctx.observedAt ||
      (ctx.replay && !s.archived) ||
      !Array.isArray(s.rows)
    ) continue;

    if (s.source === "corporate") {
      if (!corporate || s.knownAt >= corporate.knownAt) {
        corporate = s;
      }
    } else if (!earnings || s.knownAt >= earnings.knownAt) {
      earnings = s;
    }
  }

  return { corporate, earnings };
}

export function settlementV2(
  ctx: TimeContext,
  input: Pick<TimeCenterInput, "purchaseDate" | "halts" | "haltCoverage">,
): Settlement {
  const result = settlementTime(ctx, input.purchaseDate);
  const target = result.settlementDate.value;

  if (!target) return result;

  const coverage = input.haltCoverage;

  const verified = !!coverage &&
    Array.isArray(input.halts) &&
    validDate(coverage.from) &&
    validDate(coverage.to) &&
    coverage.from <= target &&
    target <= coverage.to &&
    Number.isFinite(coverage.knownAt) &&
    coverage.knownAt <= ctx.observedAt &&
    (!ctx.replay || coverage.archived);

  if (isHalted(ctx, target)) {
    return {
      ...result,
      haltedAtSettlement: metric(
        true,
        "Có thông báo tạm ngừng tại ngày thanh toán",
      ),
    };
  }

  return {
    ...result,
    haltedAtSettlement: verified
      ? metric(false, "Không ghi nhận tạm ngừng trong nguồn đã xác minh")
      : metric<boolean>(
          null,
          "Chưa xác minh tình trạng tạm ngừng tại ngày thanh toán",
          "na",
        ),
  };
}

interface EventSpec {
  id: string;
  originId: string;
  kind: EventKindV2;
  label: string;
  eventAt: string;
  from: string;
  to: string;
  estimated: boolean;
  knownAt: number;
  row?: CorporateRowV2;
  fiscal?: string;
  warning?: string;
}

function makeEventV2(
  ctx: TimeContext,
  spec: EventSpec,
  settlement: Settlement,
  chartDates: ReadonlySet<string>,
): CalendarEventV2 | null {
  if (
    !validDate(spec.eventAt) ||
    !validDate(spec.from) ||
    !validDate(spec.to) ||
    spec.from > spec.to ||
    spec.eventAt < spec.from ||
    spec.eventAt > spec.to ||
    !Number.isFinite(spec.knownAt) ||
    spec.knownAt > ctx.observedAt
  ) return null;

  const status: NonNullable<CalendarEvent["status"]["value"]> =
    spec.to < ctx.today ? "PAST" :
    spec.from > ctx.today ? "UPCOMING" :
    spec.from === spec.to ? "TODAY" : "IN_RANGE";

  const start = countSessions(ctx, ctx.today, spec.from);
  const end = countSessions(ctx, ctx.today, spec.to);
  const inRange = status === "IN_RANGE";
  const countdown = inRange ? end : start;
  const conflict = spec.row?.check?.level === "CONFLICT";

  const notes = [
    conflict ? "Ngày mâu thuẫn giữa các nguồn" : "",
    spec.estimated ? "Ngày hoặc khoảng dự kiến" : "",
    spec.warning ?? "",
    start.quality !== "ok" ? start.reason : "",
    end.quality !== "ok" ? end.reason : "",
  ].filter(Boolean);

  const reason = [...new Set(notes)].join(". ") ||
    "Sự kiện đã biết tại thời điểm quan sát";

  const quality: Quality = notes.length ? "partial" : "ok";

  const read = <T>(value: T, label: string): Field<T> =>
    metric(value, notes.length ? `${label}. ${reason}` : label, quality);

  let text: string | null = null;

  if (status === "IN_RANGE" && end.value !== null) {
    text = `Đang trong khoảng, còn ${Math.max(0, end.value)} phiên đến cuối`;
  } else if (status === "TODAY") {
    text = "Hôm nay";
  } else if (status === "UPCOMING" && start.value !== null) {
    text = spec.from === spec.to
      ? `Còn ${Math.max(0, start.value)} phiên`
      : end.value === null
        ? `Còn ${Math.max(0, start.value)} phiên đến đầu khoảng`
        : `Còn ${Math.max(0, start.value)} phiên đến đầu và ${Math.max(0, end.value)} phiên đến cuối khoảng`;
  } else if (status === "PAST" && end.value !== null) {
    text = `Đã qua ${Math.abs(end.value)} phiên`;
  }

  const target = settlement.settlementDate.value;
  const settlementPosition: SettlementPosition | null = !target
    ? null
    : target < spec.from ? "BEFORE"
    : target > spec.to ? "AFTER"
    : "INSIDE";

  const jumpDate = !conflict &&
    !spec.estimated &&
    spec.eventAt < ctx.today &&
    chartDates.has(spec.eventAt)
    ? spec.eventAt
    : undefined;

  return {
    ticker: ctx.ticker,
    id: spec.id,
    originId: spec.originId,
    kind: spec.kind,
    label: read(spec.label, "Loại sự kiện"),
    eventAt: read(spec.eventAt, "Ngày sự kiện hoặc ngày trung tâm dự kiến"),
    knownAt: metric(spec.knownAt, "Thời điểm nhận bản dữ liệu"),
    asOf: ctx.observedAt,
    from: read(spec.from, "Ngày đầu khoảng"),
    to: read(spec.to, "Ngày cuối khoảng"),

    // X6. Giữ khoảng cách có dấu ở trường riêng.
    // Thẻ cũ đọc sessions nên khi đang trong khoảng phải dùng ngày cuối.
    sessions: countdown,
    sessionsToStart: start,
    sessionsToEnd: end,
    countdown,
    countdownText: metric<string>(
      text,
      text ?? "Khoảng cách vượt giới hạn bộ đếm",
      text ? quality : "na",
    ),

    status: read(status, "Vị trí so với ngày quan sát"),
    estimated: spec.estimated,
    conflict,
    checkLevel: spec.row?.check?.level,
    rightType: spec.row?.type,
    category: spec.row?.cat,
    period: spec.row?.period,
    year: spec.row?.year,
    fiscal: spec.fiscal,
    ...(jumpDate ? { jumpDate } : {}),
    settlementPosition: metric<SettlementPosition>(
      settlementPosition,
      target
        ? "Vị trí ngày thanh toán giả định so với khoảng sự kiện"
        : "Chưa có ngày thanh toán giả định",
      target ? settlement.settlementDate.quality : "na",
    ),
    quality,
    reason,
  };
}

function legacyEvent(
  e: CalendarEventV2,
): e is CalendarEventV2 & { kind: EventKind } {
  return e.kind !== "MEETING";
}

function eventMark(
  ctx: TimeContext,
  e: CalendarEventV2,
): TimeMark | null {
  if (!legacyEvent(e) || e.conflict) return null;

  const from = e.from.value;
  const to = e.to.value;
  const knownAt = e.knownAt.value;
  const label = e.label.value;

  if (!from || !to || knownAt === null || !label) return null;

  return {
    ticker: ctx.ticker,
    source: e.kind,
    originId: e.originId,
    label,
    from,
    to,
    knownAt,
    asOf: ctx.observedAt,
    estimated: e.estimated,
    quality: e.quality,
    reason: e.reason,
  };
}

export function calendarV2(
  ctx: TimeContext,
  input: Pick<
    TimeCenterInput,
    "purchaseDate" | "eventSnapshots" | "sourceSnapshots" |
    "halts" | "haltCoverage"
  >,
): CalendarV2Result {
  const settlement = settlementV2(ctx, input);
  const { corporate, earnings } = selectSources(ctx, input);
  const chartDates = new Set(ctx.closedDaily.map(b => b.date));
  const map = new Map<string, CalendarEventV2>();

  const add = (spec: EventSpec) => {
    const event = makeEventV2(ctx, spec, settlement, chartDates);
    if (!event) return;

    const key = `${event.id}|${spec.from}|${spec.to}`;
    const old = map.get(key);

    if (!old || (old.estimated && !event.estimated)) map.set(key, event);
  };

  if (!ctx.isIndex && corporate) {
    for (const e of corporate.rows) {
      if (!e.id || e.t.trim().toUpperCase() !== ctx.ticker) continue;

      if (e.disclosed && (
        !validDate(e.disclosed) || e.disclosed > ctx.today
      )) continue;

      if (e.changed && (
        !validDate(e.changed) || e.changed > ctx.today
      )) continue;

      const originId = `corp:${e.id}`;

      const warning = !e.disclosed
        ? "Thiếu ngày công bố gốc, chỉ biết thời điểm lưu"
        : e.check?.level === "SINGLE"
          ? "Hiện có một nguồn thông tin"
          : undefined;

      const suffix = [
        e.label,
        e.period != null ? `kỳ ${e.period}` : "",
        e.year != null ? `năm ${e.year}` : "",
      ].filter(Boolean).join(" · ");

      const dates: readonly [
        EventKindV2,
        string,
        string | null | undefined,
      ][] = [
        ["GDKHQ", "Giao dịch không hưởng quyền", e.ex],
        ["RECORD", "Đăng ký cuối cùng", e.record],
        ["PAY", "Thanh toán quyền", e.pay],
        ["MEETING", "ĐHĐCĐ hoặc cuộc họp", e.meeting],
      ];

      for (const [kind, label, date] of dates) {
        if (!date || !validDate(date)) continue;

        const to = kind === "MEETING" &&
          e.end &&
          validDate(e.end) &&
          e.end >= date
          ? e.end
          : date;

        add({
          id: `${originId}:${kind}`,
          originId,
          kind,
          label: suffix ? `${label} · ${suffix}` : label,
          eventAt: date,
          from: date,
          to,
          estimated: false,
          knownAt: corporate.knownAt,
          row: e,
          warning,
        });
      }
    }
  }

  if (!ctx.isIndex && earnings) {
    for (const e of earnings.rows) {
      if (!e.fiscal || e.t.trim().toUpperCase() !== ctx.ticker) continue;

      const originId = `kqkd:${e.fiscal}`;
      const reported = e.status === "REPORTED" || e.status === "DISCLOSED";

      if (reported) {
        if (!e.date || !validDate(e.date) || e.date > ctx.today) continue;

        add({
          id: originId,
          originId,
          kind: "KQKD",
          label: `KQKD kỳ ${e.fiscal}`,
          eventAt: e.date,
          from: e.date,
          to: e.date,
          estimated: false,
          knownAt: earnings.knownAt,
          fiscal: e.fiscal,
          warning: e.source === "DISCLOSURE"
            ? undefined
            : "Ngày dữ liệu chưa được xác nhận là ngày công bố chính thức",
        });
      } else if (e.expected && validDate(e.expected)) {
        add({
          id: originId,
          originId,
          kind: "KQKD",
          label: `KQKD kỳ ${e.fiscal} (công bố dự kiến)`,
          eventAt: e.expected,
          from: e.band?.[0] ?? e.expected,
          to: e.band?.[1] ?? e.expected,
          estimated: true,
          knownAt: earnings.knownAt,
          fiscal: e.fiscal,
          warning: `Mẫu riêng của mã n=${e.ownN}`,
        });
      }
    }
  }

  const events = [...map.values()].sort((a, b) =>
    (a.from.value ?? "").localeCompare(b.from.value ?? "") ||
    Number(a.estimated) - Number(b.estimated) ||
    a.id.localeCompare(b.id),
  );

  const upcoming = events.filter(e => e.status.value !== "PAST");

  // X4. Mốc xung đột vẫn có mặt trong lịch để người dùng kiểm tra.
  // Không đưa mốc này vào thẻ gần nhất hoặc khối hội tụ.
  const usable = upcoming.filter(e => !e.conflict);
  const nearest = usable[0];
  const conflicts = events.filter(e => e.conflict).length;

  const missing = ctx.isIndex
    ? "Chỉ số không áp dụng lịch doanh nghiệp"
    : !corporate && !earnings
      ? ctx.replay
        ? "Không có bản lưu sự kiện đúng thời điểm hồi phát"
        : "Chưa nhận được nguồn lịch doanh nghiệp"
      : "Chưa có mốc phù hợp chưa kết thúc";

  const sourceWarning = !ctx.isIndex && (!corporate || !earnings)
    ? "Chỉ có một trong hai nguồn lịch"
    : undefined;

  const nearestField = nearest
    ? field(
        nearest,
        "Mốc hợp lệ gần nhất chưa kết thúc",
        sourceWarning,
        nearest.quality !== "ok" && nearest.reason,
        conflicts > 0 && `Đã loại ${conflicts} mốc xung đột khỏi lựa chọn`,
      )
    : na<CalendarEventV2>(
        conflicts ? "Không có mốc hợp lệ, có ngày đang mâu thuẫn" : missing,
      );

  const visible = [
    ...events.filter(e => e.status.value === "PAST").slice(-20),
    ...upcoming.slice(0, 20),
  ];

  const legacy = visible.filter(legacyEvent);
  const legacyUpcoming = usable.filter(legacyEvent).slice(0, 5);

  const available = !ctx.isIndex && !!(corporate || earnings);

  const calendar: CalendarTime = {
    events: available
      ? field<readonly CalendarEvent[]>(
          legacy,
          "Lịch tương thích v1, các cuộc họp nằm trong agenda v2",
          sourceWarning,
          conflicts > 0 && "Có ngày mâu thuẫn giữa các nguồn",
        )
      : na(missing),
    upcoming: available
      ? field<readonly CalendarEvent[]>(
          legacyUpcoming,
          "Tối đa năm mốc hợp lệ chưa kết thúc",
          sourceWarning,
        )
      : na(missing),
    nearest: nearest && legacyEvent(nearest)
      ? field<CalendarEvent>(
          nearest,
          nearestField.reason,
          nearestField.quality !== "ok" && nearestField.reason,
        )
      : na(nearest ? "Mốc gần nhất là cuộc họp trong lịch v2" : missing),
    settlement,
    marks: visible
      .map(e => eventMark(ctx, e))
      .filter((e): e is TimeMark => e !== null),
  };

  return {
    calendar,
    agenda: {
      corporate: ctx.isIndex
        ? "not-applicable" : corporate ? "available" : "missing",
      earnings: ctx.isIndex
        ? "not-applicable" : earnings ? "available" : "missing",
      corporateKnownAt: ctx.isIndex ? null : corporate?.knownAt ?? null,
      earningsKnownAt: ctx.isIndex ? null : earnings?.knownAt ?? null,
      events,
      upcoming,
      nearest: nearestField,
      conflicts,
      settlement,
    },
  };
}

function escapeIcs(text: string): string {
  return text
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

/** RFC5545 giới hạn 75 octet trên một dòng vật lý. */
function foldIcs(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = "";
  let bytes = 0;

  for (const character of line) {
    const length = encoder.encode(character).length;

    if (bytes + length > 75) {
      parts.push(current);
      current = " ";
      bytes = 1;
    }

    current += character;
    bytes += length;
  }

  parts.push(current);

  return parts.join("\r\n");
}

function utcStamp(ms: number): string {
  return new Date(ms)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

/**
 * Sự kiện cả ngày dùng VALUE=DATE để không dịch ngày khi đổi múi giờ.
 * DTSTAMP dùng UTC. DTEND là ngày kết thúc loại trừ.
 * UID không chứa ngày dự kiến hay thời điểm xuất lịch.
 */
export function toIcs(events: readonly CalendarEventV2[]): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Global Quanta//Trung tam Thoi gian v2//VI",
    "CALSCALE:GREGORIAN",
  ];

  const emitted = new Set<string>();

  for (const e of events) {
    const from = e.from.value;
    const to = e.to.value;
    const known = e.knownAt.value;

    if (
      e.conflict ||
      !from ||
      !to ||
      !validDate(from) ||
      !validDate(to) ||
      from > to ||
      known === null ||
      !Number.isFinite(known) ||
      !Number.isFinite(new Date(known).getTime()) ||
      known > e.asOf
    ) continue;

    const uid = `${encodeURIComponent(e.ticker)}-${encodeURIComponent(e.id)}@time.globalquanta`;

    if (emitted.has(uid)) continue;
    emitted.add(uid);

    const end = dayNumberToIso(toDayNumber(to)! + 1);
    const summary = `${e.ticker} · ${e.label.value ?? e.kind}`;

    lines.push(
      "BEGIN:VEVENT",
      `UID:${uid}`,
      `DTSTAMP:${utcStamp(known)}`,
      `DTSTART;VALUE=DATE:${from.replace(/-/g, "")}`,
      `DTEND;VALUE=DATE:${end.replace(/-/g, "")}`,
      `SUMMARY:${escapeIcs(summary)}`,
      `DESCRIPTION:${escapeIcs(e.reason)}`,
      `STATUS:${e.estimated ? "TENTATIVE" : "CONFIRMED"}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");

  return `${lines.map(foldIcs).join("\r\n")}\r\n`;
}
```

```ts
// FILE: global-quanta/src/lib/time-center/benchmark.ts

import type { Bar } from "../quant-core/math";
import { ribbonSeries } from "../quant-core/mtf3/ribbon";
import {
  stageSeries,
  type Stage4,
} from "../quant-core/mtf3/structure";
import { CYCLE3D_CONFIG } from "../quant-core/cycle3d/core/config";
import { timeCycleLast } from "../quant-core/cycle3d/schools/timeCycleCore";
import { toDayNumber } from "../quant-cotuc";
import { calendarOf, covered } from "./timeContext";
import { normalizeDaily } from "./longSeries";
import { metric } from "./qualityV2";
import {
  last,
  type Field,
  type InputBar,
  type Quality,
  type TimeContext,
} from "./types";
import type { BenchmarkProvenance } from "./v2Types";

export interface BenchmarkStage {
  readonly stage: Field<Exclude<Stage4, "NA">>;
  readonly age: Field<number>;
}

export interface RollingCorrelation {
  readonly date: string;
  readonly value: number;
}

export interface BenchmarkResult {
  readonly through: string | null;
  readonly commonDates: number;
  readonly stockOnly: number;
  readonly indexOnly: number;
  readonly stock: BenchmarkStage;
  readonly index: BenchmarkStage;
  readonly correlation60: Field<number>;
  readonly rolling60: readonly RollingCorrelation[];
  readonly stockPeriod: Field<number>;
  readonly indexPeriod: Field<number>;
  readonly phaseDifferenceDeg: Field<number>;
  readonly warnings: readonly string[];
}

function stageAt(
  bars: readonly Readonly<Bar>[],
  quality: Quality,
): BenchmarkStage {
  if (bars.length < 220) {
    const reason = `Cần 220 nến D, hiện ${bars.length}`;

    return {
      stage: metric<Exclude<Stage4, "NA">>(null, reason, quality, "na"),
      age: metric<number>(null, reason, quality, "na"),
    };
  }

  const r = ribbonSeries(bars.map(b => ({ ...b })), "D");
  const s = stageSeries(r);
  const stage = last(s.stage);
  const age = last(s.stageAge);
  const valid = stage !== undefined &&
    stage !== "NA" &&
    age !== undefined &&
    age > 0;

  return {
    stage: metric<Exclude<Stage4, "NA">>(
      valid ? stage : null,
      "Stage MTF3 tại ngày đóng chung",
      quality,
    ),
    age: metric<number>(
      valid ? age : null,
      "Tuổi Stage theo số nến riêng của chuỗi",
      quality,
    ),
  };
}

export function circularPhaseDifference(
  stock: number,
  index: number,
): number {
  const x = (stock - index) * Math.PI / 180;
  return Math.atan2(Math.sin(x), Math.cos(x)) * 180 / Math.PI;
}

export function benchmark(
  ctx: TimeContext,
  input: readonly InputBar[],
  provenance?: BenchmarkProvenance,
): BenchmarkResult {
  const valid = !provenance || (
    provenance.ticker === "VNINDEX" &&
    !provenance.stale &&
    (provenance.knownAt === undefined || (
      Number.isFinite(provenance.knownAt) &&
      provenance.knownAt <= ctx.observedAt
    ))
  );

  const indexInput = normalizeDaily(
    valid ? input : [],
    ctx,
    { ignoreHalts: true },
  );

  const stockBars = ctx.closedDaily;
  const indexBars = indexInput.bars;

  const indexMap = new Map(indexBars.map(b => [b.date, b] as const));
  const stockMap = new Map(stockBars.map(b => [b.date, b] as const));

  const common = stockBars.filter(b => indexMap.has(b.date));
  const through = last(common)?.date ?? null;

  const stockOnly = stockBars.filter(b => !indexMap.has(b.date)).length;
  const indexOnly = indexBars.filter(b => !stockMap.has(b.date)).length;

  const warnings: string[] = [];

  if (!valid) warnings.push("Nguồn VN-Index không hợp lệ hoặc đã quá hạn");

  if (stockOnly || indexOnly) {
    warnings.push(
      `Lệch ngày giao dịch, ${stockOnly} ngày chỉ có mã và ${indexOnly} ngày chỉ có VN-Index`,
    );
  }

  if (through && (
    through !== ctx.dataThrough ||
    through !== last(indexBars)?.date
  )) {
    warnings.push(`Hai chuỗi được chốt tại ngày chung ${through}`);
  }

  if (indexInput.rejected.total) {
    warnings.push(`Loại ${indexInput.rejected.total} nến VN-Index`);
  }

  if (ctx.replay) {
    warnings.push("Chưa xác minh đồng thời hai cơ sở giá tại thời điểm hồi phát");
  }

  const quality: Quality = !through
    ? "na"
    : warnings.length || ctx.quality !== "ok" ? "partial" : "ok";

  const stock = through
    ? stockBars.filter(b => b.date <= through)
    : [];

  const market = through
    ? indexBars.filter(b => b.date <= through)
    : [];

  const cal = calendarOf(ctx);
  const rolling60: RollingCorrelation[] = [];

  const xs = new Float64Array(60);
  const ys = new Float64Array(60);

  let n = 0;
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  let consecutiveBars = common.length ? 1 : 0;

  for (let i = 1; i < common.length; i++) {
    const a = common[i - 1];
    const b = common[i];

    const start = toDayNumber(a.date)!;
    const end = toDayNumber(b.date)!;

    let gap = false;

    for (let d = start + 1; d < end; d++) {
      if (cal.isTradingDay(d)) {
        gap = true;
        break;
      }
    }

    if (gap) {
      n = 0;
      sx = sy = sxx = syy = sxy = 0;
      consecutiveBars = 1;
      continue;
    }

    consecutiveBars++;

    const ma = indexMap.get(a.date)!;
    const mb = indexMap.get(b.date)!;

    const x = b.close / a.close - 1;
    const y = mb.close / ma.close - 1;

    const slot = n % 60;

    if (n >= 60) {
      const oldX = xs[slot];
      const oldY = ys[slot];

      sx -= oldX;
      sy -= oldY;
      sxx -= oldX * oldX;
      syy -= oldY * oldY;
      sxy -= oldX * oldY;
    }

    xs[slot] = x;
    ys[slot] = y;

    sx += x;
    sy += y;
    sxx += x * x;
    syy += y * y;
    sxy += x * y;
    n++;

    if (n < 60) continue;

    const xx = sxx - sx * sx / 60;
    const yy = syy - sy * sy / 60;
    const xy = sxy - sx * sy / 60;

    if (xx <= 1e-16 || yy <= 1e-16) continue;

    const value = Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy)));

    if (Number.isFinite(value)) {
      rolling60.push({ date: b.date, value });
    }
  }

  const latest = last(rolling60);
  const currentCorrelation = latest?.date === through
    ? latest.value
    : null;

  const params = CYCLE3D_CONFIG.timeCycle.D;
  const required = Math.round(params.windowMult * params.maxPeriod) +
    params.maxPeriod + 1;

  // Chỉ đo pha trên đoạn cuối đồng bộ và liên tiếp.
  const tail = common.slice(-consecutiveBars);

  const a = consecutiveBars >= required
    ? timeCycleLast(tail.map(b => b.close), params)
    : null;

  const b = consecutiveBars >= required
    ? timeCycleLast(tail.map(x => indexMap.get(x.date)!.close), params)
    : null;

  const p1 = a?.period ?? null;
  const p2 = b?.period ?? null;

  const compatible = p1 !== null &&
    p2 !== null &&
    p1 > 0 &&
    p2 > 0 &&
    Math.max(p1, p2) / Math.min(p1, p2) <= 1.25;

  const phasesValid = compatible &&
    a?.phaseDeg != null &&
    b?.phaseDeg != null &&
    Number.isFinite(a.phaseDeg) &&
    Number.isFinite(b.phaseDeg) &&
    a.state !== "KHONG_RO" &&
    b.state !== "KHONG_RO";

  const phaseDifferenceDeg = phasesValid
    ? circularPhaseDifference(a!.phaseDeg!, b!.phaseDeg!)
    : null;

  if (through && common.length &&
    !covered(ctx, common[0].date, through)
  ) {
    warnings.push("Một phần khoảng cách phiên dùng lịch ước tính");
  }

  const finalQuality: Quality = quality === "na"
    ? "na"
    : warnings.length ? "partial" : quality;

  return {
    through,
    commonDates: common.length,
    stockOnly,
    indexOnly,
    stock: stageAt(stock, finalQuality),
    index: stageAt(market, finalQuality),
    correlation60: metric<number>(
      currentCorrelation,
      currentCorrelation === null
        ? "Cần 60 cặp lợi suất liên tiếp có phương sai dương"
        : "Tương quan Pearson 60 lợi suất cùng ngày, độ trễ bằng 0",
      finalQuality,
      currentCorrelation === null ? "na" : "ok",
    ),
    rolling60,
    stockPeriod: metric<number>(
      p1,
      `Chu kỳ D của mã trên đoạn đồng bộ, cần ${required} nến`,
      finalQuality,
      p1 === null ? "na" : "ok",
    ),
    indexPeriod: metric<number>(
      p2,
      `Chu kỳ D của VN-Index trên đoạn đồng bộ, cần ${required} nến`,
      finalQuality,
      p2 === null ? "na" : "ok",
    ),
    phaseDifferenceDeg: metric<number>(
      phaseDifferenceDeg,
      phasesValid
        ? "Góc pha mã trừ VN-Index, quy về khoảng ±180 độ"
        : `Cần ${required} nến đồng bộ, hai pha rõ và tỷ lệ P không vượt 1,25`,
      finalQuality,
      phasesValid ? "ok" : "na",
    ),
    warnings,
  };
}
```

```ts
// FILE: global-quanta/src/lib/time-center/drawdownTime.ts

import type { Bar } from "../quant-core/math";
import {
  type Distribution,
  type Field,
  type Quality,
} from "./types";
import { distributionV2, metric } from "./qualityV2";

export interface DrawdownEpisode {
  readonly peakDate: string;
  readonly peakClose: number;
  readonly troughDate: string;
  readonly troughClose: number;
  readonly recoveryDate: string | null;
  readonly through: string;
  readonly depth: number;
  readonly currentDepth: number;
  readonly underwaterSessions: number;
  readonly recoverySessions: number | null;
  readonly censored: boolean;
}

export interface DrawdownTime {
  readonly label: "Thời lượng hồi cứu";
  readonly completed: readonly DrawdownEpisode[];
  readonly current: DrawdownEpisode | null;
  readonly n: number;
  readonly censoredN: 0 | 1;
  readonly recoveryHistory: Distribution;
  readonly underwaterHistory: Distribution;
  readonly depthHistory: Distribution;
  readonly currentUnderwater: Field<number>;
  readonly currentDepth: Field<number>;
  readonly reason: string;
}

/**
 * Đỉnh là giá đóng cửa cao nhất đã biết.
 * Khi có hai đỉnh bằng nhau, dùng ngày chạm đỉnh gần nhất.
 *
 * [100, 90, 80, 100] có hai phiên dưới đỉnh.
 * Từ đỉnh đến phục hồi là ba khoảng phiên.
 *
 * Đơn vị là phiên có nến của mã. Nếu chuỗi thiếu phiên,
 * quality phản ánh hạn chế của số đếm.
 */
export function drawdownTime(
  bars: readonly Readonly<Bar>[],
  quality: Quality = "ok",
): DrawdownTime {
  const completed: DrawdownEpisode[] = [];

  let peak = -1;
  let trough = -1;
  let active = false;
  let lastIndex = -1;
  let invalid = false;
  let previousDate = "";

  function episode(end: number, recovered: boolean): DrawdownEpisode {
    const high = bars[peak];
    const low = bars[trough];
    const final = bars[end];

    return {
      peakDate: high.date,
      peakClose: high.close,
      troughDate: low.date,
      troughClose: low.close,
      recoveryDate: recovered ? final.date : null,
      through: final.date,
      depth: low.close / high.close - 1,
      currentDepth: recovered ? 0 : final.close / high.close - 1,
      underwaterSessions: end - peak - (recovered ? 1 : 0),
      recoverySessions: recovered ? end - peak : null,
      censored: !recovered,
    };
  }

  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];

    if (
      !Number.isFinite(b.close) ||
      b.close <= 0 ||
      b.date <= previousDate
    ) {
      // Không nối một đợt qua dữ liệu hỏng.
      invalid = true;
      peak = -1;
      trough = -1;
      active = false;
      continue;
    }

    previousDate = b.date;
    lastIndex = i;

    if (peak < 0) {
      peak = trough = i;
      continue;
    }

    if (b.close >= bars[peak].close) {
      if (active) completed.push(episode(i, true));

      peak = trough = i;
      active = false;
      continue;
    }

    active = true;

    if (b.close < bars[trough].close) trough = i;
  }

  const current = active && lastIndex >= 0
    ? episode(lastIndex, false)
    : null;

  const dataQuality: Quality = lastIndex < 0
    ? "na"
    : invalid || quality === "partial" ? "partial" : quality;

  const warning = dataQuality === "partial"
    ? "Độ phủ giá hoặc phiên chưa đầy đủ"
    : undefined;

  return {
    label: "Thời lượng hồi cứu",
    completed,
    current,
    n: completed.length,
    censoredN: current ? 1 : 0,
    recoveryHistory: distributionV2(
      completed.map(e => e.recoverySessions!),
      undefined,
      dataQuality,
      warning,
    ),
    underwaterHistory: distributionV2(
      completed.map(e => e.underwaterSessions),
      current?.underwaterSessions,
      dataQuality,
      warning,
    ),
    depthHistory: distributionV2(
      completed.map(e => e.depth),
      current?.depth,
      dataQuality,
      warning,
    ),
    currentUnderwater: metric<number>(
      lastIndex < 0 ? null : current?.underwaterSessions ?? 0,
      "Số phiên có nến dưới đỉnh tính đến ngày quan sát",
      dataQuality,
    ),
    currentDepth: metric<number>(
      lastIndex < 0 ? null : current?.currentDepth ?? 0,
      "Giá đóng cửa hiện tại chia đỉnh cũ trừ một",
      dataQuality,
    ),
    reason: "Chỉ dùng các đợt đã phục hồi cho phân bố thời lượng. Đợt hiện tại được kiểm duyệt phải",
  };
}
```

```ts
// FILE: global-quanta/src/lib/time-center/answers.ts

import type { Quality, TimeContext } from "./types";
import type { StructureTime } from "./structureTime";
import type { StageTime } from "./stageTime";
import type { SeasonTime } from "./seasonTime";
import type { LongHistory } from "./longSeries";
import type { HistoricalReadings } from "./historyV2";
import type { EventAgenda } from "./calendarV2";
import { worst } from "./qualityV2";

export type AnswerId =
  | "swing"
  | "stage"
  | "confirmation"
  | "higher-frame"
  | "event"
  | "insufficient";

export interface TimeAnswer {
  readonly id: AnswerId;
  readonly text: string;
  readonly n: number;
  readonly quality: Quality;
  readonly basis: string;
}

export interface AnswerInput {
  readonly context: TimeContext;
  readonly structure: StructureTime;
  readonly stage: StageTime;
  readonly season: SeasonTime;
  readonly longHistory: LongHistory;
  readonly swings: HistoricalReadings["swings"];
  readonly units: HistoricalReadings["units"];
  readonly agenda: EventAgenda;
}

function decimal(value: number): string {
  return value.toFixed(1).replace(".", ",");
}

export function answers(input: AnswerInput): TimeAnswer[] {
  const out: TimeAnswer[] = [];

  const {
    context,
    structure,
    stage,
    season,
    longHistory,
    swings,
    units,
    agenda,
  } = input;

  const basis = longHistory.used
    ? `Tuổi từ TA gần đây, tham chiếu Elliott D ${longHistory.from} đến ${longHistory.through}`
    : "Chuỗi TA đã đóng của biểu đồ";

  const current = structure.D.minor;
  const history = current.history;
  const n = history.n.value ?? 0;
  const percentile = history.percentile.value;
  const direction = current.direction.value === "UP" ? "tăng" : "giảm";

  if (
    current.direction.value !== null &&
    units.candles.value !== null &&
    units.marketSessions.value !== null &&
    units.calendarDays.value !== null &&
    units.missingSessions.value !== null &&
    units.confirmedAgo.value !== null &&
    percentile !== null &&
    n >= 20
  ) {
    out.push({
      id: "swing",
      text:
        `Nhịp ${direction} đã qua ${units.candles.value} nến, ` +
        `${units.marketSessions.value} phiên thị trường và ` +
        `${units.calendarDays.value} ngày lịch, ` +
        `thiếu ${units.missingSessions.value} phiên. ` +
        `Xác nhận cách đây ${units.confirmedAgo.value} phiên. ` +
        `Phân vị ${decimal(percentile)}% trong ${n} nhịp ${direction} cùng cấp.`,
      n,
      quality: worst(
        current.age.quality,
        history.percentile.quality,
        units.marketSessions.quality,
        units.missingSessions.quality,
        units.confirmedAgo.quality,
      ),
      basis,
    });
  }

  const s = stage.D;
  const stageN = s.history.n.value ?? 0;

  if (
    s.stage.value !== null &&
    s.age.value !== null &&
    s.history.median.value !== null &&
    stageN >= 10
  ) {
    out.push({
      id: "stage",
      text:
        `Stage ${s.stage.value} đang ở phiên thứ ${s.age.value}. ` +
        `Trung vị lịch sử ${decimal(s.history.median.value)} phiên ` +
        `trên ${stageN} giai đoạn cùng loại đã hoàn tất.`,
      n: stageN,
      quality: worst(s.age.quality, s.history.median.quality),
      basis: `MTF3-MA200 D. ${basis}`,
    });
  }

  const ref = swings.D.minor;
  const lagMedian = ref.lagHistory.median.value;
  const lagN = ref.lagHistory.n.value ?? 0;
  const currentLag = ref.currentLag.value;

  if (
    currentLag !== null &&
    lagMedian !== null &&
    lagN >= 10 &&
    units.confirmationLag.value !== null
  ) {
    const market = units.confirmationLag.value;

    const elapsed = market === currentLag
      ? `${market} phiên`
      : `${market} phiên thị trường, tương ứng ${currentLag} khoảng nến`;

    out.push({
      id: "confirmation",
      text:
        `Cực trị được xác nhận sau ${elapsed}. ` +
        `Trung vị độ trễ của ${lagN} cực trị cùng loại là ` +
        `${decimal(lagMedian)} khoảng nến D.`,
      n: lagN,
      quality: worst(
        ref.currentLag.quality,
        ref.lagHistory.median.quality,
        units.confirmationLag.quality,
      ),
      basis: `Chỉ số xác nhận trừ chỉ số cực trị. ${basis}`,
    });
  }

  const weeks = stage.W.availableBars.value;
  const required = stage.W.requiredBars.value;
  const w30 = stage.W30.stage.value;

  if (weeks !== null && required !== null && weeks > 0) {
    const mtf = stage.W.stage.value
      ? `, hiện ở ${stage.W.stage.value}`
      : ", chưa đủ điều kiện xác định Stage";

    const weinstein = w30
      ? `Weinstein MA30 tuần đang ở ${w30}.`
      : `Weinstein MA30 tuần cần ${stage.W30.requiredBars.value ?? 34} tuần, hiện có ${stage.W30.availableBars.value ?? 0}.`;

    out.push({
      id: "higher-frame",
      text: `MTF3-W có ${weeks}/${required} tuần đóng${mtf}. ${weinstein}`,
      n: weeks,
      quality: weeks < required || !w30
        ? "partial"
        : worst(
            stage.W.availableBars.quality,
            stage.W.stage.quality,
            stage.W30.stage.quality,
          ),
      basis: longHistory.used
        ? "MTF3-W dùng tuần gộp từ D dài. Weinstein W30 giữ chuỗi gần đây"
        : "Tuần đã đóng theo MTF3 từ chuỗi TA",
    });
  }

  const event = agenda.nearest.value;

  if (
    event &&
    !event.conflict &&
    event.label.value &&
    event.countdownText.value
  ) {
    const position = event.settlementPosition.value;
    const settlement = agenda.settlement.settlementDate.value;

    const relation = position === "BEFORE" ? "trước"
      : position === "INSIDE" ? "trong"
      : "sau";

    const extra = position && settlement
      ? ` Thanh toán giả định ngày ${settlement} nằm ${relation} khoảng này.`
      : "";

    out.push({
      id: "event",
      text: `${event.label.value}. ${event.countdownText.value}.${extra}`,
      n: agenda.upcoming.filter(e => !e.conflict).length,
      quality: position
        ? worst(agenda.nearest.quality, event.settlementPosition.quality)
        : agenda.nearest.quality,
      basis: `Bản lịch đã biết tại ${new Date(event.knownAt.value!).toISOString()}`,
    });
  }

  const month = Number(context.today.slice(5, 7));
  const bucket = season.months.find(x => x.key === month);
  const monthN = bucket?.n.value ?? 0;
  const missing: string[] = [];

  if (monthN < 10) {
    missing.push(
      `Tháng ${month} có ${monthN} mẫu, cần thêm ${10 - monthN} để hiện trung vị`,
    );
  } else if (monthN < 20) {
    missing.push(
      `Tháng ${month} có ${monthN} mẫu, cần thêm ${20 - monthN} để hiện P25/P75 và tỷ lệ dương`,
    );
  }

  if (current.direction.value !== null && n < 20) {
    missing.push(
      `Nhịp ${direction} có ${n} mẫu, cần thêm ${20 - n} để hiện phân vị`,
    );
  }

  if (s.stage.value !== null && stageN < 10) {
    missing.push(
      `Stage ${s.stage.value} có ${stageN} đoạn, cần thêm ${10 - stageN} để hiện trung vị`,
    );
  }

  const months = stage.M.availableBars.value ?? 0;
  const requiredMonths = stage.M.requiredBars.value ?? 220;

  if (months < requiredMonths) {
    missing.push(`MTF3-M cần ${requiredMonths} tháng, hiện ${months}`);
  }

  if (missing.length) {
    out.push({
      id: "insufficient",
      text: `${missing.join(". ")}.`,
      n: monthN,
      quality: "partial",
      basis: "Ngưỡng mô tả 10 mẫu, phân vị 20 mẫu, MTF3 theo cấu hình engine",
    });
  }

  return out.slice(0, 6);
}
```

```ts
// FILE: global-quanta/src/lib/time-center/index.ts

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
      answers: quickAnswers,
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
  "sourceSnapshots" | "halts" | "haltCoverage"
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
      answers: quickAnswers,
    },
  };
}
```

```ts
// FILE: global-quanta/src/components/MainTabs/TaVnIndex/timeCenter/timeCenter.worker.ts

import {
  buildTimeCenterInWorker,
  type TimeCenterInput,
  type TimeCenterModel,
} from "../../../../lib/time-center";

interface TimeWorkerPort {
  onmessage: ((event: MessageEvent<TimeCenterInput>) => void) | null;
  postMessage(value: TimeCenterModel | null): void;
}

const port = self as unknown as TimeWorkerPort;

port.onmessage = ({ data }) => {
  try {
    port.postMessage(buildTimeCenterInWorker(data));
  } catch {
    port.postMessage(null);
  }
};

export {};
```

```ts
// FILE: global-quanta/src/lib/time-center/longSeries.test.ts

import { describe, expect, it } from "vitest";
import { aggregate, closedIndex } from "../quant-core/mtf3/series";
import {
  buildLongSeries,
  buildTimeContext,
  closeTimestamp,
  closedFromDaily,
  normalizeDaily,
  reconcileBasis,
  type InputBar,
  type TimeCenterInput,
} from "./index";

function bar(date: string, close = 100): InputBar {
  return {
    date,
    open: close,
    high: close + 1,
    low: close - 1,
    close,
    volume: 1000,
  };
}

function series(n: number): InputBar[] {
  const result: InputBar[] = [];

  for (let i = 0; result.length < n; i++) {
    const d = new Date(Date.UTC(2018, 0, 2 + i));
    if (d.getUTCDay() % 6 === 0) continue;

    result.push(bar(
      d.toISOString().slice(0, 10),
      100 + result.length / 20,
    ));
  }

  return result;
}

function job(bars: InputBar[]): TimeCenterInput {
  const through = bars[bars.length - 1].date;
  const observedAt = closeTimestamp(through);

  return {
    ticker: "FPT",
    bars,
    observedAt,
    priceBasis: "Giả lập",
    v2: true,
    calendar: {
      version: "fixture",
      from: "2018-01-01",
      to: "2025-12-31",
      holidays: new Set<string>(),
      knownAt: observedAt,
    },
  };
}

describe("Chuỗi D dài và cơ sở giá", () => {
  it("sắp xếp, loại ngày sai, giá 0/NaN, trùng và xung đột", () => {
    const bars = series(6);
    const ctx = buildTimeContext(job(bars));

    const input = [
      bars[3],
      bars[1],
      bars[0],
      bars[1],
      { ...bars[2], close: 0 },
      { ...bars[4], high: NaN },
      { ...bars[5], date: "2018-02-30" },
      bars[5],
      { ...bars[5], close: bars[5].close + 0.5 },
    ];

    const r = normalizeDaily(input, ctx);

    expect(r.bars.map(x => x.date)).toEqual([
      bars[0].date,
      bars[1].date,
      bars[3].date,
    ]);

    expect(r.rejected.invalidDate).toBe(1);
    expect(r.rejected.invalidPrice).toBe(2);
    expect(r.rejected.duplicates).toBe(1);
    expect(r.rejected.conflicts).toBe(2);
    expect(r.rejected.total).toBe(6);

    expect(normalizeDaily([...input].reverse(), ctx)).toEqual(r);
  });

  it("chấp nhận hệ số đơn vị giá cố định", () => {
    const a = series(100);
    const b = a.map(x => ({
      ...x,
      open: x.open * 1000,
      high: x.high * 1000,
      low: x.low * 1000,
      close: x.close * 1000,
    }));

    const basis = reconcileBasis(a, b);

    expect(basis.status).toBe("ok");
    expect(basis.overlapDays).toBe(100);
    expect(basis.comparedReturns).toBe(99);
    expect(basis.medianPriceRatio).toBeCloseTo(1000);
    expect(basis.maxAbsDiff!).toBeLessThan(1e-12);
  });

  it("phát hiện nhảy cơ sở giá dù trung vị gần bằng 0", () => {
    const a = series(150);
    const b = a.map((x, i) => i < 80 ? x : bar(x.date, x.close * 2));

    const result = reconcileBasis(a, b);

    expect(result.status).toBe("mismatch");
    expect(result.jumpDates).toContain(a[80].date);
    expect(result.medianAbsDiff).toBeCloseTo(0);
  });

  it("chồng ít không được phép đưa nguồn dài vào thống kê", () => {
    const a = series(40);

    expect(reconcileBasis(a, a).status).toBe("suspect");
    expect(reconcileBasis([], []).medianAbsDiff).toBeNull();
  });

  it("không so lợi suất một ngày với lợi suất qua hai ngày", () => {
    const a = series(120);
    const b = a.filter((_, i) => i !== 52);
    const basis = reconcileBasis(a, b);

    expect(basis.overlapDays).toBe(119);
    expect(basis.comparedReturns).toBe(117);
  });

  it("W/M khớp chính xác aggregate và closedIndex của MTF3", () => {
    const bars = series(390);

    for (const tf of ["W", "M"] as const) {
      const higher = aggregate(bars, tf);
      const mapping = closedIndex(bars, higher, tf);
      const end = mapping[mapping.length - 1];

      expect(closedFromDaily(bars, tf)).toStrictEqual(
        higher.slice(0, end + 1),
      );
    }
  });

  it("tuần Tết chỉ khả dụng sau nến D đóng của tuần tiếp theo", () => {
    const bars = [
      bar("2024-02-05"),
      bar("2024-02-06"),
      bar("2024-02-07"),
      bar("2024-02-15"),
      bar("2024-02-16"),
      bar("2024-02-19"),
    ];

    expect(closedFromDaily(bars.slice(0, 3), "W")).toHaveLength(0);

    expect(closedFromDaily(bars.slice(0, 4), "W").map(x => x.date))
      .toEqual(["2024-02-07"]);

    expect(closedFromDaily(bars, "W").map(x => x.date))
      .toEqual(["2024-02-07", "2024-02-16"]);
  });

  it("không tạo tuần hoặc tháng giả khi chuỗi bị gián đoạn", () => {
    const bars = [
      bar("2024-01-31"),
      bar("2024-03-01"),
      bar("2024-03-04"),
    ];

    expect(closedFromDaily(bars, "M").map(x => x.date))
      .toEqual(["2024-01-31"]);

    expect(closedFromDaily(bars, "W")).toHaveLength(2);
  });

  it("tiền tố dài bất biến khi nối nến tương lai hoặc bản sửa chưa biết", () => {
    const all = series(900);
    const prefix = all.slice(0, 800);
    const input = job(prefix.slice(-300));
    const ctx = buildTimeContext(input);

    const a = buildLongSeries(ctx, { ...input, longDaily: prefix });

    const b = buildLongSeries(ctx, {
      ...input,
      longDaily: [
        ...all,
        {
          ...prefix[400],
          close: 1,
          knownAt: input.observedAt + 1,
        },
      ],
    });

    expect(b).toStrictEqual(a);
    expect(a.history.used).toBe(true);
  });

  it("X2 chỉ hạ chất lượng nguồn dài ngoài lịch, giữ nguyên ngữ cảnh gần", () => {
    // Mã cũ tái hiện bằng cách đưa toàn bộ chuỗi dài vào buildTimeContext.
    // Cảnh báo ngoài lịch lan đến quality và các trường gần đây.
    const all = series(900);
    const recent = all.slice(-300);
    const base = job(recent);

    const input: TimeCenterInput = {
      ...base,
      longDaily: all,
      calendar: {
        ...base.calendar!,
        from: recent[0].date,
      },
    };

    const ctx = buildTimeContext(input);
    const original = ctx.quality;
    const r = buildLongSeries(ctx, input);

    expect(original).toBe("ok");
    expect(ctx.quality).toBe("ok");
    expect(r.history.outsideCalendar).toBeGreaterThan(0);
    expect(r.reference.quality).toBe("partial");
    expect(r.reference.missingSessions.value).toBe(0);
    expect(r.reference).not.toBe(ctx);
  });

  it("không dùng nguồn dài sai mã hoặc stale", () => {
    const all = series(600);
    const input = job(all.slice(-300));
    const ctx = buildTimeContext(input);

    for (const meta of [
      { ticker: "HPG", tf: "D" as const },
      { ticker: "FPT", tf: "D" as const, stale: true },
    ]) {
      const r = buildLongSeries(ctx, {
        ...input,
        longDaily: all,
        longProvenance: meta,
      });

      expect(r.history.used).toBe(false);
      expect(r.reference).toBe(ctx);
    }
  });
});
```

```ts
// FILE: global-quanta/src/lib/time-center/seasonV2.test.ts

import { describe, expect, it } from "vitest";
import {
  benjaminiHochberg,
  buildTimeContext,
  closeTimestamp,
  distributionV2,
  resampleFamily,
  seasonBucketV2,
  seasonTimeV2,
  wilson90,
  type InputBar,
  type SeasonObservation,
} from "./index";

function bar(date: string, close: number): InputBar {
  return {
    date,
    open: close,
    high: close + 1,
    low: close - 1,
    close,
    volume: 100,
  };
}

function weekdayRows(weeks: number): SeasonObservation[] {
  const rows: SeasonObservation[] = [];

  for (let block = 0; block < weeks; block++) {
    for (let g = 0; g < 5; g++) {
      rows.push({
        g,
        block,
        x: Math.sin(block * 0.7 + g) / 100 + (g === 0 ? 0.003 : 0),
      });
    }
  }

  return rows;
}

describe("Mùa vụ v2", () => {
  it.each([9, 10, 19, 20])("ngưỡng n=%i", n => {
    const xs = Array.from({ length: n }, (_, i) => i + 1);
    const b = seasonBucketV2(1, "Tháng 1", xs, "ok", true);

    expect(b.n.value).toBe(n);
    expect(b.distribution.median.value)
      .toBe(n >= 10 ? (n + 1) / 2 : null);
    expect(b.distribution.min.value).toBe(n >= 10 ? 1 : null);
    expect(b.distribution.max.value).toBe(n >= 10 ? n : null);

    if (n >= 20) {
      expect(b.distribution.p25.value).not.toBeNull();
      expect(b.distribution.p75.value).not.toBeNull();
      expect(b.positiveShare.value).toBe(1);
      expect(b.inference?.wilson90.value).not.toBeNull();
    } else {
      expect(b.distribution.p25.value).toBeNull();
      expect(b.distribution.p75.value).toBeNull();
      expect(b.positiveShare.value).toBeNull();
      expect(b.inference?.wilson90.value).toBeNull();
    }

    expect(b.distribution.median.detail?.validationStatus).toBe("mo-ta");
    expect(b.distribution.median.detail?.dataQuality).toBe("ok");
    expect(b.distribution.median.detail?.sampleQuality)
      .toBe(n < 10 ? "na" : n < 20 ? "partial" : "ok");
  });

  it("đồng hạng sử dụng giữa hạng", () => {
    const d = distributionV2([
      ...Array<number>(8).fill(1),
      ...Array<number>(4).fill(2),
      ...Array<number>(8).fill(3),
    ], 2);

    expect(d.percentile.value).toBe(50);
  });

  it("Wilson 90% đúng ví dụ tay và giới hạn xác suất", () => {
    expect(wilson90(0, 0)).toBeNull();
    expect(wilson90(11, 10)).toBeNull();

    const half = wilson90(5, 10)!;

    expect(half[0]).toBeCloseTo(0.26927, 4);
    expect(half[1]).toBeCloseTo(0.73073, 4);
    expect(wilson90(0, 20)![0]).toBeCloseTo(0);
    expect(wilson90(20, 20)![1]).toBeCloseTo(1);
  });

  it("BH đúng ví dụ tay, trả kết quả theo thứ tự ban đầu", () => {
    const q = benjaminiHochberg([0.01, 0.04, 0.03, 0.002]);

    expect(q[0]).toBeCloseTo(0.02);
    expect(q[1]).toBeCloseTo(0.04);
    expect(q[2]).toBeCloseTo(0.04);
    expect(q[3]).toBeCloseTo(0.008);
  });

  it("BH giữ kích thước họ khi một ô chưa đủ mẫu", () => {
    const q = benjaminiHochberg([0.01, null, 0.03, 0.2, null]);

    expect(q[0]).toBeCloseTo(0.05);
    expect(q[1]).toBeNull();
    expect(q[2]).toBeCloseTo(0.075);
    expect(q[3]).toBeCloseTo(1 / 3);
    expect(q[4]).toBeNull();
  });

  it("bootstrap và phép hoán vị lặp lại được với cùng seed", () => {
    const rows = weekdayRows(40);
    const a = resampleFamily(rows, 5, 771);
    const b = resampleFamily(rows, 5, 771);

    expect(a).toStrictEqual(b);

    for (const result of a) {
      expect(result.bootstrapN).toBeGreaterThanOrEqual(199);
      expect(result.bootstrapN).toBeLessThanOrEqual(2000);
      expect(result.permutations).toBe(2000);
      expect(result.medianCI95).not.toBeNull();
      expect(result.effectCI95).not.toBeNull();
      expect(result.q).not.toBeNull();
      expect(result.q!).toBeGreaterThanOrEqual(result.p!);
    }
  });

  it("đồng hạng toàn bộ không tạo ý nghĩa giả", () => {
    const rows = weekdayRows(30).map(r => ({ ...r, x: 0.01 }));
    const result = resampleFamily(rows, 5, 771);

    for (const r of result) {
      expect(r.effect).toBeCloseTo(0);
      expect(r.p).toBe(1);
      expect(r.q).toBe(1);
      expect(r.effectCI95).toEqual([0, 0]);
    }
  });

  it("mười ba năm chỉ mở thống kê mô tả và KTC trung vị", () => {
    const rows = Array.from({ length: 13 * 12 }, (_, i) => ({
      block: Math.floor(i / 12),
      g: i % 12,
      x: (i % 17) / 100,
    }));

    const result = resampleFamily(rows, 12, 771);

    expect(result[0].medianCI95).not.toBeNull();
    expect(result[0].q).toBeNull();
    expect(result[0].p).toBeNull();
    expect(result[0].permutations).toBe(0);
  });

  it("tháng thiếu cuối kỳ đã xác minh không đi vào thống kê v2", () => {
    const observedAt = closeTimestamp("2024-04-02");

    const ctx = buildTimeContext({
      ticker: "FPT",
      observedAt,
      priceBasis: "Giả lập",
      calendar: {
        knownAt: observedAt,
        version: "fixture",
        from: "2023-12-01",
        to: "2024-12-31",
        holidays: new Set<string>(),
      },
      bars: [
        bar("2023-12-29", 100),
        bar("2024-01-31", 110),
        bar("2024-02-20", 115),
        bar("2024-03-29", 120),
        bar("2024-04-02", 125),
      ],
    });

    const result = seasonTimeV2(ctx);

    expect(result.seasCompletedMonths).toBe(3);
    expect(result.completedMonths.value).toBe(1);
    expect(result.excludedIncompleteMonths).toBe(2);

    expect(result.monthEndWarnings.some(x =>
      x.month === "2024-02" &&
      x.verified &&
      x.expected === "2024-02-29",
    )).toBe(true);

    expect(result.months[0].n.value).toBe(1);
    expect(result.months[1].n.value).toBe(0);
    expect(result.months[2].n.value).toBe(0);
    expect(result.excludedMTD.value).toBe("2024-04");

    expect(result.months.reduce(
      (sum, x) => sum + (x.n.value ?? 0), 0,
    )).toBe(result.completedMonths.value);
  });

  it("mất cả tháng không được nối qua tháng trống", () => {
    const observedAt = closeTimestamp("2024-04-02");

    const ctx = buildTimeContext({
      ticker: "FPT",
      observedAt,
      priceBasis: "Giả lập",
      bars: [
        bar("2024-01-31", 100),
        bar("2024-03-29", 110),
        bar("2024-04-02", 120),
      ],
    });

    expect(seasonTimeV2(ctx).completedMonths.value).toBe(0);
  });
});
```

```ts
// FILE: global-quanta/src/lib/time-center/calendarV2.test.ts

import { describe, expect, it } from "vitest";
import {
  buildTimeContext,
  calendarV2,
  closeTimestamp,
  liveEventSnapshots,
  toIcs,
  type CalendarEventV2,
  type SourceSnapshot,
  type TimeCenterInput,
} from "./index";
import type { CorpEvent } from "../events/calendar";

const at = closeTimestamp("2024-04-24");

function input(extra: Partial<TimeCenterInput> = {}): TimeCenterInput {
  return {
    ticker: "FPT",
    observedAt: at,
    priceBasis: "Giả lập",
    v2: true,
    calendar: {
      knownAt: at,
      version: "fixture",
      from: "2024-01-01",
      to: "2024-12-31",
      holidays: new Set<string>(),
    },
    bars: [
      {
        date: "2024-04-19",
        open: 100,
        high: 101,
        low: 99,
        close: 100,
        volume: 1000,
      },
      {
        date: "2024-04-24",
        open: 101,
        high: 102,
        low: 100,
        close: 101,
        volume: 1000,
      },
    ],
    ...extra,
  };
}

function corp(
  conflict = false,
  knownAt = at - 100,
): Extract<SourceSnapshot, { source: "corporate" }> {
  return {
    source: "corporate",
    ticker: "FPT",
    archived: true,
    knownAt,
    rows: [{
      id: "DIV-1",
      t: "FPT",
      ex: "2024-04-25",
      record: "2024-04-26",
      pay: null,
      meeting: null,
      disclosed: "2024-04-17",
      changed: null,
      type: "DIVIDEND",
      cat: "CASH",
      period: 1,
      year: 2023,
      check: { level: conflict ? "CONFLICT" : "CONFIRMED_2" },
    }],
  };
}

function earnings(
  knownAt = at - 200,
): Extract<SourceSnapshot, { source: "earnings" }> {
  return {
    source: "earnings",
    ticker: "FPT",
    knownAt,
    archived: true,
    rows: [{
      t: "FPT",
      fiscal: "2024Q1",
      status: "UPCOMING",
      date: null,
      source: null,
      expected: "2024-04-24",
      band: ["2024-04-22", "2024-04-26"],
      ownN: 8,
    }],
  };
}

function calculate(extra: Partial<TimeCenterInput> = {}) {
  const base = input(extra);
  return calendarV2(buildTimeContext(base), base);
}

describe("Lịch v2 và hồi quy sự kiện", () => {
  it("X3 còn nguồn quyền khi KQKD lỗi", () => {
    // useTimeCenter.ts cũ yêu cầu đủ corp và earnings để tạo snapshot.
    // Khi earnings lỗi, snapshot cũ bằng null và mất toàn bộ lịch quyền.
    const r = calculate({ sourceSnapshots: [corp()] });

    expect(r.agenda.corporate).toBe("available");
    expect(r.agenda.earnings).toBe("missing");
    expect(r.calendar.nearest.value?.kind).toBe("GDKHQ");
    expect(r.agenda.events[0].period).toBe(1);
    expect(r.agenda.events[0].year).toBe(2023);
    expect(r.agenda.events[0].category).toBe("CASH");
  });

  it("X3 còn KQKD khi nguồn quyền lỗi", () => {
    // Trên hook cũ, corp undefined khiến cả KQKD hợp lệ bị loại.
    const r = calculate({ sourceSnapshots: [earnings()] });

    expect(r.agenda.corporate).toBe("missing");
    expect(r.agenda.earnings).toBe("available");
    expect(r.agenda.nearest.value?.kind).toBe("KQKD");
    expect(r.agenda.nearest.quality).toBe("partial");
  });

  it("X3 cập nhật một nguồn không xóa nguồn còn lại", () => {
    // Bộ chọn cũ chỉ chọn một bản mới nhất của toàn bộ lịch.
    const r = calculate({
      sourceSnapshots: [
        corp(false, at - 300),
        earnings(at - 200),
        { ...corp(false, at - 100), rows: [] },
      ],
    });

    expect(r.agenda.events.map(e => e.kind)).toEqual(["KQKD"]);
    expect(r.agenda.corporate).toBe("available");
    expect(r.agenda.earnings).toBe("available");
  });

  it("adapter nhận nguồn corporate riêng và giữ trường meeting", () => {
    const event: CorpEvent = {
      id: "AGM-1",
      t: "FPT",
      type: "AGM",
      cat: "AGM",
      group: "MEETING",
      label: "Đại hội cổ đông",
      title: "Đại hội cổ đông thường niên",
      disclosed: "2024-04-01",
      date: "2024-04-19",
      ex: null,
      record: null,
      pay: null,
      meeting: "2024-04-19",
      end: null,
      cash: null,
      ratio: null,
      period: null,
      year: 2024,
      changed: null,
    };

    const snapshots = liveEventSnapshots({
      ticker: "FPT",
      corporate: {
        ticker: "FPT",
        events: [event],
        receivedAt: at - 100,
      },
    });

    const r = calculate({ sourceSnapshots: snapshots });

    expect(r.agenda.events).toHaveLength(1);
    expect(r.agenda.events[0].kind).toBe("MEETING");
    expect(r.agenda.events[0].jumpDate).toBe("2024-04-19");
  });

  it("replay chặn bản live, bản tương lai và bản khác mã", () => {
    const r = calculate({
      replay: true,
      sourceSnapshots: [
        { ...corp(), archived: false },
        earnings(at + 1),
        { ...corp(), ticker: "VNM" },
      ],
    });

    expect(r.agenda.events).toHaveLength(0);
    expect(r.agenda.nearest.quality).toBe("na");
    expect(r.calendar.marks).toHaveLength(0);
  });

  it("replay chấp nhận nguồn archive hợp lệ độc lập", () => {
    const r = calculate({
      replay: true,
      sourceSnapshots: [corp(), { ...earnings(), archived: false }],
    });

    expect(r.agenda.earnings).toBe("missing");
    expect(r.agenda.nearest.value?.kind).toBe("GDKHQ");
  });

  it("X4 không đưa ngày CONFLICT vào nearest hoặc hội tụ", () => {
    // calendarTime.ts cũ lấy future[0] trước khi lọc lý do mâu thuẫn.
    const r = calculate({ sourceSnapshots: [corp(true)] });

    expect(r.agenda.conflicts).toBe(2);
    expect(r.agenda.events[0].conflict).toBe(true);
    expect(r.agenda.nearest.value).toBeNull();
    expect(r.calendar.nearest.value).toBeNull();
    expect(r.calendar.marks).toHaveLength(0);
    expect(toIcs(r.agenda.events)).not.toContain("BEGIN:VEVENT");
  });

  it("X4 chọn mốc hợp lệ khác khi có mốc xung đột", () => {
    const e = earnings();

    const r = calculate({
      sourceSnapshots: [
        corp(true),
        {
          ...e,
          rows: [{
            ...e.rows[0],
            expected: "2024-05-06",
            band: ["2024-05-06", "2024-05-08"],
          }],
        },
      ],
    });

    expect(r.agenda.nearest.value?.kind).toBe("KQKD");
    expect(r.agenda.nearest.reason).toContain("xung đột");
  });

  it("X5 không có nguồn tạm ngừng phải trả chưa xác minh", () => {
    // settlementTime cũ gán false từ [].some(...) khi halts không có.
    const r = calculate({ purchaseDate: "2024-04-24" });

    expect(r.calendar.settlement.haltedAtSettlement.value).toBeNull();
    expect(r.calendar.settlement.haltedAtSettlement.quality).toBe("na");
    expect(r.calendar.settlement.haltedAtSettlement.reason)
      .toContain("Chưa xác minh");
  });

  it("X5 nguồn rỗng có độ phủ hợp lệ được trả false", () => {
    const r = calculate({
      purchaseDate: "2024-04-24",
      halts: [],
      haltCoverage: {
        from: "2024-04-01",
        to: "2024-04-30",
        knownAt: at,
        archived: true,
      },
    });

    expect(r.calendar.settlement.haltedAtSettlement.value).toBe(false);
  });

  it("X5 thông báo tạm ngừng đã biết được trả true", () => {
    const r = calculate({
      purchaseDate: "2024-04-24",
      halts: [{
        from: "2024-04-26",
        to: "2024-04-26",
        knownAt: at - 1,
        reason: "Thông báo giả lập",
      }],
    });

    expect(r.calendar.settlement.haltedAtSettlement.value).toBe(true);
  });

  it("X6 đang trong khoảng đếm tới cuối, giữ dấu ở sessionsToStart", () => {
    // calendarTime.ts cũ trả sessions=-2 cho khoảng 22–26 tại ngày 24.
    // Thẻ gần nhất cũ đọc trực tiếp giá trị âm này.
    const r = calculate({
      sourceSnapshots: [earnings()],
      purchaseDate: "2024-04-24",
    });

    const e = r.agenda.nearest.value!;

    expect(e.status.value).toBe("IN_RANGE");
    expect(e.sessionsToStart.value).toBe(-2);
    expect(e.sessionsToEnd.value).toBe(2);
    expect(e.sessions.value).toBe(2);
    expect(e.countdownText.value).toContain("còn 2 phiên đến cuối");
    expect(e.settlementPosition.value).toBe("INSIDE");
    expect(e.jumpDate).toBeUndefined();
  });

  it.each([
    ["2024-04-17", "BEFORE"],
    ["2024-04-22", "INSIDE"],
  ] as const)("thanh toán giả định ngày mua %s", (purchaseDate, expected) => {
    const r = calculate({
      sourceSnapshots: [earnings()],
      purchaseDate,
    });

    expect(r.agenda.nearest.value?.settlementPosition.value).toBe(expected);
  });

  it("ngày thanh toán nằm sau khoảng sự kiện", () => {
    const e = earnings();

    const r = calculate({
      sourceSnapshots: [{
        ...e,
        rows: [{
          ...e.rows[0],
          expected: "2024-04-24",
          band: ["2024-04-22", "2024-04-25"],
        }],
      }],
      purchaseDate: "2024-04-24",
    });

    expect(r.agenda.nearest.value?.settlementPosition.value).toBe("AFTER");
  });

  it("chỉ nhảy tới ngày quá khứ có nến trên biểu đồ", () => {
    const source = corp();

    const r = calculate({
      sourceSnapshots: [{
        ...source,
        rows: [{
          ...source.rows[0],
          ex: "2024-04-19",
          record: "2024-04-22",
          pay: "2024-04-25",
        }],
      }],
    });

    expect(r.agenda.events.find(e => e.kind === "GDKHQ")?.jumpDate)
      .toBe("2024-04-19");

    expect(r.agenda.events.find(e => e.kind === "RECORD")?.jumpDate)
      .toBeUndefined();

    expect(r.agenda.events.find(e => e.kind === "PAY")?.jumpDate)
      .toBeUndefined();
  });

  it("ICS có UID ổn định, DTSTAMP UTC, DTEND loại trừ và escape RFC5545", () => {
    const e = calculate({
      sourceSnapshots: [earnings()],
    }).agenda.events[0];

    const event: CalendarEventV2 = {
      ...e,
      label: {
        ...e.label,
        value: "ĐHĐCĐ, cổ tức; họp\\quý\nTiếng Việt ".repeat(8),
      },
    };

    const raw = toIcs([event, event]);
    const unfolded = raw.replace(/\r\n /g, "");

    expect(raw.endsWith("\r\n")).toBe(true);
    expect(raw.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);

    expect(unfolded).toContain("BEGIN:VCALENDAR");
    expect(unfolded).toContain("VERSION:2.0");
    expect(unfolded).toMatch(/DTSTAMP:\d{8}T\d{6}Z/);
    expect(unfolded).toContain("DTSTART;VALUE=DATE:20240422");
    expect(unfolded).toContain("DTEND;VALUE=DATE:20240427");
    expect(unfolded).toContain("STATUS:TENTATIVE");
    expect(unfolded).toContain("ĐHĐCĐ\\, cổ tức\\; họp\\\\quý\\n");
    expect(unfolded.match(/BEGIN:VEVENT/g)).toHaveLength(1);

    const encoder = new TextEncoder();

    for (const line of raw.split("\r\n")) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    }

    const changed = toIcs([{
      ...event,
      asOf: event.asOf + 10000,
    }]);

    expect(changed.match(/UID:[^\r]+/)?.[0])
      .toBe(raw.match(/UID:[^\r]+/)?.[0]);

    expect(toIcs([event])).toBe(toIcs([event]));
  });
});
```

```ts
// FILE: global-quanta/src/lib/time-center/modelV2.test.ts

import { describe, expect, it } from "vitest";
import {
  DESCRIPTION,
  TIME_CENTER_VERSION,
  analysisFor,
  benchmark,
  buildTimeCenter,
  buildTimeCenterInWorker,
  buildTimeContext,
  calendarTime,
  circularPhaseDifference,
  closeTimestamp,
  convergeTime,
  cycleTime,
  drawdownTime,
  field,
  refreshTimeCenter,
  seasonTime,
  sessionTime,
  stageTime,
  structureTime,
  summary,
  technicalMarks,
  type InputBar,
  type TimeCenterInput,
  type TimeCenterModel,
} from "./index";

function bars(n: number): InputBar[] {
  const out: InputBar[] = [];

  for (let d = 0; out.length < n; d++) {
    const date = new Date(Date.UTC(2009, 0, 2 + d));

    if (date.getUTCDay() % 6 === 0) continue;

    const i = out.length;
    const close = 100 +
      7 * Math.sin(i * 0.17) +
      3 * Math.cos(i * 0.061) +
      i * 0.003;

    out.push({
      date: date.toISOString().slice(0, 10),
      open: close,
      high: close + 0.8,
      low: close - 0.8,
      close,
      volume: 1000 + i,
    });
  }

  return out;
}

function fixture(n = 750): TimeCenterInput {
  const data = bars(n);
  const observedAt = closeTimestamp(data[data.length - 1].date);

  return {
    ticker: "FPT",
    seriesTicker: "FPT",
    observedAt,
    bars: data,
    priceBasis: "Giá điều chỉnh giả lập",
    exchange: "HOSE",
    calendar: {
      from: "2009-01-01",
      to: "2024-12-31",
      holidays: new Set<string>(),
      knownAt: observedAt,
      version: "fixture",
    },
  };
}

/**
 * Oracle sao lại trình tự ghép model trước T-077.
 * Không gọi buildTimeCenter để tạo expected.
 */
function originalModel(input: TimeCenterInput): TimeCenterModel {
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
    summary: summary({
      context,
      structure,
      stage,
      calendar,
      session,
    }),
  };
}

describe("Hợp đồng tích hợp Trung tâm Thời gian v2", () => {
  it("v2 tắt cho đầu ra giống hệt fixture v1, kể cả hình dạng đối tượng", () => {
    const input = fixture();
    const expected = originalModel(input);

    const omitted = buildTimeCenter(input);
    const disabled = buildTimeCenter({
      ...input,
      v2: false,
      longDaily: bars(1200),
      benchmarkDaily: bars(800),
      sourceSnapshots: [],
    });

    expect(omitted).toStrictEqual(expected);
    expect(disabled).toStrictEqual(expected);
    expect(Object.hasOwnProperty.call(disabled, "v2")).toBe(false);
    expect(buildTimeCenterInWorker(input)).toStrictEqual(expected);
  });

  it("nguồn dài mở khung W nhưng không thay tuổi gần đây hoặc nến chart", () => {
    const full = fixture(3481);
    const recent = {
      ...full,
      bars: full.bars.slice(-750),
    };

    const before = buildTimeCenter(recent);
    const after = buildTimeCenter({
      ...recent,
      v2: true,
      longDaily: full.bars,
    });

    expect(after.v2?.longHistory.used).toBe(true);
    expect(after.v2?.longHistory.nD).toBe(3481);
    expect(after.context.closedDaily).toStrictEqual(before.context.closedDaily);
    expect(after.context.nD.value).toBe(750);
    expect(after.context.dataThrough).toBe(before.context.dataThrough);

    expect(after.structure.D.minor.age)
      .toStrictEqual(before.structure.D.minor.age);

    expect(after.structure.D.minor.pivotDate)
      .toStrictEqual(before.structure.D.minor.pivotDate);

    expect(after.stage.D.age).toStrictEqual(before.stage.D.age);
    expect(after.stage.W30.age).toStrictEqual(before.stage.W30.age);
    expect(after.cycle.D).toStrictEqual(before.cycle.D);

    expect(after.stage.W.availableBars.value).toBeGreaterThanOrEqual(220);
    expect(after.stage.W.stage.value).not.toBeNull();
    expect(after.stage.M.stage.quality).toBe("na");
    expect(after.stage.M.stage.reason).toContain("220 tháng");
    expect(after.stage.M.stage.reason).toContain(
      String(after.v2!.longHistory.nM),
    );

    expect(after.cycle.W.version).toBe("c3d-1.3.0");
    expect(after.cycle.W.requiredBars.value).toBe(101);
    expect(after.cycle.W.availableBars.value).toBe(after.v2!.longHistory.nW);
    expect(after.cycle.W.window.value).toBeNull();

    const ref = after.v2!.swings.D.minor;

    expect(ref.durations.length)
      .toBe(after.structure.D.minor.history.n.value);

    expect(ref.atRisk).toBe(ref.durations.filter(
      x => x > (after.structure.D.minor.age.value ?? Infinity),
    ).length);

    expect(after.v2!.answers.length).toBeLessThanOrEqual(6);
    expect(after.evidence.value).toBe("Mô tả, chưa kiểm định");
  });

  it("đối chiếu thất bại giữ nguồn TA cho toàn bộ thống kê", () => {
    const full = fixture(1800);
    const recent = { ...full, bars: full.bars.slice(-750) };

    const changed = full.bars.map((b, i) => i < 1400 ? b : {
      ...b,
      open: b.open * 2,
      high: b.high * 2,
      low: b.low * 2,
      close: b.close * 2,
    });

    const a = buildTimeCenter({ ...recent, v2: true });
    const b = buildTimeCenter({ ...recent, v2: true, longDaily: changed });

    expect(b.v2!.longHistory.basis.status).toBe("mismatch");
    expect(b.v2!.longHistory.used).toBe(false);
    expect(b.structure).toStrictEqual(a.structure);
    expect(b.stage).toStrictEqual(a.stage);
    expect(b.cycle).toStrictEqual(a.cycle);
    expect(b.season).toStrictEqual(a.season);
  });

  it("tiền tố bất biến cho cả nguồn dài, benchmark và kết quả worker", () => {
    const all = bars(1900);
    const prefix = all.slice(0, 1700);
    const input = fixture(1700);

    const a: TimeCenterInput = {
      ...input,
      bars: prefix.slice(-750),
      v2: true,
      longDaily: prefix,
      benchmarkDaily: prefix.slice(-750),
    };

    const b: TimeCenterInput = {
      ...a,
      bars: [...a.bars, ...all.slice(1700)],
      longDaily: all,
      benchmarkDaily: all.slice(950),
    };

    expect(buildTimeCenterInWorker(b))
      .toStrictEqual(buildTimeCenterInWorker(a));
  });

  it("luồng đồng bộ không chạy bootstrap, worker chạy và trả kết quả lặp lại", () => {
    const input = { ...fixture(750), v2: true };

    const main = buildTimeCenter(input);
    const worker = buildTimeCenterInWorker(input);

    expect(main.v2!.season.inferenceMode).toBe("descriptive");
    expect(main.season.weekdays[0].inference?.bootstrapN).toBe(0);

    expect(worker.v2!.season.inferenceMode).toBe("worker");
    expect(worker.season.weekdays[0].inference!.bootstrapN)
      .toBeGreaterThan(0);

    expect(buildTimeCenterInWorker(input)).toStrictEqual(worker);
  });

  it("ghép lại ngày thanh toán không tính lại thống kê nặng", () => {
    const input = { ...fixture(750), v2: true };
    const base = buildTimeCenterInWorker(input);

    const next = refreshTimeCenter(base, {
      observedAt: input.observedAt + 1000,
      purchaseDate: base.context.dataThrough,
    });

    expect(next.season).toBe(base.season);
    expect(next.structure).toBe(base.structure);
    expect(next.v2!.swings).toBe(base.v2!.swings);
    expect(next.calendar.settlement.purchaseDate.value)
      .toBe(base.context.dataThrough);
  });
});

describe("So với VN-Index", () => {
  it("căn theo ngày dù hai chuỗi có độ dài và thứ tự khác nhau", () => {
    const input = fixture(300);
    const ctx = buildTimeContext(input);

    const market = input.bars
      .slice(30)
      .map(x => ({
        ...x,
        open: x.open * 10,
        high: x.high * 10,
        low: x.low * 10,
        close: x.close * 10,
      }))
      .reverse();

    const r = benchmark(ctx, market);

    expect(r.commonDates).toBe(270);
    expect(r.stockOnly).toBe(30);
    expect(r.indexOnly).toBe(0);
    expect(r.through).toBe(ctx.dataThrough);
    expect(r.correlation60.value).toBeCloseTo(1, 8);
    expect(r.stock.age.value).not.toBeNull();
    expect(r.index.age.value).not.toBeNull();
    expect(r.warnings.length).toBeGreaterThan(0);
  });

  it("thiếu một phiên trong cửa sổ cuối không nối qua khoảng trống", () => {
    const input = fixture(300);
    const ctx = buildTimeContext(input);
    const market = input.bars.filter((_, i) => i !== 280);

    const r = benchmark(ctx, market);

    expect(r.stockOnly).toBe(1);
    expect(r.correlation60.value).toBeNull();
    expect(r.phaseDifferenceDeg.value).toBeNull();
  });

  it("nguồn VN-Index stale không trả giá trị so sánh", () => {
    const input = fixture(300);
    const ctx = buildTimeContext(input);

    const r = benchmark(ctx, input.bars, {
      ticker: "VNINDEX",
      stale: true,
    });

    expect(r.through).toBeNull();
    expect(r.correlation60.quality).toBe("na");
    expect(r.phaseDifferenceDeg.quality).toBe("na");
  });

  it("chênh pha đi qua biên 0/360 đúng chiều", () => {
    expect(circularPhaseDifference(10, 350)).toBeCloseTo(20);
    expect(circularPhaseDifference(350, 10)).toBeCloseTo(-20);
    expect(circularPhaseDifference(90, 90)).toBeCloseTo(0);
  });

  it("chuỗi hằng không có tương quan và pha hợp lệ", () => {
    const input = fixture(300);
    const ctx = buildTimeContext(input);

    const market = input.bars.map(x => ({
      ...x,
      open: 100,
      high: 101,
      low: 99,
      close: 100,
    }));

    const r = benchmark(ctx, market);

    expect(r.correlation60.value).toBeNull();
    expect(r.phaseDifferenceDeg.value).toBeNull();
  });
});

describe("Thời lượng hồi cứu dưới đỉnh", () => {
  function prices(values: number[]) {
    return bars(values.length).map((b, i) => ({
      ...b,
      open: values[i],
      high: values[i],
      low: values[i],
      close: values[i],
    }));
  }

  it("ví dụ tay có hai đợt hoàn tất và một đợt chưa hồi phục", () => {
    const input = prices([100, 90, 80, 100, 110, 99, 111, 100, 105]);
    const result = drawdownTime(input);

    expect(result.n).toBe(2);
    expect(result.censoredN).toBe(1);
    expect(result.completed[0].depth).toBeCloseTo(-0.2);
    expect(result.completed[0].underwaterSessions).toBe(2);
    expect(result.completed[0].recoverySessions).toBe(3);
    expect(result.completed[0].recoveryDate).toBe(input[3].date);

    expect(result.completed[1].depth).toBeCloseTo(-0.1);
    expect(result.completed[1].underwaterSessions).toBe(1);
    expect(result.completed[1].recoverySessions).toBe(2);

    expect(result.current?.peakClose).toBe(111);
    expect(result.current?.troughClose).toBe(100);
    expect(result.current?.underwaterSessions).toBe(2);
    expect(result.current?.recoveryDate).toBeNull();
    expect(result.current?.recoverySessions).toBeNull();
    expect(result.current?.currentDepth).toBeCloseTo(105 / 111 - 1);
    expect(result.recoveryHistory.n.value).toBe(2);
    expect(result.recoveryHistory.median.value).toBeNull();
  });

  it("hai đỉnh bằng nhau chọn đỉnh gần nhất", () => {
    const input = prices([100, 100, 90, 100]);
    const result = drawdownTime(input);

    expect(result.n).toBe(1);
    expect(result.completed[0].peakDate).toBe(input[1].date);
    expect(result.completed[0].recoverySessions).toBe(2);
    expect(result.current).toBeNull();
    expect(result.currentDepth.value).toBe(0);
  });

  it("chuỗi tăng liên tục không có đợt dưới đỉnh", () => {
    const result = drawdownTime(prices([100, 101, 102, 103]));

    expect(result.n).toBe(0);
    expect(result.current).toBeNull();
    expect(result.currentUnderwater.value).toBe(0);
  });

  it("mười đợt hoàn tất mới công bố trung vị", () => {
    const values = [100];

    for (let i = 0; i < 10; i++) values.push(90, 100);

    const result = drawdownTime(prices(values));

    expect(result.n).toBe(10);
    expect(result.recoveryHistory.median.value).toBe(2);
    expect(result.recoveryHistory.p25.value).toBeNull();
  });

  it("chuỗi rỗng không diễn giải thành đang ở đỉnh", () => {
    const result = drawdownTime([]);

    expect(result.currentUnderwater.value).toBeNull();
    expect(result.currentDepth.value).toBeNull();
  });
});

/**
 * Đo riêng bằng Vitest trên máy tham chiếu.
 *
 * 1. Chạy npx tsc --noEmit.
 * 2. Chạy npx vitest run src/lib/time-center tests/time-center.
 * 3. Bỏ .skip của phép đo dưới đây khi đo hiệu năng.
 * 4. Chạy riêng tệp này, một worker, không bật coverage.
 * 5. Đo thêm Chrome Performance và Memory trên module worker thật.
 *
 * So sánh bản v1 với v2 cho cùng 750 D gần đây và 3.481 D dài.
 * Báo trung vị, P95, cực đại, heap đỉnh và heap giữ lại sau GC.
 * Không dùng kích thước JSON để thay thế số đo heap.
 *
 * CLAUDE-KIỂM: Ngân sách nghiệm thu là 150 ms/mã và bộ nhớ tăng
 * dưới 5 MB. Chưa xác nhận hai giới hạn trên toàn bộ bản tích hợp.
 * Trong phiên tư vấn chỉ đọc, tsc của repo trước thay đổi đã qua.
 * Nhân lấy mẫu được chạy thử trong bộ nhớ trên dữ liệu giả lập.
 * Chưa chạy Vitest trên các tệp đề xuất hoặc đo heap worker tích hợp.
 */
describe.skip("Ngân sách hiệu năng T-077", () => {
  it("đo phần tăng thêm khi bật lịch sử dài và thống kê worker", () => {
    const full = fixture(3481);

    const recent: TimeCenterInput = {
      ...full,
      bars: full.bars.slice(-750),
    };

    const upgraded: TimeCenterInput = {
      ...recent,
      v2: true,
      longDaily: full.bars,
      benchmarkDaily: recent.bars,
    };

    for (let i = 0; i < 3; i++) {
      buildTimeCenterInWorker(recent);
      buildTimeCenterInWorker(upgraded);
    }

    const samples: number[] = [];

    for (let i = 0; i < 20; i++) {
      const t0 = performance.now();
      const model = buildTimeCenterInWorker(upgraded);
      const elapsed = performance.now() - t0;

      expect(model.v2?.longHistory.used).toBe(true);
      samples.push(elapsed);
    }

    samples.sort((a, b) => a - b);

    const median = (samples[9] + samples[10]) / 2;
    const p95 = samples[18];
    const maximum = samples[19];

    console.info({
      medianMs: median,
      p95Ms: p95,
      maximumMs: maximum,
      n: samples.length,
    });

    expect(p95).toBeLessThanOrEqual(150);
  }, 30_000);
});
