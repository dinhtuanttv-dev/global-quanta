<!-- T-075 · GPT (Codex CLI) · 2026-12-19 23:57 UTC -->

| Tệp | Mục đích | API repo đã dùng (file:dòng) |
|---|---|---|
| `types.ts` | Hợp đồng dữ liệu, chất lượng, thống kê và phân vị | `src/lib/quant-core/math.ts:4`, `src/lib/events/calendar.ts:4–10`, `src/lib/kqkd/types.ts:10–17` |
| `repo.d.ts` | Khai báo kiểu cục bộ cho hai mô-đun JavaScript thuần | `backend/src/market/seasonality/monthly.js:30–43,58–65`, `backend/src/market/flowDefs.js:76–88` |
| `timeContext.ts` | Chốt thời điểm VN, lọc nến, lịch, D/W/M bất biến | `src/lib/cotuc/vn-trading-calendar.ts:198–223`, `src/lib/quant-cotuc.ts:419–452`, `src/lib/quant-core/mtf3/series.ts:47–75`, `src/lib/price-action/market.ts:12–23,31–41` |
| `structureTime.ts` | Tuổi nhịp, tuổi Dow, nền và mẫu tham chiếu | `src/lib/quant-core/mtf3/frame.ts:11–23`, `src/lib/quant-core/mtf3/structure.ts:9–38,66–75`, `src/lib/quant-core/mtf3/bases.ts:21–36,87–99` |
| `stageTime.ts` | Stage MTF D/W/M và Weinstein W30 | `src/lib/quant-core/mtf3/structure.ts:180–211`, `src/lib/quant-core/phaseCore/weinstein.ts:27–52` |
| `cycleTime.ts` | Chu kỳ D/W, pha, sức mạnh và độ ổn định | `src/lib/quant-core/cycle3d/core/config.ts:32–36,118`, `src/lib/quant-core/cycle3d/schools/timeCycleCore.ts:77–81,151–171`, `timeCycle.ts:24–33` |
| `seasonTime.ts` | Mùa vụ tháng và thứ, tách tháng chưa hoàn tất | `backend/src/market/seasonality/monthly.js:30–43,58–65`, `config.js:5–7` |
| `calendarTime.ts` | Lịch doanh nghiệp, phiên đếm ngược, T+n | `src/lib/events/calendar.ts:4–10`, `src/lib/kqkd/types.ts:10–17`, `src/lib/quant-cotuc.ts:440–452` |
| `sessionTime.ts` | Đồng hồ theo sàn, phiên nghỉ và tạm ngừng | `backend/src/market/flowDefs.js:29–47,76–88`, `exchangeOf.js:10–11,40–43` |
| `convergeTime.ts` | Giao khoảng mô tả, loại nguồn phụ thuộc | `src/lib/quant-core/cycle3d/core/config.ts:29–33`, `docs/thoi-gian/gpt-1-giai-phap.md:172,468,643` |
| `summary.ts` | Tóm tắt một dòng theo độ phủ | `docs/thoi-gian/gpt-1-giai-phap.md:121–138,450` |
| `index.ts` | Điều phối thuần, dùng chung kết quả MTF3 | `src/lib/quant-core/mtf3/frame.ts:14–23` |
| `*.test.ts` | Kiểm thử từng mô-đun, biên và chống nhìn trước | `src/lib/quant-core/cycle3d/structure/__fixtures__/synth.ts:5–31`, `src/lib/cotuc/vn-trading-calendar.test.ts:17–29` |

<!--
T-075 — Phần A. Chỉ trả nội dung mã, không thay đổi workspace.

Đã đối chiếu chữ ký API và chạy thử trong bộ nhớ các lõi MTF3, W30,
Cycle3D, lịch VN, phaseOf và monthlyReturns trên dữ liệu giả lập.
Đã kiểm tra cơ chế khai báo module JavaScript bằng TypeScript 5.9.3
với tùy chọn của tsconfig.json trong repo.

Chưa chạy toàn bộ mã đề xuất bằng tsc/Vitest vì nhiệm vụ chỉ đọc.
Sau khi tích hợp, Claude chạy tại global-quanta:
npx tsc --noEmit
npx vitest run src/lib/time-center
npx vitest run src/lib/quant-core/mtf3 src/lib/quant-core/cycle3d src/lib/quant-core/phaseCore src/lib/cotuc/vn-trading-calendar.test.ts

Các lựa chọn tích hợp:
- observedAt và knownAt dùng mili giây Unix. Không lấy giờ hệ thống ngầm.
- Dữ liệu nến không được bổ sung bằng giá phiên trước.
- Thống kê mùa vụ dùng toàn bộ lịch sử hợp lệ được cấp, ghi rõ số mẫu.
- Cấu hình Cycle3D lấy trực tiếp từ CYCLE3D_CONFIG.
- Không có API bật cửa sổ dự báo trong mô hình này.
- Khai báo repo.d.ts chỉ mô tả những hàm JavaScript thực sự được gọi.
- Snapshot sự kiện phải là bản đầy đủ tại thời điểm knownAt.
- Danh sách chuyển sàn và tạm ngừng phải do lớp tích hợp cung cấp theo mã.
-->

```ts
// FILE: global-quanta/src/lib/time-center/types.ts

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
```

```ts
// FILE: global-quanta/src/lib/time-center/repo.d.ts

/**
 * Hai mô-đun JavaScript thuần dùng chung với Gateway.
 * Khai báo đúng phần giao diện được Trung tâm Thời gian sử dụng.
 * Không thêm export {} ở cấp tệp vì đây là khai báo module môi trường.
 */

declare module "*/backend/src/market/seasonality/monthly.js" {
  export interface MonthlyBar {
    readonly date: string;
    readonly close: number;
    readonly partial?: boolean;
  }

  export interface MonthlyResult {
    returns: Map<string, number>;
    mtd: {
      ym: string;
      r: number;
      from: string;
      to: string;
    } | null;
    firstDate: string | null;
    lastDate: string | null;
  }

  export function monthlyReturns(
    bars: readonly MonthlyBar[],
    options: { asOf: string; minDay?: number },
  ): MonthlyResult;

  export function describe(values: readonly number[]): {
    n: number;
    mean: number | null;
    median: number | null;
    min: number | null;
    max: number | null;
    positive: number;
    positiveCi: [number, number] | null;
  };
}

declare module "*/backend/src/market/flowDefs.js" {
  export type FlowPhase =
    | "PRE"
    | "ATO"
    | "LO"
    | "BREAK"
    | "ATC"
    | "PLO"
    | "AFTER";

  export function phaseOf(
    exchange: string,
    minute: number,
    date?: string | null,
  ): FlowPhase | null;

  export function isAuctionPhase(phase: string): boolean;
}
```

```ts
// FILE: global-quanta/src/lib/time-center/timeContext.ts

import type { Bar } from "../quant-core/math";
import {
  aggregate,
  closedIndex,
} from "../quant-core/mtf3/series";
import {
  makeVnTradingCalendar,
  type TradingCalendarLike,
} from "../cotuc/vn-trading-calendar";
import {
  dayNumberToIso,
  toDayNumber,
  tradingDaysBetween,
} from "../quant-cotuc";
import {
  isDailyBarClosed,
  isIndexTicker,
  normalizeVenue,
} from "../price-action/market";
import {
  field,
  freezeTree,
  last,
  na,
  ok,
  partial,
  type CalendarInfo,
  type Exchange,
  type Field,
  type HaltPeriod,
  type InputBar,
  type TimeCenterInput,
  type TimeContext,
} from "./types";

const VN_CLOCK = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

export function validDate(value: unknown): value is string {
  return typeof value === "string" && toDayNumber(value) !== null;
}

export function vnClock(ms: number) {
  const instant = new Date(ms);

  if (!Number.isFinite(ms) || !Number.isFinite(instant.getTime())) {
    throw new RangeError("Thời điểm quan sát không hợp lệ");
  }

  const p = Object.fromEntries(
    VN_CLOCK.formatToParts(instant).map(({ type, value }) => [type, value]),
  );

  const date = `${p.year}-${p.month}-${p.day}`;

  if (!validDate(date)) {
    throw new RangeError("Không xác định được ngày Việt Nam");
  }

  return {
    date,
    minute: Number(p.hour) * 60 + Number(p.minute),
    iso: `${date}T${p.hour}:${p.minute}:${p.second}+07:00`,
  };
}

function calendarInfo(input: TimeCenterInput): CalendarInfo {
  const g = input.calendar;

  if (
    !g ||
    !Number.isFinite(g.knownAt) ||
    g.knownAt > input.observedAt ||
    !validDate(g.from) ||
    !validDate(g.to) ||
    g.from > g.to
  ) {
    return {
      version: "vn-rule",
      from: null,
      to: null,
      holidays: [],
    };
  }

  return {
    version: g.version || "vn-gateway",
    from: g.from,
    to: g.to,
    holidays: [...g.holidays]
      .filter(d => validDate(d) && d >= g.from && d <= g.to)
      .sort(),
  };
}

export function calendarOf(
  ctx: Pick<TimeContext, "calendar">,
): TradingCalendarLike {
  const g = ctx.calendar;

  return makeVnTradingCalendar(
    g.from && g.to
      ? { from: g.from, to: g.to, holidays: new Set(g.holidays) }
      : null,
  );
}

export function covered(
  ctx: Pick<TimeContext, "calendar">,
  from: string,
  to: string,
): boolean {
  const g = ctx.calendar;
  return g.from !== null && g.to !== null &&
    from >= g.from && to <= g.to;
}

export function isHalted(
  ctx: Pick<TimeContext, "halts">,
  date: string,
): boolean {
  return ctx.halts.some(h => h.from <= date && date <= h.to);
}

export function isMarketDay(
  ctx: Pick<TimeContext, "calendar">,
  date: string,
): boolean {
  const n = toDayNumber(date);
  return n !== null && calendarOf(ctx).isTradingDay(n);
}

/** Đếm theo (from, to]. Khoảng âm được tính đối xứng. */
export function countSessions(
  ctx: Pick<TimeContext, "calendar">,
  from: string,
  to: string,
): Field<number> {
  if (!validDate(from) || !validDate(to)) {
    return na("Ngày tham chiếu hoặc ngày đích không hợp lệ");
  }

  const a = from <= to ? from : to;
  const b = from <= to ? to : from;
  const n = tradingDaysBetween(a, b, calendarOf(ctx));

  if (n === null) {
    return na("Khoảng cách vượt giới hạn 400 ngày lịch của bộ đếm");
  }

  return field(
    from <= to ? n : -n,
    "Số phiên thị trường, loại ngày đầu và tính ngày cuối",
    !covered(ctx, a, b) && "Một phần lịch dùng quy tắc ước tính",
  );
}

function lastCompleted(
  today: string,
  minute: number,
  cal: TradingCalendarLike,
): string {
  let n = toDayNumber(today)!;

  if (minute < 915) n--;

  // Giới hạn bảo vệ khi lớp tích hợp cung cấp lịch không hợp lệ.
  for (let i = 0; i < 370; i++, n--) {
    if (cal.isTradingDay(n)) return dayNumberToIso(n);
  }

  throw new RangeError("Không tìm thấy phiên hoàn tất trong lịch đã cấp");
}

function validBar(b: InputBar): boolean {
  const prices = [b.open, b.high, b.low, b.close];

  return prices.every(v => Number.isFinite(v) && v > 0) &&
    Number.isFinite(b.volume) &&
    b.volume >= 0 &&
    b.high >= Math.max(b.open, b.close, b.low) &&
    b.low <= Math.min(b.open, b.close, b.high);
}

function sameBar(a: Bar, b: Bar): boolean {
  return a.date === b.date &&
    a.open === b.open &&
    a.high === b.high &&
    a.low === b.low &&
    a.close === b.close &&
    a.volume === b.volume;
}

function closedHigher(daily: Bar[], tf: "W" | "M"): Bar[] {
  if (daily.length === 0) return [];

  const aggregated = aggregate(daily, tf);
  const indexes = closedIndex(daily, aggregated, tf);
  const i = last(indexes) ?? -1;

  return aggregated.slice(0, i + 1);
}

function availableHalts(input: TimeCenterInput): HaltPeriod[] {
  return (input.halts ?? [])
    .filter(h =>
      validDate(h.from) &&
      validDate(h.to) &&
      h.from <= h.to &&
      Number.isFinite(h.knownAt) &&
      h.knownAt <= input.observedAt,
    )
    .map(h => ({ ...h }))
    .sort((a, b) => a.from.localeCompare(b.from));
}

export function buildTimeContext(input: TimeCenterInput): TimeContext {
  const ticker = input.ticker.trim().toUpperCase();

  if (!ticker) throw new RangeError("Thiếu mã chứng khoán");

  const clock = vnClock(input.observedAt);
  const calendar = calendarInfo(input);
  const cal = calendarOf({ calendar });
  const asOfSession = lastCompleted(clock.date, clock.minute, cal);
  const halts = availableHalts(input);

  const warnings: string[] = [];
  const rows = new Map<string, Bar>();
  const conflicts = new Set<string>();
  const dailyExchanges = new Map<string, Exchange>();

  const matches = !input.seriesTicker ||
    input.seriesTicker.trim().toUpperCase() === ticker;

  if (!matches) warnings.push("Chuỗi giá thuộc mã khác");

  let invalid = 0;
  let ghosts = 0;
  let zeroVolumes = 0;

  for (const b of matches ? input.bars : []) {
    // Bỏ phần đuôi tương lai trước mọi phép đo chất lượng.
    if (b.knownAt !== undefined && (
      !Number.isFinite(b.knownAt) || b.knownAt > input.observedAt
    )) continue;

    if (!validDate(b.date)) {
      invalid++;
      continue;
    }

    if (
      b.date > clock.date ||
      !isDailyBarClosed(b.date, new Date(input.observedAt))
    ) continue;

    if (b.partial || b.complete === false) {
      invalid++;
      continue;
    }

    if (
      !cal.isTradingDay(toDayNumber(b.date)!) ||
      isHalted({ halts }, b.date)
    ) {
      ghosts++;
      continue;
    }

    if (!validBar(b)) {
      invalid++;
      continue;
    }

    if (conflicts.has(b.date)) continue;

    const clean: Bar = {
      date: b.date,
      open: b.open,
      high: b.high,
      low: b.low,
      close: b.close,
      volume: b.volume,
    };

    const existing = rows.get(b.date);

    if (existing && !sameBar(existing, clean)) {
      rows.delete(b.date);
      dailyExchanges.delete(b.date);
      conflicts.add(b.date);
      continue;
    }

    rows.set(b.date, clean);

    const ex = normalizeVenue(b.exchange);
    if (ex) dailyExchanges.set(b.date, ex);
  }

  const daily = [...rows.values()].sort(
    (a, b) => a.date.localeCompare(b.date),
  );

  const weekly = closedHigher(daily, "W");
  const monthly = closedHigher(daily, "M");

  const dataThrough = last(daily)?.date ?? null;
  const first = daily[0]?.date;

  const history = (input.exchangeHistory ?? [])
    .filter(h =>
      validDate(h.from) &&
      (!h.to || (validDate(h.to) && h.to >= h.from)) &&
      Number.isFinite(h.knownAt) &&
      h.knownAt <= input.observedAt &&
      normalizeVenue(h.exchange) !== null,
    )
    .slice()
    .sort((a, b) =>
      b.from.localeCompare(a.from) || b.knownAt - a.knownAt,
    );

  const exchangeByDate: Record<string, Exchange> = {};

  const resolveExchange = (date: string): Exchange | null => {
    const exact = dailyExchanges.get(date);
    if (exact) return exact;

    const period = history.find(h =>
      h.from <= date && (!h.to || date <= h.to),
    );

    if (period) return period.exchange;

    // Không áp ngược sàn hiện tại vào toàn bộ lịch sử.
    return null;
  };

  for (const b of daily) {
    const ex = resolveExchange(b.date);
    if (ex) exchangeByDate[b.date] = ex;
    if (b.volume === 0) zeroVolumes++;
  }

  const datedExchange = resolveExchange(clock.date);
  const current = normalizeVenue(input.exchange);

  let exchange: Field<Exchange>;

  if (datedExchange) {
    exchange = ok(datedExchange, "Sàn được xác định tại ngày quan sát");
    exchangeByDate[clock.date] = datedExchange;
  } else if (current && !input.replay) {
    exchange = partial(current, "Sử dụng sàn hiện tại do lớp tích hợp cấp");
    exchangeByDate[clock.date] = current;
  } else {
    exchange = na("Thiếu lịch sử sàn tại ngày quan sát");
  }

  if (invalid) warnings.push(`Loại ${invalid} nến không hợp lệ hoặc chưa hoàn tất`);
  if (ghosts) warnings.push(`Loại ${ghosts} nến vào ngày không giao dịch`);
  if (conflicts.size) warnings.push(`Loại ${conflicts.size} ngày trùng có giá khác nhau`);

  if (first && !covered({ calendar }, first, asOfSession)) {
    warnings.push("Lịch ngoài khoảng Gateway được ước tính theo quy tắc VN");
  }

  if (input.replay && !input.pointInTimePrices) {
    warnings.push("Chưa xác nhận cơ sở giá đúng tại thời điểm hồi phát");
  }

  if (!input.priceBasis.trim()) warnings.push("Chưa xác định cơ sở giá");

  let missing = 0;
  let halted = 0;
  let elapsed = 0;

  if (first) {
    const start = toDayNumber(first)!;
    const end = toDayNumber(asOfSession)!;

    // Một vòng quét toàn khoảng, không dùng bộ đếm 400 ngày cho lịch sử dài.
    for (let d = start + 1; d <= end; d++) {
      if (!cal.isTradingDay(d)) continue;

      elapsed++;
      const date = dayNumberToIso(d);

      if (isHalted({ halts }, date)) {
        halted++;
      } else if (!rows.has(date)) {
        missing++;
      }
    }
  }

  if (missing) warnings.push(`Thiếu ${missing} phiên trong chuỗi giá`);
  if (halted) warnings.push(`Có ${halted} phiên tạm ngừng đã biết`);
  if (zeroVolumes) warnings.push(`Có ${zeroVolumes} nến không có khối lượng`);
  if (!daily.length) warnings.push("Chưa có nến ngày hoàn tất");

  const quality = !daily.length ? "na" : warnings.length ? "partial" : "ok";

  const reason = warnings.join(". ") || "Chuỗi nến hợp lệ đến phiên đã đóng";
  const note = warnings.length ? reason : undefined;

  const ctx: TimeContext = {
    ticker,
    observedAt: input.observedAt,
    observedAtVN: clock.iso,
    today: clock.date,
    minuteVN: clock.minute,
    asOfSession,
    dataThrough,
    priceBasis: input.priceBasis,
    replay: input.replay === true,
    isIndex: input.isIndex === true || isIndexTicker(ticker),
    calendarVersion: calendar.version,
    calendar,
    exchange,
    exchangeByDate,
    halts,
    closedDaily: daily,
    closedWeekly: weekly,
    closedMonthly: monthly,
    nD: field(daily.length, "Số nến ngày thực có", note),
    nW: field(weekly.length, "Số tuần đã đóng theo MTF3", note),
    nM: field(monthly.length, "Số tháng đã đóng theo MTF3", note),
    elapsedSessions: first
      ? field(elapsed, "Phiên thị trường kể từ nến đầu, không phải tuổi niêm yết", note)
      : na("Chưa có nến đầu để tính thời lượng"),
    missingSessions: first
      ? field(missing, "Phiên không có nến, đã tách ngày tạm ngừng", note)
      : na("Chưa có lịch sử để kiểm tra khoảng trống"),
    haltedSessions: field(halted, "Phiên tạm ngừng đã được cung cấp"),
    quality,
    reason,
    warnings,
  };

  return freezeTree(ctx);
}

/**
 * Thời điểm một nến khung lớn được phép tham gia phân tích.
 * W/M chỉ khả dụng khi đã có nến D đóng thuộc kỳ kế tiếp.
 */
export function knownDateForBar(
  ctx: TimeContext,
  frame: "D" | "W" | "M",
  barDate: string,
): string | null {
  if (frame === "D") return barDate;

  return ctx.closedDaily.find(b => b.date > barDate)?.date ?? null;
}

export function closeTimestamp(date: string): number {
  return validDate(date)
    ? Date.parse(`${date}T15:15:00+07:00`)
    : NaN;
}
```

