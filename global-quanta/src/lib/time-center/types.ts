
import type { Bar } from "../quant-core/math";
import type { Analysis3 } from "../quant-core/mtf3/frame";
import type { GatewayHolidays } from "../cotuc/vn-trading-calendar";
import type { CorpEvent } from "../events/calendar";
import type { CalRow } from "../kqkd/types";
import type { Venue } from "../price-action/market";

export const TIME_CENTER_VERSION = "tc-v1.0.0" as const;
export const DESCRIPTION = "Mô tả, chưa kiểm định" as const;

export type Quality = "ok" | "partial" | "na";
export type Frame = "D" | "W" | "M";
export type Exchange = Venue;
export type ISODate = string;

export interface Field<T> {
  readonly value: T | null;
  readonly quality: Quality;
  readonly reason: string;
}

export function ok<T>(value: T, reason: string): Field<T> {
  return Object.freeze({ value, quality: "ok", reason });
}

export function partial<T>(value: T, reason: string): Field<T> {
  return Object.freeze({ value, quality: "partial", reason });
}

export function na<T = never>(reason: string): Field<T> {
  return Object.freeze({ value: null, quality: "na", reason });
}

export function field<T>(
  value: T,
  reason: string,
  ...warnings: readonly (string | null | undefined | false)[]
): Field<T> {
  const notes = [...new Set(warnings.filter(
    (s): s is string => typeof s === "string" && s.length > 0,
  ))];

  return notes.length
    ? partial(value, [reason, ...notes].join(". "))
    : ok(value, reason);
}

export function last<T>(xs: readonly T[]): T | undefined {
  return xs[xs.length - 1];
}

/** Chỉ đóng băng đối tượng mới do module tạo, không đóng băng đầu vào. */
export function freezeTree<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value as Record<string, unknown>)) {
      freezeTree(child);
    }
    Object.freeze(value);
  }
  return value;
}

export interface InputBar extends Bar {
  readonly partial?: boolean;
  readonly complete?: boolean;
  readonly knownAt?: number;
  readonly exchange?: string | null;
}

export interface CalendarSnapshot extends GatewayHolidays {
  readonly version: string;
  readonly knownAt: number;
}

export interface ExchangePeriod {
  readonly from: ISODate;
  readonly to?: ISODate;
  readonly exchange: Exchange;
  readonly knownAt: number;
}

export interface HaltPeriod {
  readonly from: ISODate;
  readonly to: ISODate;
  readonly knownAt: number;
  readonly reason: string;
}

export type CorpRow = Pick<
  CorpEvent,
  "id" | "t" | "ex" | "record" | "pay" | "disclosed" | "changed" | "check"
>;

export type EarningsRow = Pick<
  CalRow,
  "t" | "status" | "date" | "source" | "expected" | "band" | "ownN"
> & {
  readonly fiscal: string;
};

/**
 * Bản đầy đủ của một mã tại thời điểm lưu.
 * Bản mới thay thế bản cũ, kể cả khi một sự kiện đã bị hủy.
 */
export interface EventSnapshot {
  readonly ticker: string;
  readonly knownAt: number;
  readonly archived: boolean;
  readonly corporate: readonly CorpRow[];
  readonly earnings: readonly EarningsRow[];
}

export interface MtfInput {
  readonly ticker: string;
  readonly priceBasis: string;
  readonly analysis: Analysis3;
}

export interface TimeCenterInput {
  readonly ticker: string;
  readonly seriesTicker?: string;
  readonly bars: readonly InputBar[];
  readonly observedAt: number;
  readonly priceBasis: string;
  readonly replay?: boolean;
  readonly pointInTimePrices?: boolean;
  readonly isIndex?: boolean;
  readonly exchange?: string | null;
  readonly exchangeHistory?: readonly ExchangePeriod[];
  readonly halts?: readonly HaltPeriod[];
  /** T-291 (cờ timeCoreFix): sửa 6 lỗi lõi lịch. Thiếu / false: y như trước. */
  readonly coreFix?: boolean;
  readonly calendar?: CalendarSnapshot | null;
  readonly eventSnapshots?: readonly EventSnapshot[];
  readonly purchaseDate?: ISODate | null;
  readonly mtf3?: MtfInput;
}

export interface CalendarInfo {
  readonly version: string;
  readonly from: ISODate | null;
  readonly to: ISODate | null;
  readonly holidays: readonly ISODate[];
  /** T-291 (coreFix): ngày nghỉ mới chỉ suy theo quy tắc. */
  readonly rules?: readonly ISODate[];
}

