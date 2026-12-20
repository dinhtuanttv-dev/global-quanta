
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