```ts
// FILE: global-quanta/src/lib/time-center/structureTime.ts

import type { Analysis3, Frame3 } from "../quant-core/mtf3/frame";
import {
  DOW_LABEL,
  type DowState,
  type Swing3,
} from "../quant-core/mtf3/structure";
import {
  baseAt,
  BASE_PATTERN_LABEL,
} from "../quant-core/mtf3/bases";
import { weekKey } from "../quant-core/mtf/align";
import {
  distribution,
  field,
  frameBars,
  frameUnit,
  last,
  na,
  priceWarning,
  type Distribution,
  type Field,
  type TimeContext,
} from "./types";
import { knownDateForBar } from "./timeContext";

type StructureFrame = "D" | "W";
type Direction = "UP" | "DOWN";

export interface CompletedLeg {
  readonly direction: Direction;
  readonly from: string;
  readonly to: string;
  readonly knownAt: string;
  readonly duration: number;
}

export interface SwingTime {
  readonly direction: Field<Direction>;
  readonly pivotDate: Field<string>;
  readonly confirmedDate: Field<string>;
  readonly age: Field<number>;
  readonly knownAge: Field<number>;
  readonly previousDuration: Field<number>;
  readonly durationRatio: Field<number>;
  readonly completed: Field<readonly CompletedLeg[]>;
  readonly history: Distribution;
}

export interface BaseTime {
  readonly pattern: Field<string>;
  readonly start: Field<string>;
  readonly end: Field<string>;
  readonly bars: Field<number>;
  readonly engineWeeks: Field<number>;
  readonly calendarWeeks: Field<number>;
  readonly breakout: Field<string>;
  readonly ongoing: Field<boolean>;
}

export interface DowTime {
  readonly state: Field<DowState>;
  readonly label: Field<string>;
  readonly age: Field<number>;
  readonly since: Field<string>;
}

export interface StructureFrameTime {
  readonly minor: SwingTime;
  readonly major: SwingTime;
  readonly dow: DowTime;
  readonly base: BaseTime;
}

export interface StructureTime {
  readonly D: StructureFrameTime;
  readonly W: StructureFrameTime;
}

function noSwing(reason: string): SwingTime {
  return {
    direction: na(reason),
    pivotDate: na(reason),
    confirmedDate: na(reason),
    age: na(reason),
    knownAge: na(reason),
    previousDuration: na(reason),
    durationRatio: na(reason),
    completed: na(reason),
    history: distribution([]),
  };
}

function noBase(reason: string): BaseTime {
  return {
    pattern: na(reason),
    start: na(reason),
    end: na(reason),
    bars: na(reason),
    engineWeeks: na(reason),
    calendarWeeks: na(reason),
    breakout: na(reason),
    ongoing: na(reason),
  };
}

function noDow(reason: string): DowTime {
  return {
    state: na(reason),
    label: na(reason),
    age: na(reason),
    since: na(reason),
  };
}

export function swingTime(
  ctx: TimeContext,
  tf: StructureFrame,
  swings: readonly Swing3[],
): SwingTime {
  const bars = frameBars(ctx, tf);
  const t = bars.length - 1;

  if (ctx.closedDaily.length < 30) {
    return noSwing("Mã có dưới 30 nến D, chưa công bố tuổi nhịp");
  }

  if (t < 13) return noSwing(`Chưa đủ 14 nến ${tf} cho ATR`);

  const confirmed = swings.filter(s =>
    Number.isInteger(s.index) &&
    Number.isInteger(s.confirmedIndex) &&
    s.index >= 0 &&
    s.index <= s.confirmedIndex &&
    s.confirmedIndex <= t,
  );

  const pivot = last(confirmed);

  if (!pivot) return noSwing("Chưa có pivot được xác nhận");

  const direction: Direction = pivot.kind === "L" ? "UP" : "DOWN";
  const age = t - pivot.index;
  const unit = frameUnit(tf);
  const warning = priceWarning(ctx);

  const completed: CompletedLeg[] = [];

  for (let i = 1; i < confirmed.length; i++) {
    const a = confirmed[i - 1];
    const b = confirmed[i];

    if (
      a.kind === b.kind ||
      b.index <= a.index ||
      b.confirmedIndex < a.confirmedIndex
    ) continue;

    const knownAt = knownDateForBar(
      ctx,
      tf,
      bars[b.confirmedIndex].date,
    );

    if (!knownAt || knownAt > ctx.asOfSession) continue;

    completed.push({
      direction: a.kind === "L" ? "UP" : "DOWN",
      from: bars[a.index].date,
      to: bars[b.index].date,
      knownAt,
      duration: b.index - a.index,
    });
  }

  const previous = last(completed);
  const knownAt = knownDateForBar(
    ctx,
    tf,
    bars[pivot.confirmedIndex].date,
  );

  // Bỏ nhịp hoàn tất đầu tiên vì đầu mẫu có thể bị cắt.
  // Chỉ dùng nhịp đã biết trước ngày đánh giá.
  const reference = completed
    .slice(1)
    .filter(x =>
      x.direction === direction &&
      x.knownAt < ctx.asOfSession,
    )
    .map(x => x.duration);

  return {
    direction: field(
      direction,
      direction === "UP" ? "Nhịp từ đáy xác nhận" : "Nhịp từ đỉnh xác nhận",
      warning,
    ),
    pivotDate: field(
      bars[pivot.index].date,
      "Ngày cực trị, có thể sớm hơn ngày xác nhận",
      warning,
    ),
    confirmedDate: knownAt
      ? field(knownAt, "Ngày hệ thống biết pivot", warning)
      : na("Chưa đến ngày được phép sử dụng pivot"),
    age: field(age, `Số khoảng ${unit} kể từ cực trị`, warning),
    knownAge: field(
      t - pivot.confirmedIndex,
      `Số khoảng ${unit} kể từ nến xác nhận`,
      warning,
    ),
    previousDuration: previous
      ? field(previous.duration, `Độ dài nhịp trước theo ${unit}`, warning)
      : na("Chưa có nhịp hoàn tất"),
    durationRatio: previous && previous.duration > 0
      ? field(
          age / previous.duration,
          "Tuổi nhịp hiện tại chia độ dài nhịp trước",
          warning,
        )
      : na("Thiếu độ dài nhịp trước hợp lệ"),
    completed: field(
      completed.slice(-8),
      "Tối đa tám nhịp gần nhất có hai pivot xác nhận",
      warning,
    ),
    history: distribution(reference, age, warning),
  };
}

function dowTime(
  ctx: TimeContext,
  tf: StructureFrame,
  f: Frame3,
): DowTime {
  const bars = frameBars(ctx, tf);
  const t = bars.length - 1;

  if (ctx.closedDaily.length < 30 || t < 13) {
    return noDow("Chưa đủ lịch sử cho cấu trúc Dow");
  }

  const state = f.dow.state[t];

  if (!state || !f.minor.some(s => s.confirmedIndex <= t)) {
    return noDow("Chưa có cấu trúc Dow được xác nhận");
  }

  let start = t;
  while (start > 0 && f.dow.state[start - 1] === state) start--;

  const warning = priceWarning(ctx);
  const clipped = start === 0 && "Trạng thái bắt đầu từ đầu chuỗi tải về";

  return {
    state: field(state, "Trạng thái Dow MTF3", warning, clipped),
    label: field(DOW_LABEL[state], "Nhãn của engine MTF3", warning, clipped),
    age: field(
      t - start + 1,
      `Số nến ${tf} liên tiếp cùng trạng thái`,
      warning,
      clipped,
    ),
    since: field(
      bars[start].date,
      "Ngày đầu của trạng thái quan sát được",
      warning,
      clipped,
    ),
  };
}

function baseTime(
  ctx: TimeContext,
  tf: StructureFrame,
  f: Frame3,
): BaseTime {
  const bars = frameBars(ctx, tf);
  const t = bars.length - 1;

  if (ctx.closedDaily.length < 60) {
    return noBase("Cần ít nhất 60 nến D để công bố thông tin nền");
  }

  if (t < 15) return noBase("Chưa đủ nến để gọi bộ nhận diện nền MTF3");

  const b = baseAt(f, t);

  if (!b) return noBase("Không có nền được nhận diện");

  if (
    b.start < 0 ||
    b.end > t ||
    b.end < b.start ||
    !bars[b.start] ||
    !bars[b.end]
  ) {
    return noBase("Chỉ số nền nằm ngoài phần dữ liệu đã đóng");
  }

  const keys = new Set(
    bars.slice(b.start, b.end + 1).map(x => weekKey(x.date)),
  );

  const warning = priceWarning(ctx);
  const invalid = !b.valid && (
    b.reasons.join(", ") || "Ứng viên nền chưa đạt điều kiện của engine"
  );

  const breakout = b.breakout && b.breakout.index <= t
    ? b.breakout
    : null;

  const ongoing = b.end === t && breakout === null;

  const read = <T>(value: T, reason: string): Field<T> =>
    field(value, reason, warning, invalid);

  return {
    pattern: read(BASE_PATTERN_LABEL[b.pattern], "Loại nền theo MTF3"),
    start: read(bars[b.start].date, "Ngày đỉnh trái của nền"),
    end: read(bars[b.end].date, "Ngày cuối nền được engine ghi nhận"),
    bars: read(b.bars, `Độ dài gốc theo nến ${tf}, tính cả hai đầu`),
    engineWeeks: read(
      b.weeks,
      "Số tuần quy đổi nguyên gốc của MTF3",
    ),
    calendarWeeks: read(keys.size, "Số khóa tuần lịch thực sự có nến"),
    breakout: breakout
      ? read(bars[breakout.index].date, "Ngày phá vỡ đã được ghi nhận")
      : na("Chưa ghi nhận phá vỡ"),
    ongoing: read(
      ongoing,
      ongoing ? "Nền còn được theo dõi" : "Nền đã kết thúc hoặc đã phá vỡ",
    ),
  };
}

export function structureTime(
  ctx: TimeContext,
  analysis: Analysis3,
): StructureTime {
  function read(tf: StructureFrame): StructureFrameTime {
    const f = analysis[tf];

    return {
      minor: swingTime(ctx, tf, f.minor),
      major: swingTime(ctx, tf, f.major),
      dow: dowTime(ctx, tf, f),
      base: baseTime(ctx, tf, f),
    };
  }

  return { D: read("D"), W: read("W") };
}
```

```ts
// FILE: global-quanta/src/lib/time-center/stageTime.ts

import type { Analysis3 } from "../quant-core/mtf3/frame";
import {
  STAGE4_LABEL,
  STRUCT,
  type Stage4,
} from "../quant-core/mtf3/structure";
import { RIBBON } from "../quant-core/mtf3/ribbon";
import { stagesMa30, W30 } from "../quant-core/phaseCore/weinstein";
import {
  distribution,
  field,
  frameBars,
  frameUnit,
  na,
  priceWarning,
  type Distribution,
  type Field,
  type Frame,
  type TimeContext,
} from "./types";
import { knownDateForBar } from "./timeContext";

export const MTF_MIN_BARS = RIBBON.ma + STRUCT.slope200Len;
export const W30_MIN_BARS = W30.ma + W30.slopeLen;

type AvailableStage = Exclude<Stage4, "NA">;
type StageMethod = "MTF3_MA200" | "WEINSTEIN_MA30";

export interface StageSegment {
  readonly stage: AvailableStage;
  readonly from: string;
  readonly to: string;
  readonly knownAt: string;
  readonly duration: number;
  readonly current: boolean;
  readonly clipped: boolean;
}

export interface StageReading {
  readonly frame: Frame;
  readonly method: StageMethod;
  readonly availableBars: Field<number>;
  readonly requiredBars: Field<number>;
  readonly stage: Field<AvailableStage>;
  readonly label: Field<string>;
  readonly age: Field<number>;
  readonly start: Field<string>;
  readonly knownAt: Field<string>;
  readonly knownAge: Field<number>;
  readonly history: Distribution;
  readonly segments: Field<readonly StageSegment[]>;
}

export interface StageTime {
  readonly D: StageReading;
  readonly W: StageReading;
  readonly M: StageReading;
  readonly W30: StageReading;
}

interface StageRun {
  stage: AvailableStage;
  start: number;
  confirmed: number;
  end: number;
  clipped: boolean;
}

function empty(
  frame: Frame,
  method: StageMethod,
  n: number,
  required: number,
  reason: string,
): StageReading {
  return {
    frame,
    method,
    availableBars: field(n, `Số nến ${frame} đã đóng`),
    requiredBars: field(required, "Ngưỡng tối thiểu theo cấu hình engine"),
    stage: na(reason),
    label: na(reason),
    age: na(reason),
    start: na(reason),
    knownAt: na(reason),
    knownAge: na(reason),
    history: distribution([]),
    segments: na(reason),
  };
}

/**
 * W30 có thể ghi age = 2 ngay tại nến xác nhận thay đổi.
 * Giữ tuổi do engine trả về, đồng thời lưu ngày biết riêng.
 */
export function stageReading(
  ctx: TimeContext,
  frame: Frame,
  method: StageMethod,
  states: readonly Stage4[],
  ages: readonly number[],
): StageReading {
  const bars = frameBars(ctx, frame);
  const n = bars.length;
  const t = n - 1;

  const required = method === "WEINSTEIN_MA30"
    ? W30_MIN_BARS
    : MTF_MIN_BARS;

  if (method === "WEINSTEIN_MA30" && frame !== "W") {
    return empty(frame, method, n, required, "MA30 tuần chỉ áp dụng cho khung W");
  }

  if (ctx.closedDaily.length < 30 || n < required) {
    return empty(
      frame,
      method,
      n,
      required,
      `Có ${n}/${required} nến ${frame} đã đóng, chưa đủ tính Stage`,
    );
  }

  const current = states[t];
  const age = ages[t];

  if (
    !current ||
    current === "NA" ||
    !Number.isInteger(age) ||
    age <= 0 ||
    age > n
  ) {
    return empty(frame, method, n, required, "Engine chưa xác định Stage hợp lệ");
  }

  const runs: StageRun[] = [];
  let run: StageRun | undefined;
  let cut = true;

  for (let i = 0; i <= t; i++) {
    const stage = states[i];
    const engineAge = ages[i];

    if (
      !stage ||
      stage === "NA" ||
      !Number.isInteger(engineAge) ||
      engineAge < 1 ||
      engineAge > i + 1
    ) {
      if (run) run.end = i - 1;
      run = undefined;
      cut = true;
      continue;
    }

    if (!run || run.stage !== stage) {
      const start = i - engineAge + 1;

      if (run) run.end = start - 1;

      run = {
        stage,
        start,
        confirmed: i,
        end: i,
        clipped: cut,
      };

      runs.push(run);
      cut = false;
    } else {
      run.end = i;
    }
  }

  const active = runs[runs.length - 1];

  if (!active || active.stage !== current) {
    return empty(frame, method, n, required, "Không dựng được giai đoạn hiện tại");
  }

  const start = t - age + 1;
  const knownAt = knownDateForBar(ctx, frame, bars[active.confirmed].date);

  if (!knownAt || knownAt > ctx.asOfSession) {
    return empty(frame, method, n, required, "Giai đoạn chưa được xác nhận tại mốc xét");
  }

  const segments: StageSegment[] = [];
  const reference: number[] = [];

  for (let i = 0; i < runs.length; i++) {
    const r = runs[i];
    const next = runs[i + 1];

    if (r.start < 0 || r.end < r.start || r.end > t) continue;

    const known = knownDateForBar(ctx, frame, bars[r.confirmed].date);
    if (!known || known > ctx.asOfSession) continue;

    const currentRun = r === active;
    const duration = currentRun ? age : r.end - r.start + 1;

    segments.push({
      stage: r.stage,
      from: bars[r.start].date,
      to: bars[r.end].date,
      knownAt: known,
      duration,
      current: currentRun,
      clipped: r.clipped,
    });

    if (
      !currentRun &&
      !r.clipped &&
      r.stage === current &&
      next &&
      !next.clipped
    ) {
      const endKnown = knownDateForBar(
        ctx,
        frame,
        bars[next.confirmed].date,
      );

      if (endKnown && endKnown < ctx.asOfSession && duration > 0) {
        reference.push(duration);
      }
    }
  }

  const warning = priceWarning(ctx);
  const clipped = active.clipped &&
    "Giai đoạn đầu quan sát được có thể đã bắt đầu trước lịch sử hiện có";

  const unit = frameUnit(frame);

  const read = <T>(value: T, reason: string): Field<T> =>
    field(value, reason, warning, clipped);

  return {
    frame,
    method,
    availableBars: field(n, `Số nến ${frame} đã đóng`, warning),
    requiredBars: field(required, "Ngưỡng tối thiểu của phương pháp"),
    stage: read(current, "Stage do engine xác nhận"),
    label: read(STAGE4_LABEL[current], "Nhãn Stage nguyên gốc"),
    age: read(age, `Đang ở ${unit} thứ ${age} của Stage theo engine`),
    start: read(bars[start].date, "Ngày bắt đầu suy ra từ tuổi Stage gốc"),
    knownAt: read(knownAt, "Ngày đầu hệ thống biết Stage hiện tại"),
    knownAge: read(
      t - active.confirmed,
      `Số khoảng ${unit} đã qua sau xác nhận`,
    ),
    history: distribution(reference, age, warning),
    segments: field(
      segments.slice(-12),
      "Tối đa 12 giai đoạn, tách ngày hình thành và ngày biết",
      warning,
    ),
  };
}

export function stageTime(
  ctx: TimeContext,
  analysis: Analysis3,
): StageTime {
  function mtf(frame: Frame): StageReading {
    const s = analysis[frame].stage;

    return stageReading(
      ctx,
      frame,
      "MTF3_MA200",
      s.stage,
      s.stageAge,
    );
  }

  const weekly = stagesMa30(ctx.closedWeekly.map(b => ({ ...b })));

  return {
    D: mtf("D"),
    W: mtf("W"),
    M: mtf("M"),
    W30: stageReading(
      ctx,
      "W",
      "WEINSTEIN_MA30",
      weekly.stage,
      weekly.age,
    ),
  };
}
```

