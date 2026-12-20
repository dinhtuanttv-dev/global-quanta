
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
