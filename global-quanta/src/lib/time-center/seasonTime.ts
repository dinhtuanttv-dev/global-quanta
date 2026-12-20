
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
