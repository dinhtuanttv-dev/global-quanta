
import type { CorpEvent } from "../events/calendar";
import type { KqkdCalendar } from "../kqkd/types";
import { dayNumberToIso, toDayNumber } from "../quant-cotuc";
import {
  countSessions,
  isHalted,
  validDate,
} from "./timeContext";
import {
  settlementTime,
  type CalendarEvent,
  type CalendarTime,
  type EventKind,
  type Settlement,
} from "./calendarTime";
import {
  field,
  na,
  type Field,
  type Quality,
  type TimeCenterInput,
  type TimeContext,
  type TimeMark,
} from "./types";
import {
  splitSnapshot,
  type CorporateRowV2,
  type SourceSnapshot,
} from "./v2Types";
import { exitKind } from "./corpFacts";
import { metric } from "./qualityV2";

/** Mốc trạng thái chỉ có khi coreFix (T-291): giao dịch cuối, tạm ngừng, hạn chế, niêm yết, huỷ, niêm yết bổ sung. */
export type StatusKind = "LAST_TRADE" | "SUSPEND" | "RESTRICTED" | "LISTING" | "DELIST" | "ADD_LISTING";
export type EventKindV2 = EventKind | "MEETING" | StatusKind;
export type SourceState = "available" | "missing" | "not-applicable";
export type SettlementPosition = "BEFORE" | "INSIDE" | "AFTER";

export interface CalendarEventV2 extends Omit<CalendarEvent, "kind"> {
  readonly ticker: string;
  readonly kind: EventKindV2;
  readonly conflict: boolean;
  readonly checkLevel?: NonNullable<CorpEvent["check"]>["level"];
  readonly rightType?: string;
  readonly category?: string;
  readonly period?: number | null;
  readonly year?: number | null;
  readonly fiscal?: string;
  readonly jumpDate?: string;
  readonly sessionsToStart: Field<number>;
  readonly countdown: Field<number>;
  readonly settlementPosition: Field<SettlementPosition>;
  readonly countdownText: Field<string>;
}

export interface EventAgenda {
  readonly corporate: SourceState;
  readonly earnings: SourceState;
  readonly corporateKnownAt: number | null;
  readonly earningsKnownAt: number | null;
  readonly events: readonly CalendarEventV2[];
  readonly upcoming: readonly CalendarEventV2[];
  readonly nearest: Field<CalendarEventV2>;
  readonly conflicts: number;
  readonly settlement: Settlement;
}

export interface CalendarV2Result {
  readonly agenda: EventAgenda;
  readonly calendar: CalendarTime;
}

export interface LiveEventSources {
  readonly ticker: string;
  readonly corporate?: {
    readonly ticker: string;
    readonly events: readonly CorpEvent[];
    readonly receivedAt: number;
  } | null;
  readonly earnings?: {
    readonly data: KqkdCalendar;
    readonly receivedAt: number;
  } | null;
}

/**
 * Adapter thuần cho useTimeCenter.
 * receivedAt do lớp tích hợp cấp độc lập cho từng nguồn.
 * Không gọi Date.now(), không dùng thời điểm của nguồn kia.
 */
export function liveEventSnapshots(
  input: LiveEventSources,
): SourceSnapshot[] {
  const ticker = input.ticker.trim().toUpperCase();
  const out: SourceSnapshot[] = [];
  const corp = input.corporate;
  const earnings = input.earnings;

  if (
    corp &&
    corp.ticker.trim().toUpperCase() === ticker &&
    Number.isFinite(corp.receivedAt) &&
    Array.isArray(corp.events)
  ) {
    const rows: CorporateRowV2[] = corp.events
      .filter(e => e.t.trim().toUpperCase() === ticker)
      .map(e => ({
        id: e.id,
        t: e.t,
        ex: e.ex,
        record: e.record,
        pay: e.pay,
        meeting: e.meeting,
        end: e.end,
        disclosed: e.disclosed,
        changed: e.changed,
        check: e.check,
        type: e.type,
        cat: e.cat,
        group: e.group,
        label: e.label,
        title: e.title,
        period: e.period,
        year: e.year,
        cash: e.cash,
        ratio: e.ratio,
        date: e.date,
      }));

    out.push({
      source: "corporate",
      ticker,
      knownAt: corp.receivedAt,
      archived: false,
      rows,
    });
  }

  if (
    earnings &&
    Number.isFinite(earnings.receivedAt) &&
    earnings.data?.current?.quarter &&
    earnings.data?.next?.quarter &&
    Array.isArray(earnings.data.current.rows) &&
    Array.isArray(earnings.data.next.rows)
  ) {
    const rows = [
      earnings.data.current,
      earnings.data.next,
    ].flatMap(season =>
      season.rows
        .filter(e => e.t.trim().toUpperCase() === ticker)
        .map(e => ({
          t: e.t,
          fiscal: season.quarter.fiscal,
          status: e.status,
          date: e.date,
          source: e.source,
          expected: e.expected,
          band: e.band,
          ownN: e.ownN,
        })),
    );

    out.push({
      source: "earnings",
      ticker,
      knownAt: earnings.receivedAt,
      archived: false,
      rows,
    });
  }

  return out;
}

