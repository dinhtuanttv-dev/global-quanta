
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
    ...(input.coreFix && g.rules?.size
      ? { rules: [...g.rules].filter(d => validDate(d) && d >= g.from && d <= g.to).sort() }
      : {}),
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
    from >= g.from && to <= g.to &&
    // T-291: khoảng có ngày nghỉ mới suy theo quy tắc thì chưa chắc chắn.
    !g.rules?.some(d => d >= from && d <= to);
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

export function availableHalts(input: Pick<TimeCenterInput, "halts" | "observedAt">): HaltPeriod[] {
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