```ts
// FILE: global-quanta/src/lib/time-center/cycleTime.ts

import {
  CYCLE3D_CONFIG,
  CYCLE3D_RULE_VERSION,
} from "../quant-core/cycle3d/core/config";
import {
  timeCycleSeries,
  type TimeCycleParams,
} from "../quant-core/cycle3d/schools/timeCycleCore";
import {
  CANONICAL_VI,
  type CanonicalState,
} from "../quant-core/phaseCore/canonical";
import {
  distribution,
  field,
  frameBars,
  frameUnit,
  last,
  na,
  priceWarning,
  type Distribution,
  type Field,
  type TimeContext,
} from "./types";

export type CycleFrame = "D" | "W";

export interface CycleReading {
  readonly frame: CycleFrame;
  readonly version: string;
  readonly requiredBars: Field<number>;
  readonly availableBars: Field<number>;
  readonly period: Field<number>;
  readonly phaseDeg: Field<number>;
  readonly strength: Field<number>;
  readonly state: Field<CanonicalState>;
  readonly label: Field<string>;
  readonly stability: Field<number>;
  readonly periodHistory: Distribution;
  readonly window: Field<never>;
}

export interface CycleTime {
  readonly D: CycleReading;
  readonly W: CycleReading;
}

export function cycleMinBars(p: TimeCycleParams): number {
  return Math.round(p.windowMult * p.maxPeriod) + p.maxPeriod + 1;
}

function unavailable(
  frame: CycleFrame,
  n: number,
  required: number,
  reason: string,
): CycleReading {
  return {
    frame,
    version: CYCLE3D_RULE_VERSION,
    requiredBars: field(required, "Ngưỡng theo cấu hình Cycle3D đang dùng"),
    availableBars: field(n, `Số nến ${frame} đã đóng`),
    period: na(reason),
    phaseDeg: na(reason),
    strength: na(reason),
    state: na(reason),
    label: na(reason),
    stability: na(reason),
    periodHistory: distribution([]),
    window: na("H-ENS-3 chưa đạt, không công bố cửa sổ"),
  };
}

export function cycleReading(
  ctx: TimeContext,
  frame: CycleFrame,
): CycleReading {
  const params = CYCLE3D_CONFIG.timeCycle[frame];
  const required = cycleMinBars(params);
  const bars = frameBars(ctx, frame);
  const n = bars.length;

  if (ctx.closedDaily.length < 30 || n < required) {
    return unavailable(
      frame,
      n,
      required,
      `Có ${n}/${required} nến ${frame} đã đóng`,
    );
  }

  const close = bars.map(b => b.close);

  if (close.some(c => !Number.isFinite(c) || c <= 0)) {
    return unavailable(frame, n, required, "Chuỗi giá đóng cửa không hợp lệ");
  }

  // Một lần tính chuỗi nhân quả cho cả giá trị cuối và lịch sử P.
  // Không sao chép thanh gốc ra model vì thanh gốc có nextTrough nội bộ.
  const series = timeCycleSeries(close, params);
  const current = last(series);

  if (
    !current ||
    current.period === null ||
    current.phaseDeg === null ||
    !Number.isFinite(current.period) ||
    !Number.isFinite(current.phaseDeg) ||
    !Number.isFinite(current.strength)
  ) {
    return unavailable(
      frame,
      n,
      required,
      "Không xác định được chu kỳ trội từ phổ giá",
    );
  }

  // Chỉ lấy ước lượng trước mốc hiện tại, không tính P hiện tại vào mẫu.
  // Các tiền tố có thể chồng lấn nên đây là độ ổn định mô tả.
  const periods = series
    .slice(0, -1)
    .map(x => x.period)
    .filter((p): p is number =>
      p !== null && Number.isFinite(p) && p > 0,
    );

  const warning = priceWarning(ctx);
  const weak = current.state === "KHONG_RO" &&
    "Sức mạnh dưới ngưỡng của Cycle3D, pha chưa rõ";

  const history = distribution(periods, current.period, warning);
  const median = history.median.value;

  let stability: Field<number>;

  if (periods.length < 10 || median === null || median <= 0) {
    stability = na(`Có ${periods.length} ước lượng P trước đó, cần ít nhất 10`);
  } else {
    const near = periods.filter(p => Math.abs(p - median) <= 0.2 * median);

    stability = field(
      near.length / periods.length,
      `Tỷ lệ P nằm trong ±20% trung vị, n=${periods.length}`,
      "Các tiền tố chồng lấn, chưa phải kiểm định độc lập",
      warning,
    );
  }

  return {
    frame,
    version: CYCLE3D_RULE_VERSION,
    requiredBars: field(required, "Ngưỡng khởi động theo cấu hình v1.3"),
    availableBars: field(n, `Số nến ${frame} thực có`, warning),
    period: field(
      current.period,
      `Chu kỳ trội theo ${frameUnit(frame)}`,
      warning,
      weak,
    ),
    phaseDeg: field(
      current.phaseDeg,
      "Góc pha hiện tại, 0° là đáy và 180° là đỉnh theo quy ước mô hình",
      warning,
      weak,
    ),
    strength: field(
      current.strength,
      "Tỷ lệ công suất trong dải ±15% quanh chu kỳ trội",
      warning,
      weak,
    ),
    state: field(current.state, "Trạng thái pha Cycle3D", warning, weak),
    label: field(
      CANONICAL_VI[current.state],
      "Nhãn pha chuẩn của phaseCore",
      warning,
      weak,
    ),
    stability,
    periodHistory: history,
    window: na(
      frame === "D"
        ? "Khung D không thuộc phạm vi kiểm định H-ENS-3"
        : "H-ENS-3 chưa đạt trên tập khóa, không tạo cửa sổ",
    ),
  };
}

export function cycleTime(ctx: TimeContext): CycleTime {
  return {
    D: cycleReading(ctx, "D"),
    W: cycleReading(ctx, "W"),
  };
}
```

```ts
// FILE: global-quanta/src/lib/time-center/seasonTime.ts

import {
  describe,
  monthlyReturns,
} from "../../../backend/src/market/seasonality/monthly.js";
import {
  dayNumberToIso,
  toDayNumber,
} from "../quant-cotuc";
import { calendarOf, isHalted } from "./timeContext";
import {
  distribution,
  field,
  na,
  priceWarning,
  type Distribution,
  type Field,
  type TimeContext,
} from "./types";

export interface SeasonBucket {
  readonly key: number;
  readonly label: string;
  readonly n: Field<number>;
  readonly mean: Field<number>;
  readonly positiveShare: Field<number>;
  readonly distribution: Distribution;
}

export interface SeasonTime {
  readonly months: readonly SeasonBucket[];
  readonly weekdays: readonly SeasonBucket[];
  readonly completedMonths: Field<number>;
  readonly eligibleDailyReturns: Field<number>;
  readonly excludedMTD: Field<string>;
  readonly method: Field<string>;
}

export function seasonBucket(
  key: number,
  label: string,
  values: readonly number[],
  warning?: string,
  allowStats = true,
): SeasonBucket {
  const xs = values.filter(Number.isFinite);
  const stats = describe(xs);

  const reason = !allowStats
    ? "Mã có dưới 30 nến D, chỉ hiện số quan sát"
    : `Có ${stats.n} mẫu, dưới 10 mẫu chỉ hiện số quan sát`;

  const enough = allowStats && stats.n >= 10;
  const full = allowStats && stats.n >= 20;

  const raw = distribution(xs, undefined, warning);

  const dist: Distribution = allowStats
    ? raw
    : {
        ...raw,
        median: na(reason),
        min: na(reason),
        max: na(reason),
        p25: na(reason),
        p75: na(reason),
        percentile: na(reason),
      };

  return {
    key,
    label,
    n: field(
      stats.n,
      `${label}, số quan sát hợp lệ`,
      stats.n < 10 && "Mẫu nhỏ",
      warning,
    ),
    // Từ 10 đến 19 chỉ công bố trung vị và khoảng.
    mean: full && stats.mean !== null
      ? field(stats.mean, `Lợi suất trung bình, n=${stats.n}`, warning)
      : na(enough ? "Cần ít nhất 20 mẫu để hiện trung bình" : reason),
    positiveShare: full
      ? field(
          stats.positive / stats.n,
          `Tỷ lệ lợi suất dương trong lịch sử, n=${stats.n}`,
          warning,
        )
      : na(enough ? "Cần ít nhất 20 mẫu để hiện tỷ lệ dương" : reason),
    distribution: dist,
  };
}

/** Hai nến phải là hai phiên thị trường liên tiếp, không nối qua khoảng trống. */
function consecutive(
  previous: string,
  current: string,
  cal: ReturnType<typeof calendarOf>,
): boolean {
  const a = toDayNumber(previous);
  const b = toDayNumber(current);

  if (a === null || b === null || a >= b) return false;

  for (let d = a + 1; d < b; d++) {
    if (cal.isTradingDay(d)) return false;
  }

  return cal.isTradingDay(b);
}

export function seasonTime(ctx: TimeContext): SeasonTime {
  const bars = ctx.closedDaily;
  const cal = calendarOf(ctx);
  const warning = priceWarning(ctx);
  const allow = bars.length >= 30;

  const months = Array.from({ length: 12 }, () => [] as number[]);
  const weekdays = Array.from({ length: 5 }, () => [] as number[]);

  // Cùng quy tắc tháng hoàn tất của engine SEAS.
  // Dùng ngày nến cuối thực có để tránh biến tháng dở dang thành tháng đóng
  // khi mã ngừng giao dịch hoặc nguồn dữ liệu bị chậm.
  const asOf = ctx.dataThrough ?? ctx.asOfSession;
  const currentMonth = asOf.slice(0, 7);

  const result = monthlyReturns(bars, { asOf });

  let completedMonths = 0;

  for (const [ym, r] of result.returns) {
    if (ym >= currentMonth || !Number.isFinite(r)) continue;

    const month = Number(ym.slice(5, 7));

    if (month >= 1 && month <= 12) {
      months[month - 1].push(r);
      completedMonths++;
    }
  }

  let eligibleDailyReturns = 0;

  for (let i = 1; i < bars.length; i++) {
    const a = bars[i - 1];
    const b = bars[i];

    // Chỉ dùng các thứ thuộc tháng hoàn tất trong bảng mùa vụ này.
    if (b.date.slice(0, 7) >= currentMonth) continue;
    if (!consecutive(a.date, b.date, cal)) continue;
    if (isHalted(ctx, a.date) || isHalted(ctx, b.date)) continue;

    const day = toDayNumber(b.date);
    if (day === null) continue;

    const weekday = new Date(
      `${dayNumberToIso(day)}T00:00:00Z`,
    ).getUTCDay();

    if (weekday < 1 || weekday > 5) continue;

    const r = b.close / a.close - 1;

    if (Number.isFinite(r)) {
      weekdays[weekday - 1].push(r);
      eligibleDailyReturns++;
    }
  }

  const weekdayNames = [
    "Thứ Hai",
    "Thứ Ba",
    "Thứ Tư",
    "Thứ Năm",
    "Thứ Sáu",
  ];

  return {
    months: months.map((xs, i) =>
      seasonBucket(i + 1, `Tháng ${i + 1}`, xs, warning, allow),
    ),
    weekdays: weekdays.map((xs, i) =>
      seasonBucket(i + 1, weekdayNames[i], xs, warning, allow),
    ),
    completedMonths: field(
      completedMonths,
      "Số lợi suất tháng hoàn tất có hai cuối tháng hợp lệ",
      warning,
    ),
    eligibleDailyReturns: field(
      eligibleDailyReturns,
      "Số lợi suất giữa hai phiên liên tiếp thuộc tháng đã hoàn tất",
      warning,
    ),
    excludedMTD: bars.length
      ? field(currentMonth, "Tháng đang diễn ra được loại khỏi mẫu", warning)
      : na("Chưa có dữ liệu để xác định tháng đang diễn ra"),
    method: field(
      "Thống kê lịch sử theo tháng và thứ",
      "Dùng toàn bộ lịch sử hợp lệ được cấp. SEAS-v2 không đạt kiểm định dự báo",
      warning,
    ),
  };
}
```