export function selectSources(
  ctx: TimeContext,
  input: Pick<TimeCenterInput, "sourceSnapshots" | "eventSnapshots">,
) {
  let corporate: Extract<SourceSnapshot, { source: "corporate" }> | null = null;
  let earnings: Extract<SourceSnapshot, { source: "earnings" }> | null = null;

  const snapshots = [
    ...(input.eventSnapshots ?? []).flatMap(splitSnapshot),
    ...(input.sourceSnapshots ?? []),
  ];

  for (const s of snapshots) {
    if (
      s.ticker.trim().toUpperCase() !== ctx.ticker ||
      !Number.isFinite(s.knownAt) ||
      s.knownAt > ctx.observedAt ||
      (ctx.replay && !s.archived) ||
      !Array.isArray(s.rows)
    ) continue;

    if (s.source === "corporate") {
      if (!corporate || s.knownAt >= corporate.knownAt) {
        corporate = s;
      }
    } else if (!earnings || s.knownAt >= earnings.knownAt) {
      earnings = s;
    }
  }

  return { corporate, earnings };
}

export function settlementV2(
  ctx: TimeContext,
  input: Pick<TimeCenterInput, "purchaseDate" | "halts" | "haltCoverage" | "coreFix">,
): Settlement {
  const result = settlementTime(ctx, input.purchaseDate, input.coreFix === true);
  const target = result.settlementDate.value;

  if (!target) return result;

  const coverage = input.haltCoverage;

  const verified = !!coverage &&
    Array.isArray(input.halts) &&
    validDate(coverage.from) &&
    validDate(coverage.to) &&
    coverage.from <= target &&
    target <= coverage.to &&
    Number.isFinite(coverage.knownAt) &&
    coverage.knownAt <= ctx.observedAt &&
    (!ctx.replay || coverage.archived);

  if (isHalted(ctx, target)) {
    return {
      ...result,
      haltedAtSettlement: metric(
        true,
        "Có thông báo tạm ngừng tại ngày thanh toán",
      ),
    };
  }

  return {
    ...result,
    haltedAtSettlement: verified
      ? metric(false, "Không ghi nhận tạm ngừng trong nguồn đã xác minh")
      : metric<boolean>(
          null,
          "Chưa xác minh tình trạng tạm ngừng tại ngày thanh toán",
          "na",
        ),
  };
}

interface EventSpec {
  id: string;
  originId: string;
  kind: EventKindV2;
  label: string;
  eventAt: string;
  from: string;
  to: string;
  estimated: boolean;
  knownAt: number;
  row?: CorporateRowV2;
  fiscal?: string;
  warning?: string;
  /** T-291: khoảng dự kiến đã qua mà chưa thấy công bố. */
  overdue?: boolean;
}

