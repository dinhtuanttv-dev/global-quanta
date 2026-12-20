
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