```ts
// FILE: global-quanta/src/lib/time-center/calendarTime.ts

import { dayNumberToIso, toDayNumber } from "../quant-cotuc";
import {
  calendarOf,
  countSessions,
  covered,
  isHalted,
  validDate,
} from "./timeContext";
import {
  field,
  na,
  type EventSnapshot,
  type Field,
  type Quality,
  type TimeCenterInput,
  type TimeContext,
  type TimeMark,
} from "./types";

export type EventKind = "GDKHQ" | "RECORD" | "PAY" | "KQKD";

export interface CalendarEvent {
  readonly id: string;
  readonly originId: string;
  readonly kind: EventKind;
  readonly label: Field<string>;
  readonly eventAt: Field<string>;
  readonly knownAt: Field<number>;
  readonly asOf: number;
  readonly from: Field<string>;
  readonly to: Field<string>;
  readonly sessions: Field<number>;
  readonly sessionsToEnd: Field<number>;
  readonly status: Field<"UPCOMING" | "TODAY" | "IN_RANGE" | "PAST">;
  readonly estimated: boolean;
  readonly quality: Quality;
  readonly reason: string;
}

export interface Settlement {
  readonly purchaseDate: Field<string>;
  readonly lag: Field<number>;
  readonly settlementDate: Field<string>;
  readonly partOfDay: Field<"OPEN" | "AFTERNOON">;
  readonly remaining: Field<number>;
  readonly haltedAtSettlement: Field<boolean>;
}

export interface CalendarTime {
  readonly events: Field<readonly CalendarEvent[]>;
  readonly upcoming: Field<readonly CalendarEvent[]>;
  readonly nearest: Field<CalendarEvent>;
  readonly settlement: Settlement;
  readonly marks: readonly TimeMark[];
}

export function selectEventSnapshot(
  ctx: TimeContext,
  snapshots: readonly EventSnapshot[],
): EventSnapshot | null {
  let selected: EventSnapshot | null = null;

  for (const s of snapshots) {
    if (s.ticker.trim().toUpperCase() !== ctx.ticker) continue;
    if (!Number.isFinite(s.knownAt) || s.knownAt > ctx.observedAt) continue;
    if (ctx.replay && !s.archived) continue;

    if (!selected || s.knownAt > selected.knownAt) selected = s;
  }

  return selected;
}

function noSettlement(reason: string): Settlement {
  return {
    purchaseDate: na(reason),
    lag: na(reason),
    settlementDate: na(reason),
    partOfDay: na(reason),
    remaining: na(reason),
    haltedAtSettlement: na(reason),
  };
}

/**
 * Quy ước lịch sử của dự án.
 * Tính theo phiên thị trường, tách riêng việc mã có bị tạm ngừng.
 */
export function settlementTime(
  ctx: TimeContext,
  purchaseDate?: string | null,
): Settlement {
  if (ctx.isIndex) return noSettlement("Chỉ số không áp dụng thanh toán cổ phiếu");
  if (!purchaseDate) return noSettlement("Chưa chọn ngày giao dịch giả định");

  if (!validDate(purchaseDate) || purchaseDate > ctx.today) {
    return noSettlement("Ngày giao dịch giả định không hợp lệ hoặc thuộc tương lai");
  }

  const cal = calendarOf(ctx);
  const start = toDayNumber(purchaseDate)!;

  if (!cal.isTradingDay(start) || isHalted(ctx, purchaseDate)) {
    return noSettlement("Ngày đã chọn không có giao dịch hợp lệ của mã");
  }

  // CLAUDE-KIỂM: Mốc chuyển tiếp 29/08/2022 theo quy ước của nhiệm vụ.
  // Cần đối chiếu quy chế chuyển tiếp trước khi dùng cho mô phỏng khớp lệnh.
  const modern = purchaseDate >= "2022-08-29";
  const lag = modern ? 2 : 3;

  let day = start;
  let remaining = lag;

  while (remaining > 0 && day - start < 370) {
    day++;
    if (cal.isTradingDay(day)) remaining--;
  }

  if (remaining > 0) return noSettlement("Không tìm thấy đủ phiên thanh toán");

  const target = dayNumberToIso(day);
  const estimated = !covered(ctx, purchaseDate, target) &&
    "Ngày thanh toán dùng một phần lịch ước tính";

  const halted = isHalted(ctx, target);

  return {
    purchaseDate: field(
      purchaseDate,
      "Ngày giao dịch giả định do người dùng chọn",
      estimated,
    ),
    lag: field(lag, "Quy ước thanh toán lịch sử của dự án", estimated),
    settlementDate: field(
      target,
      `Mốc T+${lag} theo lịch thị trường`,
      estimated,
      halted && "Mã tạm ngừng trong ngày thanh toán",
    ),
    partOfDay: field<"OPEN" | "AFTERNOON">(
      modern ? "AFTERNOON" : "OPEN",
      modern ? "Buổi chiều theo quy ước T+2" : "Đầu phiên theo quy ước T+3",
      estimated,
    ),
    remaining: countSessions(ctx, ctx.today, target),
    haltedAtSettlement: field(
      halted,
      halted
        ? "Có thông báo tạm ngừng tại ngày thanh toán"
        : "Không có thông báo tạm ngừng trong dữ liệu được cấp",
      estimated,
      "Không xác nhận khả năng khớp lệnh thực tế",
    ),
  };
}

interface EventSpec {
  id: string;
  originId: string;
  kind: EventKind;
  label: string;
  eventAt: string;
  from: string;
  to: string;
  estimated: boolean;
  warning?: string;
}

function makeEvent(
  ctx: TimeContext,
  snapshot: EventSnapshot,
  spec: EventSpec,
): CalendarEvent | null {
  if (
    !validDate(spec.eventAt) ||
    !validDate(spec.from) ||
    !validDate(spec.to) ||
    spec.from > spec.to ||
    spec.eventAt < spec.from ||
    spec.eventAt > spec.to
  ) return null;

  const status: NonNullable<CalendarEvent["status"]["value"]> =
    spec.to < ctx.today ? "PAST" :
    spec.from > ctx.today ? "UPCOMING" :
    spec.from === spec.to ? "TODAY" : "IN_RANGE";

  const sessions = countSessions(ctx, ctx.today, spec.from);
  const sessionsToEnd = countSessions(ctx, ctx.today, spec.to);

  const warning = [
    spec.estimated ? "Ngày hoặc khoảng ước tính" : "",
    spec.warning ?? "",
    sessions.quality !== "ok" ? sessions.reason : "",
    sessionsToEnd.quality !== "ok" ? sessionsToEnd.reason : "",
  ].filter(Boolean);

  const notes = [...new Set(warning)];
  const reason = notes.join(". ") || "Sự kiện đã biết tại thời điểm quan sát";

  const read = <T>(value: T, label: string): Field<T> =>
    field(value, label, ...notes);

  return {
    id: spec.id,
    originId: spec.originId,
    kind: spec.kind,
    label: read(spec.label, "Loại sự kiện"),
    eventAt: read(spec.eventAt, "Ngày sự kiện hoặc ngày trung tâm ước tính"),
    knownAt: field(snapshot.knownAt, "Thời điểm lưu bản dữ liệu đã biết"),
    asOf: ctx.observedAt,
    from: read(spec.from, "Ngày đầu của mốc"),
    to: read(spec.to, "Ngày cuối của mốc"),
    sessions,
    sessionsToEnd,
    status: read(status, "Vị trí sự kiện so với ngày quan sát"),
    estimated: spec.estimated,
    quality: notes.length ? "partial" : "ok",
    reason,
  };
}

function eventMark(ctx: TimeContext, event: CalendarEvent): TimeMark | null {
  const from = event.from.value;
  const to = event.to.value;
  const knownAt = event.knownAt.value;
  const label = event.label.value;

  if (!from || !to || knownAt === null || !label) return null;

  return {
    ticker: ctx.ticker,
    source: event.kind,
    originId: event.originId,
    label,
    from,
    to,
    knownAt,
    asOf: ctx.observedAt,
    estimated: event.estimated,
    quality: event.quality,
    reason: event.reason,
  };
}

export function calendarTime(
  ctx: TimeContext,
  input: Pick<TimeCenterInput, "eventSnapshots" | "purchaseDate">,
): CalendarTime {
  const settlement = settlementTime(ctx, input.purchaseDate);

  const empty = (reason: string): CalendarTime => ({
    events: na(reason),
    upcoming: na(reason),
    nearest: na(reason),
    settlement,
    marks: [],
  });

  if (ctx.isIndex) return empty("Chỉ số không áp dụng lịch doanh nghiệp");

  const snapshot = selectEventSnapshot(ctx, input.eventSnapshots ?? []);

  if (!snapshot) {
    return empty(
      ctx.replay
        ? "Không có bản lưu sự kiện đúng thời điểm hồi phát"
        : "Chưa có dữ liệu lịch doanh nghiệp của mã",
    );
  }

  const map = new Map<string, CalendarEvent>();

  const add = (spec: EventSpec): void => {
    const event = makeEvent(ctx, snapshot, spec);
    if (!event) return;

    const key = `${event.kind}|${spec.originId}|${spec.from}|${spec.to}`;
    const previous = map.get(key);

    if (!previous || (previous.estimated && !event.estimated)) {
      map.set(key, event);
    }
  };

  for (const e of snapshot.corporate) {
    if (e.t.trim().toUpperCase() !== ctx.ticker || !e.id) continue;

    // Snapshot là thời điểm biết bảo thủ. Ngày công bố tương lai bị loại.
    if (e.disclosed && (!validDate(e.disclosed) || e.disclosed > ctx.today)) {
      continue;
    }

    if (e.changed && validDate(e.changed) && e.changed > ctx.today) continue;

    const originId = `corp:${e.id}`;

    const warning =
      e.check?.level === "CONFLICT" ? "Nguồn công bố có ngày mâu thuẫn" :
      !e.disclosed ? "Thiếu ngày công bố gốc, chỉ biết thời điểm lưu" :
      e.check?.level === "SINGLE" ? "Hiện có một nguồn thông tin" :
      undefined;

    const dates: readonly [EventKind, string, string | null][] = [
      ["GDKHQ", "Giao dịch không hưởng quyền", e.ex],
      ["RECORD", "Đăng ký cuối cùng", e.record],
      ["PAY", "Thanh toán quyền", e.pay],
    ];

    for (const [kind, label, date] of dates) {
      if (!date) continue;

      add({
        id: `${originId}:${kind}`,
        originId,
        kind,
        label,
        eventAt: date,
        from: date,
        to: date,
        estimated: false,
        warning,
      });
    }
  }

  for (const e of snapshot.earnings) {
    if (e.t.trim().toUpperCase() !== ctx.ticker || !e.fiscal) continue;

    const originId = `kqkd:${e.fiscal}`;
    const reported = e.status === "REPORTED" || e.status === "DISCLOSED";

    if (reported) {
      if (!e.date || !validDate(e.date) || e.date > ctx.today) continue;

      add({
        id: originId,
        originId,
        kind: "KQKD",
        label: `KQKD ${e.fiscal}`,
        eventAt: e.date,
        from: e.date,
        to: e.date,
        estimated: false,
        warning: e.source === "DISCLOSURE"
          ? undefined
          : "Ngày dữ liệu, chưa xác nhận là ngày công bố chính thức",
      });

      continue;
    }

    if (!e.expected || !validDate(e.expected)) continue;

    const from = e.band?.[0] ?? e.expected;
    const to = e.band?.[1] ?? e.expected;

    add({
      id: originId,
      originId,
      kind: "KQKD",
      label: `KQKD ${e.fiscal} dự kiến`,
      eventAt: e.expected,
      from,
      to,
      estimated: true,
      warning: `Mẫu riêng của mã n=${e.ownN}`,
    });
  }

  const events = [...map.values()].sort((a, b) =>
    (a.from.value ?? "").localeCompare(b.from.value ?? "") ||
    Number(a.estimated) - Number(b.estimated) ||
    a.id.localeCompare(b.id),
  );

  const future = events.filter(e => e.status.value !== "PAST");
  const nearest = future[0];

  const visible = [
    ...events.filter(e => e.status.value === "PAST").slice(-20),
    ...future.slice(0, 20),
  ];

  const marks = visible
    .filter(e => !e.reason.includes("mâu thuẫn"))
    .map(e => eventMark(ctx, e))
    .filter((m): m is TimeMark => m !== null);

  return {
    events: field(
      visible,
      "Tối đa 20 mốc đã qua và 20 mốc hiện tại hoặc sắp tới",
      visible.some(e => e.quality !== "ok") && "Có mốc cần đọc lưu ý riêng",
    ),
    upcoming: field(
      future.slice(0, 5),
      "Tối đa năm mốc gần nhất chưa kết thúc",
      future.slice(0, 5).some(e => e.estimated) && "Có ngày dự kiến",
    ),
    nearest: nearest
      ? field(
          nearest,
          "Mốc gần nhất chưa kết thúc",
          nearest.quality !== "ok" && nearest.reason,
        )
      : na("Chưa có mốc sắp tới trong bản lịch hiện tại"),
    settlement,
    marks,
  };
}
```

```ts
// FILE: global-quanta/src/lib/time-center/sessionTime.ts

import {
  phaseOf,
  isAuctionPhase,
  type FlowPhase,
} from "../../../backend/src/market/flowDefs.js";
import {
  covered,
  isHalted,
  isMarketDay,
} from "./timeContext";
import {
  field,
  na,
  type Exchange,
  type Field,
  type TimeContext,
} from "./types";

export type SessionPhase =
  | FlowPhase
  | "HOLIDAY"
  | "HALTED";

export interface SessionTime {
  readonly date: Field<string>;
  readonly time: Field<string>;
  readonly exchange: Field<Exchange>;
  readonly phase: Field<SessionPhase>;
  readonly label: Field<string>;
  readonly auction: Field<boolean>;
  readonly directionalVolume: Field<boolean>;
  readonly dailyCloseEligible: Field<boolean>;
  readonly dailyBarAvailable: Field<boolean>;
  readonly marketOpenDay: Field<boolean>;
}

const LABEL: Record<SessionPhase, string> = {
  PRE: "Trước phiên",
  ATO: "Khớp lệnh mở cửa",
  LO: "Khớp lệnh liên tục",
  BREAK: "Nghỉ trưa",
  ATC: "Khớp lệnh đóng cửa",
  PLO: "Khớp lệnh sau giờ",
  AFTER: "Sau phiên",
  HOLIDAY: "Ngày nghỉ giao dịch",
  HALTED: "Mã tạm ngừng giao dịch",
};

export function sessionTime(ctx: TimeContext): SessionTime {
  const market = isMarketDay(ctx, ctx.today);
  const halted = isHalted(ctx, ctx.today);
  const ex = ctx.exchange.value;
  const minute = ctx.minuteVN;

  const estimated = !covered(ctx, ctx.today, ctx.today) &&
    "Ngày giao dịch được xác định bằng lịch ước tính";

  const venueWarning = ctx.exchange.quality === "partial" &&
    ctx.exchange.reason;

  const time = `${String(Math.floor(minute / 60)).padStart(2, "0")}:${
    String(minute % 60).padStart(2, "0")
  }`;

  let phase: SessionPhase | null = null;

  if (!market) {
    phase = "HOLIDAY";
  } else if (halted) {
    phase = "HALTED";
  } else if (ex) {
    // flowDefs dùng bucket ATC/PLO kéo dài đến cuối ngày.
    // Sau nến 15:00, đồng hồ giao diện chuyển sang sau phiên.
    phase = minute >= 901 ? "AFTER" : phaseOf(ex, minute, ctx.today);
  }

  const boundaryWarning =
    market && !halted && (
      (ex === "HNX" && minute >= 885 && minute <= 900) ||
      (ex === "UPCOM" && minute === 900)
    ) && "Ranh giới phút theo quy ước bucket hiện tại của dự án";

  const bucketWarning =
    market && !halted && ex === "HOSE" && minute >= 886 && minute <= 900 &&
    "Nhóm dữ liệu đóng cửa, không xác nhận sàn còn nhận lệnh";

  const phaseField = <T>(value: T, reason: string): Field<T> =>
    field(
      value,
      reason,
      estimated,
      market && !halted && venueWarning,
      boundaryWarning,
      bucketWarning,
    );

  const dailyEligible = market && !halted && minute >= 915;
  const hasDaily = ctx.dataThrough === ctx.today;

  return {
    date: field(ctx.today, "Ngày nghiệp vụ tại Việt Nam"),
    time: field(time, "Giờ Việt Nam, Asia/Ho_Chi_Minh"),
    exchange: ctx.exchange,
    phase: phase
      ? phaseField(phase, "Pha phiên theo phút bắt đầu nến")
      : na("Không rõ sàn tại ngày quan sát"),
    label: phase
      ? phaseField(
          phase === "ATC" && minute >= 886
            ? "Nhóm dữ liệu đóng cửa"
            : LABEL[phase],
          "Đồng hồ mô tả phiên, không xác nhận khả năng đặt lệnh",
        )
      : na("Thiếu thông tin sàn"),
    auction: phase
      ? phaseField(isAuctionPhase(phase), "Pha khớp lệnh định kỳ")
      : na("Chưa xác định pha phiên"),
    directionalVolume: phase
      ? phaseField(
          phase === "LO",
          "Chỉ pha liên tục cho phép diễn giải chiều giao dịch chủ động",
        )
      : na("Chưa xác định pha phiên"),
    dailyCloseEligible: field(
      dailyEligible,
      "Nến D chỉ đủ điều kiện đóng từ 15:15 giờ Việt Nam",
      estimated,
    ),
    dailyBarAvailable: field(
      hasDaily,
      "Trạng thái có nến D hoàn tất của ngày quan sát",
      dailyEligible && !hasDaily && "Đã qua 15:15 nhưng chưa có nến hoàn tất",
    ),
    marketOpenDay: field(market, "Ngày có phiên thị trường", estimated),
  };
}
```