function makeEventV2(
  ctx: TimeContext,
  spec: EventSpec,
  settlement: Settlement,
  chartDates: ReadonlySet<string>,
): CalendarEventV2 | null {
  if (
    !validDate(spec.eventAt) ||
    !validDate(spec.from) ||
    !validDate(spec.to) ||
    spec.from > spec.to ||
    spec.eventAt < spec.from ||
    spec.eventAt > spec.to ||
    !Number.isFinite(spec.knownAt) ||
    spec.knownAt > ctx.observedAt
  ) return null;

  const status: NonNullable<CalendarEvent["status"]["value"]> =
    spec.to < ctx.today ? (spec.overdue ? "OVERDUE" : "PAST") :
    spec.from > ctx.today ? "UPCOMING" :
    spec.from === spec.to ? "TODAY" : "IN_RANGE";

  const start = countSessions(ctx, ctx.today, spec.from);
  const end = countSessions(ctx, ctx.today, spec.to);
  const inRange = status === "IN_RANGE";
  const countdown = inRange ? end : start;
  const conflict = spec.row?.check?.level === "CONFLICT";

  const notes = [
    conflict ? "Ngày mâu thuẫn giữa các nguồn" : "",
    spec.estimated ? "Ngày hoặc khoảng dự kiến" : "",
    spec.warning ?? "",
    start.quality !== "ok" ? start.reason : "",
    end.quality !== "ok" ? end.reason : "",
  ].filter(Boolean);

  const reason = [...new Set(notes)].join(". ") ||
    "Sự kiện đã biết tại thời điểm quan sát";

  const quality: Quality = notes.length ? "partial" : "ok";

  const read = <T>(value: T, label: string): Field<T> =>
    metric(value, notes.length ? `${label}. ${reason}` : label, quality);

  let text: string | null = null;

  if (status === "IN_RANGE" && end.value !== null) {
    text = `Đang trong khoảng, còn ${Math.max(0, end.value)} phiên đến cuối`;
  } else if (status === "TODAY") {
    text = "Hôm nay";
  } else if (status === "UPCOMING" && start.value !== null) {
    text = spec.from === spec.to
      ? `Còn ${Math.max(0, start.value)} phiên`
      : end.value === null
        ? `Còn ${Math.max(0, start.value)} phiên đến đầu khoảng`
        : `Còn ${Math.max(0, start.value)} phiên đến đầu và ${Math.max(0, end.value)} phiên đến cuối khoảng`;
  } else if (status === "PAST" && end.value !== null) {
    text = `Đã qua ${Math.abs(end.value)} phiên`;
  } else if (status === "OVERDUE" && end.value !== null) {
    text = `Quá khoảng dự kiến ${Math.abs(end.value)} phiên, chưa ghi nhận công bố`;
  }

  const target = settlement.settlementDate.value;
  const settlementPosition: SettlementPosition | null = !target
    ? null
    : target < spec.from ? "BEFORE"
    : target > spec.to ? "AFTER"
    : "INSIDE";

  const jumpDate = !conflict &&
    !spec.estimated &&
    spec.eventAt < ctx.today &&
    chartDates.has(spec.eventAt)
    ? spec.eventAt
    : undefined;

  return {
    ticker: ctx.ticker,
    id: spec.id,
    originId: spec.originId,
    kind: spec.kind,
    label: read(spec.label, "Loại sự kiện"),
    eventAt: read(spec.eventAt, "Ngày sự kiện hoặc ngày trung tâm dự kiến"),
    knownAt: metric(spec.knownAt, "Thời điểm nhận bản dữ liệu"),
    asOf: ctx.observedAt,
    from: read(spec.from, "Ngày đầu khoảng"),
    to: read(spec.to, "Ngày cuối khoảng"),

    // X6. Giữ khoảng cách có dấu ở trường riêng.
    // Thẻ cũ đọc sessions nên khi đang trong khoảng phải dùng ngày cuối.
    sessions: countdown,
    sessionsToStart: start,
    sessionsToEnd: end,
    countdown,
    countdownText: metric<string>(
      text,
      text ?? "Khoảng cách vượt giới hạn bộ đếm",
      text ? quality : "na",
    ),

    status: read(status, "Vị trí so với ngày quan sát"),
    estimated: spec.estimated,
    conflict,
    checkLevel: spec.row?.check?.level,
    rightType: spec.row?.type,
    category: spec.row?.cat,
    period: spec.row?.period,
    year: spec.row?.year,
    fiscal: spec.fiscal,
    ...(jumpDate ? { jumpDate } : {}),
    settlementPosition: metric<SettlementPosition>(
      settlementPosition,
      target
        ? "Vị trí ngày thanh toán giả định so với khoảng sự kiện"
        : "Chưa có ngày thanh toán giả định",
      target ? settlement.settlementDate.quality : "na",
    ),
    quality,
    reason,
  };
}

