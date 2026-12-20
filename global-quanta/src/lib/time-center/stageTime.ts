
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
  fullHistory = false,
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
      fullHistory ? segments : segments.slice(-12),
      fullHistory
        ? "Toàn bộ giai đoạn xác nhận được trong chuỗi tham chiếu"
        : "Tối đa 12 giai đoạn, tách ngày hình thành và ngày biết",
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