```ts
// FILE: global-quanta/src/lib/time-center/convergeTime.ts

import {
  dayNumberToIso,
  toDayNumber,
} from "../quant-cotuc";
import {
  closeTimestamp,
  validDate,
} from "./timeContext";
import {
  field,
  na,
  type Field,
  type SourceFamily,
  type TimeContext,
  type TimeMark,
  type TimeSource,
} from "./types";
import type { StageTime } from "./stageTime";
import type { StructureTime } from "./structureTime";

const FAMILY: Readonly<Record<TimeSource, SourceFamily>> = {
  MTF3: "PRICE",
  WEINSTEIN: "PRICE",
  CONG0: "PRICE",
  WYCKOFF: "PRICE",
  ELLIOTT: "PRICE",
  CYCLE3D: "PRICE",
  SEASONALITY: "PRICE",
  GDKHQ: "CORPORATE",
  RECORD: "CORPORATE",
  PAY: "CORPORATE",
  KQKD: "EARNINGS",
};

export interface Overlap {
  readonly from: Field<string>;
  readonly to: Field<string>;
  readonly families: Field<readonly SourceFamily[]>;
  readonly components: Field<readonly TimeMark[]>;
  readonly label: Field<string>;
}

export interface ConvergeTime {
  readonly intervals: Field<readonly Overlap[]>;
  readonly acceptedMarks: Field<number>;
  readonly rejectedMarks: Field<number>;
}

export function sourceFamily(source: TimeSource): SourceFamily {
  return FAMILY[source];
}

function validMark(ctx: TimeContext, m: TimeMark): boolean {
  if (m.ticker.trim().toUpperCase() !== ctx.ticker) return false;
  if (m.quality === "na" || !m.originId || !m.label) return false;
  if (!Object.prototype.hasOwnProperty.call(FAMILY, m.source)) return false;

  if (!validDate(m.from) || !validDate(m.to) || m.from > m.to) {
    return false;
  }

  if (
    !Number.isFinite(m.knownAt) ||
    !Number.isFinite(m.asOf) ||
    m.knownAt > m.asOf ||
    m.asOf > ctx.observedAt
  ) return false;

  const family = FAMILY[m.source];

  // Không nhận khoảng dự phóng từ giá hoặc mùa vụ.
  if (family === "PRICE") {
    if (m.estimated || !ctx.dataThrough || m.to > ctx.dataThrough) {
      return false;
    }

    if (m.knownAt < closeTimestamp(m.from)) return false;
  }

  if (ctx.isIndex && family !== "PRICE") return false;

  // Chỉ cho phép khoảng dự kiến từ lịch KQKD đã biết.
  if (m.estimated && m.source !== "KQKD") return false;

  return true;
}

function compareMarks(a: TimeMark, b: TimeMark): number {
  return Number(a.estimated) - Number(b.estimated) ||
    Number(a.quality !== "ok") - Number(b.quality !== "ok") ||
    b.knownAt - a.knownAt ||
    a.originId.localeCompare(b.originId) ||
    a.source.localeCompare(b.source);
}

/**
 * Chọn tối đa một thành phần cho mỗi họ và mỗi nguồn gốc.
 * Họ nguồn là quy tắc chống đếm trùng, không phải bằng chứng độc lập thống kê.
 */
export function independentMarks(
  marks: readonly TimeMark[],
): TimeMark[] {
  const families = new Set<SourceFamily>();
  const origins = new Set<string>();
  const result: TimeMark[] = [];

  for (const m of [...marks].sort(compareMarks)) {
    const family = FAMILY[m.source];

    if (families.has(family) || origins.has(m.originId)) continue;

    families.add(family);
    origins.add(m.originId);
    result.push(m);
  }

  return result.sort((a, b) =>
    FAMILY[a.source].localeCompare(FAMILY[b.source]),
  );
}

interface RawOverlap {
  from: number;
  to: number;
  signature: string;
  components: TimeMark[];
}

export function convergeTime(
  ctx: TimeContext,
  marks: readonly TimeMark[],
): ConvergeTime {
  const unique = new Map<string, TimeMark>();

  for (const m of marks) {
    if (!validMark(ctx, m)) continue;

    const key = `${FAMILY[m.source]}|${m.originId}|${m.from}|${m.to}`;
    const previous = unique.get(key);

    if (!previous || compareMarks(m, previous) < 0) {
      unique.set(key, { ...m });
    }
  }

  const accepted = [...unique.values()];

  const points = new Set<number>();
  const starts = new Map<number, TimeMark[]>();
  const ends = new Map<number, TimeMark[]>();

  for (const m of accepted) {
    const start = toDayNumber(m.from)!;
    const endExclusive = toDayNumber(m.to)! + 1;

    points.add(start);
    points.add(endExclusive);

    const add = starts.get(start) ?? [];
    add.push(m);
    starts.set(start, add);

    const remove = ends.get(endExclusive) ?? [];
    remove.push(m);
    ends.set(endExclusive, remove);
  }

  const sorted = [...points].sort((a, b) => a - b);
  const active = new Set<TimeMark>();
  const raw: RawOverlap[] = [];

  for (let i = 0; i + 1 < sorted.length; i++) {
    const p = sorted[i];

    for (const m of ends.get(p) ?? []) active.delete(m);
    for (const m of starts.get(p) ?? []) active.add(m);

    const components = independentMarks([...active]);

    if (components.length < 2) continue;

    const signature = components
      .map(m => `${FAMILY[m.source]}:${m.originId}:${m.source}`)
      .join("|");

    const to = sorted[i + 1] - 1;
    const previous = raw[raw.length - 1];

    if (
      previous &&
      previous.signature === signature &&
      previous.to + 1 === p &&
      previous.components.every((m, j) =>
        m.from === components[j].from && m.to === components[j].to,
      )
    ) {
      previous.to = to;
    } else {
      raw.push({ from: p, to, signature, components });
    }
  }

  const today = toDayNumber(ctx.today)!;

  const distance = (r: RawOverlap): number =>
    r.from > today ? r.from - today :
    r.to < today ? today - r.to : 0;

  const intervals = raw
    .sort((a, b) => distance(a) - distance(b) || a.from - b.from)
    .slice(0, 3)
    .map((r): Overlap => {
      const estimated = r.components.some(m => m.estimated);
      const imperfect = r.components.some(m => m.quality !== "ok");

      const warnings = [
        estimated && "Có lịch công bố ước tính",
        imperfect && "Có thành phần chất lượng hạn chế",
      ];

      const families = r.components.map(m => FAMILY[m.source]);

      return {
        from: field(dayNumberToIso(r.from), "Ngày đầu khoảng giao", ...warnings),
        to: field(dayNumberToIso(r.to), "Ngày cuối khoảng giao", ...warnings),
        families: field(
          families,
          "Các họ nguồn khác nhau sau khi loại trùng",
          ...warnings,
        ),
        components: field(
          r.components,
          "Một đại diện cho mỗi họ nguồn và mỗi nguồn gốc",
          ...warnings,
        ),
        label: field(
          r.components.map(m => m.label).join(" · "),
          "Các mốc cùng thời gian, chưa kiểm định ý nghĩa dự báo",
          ...warnings,
        ),
      };
    });

  return {
    intervals: intervals.length
      ? field(
          intervals,
          "Tối đa ba khoảng giao gần ngày quan sát nhất",
          intervals.some(x => x.label.quality === "partial") &&
            "Có khoảng dùng thông tin ước tính hoặc hạn chế",
        )
      : na("Chưa có hai họ nguồn hợp lệ giao nhau"),
    acceptedMarks: field(accepted.length, "Số mốc hợp lệ sau khi loại bản trùng"),
    rejectedMarks: field(
      marks.length - accepted.length,
      "Mốc trùng, sai mã, chưa biết hoặc chưa được phép sử dụng",
    ),
  };
}

/**
 * Chỉ tạo mốc kỹ thuật tại ngày biết.
 * Không kéo dài trạng thái giá sang tương lai để tạo hội tụ.
 */
export function technicalMarks(
  ctx: TimeContext,
  structure: StructureTime,
  stage: StageTime,
): TimeMark[] {
  const result: TimeMark[] = [];

  function add(
    date: Field<string>,
    source: "MTF3" | "WEINSTEIN",
    id: string,
    label: string,
  ): void {
    if (!date.value || date.quality === "na") return;

    const knownAt = closeTimestamp(date.value);

    if (!Number.isFinite(knownAt) || knownAt > ctx.observedAt) return;

    result.push({
      ticker: ctx.ticker,
      source,
      originId: `${ctx.ticker}:price:${id}:${date.value}`,
      label,
      from: date.value,
      to: date.value,
      knownAt,
      asOf: ctx.observedAt,
      estimated: false,
      quality: date.quality,
      reason: date.reason,
    });
  }

  for (const tf of ["D", "W"] as const) {
    add(
      structure[tf].minor.confirmedDate,
      "MTF3",
      `minor-${tf}`,
      `Xác nhận nhịp ${tf}`,
    );

    add(
      structure[tf].major.confirmedDate,
      "MTF3",
      `major-${tf}`,
      `Xác nhận nhịp lớn ${tf}`,
    );
  }

  for (const tf of ["D", "W", "M"] as const) {
    add(
      stage[tf].knownAt,
      "MTF3",
      `stage-${tf}`,
      `Xác nhận Stage ${tf}`,
    );
  }

  add(
    stage.W30.knownAt,
    "WEINSTEIN",
    "stage-W30",
    "Xác nhận Weinstein MA30 tuần",
  );

  return result;
}
```

```ts
// FILE: global-quanta/src/lib/time-center/summary.ts

import {
  DESCRIPTION,
  field,
  na,
  type Field,
  type TimeContext,
} from "./types";
import type { StructureTime } from "./structureTime";
import type { StageTime } from "./stageTime";
import type { CalendarTime } from "./calendarTime";
import type { SessionTime } from "./sessionTime";

export interface SummaryInput {
  readonly context: TimeContext;
  readonly structure: StructureTime;
  readonly stage: StageTime;
  readonly calendar: CalendarTime;
  readonly session: SessionTime;
}

export interface TimeSummary {
  readonly line: Field<string>;
  readonly evidence: Field<typeof DESCRIPTION>;
  readonly coverage: Field<string>;
  readonly asOf: Field<string>;
}

export function summary(input: SummaryInput): TimeSummary {
  const { context: ctx, structure, stage, calendar, session } = input;
  const parts: string[] = [];
  const notes = new Set<string>();

  function note<T>(x: Field<T>): void {
    if (x.quality === "partial") notes.add(x.reason);
  }

  const s = stage.D;

  if (s.stage.value !== null && s.age.value !== null) {
    parts.push(`${s.stage.value} D ở phiên thứ ${s.age.value}`);
    note(s.age);
  } else if (stage.W30.stage.value !== null && stage.W30.age.value !== null) {
    parts.push(
      `${stage.W30.stage.value} MA30 tuần ở tuần thứ ${stage.W30.age.value}`,
    );
    note(stage.W30.age);
  }

  const swing = structure.D.minor;

  if (swing.age.value !== null && swing.direction.value !== null) {
    const direction = swing.direction.value === "UP" ? "tăng" : "giảm";
    parts.push(`Nhịp ${direction} đã qua ${swing.age.value} phiên`);
    note(swing.age);
  }

  const base = structure.D.base;

  if (
    parts.length < 2 &&
    base.ongoing.value === true &&
    base.bars.value !== null &&
    base.bars.quality === "ok"
  ) {
    parts.push(`Nền ${base.bars.value} phiên`);
  }

  const event = calendar.nearest.value;

  if (event?.label.value) {
    const name = event.label.value;
    const n = event.sessions.value;

    if (event.status.value === "IN_RANGE") {
      parts.push(`Đang trong khoảng ${name}`);
    } else if (event.status.value === "TODAY") {
      parts.push(`${name} hôm nay`);
    } else if (n !== null && n > 0) {
      parts.push(`${name} còn ${n} phiên`);
    } else if (event.from.value) {
      parts.push(`${name} vào ${event.from.value}`);
    }

    note(calendar.nearest);
  }

  if (!parts.length && ctx.closedDaily.length) {
    parts.push(`Có ${ctx.closedDaily.length} nến ngày hoàn tất`);

    if (ctx.closedDaily.length < 30) {
      notes.add("Mã có dưới 30 nến, chưa công bố Stage và chu kỳ");
    }
  }

  if (parts.length < 2 && session.label.value) {
    parts.push(session.label.value);
    note(session.label);
  }

  if (ctx.quality !== "ok") notes.add(ctx.reason);

  const line = parts.length
    ? field(
        `${ctx.ticker} · ${parts.slice(0, 3).join(" · ")} · ${DESCRIPTION}`,
        "Tóm tắt theo Stage, nhịp và mốc lịch gần nhất",
        ...notes,
      )
    : na<string>("Chưa có dữ liệu để tóm tắt");

  return {
    line,
    evidence: field(DESCRIPTION, "Chỉ mô tả trạng thái và lịch sử"),
    coverage: field(
      `${ctx.closedDaily.length} D · ${ctx.closedWeekly.length} W · ${ctx.closedMonthly.length} M`,
      "Số nến thực sự được sử dụng trên từng khung",
      ctx.quality !== "ok" && ctx.reason,
    ),
    asOf: ctx.dataThrough
      ? field(
          ctx.dataThrough,
          "Phiên cuối có nến của mã",
          ctx.dataThrough !== ctx.asOfSession &&
            `Phiên thị trường hoàn tất gần nhất là ${ctx.asOfSession}`,
        )
      : na("Chưa có phiên dữ liệu hoàn tất của mã"),
  };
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
```

```ts
// FILE: global-quanta/src/lib/time-center/types.test.ts

import { describe, expect, it } from "vitest";
import {
  distribution,
  field,
  freezeTree,
  na,
  ok,
  partial,
  quantile,
} from "./types";

describe("Hợp đồng chất lượng và mẫu tham chiếu", () => {
  it("mọi trường có giá trị, chất lượng và lý do", () => {
    expect(ok(0, "Hợp lệ")).toEqual({
      value: 0, quality: "ok", reason: "Hợp lệ",
    });

    expect(partial(false, "Thiếu lịch")).toEqual({
      value: false, quality: "partial", reason: "Thiếu lịch",
    });

    expect(na("Thiếu mẫu")).toEqual({
      value: null, quality: "na", reason: "Thiếu mẫu",
    });

    expect(field(1, "Gốc", false, "Cảnh báo").quality).toBe("partial");
  });

  it.each([0, 1, 9])("n=%i chỉ hiện số quan sát", n => {
    const d = distribution(Array.from({ length: n }, (_, i) => i), 5);

    expect(d.n.value).toBe(n);
    expect(d.median.value).toBeNull();
    expect(d.min.value).toBeNull();
    expect(d.max.value).toBeNull();
    expect(d.p25.value).toBeNull();
    expect(d.p75.value).toBeNull();
    expect(d.percentile.value).toBeNull();
  });

  it.each([10, 19])("n=%i hiện trung vị và khoảng", n => {
    const d = distribution(Array.from({ length: n }, (_, i) => i + 1), 5);

    expect(d.median.value).toBe((n + 1) / 2);
    expect(d.min.value).toBe(1);
    expect(d.max.value).toBe(n);
    expect(d.p25.value).toBeNull();
    expect(d.p75.value).toBeNull();
    expect(d.percentile.value).toBeNull();
  });

  it("n=20 bắt đầu hiện phân vị và xử lý đồng hạng", () => {
    const d = distribution([
      ...Array<number>(8).fill(1),
      ...Array<number>(4).fill(2),
      ...Array<number>(8).fill(3),
    ], 2);

    expect(d.percentile.value).toBe(50);
    expect(d.p25.value).toBe(1);
    expect(d.p75.value).toBe(3);
  });

  it("không tính NaN và Infinity thành mẫu", () => {
    const d = distribution([...Array<number>(19).fill(1), NaN, Infinity], 1);

    expect(d.n.value).toBe(19);
    expect(d.percentile.value).toBeNull();
  });

  it("không sửa mảng đầu vào", () => {
    const input = [3, 1, 2];
    distribution(input, 2);
    expect(input).toEqual([3, 1, 2]);
  });

  it("nội suy phân vị và chặn đầu vào sai", () => {
    expect(quantile([1, 3, 5, 7], 0.5)).toBe(4);
    expect(() => quantile([], 0.5)).toThrow(RangeError);
  });

  it("đóng băng các đối tượng con", () => {
    const x = freezeTree({ a: [{ b: 1 }] });

    expect(Object.isFrozen(x)).toBe(true);
    expect(Object.isFrozen(x.a)).toBe(true);
    expect(Object.isFrozen(x.a[0])).toBe(true);
  });
});
```

```ts
// FILE: global-quanta/src/lib/time-center/repo.test.ts

import { describe, expect, it } from "vitest";
import {
  describe as describeSeason,
  monthlyReturns,
} from "../../../backend/src/market/seasonality/monthly.js";
import {
  isAuctionPhase,
  phaseOf,
} from "../../../backend/src/market/flowDefs.js";

describe("Hợp đồng mô-đun JavaScript dùng chung", () => {
  it("monthlyReturns giữ tháng hoàn tất và tách MTD", () => {
    const out = monthlyReturns([
      { date: "2024-01-31", close: 100 },
      { date: "2024-02-29", close: 110 },
      { date: "2024-03-01", close: 121 },
    ], { asOf: "2024-03-01" });

    expect(out.returns.get("2024-02")).toBeCloseTo(0.1);
    expect(out.returns.has("2024-03")).toBe(false);
    expect(out.mtd?.r).toBeCloseTo(0.1);
  });

  it("describe bỏ số không hữu hạn", () => {
    const r = describeSeason([1, 2, 3, NaN]);

    expect(r.n).toBe(3);
    expect(r.median).toBe(2);
  });

  it("phaseOf và isAuctionPhase giữ quy ước của Gateway", () => {
    expect(phaseOf("HOSE", 555, "2024-04-19")).toBe("ATO");
    expect(phaseOf("HNX", 886, "2024-04-19")).toBe("PLO");
    expect(phaseOf("UPCOM", 900, "2024-04-19")).toBe("LO");
    expect(isAuctionPhase("PLO")).toBe(true);
    expect(isAuctionPhase("LO")).toBe(false);
  });
});
```