const STATUS_KINDS: ReadonlySet<EventKindV2> = new Set<EventKindV2>(["LAST_TRADE", "SUSPEND", "RESTRICTED", "LISTING", "DELIST", "ADD_LISTING"]);

/** T-291: ngày của các sự kiện trạng thái. Loại không nhận ra thì bỏ, không đoán. */
function statusDates(
  e: CorporateRowV2,
  rows: readonly CorporateRowV2[],
): [EventKindV2, string, string | null | undefined][] {
  const how = { transfer: "chuyển sàn", delist: "huỷ niêm yết", unknown: "chưa rõ chuyển sàn hay huỷ" }[exitKind(rows, e)];

  switch (e.cat) {
    case "LAST_TRADE": return [["LAST_TRADE", `Phiên cuối ở sàn cũ (${how})`, e.date]];
    case "DELIST": return [["DELIST", `Rời sàn cũ (${how})`, e.date]];
    case "LISTING": return [["LISTING", "Phiên giao dịch đầu tiên", e.date]];
    case "ADD_LISTING": return [["ADD_LISTING", "Cổ phiếu bổ sung được giao dịch", e.date]];
    case "HALT": return e.type === "suspend"
      ? [["SUSPEND", "Tạm ngừng giao dịch, không mua bán được", e.date]]
      : [["RESTRICTED", "Hạn chế giao dịch, vẫn khớp được theo quy định", e.date]];
    default: return [];
  }
}

function legacyEvent(
  e: CalendarEventV2,
): e is CalendarEventV2 & { kind: EventKind } {
  return e.kind === "GDKHQ" || e.kind === "RECORD" || e.kind === "PAY" || e.kind === "KQKD";
}

function eventMark(
  ctx: TimeContext,
  e: CalendarEventV2,
): TimeMark | null {
  if (!legacyEvent(e) || e.conflict) return null;

  const from = e.from.value;
  const to = e.to.value;
  const knownAt = e.knownAt.value;
  const label = e.label.value;

  if (!from || !to || knownAt === null || !label) return null;

  return {
    ticker: ctx.ticker,
    source: e.kind,
    originId: e.originId,
    label,
    from,
    to,
    knownAt,
    asOf: ctx.observedAt,
    estimated: e.estimated,
    quality: e.quality,
    reason: e.reason,
  };
}