export interface TimeContext {
  readonly ticker: string;
  readonly observedAt: number;
  readonly observedAtVN: string;
  readonly today: ISODate;
  readonly minuteVN: number;
  readonly asOfSession: ISODate;
  readonly dataThrough: ISODate | null;
  readonly priceBasis: string;
  readonly replay: boolean;
  readonly isIndex: boolean;
  readonly calendarVersion: string;
  readonly calendar: CalendarInfo;
  readonly exchange: Field<Exchange>;
  readonly exchangeByDate: Readonly<Record<string, Exchange>>;
  readonly halts: readonly HaltPeriod[];
  readonly closedDaily: readonly Readonly<Bar>[];
  readonly closedWeekly: readonly Readonly<Bar>[];
  readonly closedMonthly: readonly Readonly<Bar>[];
  readonly nD: Field<number>;
  readonly nW: Field<number>;
  readonly nM: Field<number>;
  readonly elapsedSessions: Field<number>;
  readonly missingSessions: Field<number>;
  readonly haltedSessions: Field<number>;
  readonly quality: Quality;
  readonly reason: string;
  readonly warnings: readonly string[];
}

export interface Distribution {
  readonly n: Field<number>;
  readonly median: Field<number>;
  readonly min: Field<number>;
  readonly max: Field<number>;
  readonly p25: Field<number>;
  readonly p75: Field<number>;
  readonly percentile: Field<number>;
}

/** Nội suy tuyến tính trên mẫu đã sắp xếp tăng dần. */
export function quantile(sorted: readonly number[], p: number): number {
  if (!sorted.length || !Number.isFinite(p) || p < 0 || p > 1) {
    throw new RangeError("Dữ liệu hoặc mức phân vị không hợp lệ");
  }

  const index = (sorted.length - 1) * p;
  const lo = Math.floor(index);
  const hi = Math.ceil(index);

  return sorted[lo] + (sorted[hi] - sorted[lo]) * (index - lo);
}

/**
 * Mẫu phải được lọc theo cùng mã, khung, phương pháp và loại trước khi gọi.
 * Không truyền giai đoạn đang chạy hoặc giai đoạn đầu bị cắt lịch sử.
 */
export function distribution(
  values: readonly number[],
  current?: number,
  warning?: string,
): Distribution {
  const xs = values.filter(Number.isFinite).sort((a, b) => a - b);
  const n = xs.length;

  const small = `Có ${n} mẫu, cần ít nhất 10 mẫu để mô tả phân bố`;
  const rankLimit = `Có ${n} mẫu, cần ít nhất 20 mẫu để hiện phân vị`;

  const describe = (v: number, label: string): Field<number> =>
    n < 10
      ? na<number>(small)
      : field(
          v,
          `${label}, n=${n}`,
          n < 20 && "Mẫu nhỏ, chỉ dùng tham khảo",
          warning,
        );

  const quartile = (p: number): Field<number> =>
    n < 20
      ? na<number>(rankLimit)
      : field(quantile(xs, p), `P${p * 100}, n=${n}`, warning);

  let percentile: Field<number>;

  if (n < 20) {
    percentile = na(rankLimit);
  } else if (current == null || !Number.isFinite(current)) {
    percentile = na("Không có giá trị hiện tại hợp lệ để xếp hạng");
  } else {
    let below = 0;
    let equal = 0;

    for (const x of xs) {
      if (x < current) below++;
      else if (x === current) equal++;
    }

    percentile = field(
      100 * (below + 0.5 * equal) / n,
      `Phân vị giữa hạng, n=${n}. Không phải xác suất kết thúc`,
      warning,
    );
  }

  return {
    n: field(n, "Số quan sát hợp lệ", n < 10 && "Mẫu nhỏ", warning),
    median: n ? describe(quantile(xs, 0.5), "Trung vị") : na(small),
    min: n ? describe(xs[0], "Nhỏ nhất") : na(small),
    max: n ? describe(xs[n - 1], "Lớn nhất") : na(small),
    p25: quartile(0.25),
    p75: quartile(0.75),
    percentile,
  };
}

export function priceWarning(ctx: TimeContext): string | undefined {
  return ctx.quality === "ok" ? undefined : ctx.reason;
}

export function frameBars(
  ctx: TimeContext,
  frame: Frame,
): readonly Readonly<Bar>[] {
  return frame === "D"
    ? ctx.closedDaily
    : frame === "W"
      ? ctx.closedWeekly
      : ctx.closedMonthly;
}

export function frameUnit(frame: Frame): string {
  return frame === "D" ? "phiên" : frame === "W" ? "tuần" : "tháng";
}

export type SourceFamily = "PRICE" | "CORPORATE" | "EARNINGS";

export type TimeSource =
  | "MTF3"
  | "WEINSTEIN"
  | "CONG0"
  | "WYCKOFF"
  | "ELLIOTT"
  | "CYCLE3D"
  | "SEASONALITY"
  | "GDKHQ"
  | "RECORD"
  | "PAY"
  | "KQKD";

export interface TimeMark {
  readonly ticker: string;
  readonly source: TimeSource;
  readonly originId: string;
  readonly label: string;
  readonly from: ISODate;
  readonly to: ISODate;
  readonly knownAt: number;
  readonly asOf: number;
  readonly estimated: boolean;
  readonly quality: Quality;
  readonly reason: string;
}