```ts
// FILE: global-quanta/src/lib/time-center/timeContext.test.ts

import { describe, expect, it } from "vitest";
import {
  buildTimeContext,
  countSessions,
  isMarketDay,
  validDate,
  vnClock,
} from "./timeContext";
import type { InputBar, TimeCenterInput } from "./types";

const bar = (date: string, close = 100): InputBar => ({
  date,
  open: close,
  high: close + 1,
  low: close - 1,
  close,
  volume: 1000,
});

const input = (at: string, bars: InputBar[]): TimeCenterInput => ({
  ticker: "FPT",
  observedAt: Date.parse(at),
  priceBasis: "Giá điều chỉnh",
  bars,
  exchange: "HOSE",
});

describe("TimeContext Việt Nam", () => {
  it("không phụ thuộc múi giờ của máy", () => {
    const c = vnClock(Date.parse("2024-04-19T08:15:00Z"));

    expect(c.date).toBe("2024-04-19");
    expect(c.minute).toBe(915);
    expect(c.iso).toBe("2024-04-19T15:15:00+07:00");
  });

  it.each([
    ["15:05:00", 0],
    ["15:14:59", 0],
    ["15:15:00", 1],
    ["15:16:00", 1],
  ] as const)("chốt D tại %s", (time, expected) => {
    const c = buildTimeContext(input(
      `2024-04-19T${time}+07:00`,
      [bar("2024-04-19")],
    ));

    expect(c.closedDaily).toHaveLength(expected);
  });

  it("không chốt nến partial sau 15:15", () => {
    const c = buildTimeContext(input(
      "2024-04-19T16:00:00+07:00",
      [{ ...bar("2024-04-19"), partial: true }],
    ));

    expect(c.closedDaily).toHaveLength(0);
  });

  it("tuần thiếu thứ Sáu chỉ đóng khi xuất hiện nến tuần sau", () => {
    const calendar = {
      version: "test",
      knownAt: 0,
      from: "2024-05-01",
      to: "2024-05-31",
      holidays: new Set(["2024-05-01", "2024-05-03"]),
    };

    const bars = [
      bar("2024-05-02"),
      bar("2024-05-03"),
      bar("2024-05-06"),
    ];

    const before = buildTimeContext({
      ...input("2024-05-03T16:00:00+07:00", bars),
      calendar,
    });

    const after = buildTimeContext({
      ...input("2024-05-06T16:00:00+07:00", bars),
      calendar,
    });

    expect(before.closedWeekly).toHaveLength(0);
    expect(after.closedWeekly).toHaveLength(1);
    expect(after.closedWeekly[0].date).toBe("2024-05-02");
  });

  it("cuối tháng rơi vào cuối tuần", () => {
    const bars = [bar("2024-03-29"), bar("2024-04-01")];

    const before = buildTimeContext(input(
      "2024-03-31T20:00:00+07:00",
      bars,
    ));

    const after = buildTimeContext(input(
      "2024-04-01T15:15:00+07:00",
      bars,
    ));

    expect(before.closedMonthly).toHaveLength(0);
    expect(after.closedMonthly[0].date).toBe("2024-03-29");
  });

  it("loại Tết, Giỗ Tổ và cuối tuần", () => {
    const ctx = buildTimeContext(input(
      "2026-02-24T16:00:00+07:00",
      [],
    ));

    expect(countSessions(ctx, "2026-02-13", "2026-02-23").value).toBe(1);
    expect(isMarketDay(ctx, "2024-04-18")).toBe(false);
    expect(isMarketDay(ctx, "2024-04-20")).toBe(false);
  });

  it("ưu tiên lịch Gateway và sao chép danh sách ngày nghỉ", () => {
    const holidays = new Set(["2026-08-31", "2026-09-01", "2026-09-02"]);

    const c = buildTimeContext({
      ...input("2026-09-03T16:00:00+07:00", []),
      calendar: {
        version: "gw-1",
        knownAt: 0,
        holidays,
        from: "2026-01-01",
        to: "2026-12-31",
      },
    });

    holidays.clear();

    expect(countSessions(c, "2026-08-28", "2026-09-03").value).toBe(1);
    expect(countSessions(c, "2026-08-28", "2026-09-03").quality).toBe("ok");
  });

  it("không đọc lịch được lưu sau mốc quan sát", () => {
    const c = buildTimeContext({
      ...input("2024-04-19T16:00:00+07:00", [bar("2024-04-19")]),
      replay: true,
      calendar: {
        version: "future",
        knownAt: Date.parse("2024-04-20T00:00:00Z"),
        holidays: new Set(["2024-04-19"]),
        from: "2024-01-01",
        to: "2024-12-31",
      },
    });

    expect(c.calendarVersion).toBe("vn-rule");
    expect(c.closedDaily).toHaveLength(1);
  });

  it("xử lý ngày sai, giá 0, NaN, trùng và đảo thứ tự", () => {
    const bars = [
      bar("2024-04-19"),
      bar("2024-04-17"),
      bar("2024-04-17"),
      bar("2024-04-16", 101),
      bar("2024-04-16", 102),
      bar("2024-04-15", 0),
      bar("2024-04-12", NaN),
      bar("2024-02-31"),
    ];

    const c = buildTimeContext(input("2024-04-19T16:00:00+07:00", bars));

    expect(c.closedDaily.map(b => b.date)).toEqual([
      "2024-04-17",
      "2024-04-19",
    ]);

    expect(c.quality).toBe("partial");
    expect(validDate("2024-02-31")).toBe(false);
  });

  it("tách phiên thiếu và phiên tạm ngừng", () => {
    const c = buildTimeContext({
      ...input("2024-04-17T16:00:00+07:00", [
        bar("2024-04-12"),
        bar("2024-04-17"),
      ]),
      halts: [{
        from: "2024-04-15",
        to: "2024-04-15",
        knownAt: 0,
        reason: "Tạm ngừng",
      }],
    });

    expect(c.haltedSessions.value).toBe(1);
    expect(c.missingSessions.value).toBe(1);
    expect(c.elapsedSessions.value).toBe(3);
  });

  it("không dùng nến được biết muộn", () => {
    const c = buildTimeContext(input("2024-04-19T15:15:00+07:00", [
      {
        ...bar("2024-04-19"),
        knownAt: Date.parse("2024-04-19T15:16:00+07:00"),
      },
    ]));

    expect(c.closedDaily).toHaveLength(0);
  });

  it("bất biến sâu và không giữ tham chiếu nến đầu vào", () => {
    const b = bar("2024-04-19");
    const c = buildTimeContext(input("2024-04-19T16:00:00+07:00", [b]));

    b.close = 999;

    expect(c.closedDaily[0].close).toBe(100);
    expect(Object.isFrozen(c)).toBe(true);
    expect(Object.isFrozen(c.closedDaily)).toBe(true);
    expect(Object.isFrozen(c.closedDaily[0])).toBe(true);
    expect(Object.isFrozen(c.calendar.holidays)).toBe(true);
  });
});
```

```ts
// FILE: global-quanta/src/lib/time-center/structureTime.test.ts

import { describe, expect, it } from "vitest";
import { analyze3 } from "../quant-core/mtf3/frame";
import { baseAt } from "../quant-core/mtf3/bases";
import type { Swing3 } from "../quant-core/mtf3/structure";
import { pathBars } from "../quant-core/cycle3d/structure/__fixtures__/synth";
import { buildTimeContext } from "./timeContext";
import { structureTime, swingTime } from "./structureTime";

function fixture(n: number) {
  const bars = pathBars([[n, 0.001, 0.015, 1]]);

  const ctx = buildTimeContext({
    ticker: "TEST",
    bars,
    observedAt: Date.parse(`${bars[n - 1].date}T16:00:00+07:00`),
    priceBasis: "Giá giả lập",
    calendar: {
      version: "test",
      knownAt: 0,
      from: "2015-01-01",
      to: "2030-12-31",
      holidays: new Set(),
    },
  });

  return { ctx, bars, a: analyze3(bars) };
}

describe("Tuổi cấu trúc MTF3", () => {
  it("mã dưới 30 D không công bố tuổi nhịp", () => {
    const { ctx, a } = fixture(29);
    const result = structureTime(ctx, a);

    expect(result.D.minor.age.quality).toBe("na");
    expect(result.D.base.bars.quality).toBe("na");
    expect(result.D.dow.age.quality).toBe("na");
  });

  it("không sử dụng pivot chưa xác nhận", () => {
    const { ctx } = fixture(40);

    const swings: Swing3[] = [
      { kind: "L", index: 10, confirmedIndex: 14, price: 80 },
      { kind: "H", index: 25, confirmedIndex: 29, price: 120 },
      { kind: "L", index: 37, confirmedIndex: 42, price: 90 },
    ];

    const r = swingTime(ctx, "D", swings);

    expect(r.direction.value).toBe("DOWN");
    expect(r.age.value).toBe(14);
    expect(r.knownAge.value).toBe(10);
    expect(r.previousDuration.value).toBe(15);
    expect(r.durationRatio.value).toBeCloseTo(14 / 15);
    expect(r.completed.value).toHaveLength(1);
    expect(r.history.n.value).toBe(0);
  });

  it("tuổi nhịp bằng chỉ số hiện tại trừ chỉ số pivot", () => {
    const { ctx, a } = fixture(150);
    const swing = a.D.minor[a.D.minor.length - 1];
    const result = structureTime(ctx, a);

    expect(result.D.minor.age.value).toBe(149 - swing.index);
    expect(result.D.minor.knownAge.value).toBe(149 - swing.confirmedIndex);
  });

  it("nền giữ nguyên số nến và số tuần của engine", () => {
    const { ctx, a } = fixture(150);
    const base = baseAt(a.D, 149);
    const result = structureTime(ctx, a).D.base;

    expect(base).not.toBeNull();
    expect(result.bars.value).toBe(base?.bars);
    expect(result.engineWeeks.value).toBe(base?.weeks);
    expect(result.start.value).toBe(a.D.r.bars[base!.start].date);
    expect(result.calendarWeeks.value).toBeGreaterThan(0);
  });

  it("chỉ dùng nhịp hoàn tất cùng hướng, bỏ nhịp đầu bị cắt", () => {
    const { ctx } = fixture(300);

    const swings: Swing3[] = Array.from({ length: 46 }, (_, i) => ({
      kind: i % 2 === 0 ? "L" : "H",
      index: 15 + i * 5,
      confirmedIndex: 17 + i * 5,
      price: i % 2 === 0 ? 90 : 110,
    }));

    const r = swingTime(ctx, "D", swings);

    expect(r.direction.value).toBe("DOWN");
    expect(r.history.n.value).toBe(22);
    expect(r.history.percentile.value).toBe(100);
    expect(r.completed.value).toHaveLength(8);
  });

  it("kết quả W không sử dụng pivot của tuần chưa đóng", () => {
    const { ctx, a } = fixture(300);
    const w = structureTime(ctx, a).W.minor;
    const t = ctx.closedWeekly.length - 1;

    const confirmed = a.W.minor.filter(s => s.confirmedIndex <= t);
    const pivot = confirmed[confirmed.length - 1];

    if (pivot) {
      expect(w.age.value).toBe(t - pivot.index);
      expect(w.confirmedDate.value! <= ctx.asOfSession).toBe(true);
    } else {
      expect(w.age.value).toBeNull();
    }
  });
});
```

```ts
// FILE: global-quanta/src/lib/time-center/stageTime.test.ts

import { describe, expect, it } from "vitest";
import { analyze3 } from "../quant-core/mtf3/frame";
import type { Stage4 } from "../quant-core/mtf3/structure";
import { stagesMa30 } from "../quant-core/phaseCore/weinstein";
import { pathBars } from "../quant-core/cycle3d/structure/__fixtures__/synth";
import { buildTimeContext } from "./timeContext";
import {
  MTF_MIN_BARS,
  W30_MIN_BARS,
  stageReading,
  stageTime,
} from "./stageTime";

function fixture(n: number) {
  const bars = pathBars([[n, 0.001, 0.015, 1]]);

  const ctx = buildTimeContext({
    ticker: "TEST",
    bars,
    priceBasis: "Giá giả lập",
    observedAt: Date.parse(`${bars[n - 1].date}T16:00:00+07:00`),
    calendar: {
      version: "test",
      knownAt: 0,
      from: "2015-01-01",
      to: "2040-12-31",
      holidays: new Set(),
    },
  });

  const a = analyze3(bars);
  return { ctx, a, result: stageTime(ctx, a) };
}

describe("Stage MTF3 và Weinstein W30", () => {
  it("ngưỡng đúng theo cấu hình nguồn", () => {
    expect(MTF_MIN_BARS).toBe(220);
    expect(W30_MIN_BARS).toBe(34);
  });

  it("219 D chưa có Stage", () => {
    const { result } = fixture(219);

    expect(result.D.stage.quality).toBe("na");
    expect(result.D.age.value).toBeNull();
  });

  it("220 D cho phép đọc Stage và tuổi gốc", () => {
    const { result, a } = fixture(220);

    expect(result.D.stage.value).toBe(a.D.stage.stage[219]);
    expect(result.D.age.value).toBe(a.D.stage.stageAge[219]);
    expect(result.D.age.value).toBe(1);
    expect(result.M.stage.value).toBeNull();
  });

  it("33 W chưa có Weinstein MA30", () => {
    const { ctx, result } = fixture(170);

    expect(ctx.closedWeekly).toHaveLength(33);
    expect(result.W30.stage.value).toBeNull();
  });

  it("34 W có Weinstein MA30 và chưa có MTF MA200 tuần", () => {
    const { ctx, result } = fixture(171);
    const oracle = stagesMa30(ctx.closedWeekly.map(b => ({ ...b })));

    expect(ctx.closedWeekly).toHaveLength(34);
    expect(result.W30.stage.value).toBe(oracle.stage[33]);
    expect(result.W30.age.value).toBe(oracle.age[33]);
    expect(result.W.stage.value).toBeNull();
    expect(result.W30.knownAt.value).toBe(ctx.dataThrough);
  });

  it("219/220 W đóng không lệch một nến", () => {
    const before = fixture(1100);
    const after = fixture(1101);

    expect(before.ctx.closedWeekly).toHaveLength(219);
    expect(before.result.W.stage.value).toBeNull();

    expect(after.ctx.closedWeekly).toHaveLength(220);
    expect(after.result.W.stage.value).toBe(after.a.W.stage.stage[219]);
    expect(after.result.W.age.value).toBe(after.a.W.stage.stageAge[219]);
  });

  it("750 D không suy ra Stage W/M khi thiếu lịch sử", () => {
    const { result } = fixture(750);

    expect(result.D.stage.value).not.toBeNull();
    expect(result.W.stage.value).toBeNull();
    expect(result.M.stage.value).toBeNull();
    expect(result.W30.stage.value).not.toBeNull();
  });

  it("giữ tuổi W30 dù ngày hình thành sớm hơn ngày xác nhận", () => {
    const { ctx } = fixture(201);
    const n = ctx.closedWeekly.length;

    const states: Stage4[] = Array<Stage4>(n).fill("NA");
    const ages = Array<number>(n).fill(0);

    for (let i = 33; i < n - 1; i++) {
      states[i] = "S1";
      ages[i] = i - 32;
    }

    states[n - 1] = "S2";
    ages[n - 1] = 2;

    const r = stageReading(ctx, "W", "WEINSTEIN_MA30", states, ages);

    expect(r.age.value).toBe(2);
    expect(r.knownAge.value).toBe(0);
    expect(r.start.value).toBe(ctx.closedWeekly[n - 2].date);
    expect(r.knownAt.value).toBe(ctx.dataThrough);
    expect(r.start.value! < r.knownAt.value!).toBe(true);
  });

  it("không tính Stage đầu và Stage hiện tại vào mẫu", () => {
    const { ctx } = fixture(450);
    const states: Stage4[] = [];
    const ages: number[] = [];

    for (let i = 0; i < 450; i++) {
      if (i < 219) {
        states.push("NA");
        ages.push(0);
      } else {
        const j = i - 219;
        states.push(Math.floor(j / 5) % 2 === 0 ? "S1" : "S2");
        ages.push(j % 5 + 1);
      }
    }

    const r = stageReading(ctx, "D", "MTF3_MA200", states, ages);

    expect(r.stage.value).toBe("S1");
    expect(r.age.value).toBe(1);
    expect(r.history.n.value).toBe(22);
    expect(r.history.median.value).toBe(5);
    expect(r.history.percentile.value).toBe(0);
  });
});
```