export function calendarV2(
  ctx: TimeContext,
  input: Pick<
    TimeCenterInput,
    "purchaseDate" | "eventSnapshots" | "sourceSnapshots" |
    "halts" | "haltCoverage" | "coreFix"
  >,
): CalendarV2Result {
  const coreFix = input.coreFix === true;
  const settlement = settlementV2(ctx, input);
  const { corporate, earnings } = selectSources(ctx, input);
  const chartDates = new Set(ctx.closedDaily.map(b => b.date));
  const map = new Map<string, CalendarEventV2>();

  const add = (spec: EventSpec) => {
    const event = makeEventV2(ctx, spec, settlement, chartDates);
    if (!event) return;

    const key = `${event.id}|${spec.from}|${spec.to}`;
    const old = map.get(key);

    if (!old || (old.estimated && !event.estimated)) map.set(key, event);
  };

  if (!ctx.isIndex && corporate) {
    for (const e of corporate.rows) {
      if (!e.id || e.t.trim().toUpperCase() !== ctx.ticker) continue;

      if (e.disclosed && (
        !validDate(e.disclosed) || e.disclosed > ctx.today
      )) continue;

      if (e.changed && (
        !validDate(e.changed) || e.changed > ctx.today
      )) continue;

      const originId = `corp:${e.id}`;

      const warning = !e.disclosed
        ? "Thiếu ngày công bố gốc, chỉ biết thời điểm lưu"
        : e.check?.level === "SINGLE"
          ? "Hiện có một nguồn thông tin"
          : undefined;

      const suffix = [
        e.label,
        e.period != null ? `kỳ ${e.period}` : "",
        e.year != null ? `năm ${e.year}` : "",
      ].filter(Boolean).join(" · ");

      const dates: readonly [
        EventKindV2,
        string,
        string | null | undefined,
      ][] = [
        ["GDKHQ", "Giao dịch không hưởng quyền", e.ex],
        ["RECORD", "Đăng ký cuối cùng", e.record],
        ["PAY", "Thanh toán quyền", e.pay],
        ["MEETING", "ĐHĐCĐ hoặc cuộc họp", e.meeting],
        ...(coreFix ? statusDates(e, corporate.rows) : []),
      ];

      for (const [kind, label, date] of dates) {
        if (!date || !validDate(date)) continue;

        const to = (kind === "MEETING" || kind === "SUSPEND" || kind === "RESTRICTED") &&
          e.end &&
          validDate(e.end) &&
          e.end >= date
          ? e.end
          : date;

        add({
          id: `${originId}:${kind}`,
          originId,
          kind,
          label: suffix && !STATUS_KINDS.has(kind) ? `${label} · ${suffix}` : label,
          eventAt: date,
          from: date,
          to,
          estimated: false,
          knownAt: corporate.knownAt,
          row: e,
          warning,
        });
      }
    }
  }

  if (!ctx.isIndex && earnings) {
    for (const e of earnings.rows) {
      if (!e.fiscal || e.t.trim().toUpperCase() !== ctx.ticker) continue;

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
          knownAt: earnings.knownAt,
          fiscal: e.fiscal,
          warning: e.source === "DISCLOSURE"
            ? undefined
            : "Ngày dữ liệu chưa được xác nhận là ngày công bố chính thức",
        });
      } else if (e.expected && validDate(e.expected)) {
        add({
          id: originId,
          originId,
          kind: "KQKD",
          label: `KQKD kỳ ${e.fiscal} (công bố dự kiến)`,
          eventAt: e.expected,
          from: e.band?.[0] ?? e.expected,
          to: e.band?.[1] ?? e.expected,
          estimated: true,
          overdue: coreFix,
          knownAt: earnings.knownAt,
          fiscal: e.fiscal,
          warning: `Mẫu riêng của mã n=${e.ownN}`,
        });
      }
    }
  }

  const events = [...map.values()].sort((a, b) =>
    (a.from.value ?? "").localeCompare(b.from.value ?? "") ||
    Number(a.estimated) - Number(b.estimated) ||
    a.id.localeCompare(b.id),
  );

  const upcoming = events.filter(e => e.status.value !== "PAST");

  // X4. Mốc xung đột vẫn có mặt trong lịch để người dùng kiểm tra.
  // Không đưa mốc này vào thẻ gần nhất hoặc khối hội tụ.
  const usable = upcoming.filter(e => !e.conflict && e.status.value !== "OVERDUE");
  const nearest = usable[0];
  const conflicts = events.filter(e => e.conflict).length;
  // T-291: mốc lệch nguồn đến sớm hơn mốc đang nêu thì phải nói ra, không lặng lẽ nhảy sang mốc sau.
  const skipped = coreFix
    ? upcoming.find(e => e.conflict && (!nearest || (e.from.value ?? "") <= (nearest.from.value ?? "")))
    : undefined;
  const skippedText = skipped
    ? `Có mốc sớm hơn đang lệch giữa các nguồn: ${skipped.label.value} ${skipped.from.value}`
    : undefined;

  const missing = ctx.isIndex
    ? "Chỉ số không áp dụng lịch doanh nghiệp"
    : !corporate && !earnings
      ? ctx.replay
        ? "Không có bản lưu sự kiện đúng thời điểm hồi phát"
        : "Chưa nhận được nguồn lịch doanh nghiệp"
      : "Chưa có mốc phù hợp chưa kết thúc";

  const sourceWarning = !ctx.isIndex && (!corporate || !earnings)
    ? "Chỉ có một trong hai nguồn lịch"
    : undefined;

  const nearestField = nearest
    ? field(
        nearest,
        "Mốc hợp lệ gần nhất chưa kết thúc",
        sourceWarning,
        nearest.quality !== "ok" && nearest.reason,
        skippedText,
        conflicts > 0 && `Đã loại ${conflicts} mốc xung đột khỏi lựa chọn`,
      )
    : na<CalendarEventV2>(
        skippedText ?? (conflicts ? "Không có mốc hợp lệ, có ngày đang mâu thuẫn" : missing),
      );

  const visible = [
    ...events.filter(e => e.status.value === "PAST").slice(-20),
    ...upcoming.slice(0, 20),
  ];

  const legacy = visible.filter(legacyEvent);
  const legacyUpcoming = usable.filter(legacyEvent).slice(0, 5);

  const available = !ctx.isIndex && !!(corporate || earnings);

  const calendar: CalendarTime = {
    events: available
      ? field<readonly CalendarEvent[]>(
          legacy,
          "Lịch tương thích v1, các cuộc họp nằm trong agenda v2",
          sourceWarning,
          conflicts > 0 && "Có ngày mâu thuẫn giữa các nguồn",
        )
      : na(missing),
    upcoming: available
      ? field<readonly CalendarEvent[]>(
          legacyUpcoming,
          "Tối đa năm mốc hợp lệ chưa kết thúc",
          sourceWarning,
        )
      : na(missing),
    nearest: nearest && legacyEvent(nearest)
      ? field<CalendarEvent>(
          nearest,
          nearestField.reason,
          nearestField.quality !== "ok" && nearestField.reason,
        )
      : na(nearest ? "Mốc gần nhất là cuộc họp trong lịch v2" : missing),
    settlement,
    marks: visible
      .map(e => eventMark(ctx, e))
      .filter((e): e is TimeMark => e !== null),
  };

  return {
    calendar,
    agenda: {
      corporate: ctx.isIndex
        ? "not-applicable" : corporate ? "available" : "missing",
      earnings: ctx.isIndex
        ? "not-applicable" : earnings ? "available" : "missing",
      corporateKnownAt: ctx.isIndex ? null : corporate?.knownAt ?? null,
      earningsKnownAt: ctx.isIndex ? null : earnings?.knownAt ?? null,
      events,
      upcoming,
      nearest: nearestField,
      conflicts,
      settlement,
    },
  };
}

