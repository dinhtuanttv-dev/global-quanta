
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