```ts
// FILE: global-quanta/src/lib/time-center/cycleTime.test.ts

import { describe, expect, it } from "vitest";
import { CYCLE3D_CONFIG } from "../quant-core/cycle3d/core/config";
import { timeCycleLast } from "../quant-core/cycle3d/schools/timeCycleCore";
import { pathBars } from "../quant-core/cycle3d/structure/__fixtures__/synth";
import { buildTimeContext } from "./timeContext";
import { cycleMinBars, cycleReading, cycleTime } from "./cycleTime";

function fixture(n: number, flat = false) {
  const bars = pathBars([[n, 0.001, 0.015, 1]]).map((b, i) => {
    const c = flat ? 100 : 100 + 9 * Math.sin(i / 4) + i / 100;

    return {
      ...b,
      open: c,
      high: c + 1,
      low: c - 1,
      close: c,
    };
  });

  return buildTimeContext({
    ticker: "TEST",
    bars,
    priceBasis: "Giá giả lập",
    observedAt: Date.parse(`${bars[n - 1].date}T16:00:00+07:00`),
    calendar: {
      version: "test",
      knownAt: 0,
      from: "2015-01-01",
      to: "2030-12-31",
      holidays: new Set(),
    },
  });
}

describe("Chu kỳ Cycle3D v1.3", () => {
  it("dùng đúng cấu hình hoạt động", () => {
    expect(cycleMinBars(CYCLE3D_CONFIG.timeCycle.D)).toBe(151);
    expect(cycleMinBars(CYCLE3D_CONFIG.timeCycle.W)).toBe(101);
  });

  it("150 D không có P", () => {
    const r = cycleReading(fixture(150), "D");

    expect(r.period.quality).toBe("na");
    expect(r.phaseDeg.value).toBeNull();
  });

  it("151 D có P trùng lõi Cycle3D", () => {
    const ctx = fixture(151);
    const r = cycleReading(ctx, "D");

    const oracle = timeCycleLast(
      ctx.closedDaily.map(b => b.close),
      CYCLE3D_CONFIG.timeCycle.D,
    );

    expect(r.period.value).not.toBeNull();
    expect(r.period.value).toBe(oracle?.period);
    expect(r.phaseDeg.value).toBeCloseTo(oracle!.phaseDeg!, 8);
    expect(r.strength.value).toBeCloseTo(oracle!.strength, 8);
  });

  it("100 W chưa có chu kỳ tuần", () => {
    const ctx = fixture(505);

    expect(ctx.closedWeekly).toHaveLength(100);
    expect(cycleReading(ctx, "W").period.value).toBeNull();
  });

  it("101 W có chu kỳ tuần và giữ trạng thái không rõ nếu yếu", () => {
    const ctx = fixture(506);
    const r = cycleReading(ctx, "W");

    const oracle = timeCycleLast(
      ctx.closedWeekly.map(b => b.close),
      CYCLE3D_CONFIG.timeCycle.W,
    );

    expect(ctx.closedWeekly).toHaveLength(101);
    expect(r.period.value).toBe(oracle?.period);
    expect(r.state.value).toBe(oracle?.state);
    expect(r.period.value).not.toBeNull();

    if (oracle?.state === "KHONG_RO") {
      expect(r.period.quality).toBe("partial");
    }
  });

  it("không có cửa sổ dù lõi nội bộ nhận ra chu kỳ mạnh", () => {
    const ctx = fixture(750);
    const result = cycleTime(ctx);

    expect(result.D.window.value).toBeNull();
    expect(result.W.window.value).toBeNull();
    expect(result.W.window.quality).toBe("na");

    const json = JSON.stringify(result);

    expect(json).not.toContain("nextTrough");
    expect(json).not.toContain("fromIndex");
    expect(json).not.toContain("toIndex");
  });

  it("chuỗi phẳng không sinh chu kỳ giả", () => {
    const r = cycleReading(fixture(300, true), "D");

    expect(r.period.value).toBeNull();
    expect(r.phaseDeg.value).toBeNull();
    expect(r.stability.value).toBeNull();
  });

  it("độ ổn định không cộng P hiện tại vào mẫu", () => {
    const r = cycleReading(fixture(171), "D");

    expect(r.periodHistory.n.value).toBe(20);
    expect(r.periodHistory.p25.value).not.toBeNull();
    expect(r.periodHistory.p75.value).not.toBeNull();
    expect(r.stability.value).toBeGreaterThanOrEqual(0);
    expect(r.stability.value).toBeLessThanOrEqual(1);
  });

  it("mã mới không có chu kỳ", () => {
    const r = cycleTime(fixture(29));

    expect(r.D.period.value).toBeNull();
    expect(r.W.period.value).toBeNull();
  });
});
```

```ts
// FILE: global-quanta/src/lib/time-center/seasonTime.test.ts

import { describe, expect, it } from "vitest";
import { monthlyReturns } from "../../../backend/src/market/seasonality/monthly.js";
import { buildTimeContext } from "./timeContext";
import { seasonBucket, seasonTime } from "./seasonTime";
import type { InputBar } from "./types";

function bar(date: string, close: number): InputBar {
  return {
    date,
    open: close,
    high: close + 1,
    low: close - 1,
    close,
    volume: 1000,
  };
}

function context(bars: InputBar[]) {
  return buildTimeContext({
    ticker: "TEST",
    priceBasis: "Giá giả lập",
    observedAt: Date.parse("2024-04-19T16:00:00+07:00"),
    bars,
  });
}

describe("Mùa vụ tháng và thứ", () => {
  it("giữ đúng 12 tháng và 5 thứ kể cả khi rỗng", () => {
    const r = seasonTime(context([]));

    expect(r.months).toHaveLength(12);
    expect(r.weekdays).toHaveLength(5);
    expect(r.months.every(b => b.n.value === 0)).toBe(true);
    expect(r.months.every(b => b.mean.value === null)).toBe(true);
  });

  it("loại MTD và khớp oracle monthlyReturns", () => {
    const ctx = context([
      bar("2024-01-31", 100),
      bar("2024-02-29", 110),
      bar("2024-03-29", 120),
      bar("2024-04-01", 160),
      bar("2024-04-19", 170),
    ]);

    const r = seasonTime(ctx);
    const oracle = monthlyReturns(ctx.closedDaily, { asOf: "2024-04-19" });

    expect(r.completedMonths.value).toBe(oracle.returns.size);
    expect(r.completedMonths.value).toBe(2);
    expect(r.months[1].n.value).toBe(1);
    expect(r.months[2].n.value).toBe(1);
    expect(r.months[3].n.value).toBe(0);
    expect(r.excludedMTD.value).toBe("2024-04");
  });

  it("không nối lợi suất qua tháng bị thiếu", () => {
    const r = seasonTime(context([
      bar("2024-01-31", 100),
      bar("2024-03-29", 200),
      bar("2024-04-19", 210),
    ]));

    expect(r.completedMonths.value).toBe(0);
  });

  it("không dùng cuối tháng trước ngày 20", () => {
    const r = seasonTime(context([
      bar("2024-01-31", 100),
      bar("2024-02-16", 110),
      bar("2024-03-29", 120),
      bar("2024-04-19", 125),
    ]));

    expect(r.completedMonths.value).toBe(0);
  });

  it("thứ tính theo phiên kết thúc, bỏ khoảng thiếu phiên", () => {
    const r = seasonTime(context([
      bar("2024-03-22", 100),
      bar("2024-03-25", 110),
      bar("2024-03-27", 120),
      bar("2024-04-19", 125),
    ]));

    expect(r.weekdays[0].n.value).toBe(1);
    expect(r.weekdays[2].n.value).toBe(0);
    expect(r.eligibleDailyReturns.value).toBe(1);
  });

  it("n nhỏ không hiện con số có vẻ chính xác", () => {
    const small = seasonBucket(1, "Tháng 1", Array<number>(9).fill(0.1));
    const mid = seasonBucket(1, "Tháng 1", Array<number>(10).fill(0.1));
    const large = seasonBucket(1, "Tháng 1", Array<number>(20).fill(0.1));

    expect(small.mean.value).toBeNull();
    expect(small.distribution.median.value).toBeNull();

    expect(mid.mean.value).toBeNull();
    expect(mid.distribution.median.value).toBeCloseTo(0.1);
    expect(mid.distribution.p25.value).toBeNull();

    expect(large.mean.value).toBeCloseTo(0.1);
    expect(large.positiveShare.value).toBe(1);
    expect(large.distribution.p25.value).toBeCloseTo(0.1);
  });

  it("không mở phân vị cho mã dưới 30 D", () => {
    const r = seasonBucket(
      1,
      "Thứ Hai",
      Array<number>(25).fill(0.02),
      undefined,
      false,
    );

    expect(r.n.value).toBe(25);
    expect(r.distribution.median.value).toBeNull();
    expect(r.distribution.p75.value).toBeNull();
    expect(r.mean.value).toBeNull();
  });
});
```

```ts
// FILE: global-quanta/src/lib/time-center/calendarTime.test.ts

import { describe, expect, it } from "vitest";
import {
  calendarTime,
  selectEventSnapshot,
  settlementTime,
} from "./calendarTime";
import { buildTimeContext, countSessions } from "./timeContext";
import type { EventSnapshot, TimeCenterInput } from "./types";

const at = Date.parse("2024-04-19T16:00:00+07:00");

function context(extra: Partial<TimeCenterInput> = {}) {
  return buildTimeContext({
    ticker: "FPT",
    observedAt: at,
    priceBasis: "Giá giả lập",
    exchange: "HOSE",
    bars: [],
    ...extra,
  });
}

function snapshot(
  knownAt = at - 1000,
  archived = true,
): EventSnapshot {
  return {
    ticker: "FPT",
    knownAt,
    archived,
    corporate: [{
      id: "DIV-1",
      t: "FPT",
      ex: "2024-04-22",
      record: "2024-04-23",
      pay: "2024-05-06",
      disclosed: "2024-04-17",
      changed: null,
      check: { level: "CONFIRMED_2" },
    }],
    earnings: [{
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

describe("Lịch doanh nghiệp và T+n", () => {
  it("đếm theo (ngày tham chiếu, ngày đích]", () => {
    const ctx = context();

    expect(countSessions(ctx, "2024-04-19", "2024-04-22").value).toBe(1);
    expect(countSessions(ctx, "2024-04-19", "2024-04-19").value).toBe(0);
    expect(countSessions(ctx, "2024-04-22", "2024-04-19").value).toBe(-1);
    expect(countSessions(ctx, "2024-04-19", "2024-04-21").value).toBe(0);
  });

  it("đếm GDKHQ và phân biệt KQKD dự kiến", () => {
    const r = calendarTime(context(), { eventSnapshots: [snapshot()] });

    expect(r.nearest.value?.kind).toBe("GDKHQ");
    expect(r.nearest.value?.sessions.value).toBe(1);

    const earnings = r.events.value?.find(e => e.kind === "KQKD");

    expect(earnings?.estimated).toBe(true);
    expect(earnings?.from.value).toBe("2024-04-22");
    expect(earnings?.to.value).toBe("2024-04-26");
    expect(earnings?.quality).toBe("partial");
  });

  it("bản lưu tương lai không ảnh hưởng kết quả hồi phát", () => {
    const ctx = context({ replay: true });
    const original = snapshot(at - 1000);
    const future = snapshot(at + 1000);
    const selected = selectEventSnapshot(ctx, [future, original]);

    expect(selected).toBe(original);

    expect(calendarTime(ctx, { eventSnapshots: [original, future] }))
      .toEqual(calendarTime(ctx, { eventSnapshots: [original] }));
  });

  it("không dùng bản lịch hiện tại trong replay", () => {
    const result = calendarTime(context({ replay: true }), {
      eventSnapshots: [snapshot(at - 1000, false)],
    });

    expect(result.events.quality).toBe("na");
    expect(result.marks).toHaveLength(0);
  });

  it("bản đầy đủ mới thay thế sự kiện đã bị hủy", () => {
    const earlier = snapshot(at - 2000);

    const latest: EventSnapshot = {
      ...snapshot(at - 1000),
      corporate: [],
      earnings: [],
    };

    const r = calendarTime(context(), { eventSnapshots: [earlier, latest] });

    expect(r.events.value).toEqual([]);
    expect(r.nearest.value).toBeNull();
  });

  it("lọc mã khác và loại bản trùng cùng nguồn", () => {
    const s = snapshot();
    const duplicated: EventSnapshot = {
      ...s,
      corporate: [
        ...s.corporate,
        ...s.corporate,
        { ...s.corporate[0], t: "ACB", id: "ACB-1" },
      ],
    };

    const result = calendarTime(context(), { eventSnapshots: [duplicated] });

    expect(result.events.value?.filter(e => e.kind === "GDKHQ")).toHaveLength(1);
  });

  it("không đưa ngày KQKD thực tế tương lai vào lịch đã công bố", () => {
    const s = snapshot();
    const future: EventSnapshot = {
      ...s,
      earnings: [{
        ...s.earnings[0],
        status: "REPORTED",
        date: "2024-04-25",
        source: "DISCLOSURE",
      }],
    };

    const r = calendarTime(context(), { eventSnapshots: [future] });

    expect(r.events.value?.some(e => e.kind === "KQKD")).toBe(false);
  });

  it("trước 29/08/2022 áp dụng T+3 đầu phiên", () => {
    const r = settlementTime(context(), "2022-08-26");

    expect(r.lag.value).toBe(3);
    expect(r.settlementDate.value).toBe("2022-08-31");
    expect(r.partOfDay.value).toBe("OPEN");
  });

  it("từ 29/08/2022 áp dụng T+2 chiều", () => {
    const r = settlementTime(context(), "2022-08-29");

    expect(r.lag.value).toBe(2);
    expect(r.settlementDate.value).toBe("2022-08-31");
    expect(r.partOfDay.value).toBe("AFTERNOON");
  });

  it("T+2 qua kỳ nghỉ Tết", () => {
    const ctx = context({
      observedAt: Date.parse("2026-02-13T16:00:00+07:00"),
    });

    const result = settlementTime(ctx, "2026-02-13");

    expect(result.settlementDate.value).toBe("2026-02-24");
    expect(result.remaining.value).toBe(2);
  });

  it("thứ Sáu mua, thứ Hai nghỉ, thứ Tư là T+2", () => {
    const ctx = context({
      calendar: {
        version: "test",
        from: "2024-04-01",
        to: "2024-04-30",
        knownAt: 0,
        holidays: new Set(["2024-04-22"]),
      },
    });

    expect(settlementTime(ctx, "2024-04-19").settlementDate.value)
      .toBe("2024-04-24");
  });

  it("không đồng nhất thanh toán với khả năng giao dịch khi tạm ngừng", () => {
    const ctx = context({
      halts: [{
        from: "2024-04-23",
        to: "2024-04-24",
        knownAt: 0,
        reason: "Tạm ngừng",
      }],
    });

    const r = settlementTime(ctx, "2024-04-19");

    expect(r.settlementDate.value).toBe("2024-04-23");
    expect(r.haltedAtSettlement.value).toBe(true);
    expect(r.settlementDate.quality).toBe("partial");
  });

  it("không áp dụng lịch doanh nghiệp và thanh toán cho chỉ số", () => {
    const ctx = context({ ticker: "VNINDEX" });
    const result = calendarTime(ctx, {
      eventSnapshots: [snapshot()],
      purchaseDate: "2024-04-19",
    });

    expect(result.events.value).toBeNull();
    expect(result.settlement.lag.value).toBeNull();
  });

  it("ngày nghỉ và ngày tương lai không phải ngày giao dịch giả định hợp lệ", () => {
    expect(settlementTime(context(), "2024-04-18").lag.value).toBeNull();
    expect(settlementTime(context(), "2024-04-22").lag.value).toBeNull();
  });
});
```