function escapeIcs(text: string): string {
  return text
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

/** RFC5545 giới hạn 75 octet trên một dòng vật lý. */
function foldIcs(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = "";
  let bytes = 0;

  for (const character of line) {
    const length = encoder.encode(character).length;

    if (bytes + length > 75) {
      parts.push(current);
      current = " ";
      bytes = 1;
    }

    current += character;
    bytes += length;
  }

  parts.push(current);

  return parts.join("\r\n");
}

function utcStamp(ms: number): string {
  return new Date(ms)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

/**
 * Sự kiện cả ngày dùng VALUE=DATE để không dịch ngày khi đổi múi giờ.
 * DTSTAMP dùng UTC. DTEND là ngày kết thúc loại trừ.
 * UID không chứa ngày dự kiến hay thời điểm xuất lịch.
 */
export function toIcs(events: readonly CalendarEventV2[]): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Global Quanta//Trung tam Thoi gian v2//VI",
    "CALSCALE:GREGORIAN",
  ];

  const emitted = new Set<string>();

  for (const e of events) {
    const from = e.from.value;
    const to = e.to.value;
    const known = e.knownAt.value;

    if (
      e.conflict ||
      !from ||
      !to ||
      !validDate(from) ||
      !validDate(to) ||
      from > to ||
      known === null ||
      !Number.isFinite(known) ||
      !Number.isFinite(new Date(known).getTime()) ||
      known > e.asOf
    ) continue;

    const uid = `${encodeURIComponent(e.ticker)}-${encodeURIComponent(e.id)}@time.globalquanta`;

    if (emitted.has(uid)) continue;
    emitted.add(uid);

    const end = dayNumberToIso(toDayNumber(to)! + 1);
    const summary = `${e.ticker} · ${e.label.value ?? e.kind}`;

    lines.push(
      "BEGIN:VEVENT",
      `UID:${uid}`,
      `DTSTAMP:${utcStamp(known)}`,
      `DTSTART;VALUE=DATE:${from.replace(/-/g, "")}`,
      `DTEND;VALUE=DATE:${end.replace(/-/g, "")}`,
      `SUMMARY:${escapeIcs(summary)}`,
      `DESCRIPTION:${escapeIcs(e.reason)}`,
      `STATUS:${e.estimated ? "TENTATIVE" : "CONFIRMED"}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");

  return `${lines.map(foldIcs).join("\r\n")}\r\n`;
}
