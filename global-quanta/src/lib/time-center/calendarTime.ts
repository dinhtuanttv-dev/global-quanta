
import { dayNumberToIso, toDayNumber } from "../quant-cotuc";
import {
  calendarOf,
  countSessions,
  covered,
  isHalted,
  validDate,
} from "./timeContext";
import { arrivalOf } from "./corpFacts";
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
  readonly status: Field<"UPCOMING" | "TODAY" | "IN_RANGE" | "PAST" | "OVERDUE">;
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
  /** T-291 (coreFix): phiên sớm nhất bán được, bỏ qua các phiên mã tạm ngừng. */
  readonly sellableDate?: Field<string>;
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
  coreFix = false,
): Settlement {
  if (ctx.isIndex) return noSettlement("Chỉ số không áp dụng thanh toán cổ phiếu");
  if (!purchaseDate) return noSettlement("Chưa chọn ngày giao dịch giả định");

  if (!validDate(purchaseDate) || (purchaseDate > ctx.today && !coreFix)) {
    return noSettlement("Ngày giao dịch giả định không hợp lệ hoặc thuộc tương lai");
  }

  const cal = calendarOf(ctx);
  const start = toDayNumber(purchaseDate)!;

  if (coreFix && cal.isTradingDay(start) && isHalted(ctx, purchaseDate)) {
    return noSettlement("Mã tạm ngừng giao dịch trong ngày đã chọn, không mua được");
  }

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
  const sellable = coreFix ? arrivalOf(cal, ctx.halts, purchaseDate)?.sellable ?? null : null;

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
    ...(coreFix ? {
      sellableDate: sellable
        ? field(
            sellable,
            halted ? "Phiên đầu tiên giao dịch lại sau khi hàng về" : "Từ khi hàng về",
            !covered(ctx, purchaseDate, sellable) && "Một phần lịch dùng quy tắc ước tính",
          )
        : na<string>("Mã đang tạm ngừng, chưa có ngày giao dịch lại"),
    } : {}),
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
        label: `KQKD kỳ ${e.fiscal}`,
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
      label: `KQKD kỳ ${e.fiscal} (công bố dự kiến)`,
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