```ts
// FILE: global-quanta/src/lib/time-center/sessionTime.test.ts

import { describe, expect, it } from "vitest";
import { buildTimeContext } from "./timeContext";
import { sessionTime, type SessionPhase } from "./sessionTime";
import type { Exchange, TimeCenterInput } from "./types";

function read(
  exchange: Exchange,
  time: string,
  extra: Partial<TimeCenterInput> = {},
) {
  const ctx = buildTimeContext({
    ticker: "TEST",
    bars: [],
    exchange,
    observedAt: Date.parse(`2024-04-19T${time}:00+07:00`),
    priceBasis: "Giá giả lập",
    ...extra,
  });

  return sessionTime(ctx);
}

const cases: [Exchange, string, SessionPhase][] = [
  ["HOSE", "08:59", "PRE"],
  ["HOSE", "09:00", "ATO"],
  ["HOSE", "09:15", "ATO"],
  ["HOSE", "09:16", "LO"],
  ["HOSE", "11:29", "LO"],
  ["HOSE", "11:30", "BREAK"],
  ["HOSE", "12:59", "BREAK"],
  ["HOSE", "13:00", "LO"],
  ["HOSE", "14:29", "LO"],
  ["HOSE", "14:30", "ATC"],
  ["HOSE", "14:45", "ATC"],
  ["HOSE", "14:46", "ATC"],
  ["HOSE", "15:01", "AFTER"],
  ["HNX", "09:00", "LO"],
  ["HNX", "14:45", "ATC"],
  ["HNX", "14:46", "PLO"],
  ["HNX", "15:00", "PLO"],
  ["HNX", "15:01", "AFTER"],
  ["UPCOM", "09:00", "LO"],
  ["UPCOM", "11:30", "BREAK"],
  ["UPCOM", "14:30", "LO"],
  ["UPCOM", "15:00", "LO"],
  ["UPCOM", "15:01", "AFTER"],
];

describe("Đồng hồ ba sàn", () => {
  it.each(cases)("%s lúc %s thuộc %s", (ex, time, phase) => {
    expect(read(ex, time).phase.value).toBe(phase);
  });

  it("sau phiên chưa đồng nghĩa D đã đóng", () => {
    expect(read("HOSE", "15:05").dailyCloseEligible.value).toBe(false);
    expect(read("HNX", "15:14").dailyCloseEligible.value).toBe(false);
    expect(read("UPCOM", "15:15").dailyCloseEligible.value).toBe(true);
    expect(read("HOSE", "15:15").dailyBarAvailable.value).toBe(false);
  });

  it("không gán chiều chủ động cho ATO, ATC và PLO", () => {
    expect(read("HOSE", "09:15").directionalVolume.value).toBe(false);
    expect(read("HOSE", "14:30").directionalVolume.value).toBe(false);
    expect(read("HNX", "14:46").directionalVolume.value).toBe(false);
    expect(read("UPCOM", "14:46").directionalVolume.value).toBe(true);
  });

  it("nghỉ Tết không có pha giao dịch", () => {
    const r = read("HOSE", "09:15", {
      observedAt: Date.parse("2026-02-17T09:15:00+07:00"),
    });

    expect(r.phase.value).toBe("HOLIDAY");
    expect(r.marketOpenDay.value).toBe(false);
  });

  it("lịch sử chuyển sàn ưu tiên hơn sàn hiện tại", () => {
    const history = [
      {
        from: "2020-01-01",
        to: "2026-12-23",
        exchange: "HNX" as const,
        knownAt: 0,
      },
      {
        from: "2026-12-28",
        exchange: "HOSE" as const,
        knownAt: 0,
      },
    ];

    const before = read("HOSE", "09:10", {
      replay: true,
      observedAt: Date.parse("2026-12-23T09:10:00+07:00"),
      exchangeHistory: history,
    });

    const after = read("HOSE", "09:10", {
      replay: true,
      observedAt: Date.parse("2026-12-28T09:10:00+07:00"),
      exchangeHistory: history,
    });

    expect(before.exchange.value).toBe("HNX");
    expect(before.phase.value).toBe("LO");
    expect(after.exchange.value).toBe("HOSE");
    expect(after.phase.value).toBe("ATO");
  });

  it("tạm ngừng chuyển sàn không biến thành ngày nghỉ toàn thị trường", () => {
    const r = read("HNX", "09:10", {
      observedAt: Date.parse("2026-12-24T09:10:00+07:00"),
      halts: [{
        from: "2026-12-24",
        to: "2026-12-25",
        knownAt: 0,
        reason: "Chuyển sàn",
      }],
    });

    expect(r.marketOpenDay.value).toBe(true);
    expect(r.phase.value).toBe("HALTED");
    expect(r.dailyCloseEligible.value).toBe(false);
  });

  it("không suy đoán HOSE trong hồi phát thiếu lịch sử sàn", () => {
    const result = read("HOSE", "09:10", { replay: true });

    expect(result.exchange.quality).toBe("na");
    expect(result.phase.quality).toBe("na");
  });
});
```

```ts
// FILE: global-quanta/src/lib/time-center/convergeTime.test.ts

import { describe, expect, it } from "vitest";
import { buildTimeContext } from "./timeContext";
import {
  convergeTime,
  independentMarks,
  sourceFamily,
} from "./convergeTime";
import type { TimeMark, TimeSource } from "./types";

const observedAt = Date.parse("2024-04-19T16:00:00+07:00");

const ctx = buildTimeContext({
  ticker: "TEST",
  priceBasis: "Giá giả lập",
  observedAt,
  bars: [{
    date: "2024-04-19",
    open: 100,
    high: 110,
    low: 90,
    close: 105,
    volume: 1000,
  }],
});

function mark(source: TimeSource, extra: Partial<TimeMark> = {}): TimeMark {
  return {
    ticker: "TEST",
    source,
    originId: `nguon-${source}`,
    label: source,
    from: "2024-04-19",
    to: "2024-04-19",
    knownAt: observedAt - 1000,
    asOf: observedAt,
    estimated: false,
    quality: "ok",
    reason: "Dữ liệu kiểm thử",
    ...extra,
  };
}

describe("Hội tụ mô tả", () => {
  it("MTF, Weinstein và Cổng 0 chỉ là một họ giá", () => {
    const marks = [
      mark("MTF3"),
      mark("WEINSTEIN"),
      mark("CONG0"),
      mark("CYCLE3D"),
      mark("SEASONALITY"),
    ];

    expect(independentMarks(marks)).toHaveLength(1);
    expect(convergeTime(ctx, marks).intervals.value).toBeNull();
    expect(sourceFamily("WYCKOFF")).toBe("PRICE");
  });

  it("không nhân đôi cùng mô hình Elliott ở hai nơi", () => {
    const result = convergeTime(ctx, [
      mark("ELLIOTT"),
      mark("ELLIOTT"),
    ]);

    expect(result.acceptedMarks.value).toBe(1);
    expect(result.rejectedMarks.value).toBe(1);
    expect(result.intervals.value).toBeNull();
  });

  it("một thông báo GDKHQ và thanh toán không thành hai họ", () => {
    const result = convergeTime(ctx, [
      mark("GDKHQ", { originId: "div-1" }),
      mark("PAY", { originId: "div-1" }),
    ]);

    expect(result.intervals.value).toBeNull();
  });

  it("nguồn gốc giống nhau không được tính hai lần dù khác nhãn", () => {
    const list = independentMarks([
      mark("GDKHQ", { originId: "same" }),
      mark("KQKD", { originId: "same" }),
    ]);

    expect(list).toHaveLength(1);
  });

  it("giữ đúng khoảng giao của hai nguồn lịch", () => {
    const result = convergeTime(ctx, [
      mark("GDKHQ", {
        from: "2024-04-22",
        to: "2024-04-24",
      }),
      mark("KQKD", {
        from: "2024-04-23",
        to: "2024-04-26",
        estimated: true,
      }),
    ]);

    const overlap = result.intervals.value?.[0];

    expect(overlap?.from.value).toBe("2024-04-23");
    expect(overlap?.to.value).toBe("2024-04-24");
    expect(overlap?.families.value).toHaveLength(2);
    expect(overlap?.label.quality).toBe("partial");
  });

  it("không hồi tố mốc giá chưa biết", () => {
    const result = convergeTime(ctx, [
      mark("GDKHQ"),
      mark("MTF3", { knownAt: observedAt + 1 }),
    ]);

    expect(result.intervals.value).toBeNull();
  });

  it("không nhận khoảng Cycle3D tương lai", () => {
    const future = {
      from: "2024-04-22",
      to: "2024-04-26",
    };

    const result = convergeTime(ctx, [
      mark("CYCLE3D", future),
      mark("GDKHQ", future),
    ]);

    expect(result.acceptedMarks.value).toBe(1);
    expect(result.intervals.value).toBeNull();
  });

  it("không nhập nhằng giao đôi thành giao ba", () => {
    const result = convergeTime(ctx, [
      mark("GDKHQ", {
        from: "2024-04-15",
        to: "2024-04-17",
      }),
      mark("KQKD", {
        from: "2024-04-17",
        to: "2024-04-19",
      }),
      mark("MTF3"),
    ]);

    const overlaps = result.intervals.value ?? [];

    expect(overlaps).toHaveLength(2);
    expect(overlaps.every(x => x.families.value?.length === 2)).toBe(true);
  });

  it("loại mã khác và thời điểm asOf tương lai", () => {
    const r = convergeTime(ctx, [
      mark("GDKHQ"),
      mark("KQKD", { ticker: "OTHER" }),
      mark("MTF3", { asOf: observedAt + 1 }),
    ]);

    expect(r.acceptedMarks.value).toBe(1);
    expect(r.intervals.value).toBeNull();
  });
});
```

```ts
// FILE: global-quanta/src/lib/time-center/summary.test.ts

import { describe, expect, it } from "vitest";
import { pathBars } from "../quant-core/cycle3d/structure/__fixtures__/synth";
import { buildTimeCenter } from "./index";
import { DESCRIPTION, type TimeCenterInput } from "./types";
import { summary } from "./summary";

function model(n: number, extra: Partial<TimeCenterInput> = {}) {
  const bars = pathBars([[n, 0.001, 0.015, 1]]);

  const date = bars[bars.length - 1]?.date ?? "2015-01-05";

  return buildTimeCenter({
    ticker: "TEST",
    bars,
    observedAt: Date.parse(`${date}T16:00:00+07:00`),
    priceBasis: "Giá giả lập",
    exchange: "HOSE",
    calendar: {
      version: "test",
      knownAt: 0,
      from: "2015-01-01",
      to: "2030-12-31",
      holidays: new Set(),
    },
    ...extra,
  });
}

describe("Tóm tắt một dòng", () => {
  it("có nhãn bằng chứng, Stage và tuổi nhịp khi đủ dữ liệu", () => {
    const m = model(300);
    const result = summary(m);

    expect(result.line.value).toContain(DESCRIPTION);
    expect(result.line.value).toContain("TEST");
    expect(result.line.value).toContain("phiên thứ");
    expect(result.line.value).toContain("Nhịp");
    expect(result.line.value).not.toContain("\n");
  });

  it("mã mới vẫn có độ phủ và đồng hồ phiên", () => {
    const result = model(20).summary;

    expect(result.coverage.value).toContain("20 D");
    expect(result.line.value).toContain("20 nến ngày");
    expect(result.line.value).toContain(DESCRIPTION);
    expect(result.line.value).not.toMatch(/S[1-4] D/);
  });

  it("mốc gần nhất được đưa vào tóm tắt khi không có nến", () => {
    const result = model(0, {
      observedAt: Date.parse("2024-04-19T16:00:00+07:00"),
      eventSnapshots: [{
        ticker: "TEST",
        knownAt: 0,
        archived: true,
        corporate: [{
          id: "E1",
          t: "TEST",
          ex: "2024-04-22",
          record: null,
          pay: null,
          disclosed: "2024-04-17",
          changed: null,
        }],
        earnings: [],
      }],
    }).summary;

    expect(result.line.value).toContain("không hưởng quyền");
    expect(result.line.value).toContain("còn 1 phiên");
    expect(result.asOf.value).toBeNull();
  });

  it("không chèn ngày giao dịch khuyến nghị hoặc xác suất đảo chiều", () => {
    const text = model(750).summary.line.value ?? "";

    expect(text).not.toMatch(/ngày mua|ngày bán|nên mua|nên bán|xác suất đảo chiều/i);
    expect(text).toContain("Mô tả, chưa kiểm định");
  });
});
```

```ts
// FILE: global-quanta/src/lib/time-center/index.test.ts

import { describe, expect, it, vi } from "vitest";
import { analyze3 } from "../quant-core/mtf3/frame";
import { pathBars } from "../quant-core/cycle3d/structure/__fixtures__/synth";
import {
  analysisFor,
  buildTimeCenter,
  buildTimeContext,
  DESCRIPTION,
  type TimeCenterInput,
} from "./index";

const full = pathBars([[800, 0.001, 0.015, 1]]);

function input(n: number): TimeCenterInput {
  const date = full[n - 1]?.date ?? "2015-01-05";

  return {
    ticker: "TEST",
    seriesTicker: "TEST",
    bars: full.slice(0, n),
    observedAt: Date.parse(`${date}T16:00:00+07:00`),
    priceBasis: "Giá giả lập",
    replay: true,
    pointInTimePrices: true,
    exchangeHistory: [{
      from: "2015-01-01",
      exchange: "HOSE",
      knownAt: 0,
    }],
    calendar: {
      version: "test",
      knownAt: 0,
      from: "2015-01-01",
      to: "2030-12-31",
      holidays: new Set(),
    },
  };
}

describe("Trung tâm Thời gian tích hợp", () => {
  it.each([0, 10, 29, 30, 59, 60, 150, 151, 219, 220, 505, 506, 750])(
    "xây được model khi có %i D",
    n => {
      const model = buildTimeCenter(input(n));

      expect(model.context.closedDaily).toHaveLength(n);
      expect(model.evidence.value).toBe(DESCRIPTION);
      expect(model.cycle.W.window.value).toBeNull();
      expect(model.cycle.D.window.value).toBeNull();

      if (n < 30) {
        expect(model.structure.D.minor.age.value).toBeNull();
        expect(model.stage.D.stage.value).toBeNull();
        expect(model.cycle.D.period.value).toBeNull();
      }

      if (n < 151) expect(model.cycle.D.period.value).toBeNull();
      if (n < 220) expect(model.stage.D.stage.value).toBeNull();
    },
  );

  it.each([29, 30, 60, 150, 151, 219, 220, 505, 506, 749])(
    "prefix-invariance tại n=%i",
    n => {
      const prefix = input(n);

      const fromPrefix = buildTimeCenter(prefix);

      const fromFull = buildTimeCenter({
        ...prefix,
        bars: full,
      });

      expect(fromFull).toEqual(fromPrefix);
    },
  );

  it("giá tương lai cực đoan không ảnh hưởng hồi phát", () => {
    const prefix = input(300);

    const future = full.slice(300).map(b => ({
      ...b,
      open: 1000000,
      high: 2000000,
      low: 500000,
      close: 1500000,
    }));

    const actual = buildTimeCenter({
      ...prefix,
      bars: [...prefix.bars, ...future],
    });

    expect(actual).toEqual(buildTimeCenter(prefix));
  });

  it("tái sử dụng MTF3 khi đúng mã, chuỗi và cơ sở giá", () => {
    const source = input(300);
    const ctx = buildTimeContext(source);
    const analysis = analyze3(full.slice(0, 300));

    const result = analysisFor(ctx, {
      ...source,
      mtf3: {
        ticker: "TEST",
        priceBasis: source.priceBasis,
        analysis,
      },
    });

    expect(result).toBe(analysis);
  });

  it("từ chối MTF3 có phần đuôi tương lai", () => {
    const source = input(220);
    const futureAnalysis = analyze3(full);

    const withCache = {
      ...source,
      mtf3: {
        ticker: "TEST",
        priceBasis: source.priceBasis,
        analysis: futureAnalysis,
      },
    };

    const a = analysisFor(buildTimeContext(source), withCache);

    expect(a).not.toBe(futureAnalysis);
    expect(a.D.r.bars).toHaveLength(220);
    expect(buildTimeCenter(withCache)).toEqual(buildTimeCenter(source));
  });

  it("không dùng MTF3 cùng độ dài nhưng giá khác", () => {
    const source = input(300);
    const changed = full.slice(0, 300).map(b => ({ ...b }));

    changed[50].close *= 1.01;

    const cached = analyze3(changed);

    const actual = analysisFor(buildTimeContext(source), {
      ...source,
      mtf3: {
        ticker: "TEST",
        priceBasis: source.priceBasis,
        analysis: cached,
      },
    });

    expect(actual).not.toBe(cached);
  });

  it("không lẫn chuỗi sau khi đổi mã", () => {
    const m = buildTimeCenter({
      ...input(300),
      ticker: "ACB",
      seriesTicker: "FPT",
    });

    expect(m.context.ticker).toBe("ACB");
    expect(m.context.closedDaily).toHaveLength(0);
    expect(m.context.quality).toBe("na");
    expect(m.stage.D.stage.value).toBeNull();
  });

  it("chỉ số vẫn được phân tích giá nhưng ẩn lịch doanh nghiệp", () => {
    const m = buildTimeCenter({
      ...input(300),
      ticker: "VNINDEX",
      seriesTicker: "VNINDEX",
      purchaseDate: "2015-01-05",
    });

    expect(m.stage.D.stage.value).not.toBeNull();
    expect(m.cycle.D.period.value).not.toBeNull();
    expect(m.calendar.events.quality).toBe("na");
    expect(m.calendar.settlement.lag.value).toBeNull();
  });

  it("không gọi mạng và không phụ thuộc Date.now", () => {
    const source = input(300);
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const clockSpy = vi.spyOn(Date, "now");

    try {
      clockSpy.mockReturnValue(0);
      const a = buildTimeCenter(source);

      clockSpy.mockReturnValue(1893456000000);
      const b = buildTimeCenter(source);

      expect(a).toEqual(b);
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      clockSpy.mockRestore();
      fetchSpy.mockRestore();
    }
  });

  it("không sửa nến đầu vào khi xây model", () => {
    const source = input(300);
    const before = JSON.stringify(source.bars);

    buildTimeCenter(source);

    expect(JSON.stringify(source.bars)).toBe(before);
    expect(Object.isFrozen(source.bars)).toBe(false);
  });

  it("mọi trường đo có lý do và không đưa NaN ra model", () => {
    const model = buildTimeCenter(input(750));

    function inspect(x: unknown): void {
      if (typeof x === "number") {
        expect(Number.isFinite(x)).toBe(true);
        return;
      }

      if (x === null || typeof x !== "object") return;

      const obj = x as Record<string, unknown>;

      if ("quality" in obj) {
        expect(["ok", "partial", "na"]).toContain(obj.quality);
        expect(typeof obj.reason).toBe("string");
        expect((obj.reason as string).length).toBeGreaterThan(0);

        if (obj.quality === "na" && "value" in obj) {
          expect(obj.value).toBeNull();
        }
      }

      for (const v of Object.values(obj)) inspect(v);
    }

    inspect(model);
  });

  it("không xuất trường dự báo nội bộ của Cycle3D", () => {
    const json = JSON.stringify(buildTimeCenter(input(750)));

    expect(json).not.toContain("nextTrough");
    expect(json).not.toContain("fromIndex");
    expect(json).not.toContain("toIndex");
    expect(json).not.toContain("buyDate");
    expect(json).not.toContain("sellDate");
    expect(json).toContain(DESCRIPTION);
  });
});
