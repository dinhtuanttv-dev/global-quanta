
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
  | "insufficient"
  | "season";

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
