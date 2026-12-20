
import { useMemo, useState } from "react";

import {
  toIcs,
  vnClock,
  type CalendarEventV2,
  type SourceState,
} from "../../../../lib/time-center";

import type {
  TimeCenterProps,
  TimeCenterResult,
} from "./useTimeCenter";

import { dateVi, type V2Model } from "./TimeV2Shared";

type Filter = "all" | "upcoming" | "past" | "conflict";

const FILTERS: readonly [Filter, string][] = [
  ["all", "Tất cả"],
  ["upcoming", "Chưa kết thúc"],
  ["past", "Đã qua"],
  ["conflict", "Mâu thuẫn"],
];

export function downloadTimeIcs(
  ticker: string,
  events: readonly CalendarEventV2[],
): boolean {
  const content = toIcs(events);

  if (!content.includes("BEGIN:VEVENT")) return false;

  const symbol = ticker
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 20);

  const blob = new Blob([content], {
    type: "text/calendar;charset=utf-8",
  });

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  try {
    anchor.href = url;
    anchor.download = `${symbol || "QUANTA"}-lich-su-kien.ics`;
    anchor.hidden = true;

    document.body.appendChild(anchor);
    anchor.click();

    return true;
  } finally {
    anchor.remove();

    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  }
}

function SourceStatus({
  name,
  state,
  received,
  loading,
  error,
}: {
  name: string;
  state: SourceState;
  received: number | null;
  loading?: boolean;
  error?: boolean;
}) {
  const available = state === "available";

  const status = state === "not-applicable"
    ? "Không áp dụng"
    : available
      ? error ? "Có bản đã nhận · Lỗi làm mới" : "Đã nhận"
      : loading
        ? "Đang tải"
        : error ? "Không tải được" : "Chưa có bản dữ liệu";

  return (
    <div
      className="tv2-source-status"
      data-quality={available && !error ? "ok" : available || loading ? "partial" : "na"}
    >
      <strong>{name}</strong>
      <span>{status}</span>

      {received !== null && (
        <small>Nhận lúc {vnClock(received).iso}</small>
      )}
    </div>
  );
}

function eventRange(event: CalendarEventV2): string {
  const from = event.from.value;
  const to = event.to.value;

  if (!from || !to) return "Chưa xác định ngày";

  return from === to
    ? dateVi(from)
    : `${dateVi(from)} – ${dateVi(to)}`;
}

function EventCard({
  event,
  dates,
  onJump,
  canJump,
  onExport,
}: {
  event: CalendarEventV2;
  dates: ReadonlySet<string>;
  onJump?: (date: string) => void;
  canJump?: (date: string) => boolean;
  onExport: (events: readonly CalendarEventV2[]) => void;
}) {
  const date = event.jumpDate;

  const jumpable = Boolean(
    date &&
    !event.conflict &&
    !event.estimated &&
    dates.has(date) &&
    onJump &&
    (!canJump || canJump(date)),
  );

  const settlement = event.settlementPosition.value;

  return (
    <article
      className="tv2-event"
      data-conflict={event.conflict || undefined}
      data-event-kind={event.kind}
      data-event-id={event.id}
    >
      <div className="tv2-event-date">
        <strong>{eventRange(event)}</strong>

        <span>
          {event.estimated ? "Dự kiến" : "Ngày đã ghi nhận"}
        </span>
      </div>

      <div className="tv2-event-content">
        <h4>{event.label.value ?? event.kind}</h4>

        {(event.rightType || event.category) && (
          <p className="tc-muted">
            Loại quyền · {[event.rightType, event.category]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}

        {event.conflict ? (
          <p className="tc-warning">
            Ngày mâu thuẫn giữa các nguồn. Cần đối chiếu công bố gốc.
          </p>
        ) : (
          <strong className="tv2-countdown">
            {event.countdownText.value ?? event.countdownText.reason}
          </strong>
        )}

        {settlement && !event.conflict && (
          <p className="tc-muted">
            Ngày thanh toán giả định nằm{" "}
            {settlement === "BEFORE"
              ? "trước"
              : settlement === "INSIDE" ? "trong" : "sau"}
            {" "}khoảng sự kiện.
          </p>
        )}

        {event.quality !== "ok" && (
          <p className="tc-muted">{event.reason}</p>
        )}
      </div>

      <div className="tv2-event-actions">
        {jumpable && date && onJump && (
          <button
            type="button"
            onClick={() => onJump(date)}
            aria-label={`Tới nến ${date} · ${event.label.value ?? event.kind}`}
          >
            Tới nến
          </button>
        )}

        <button
          type="button"
          disabled={event.conflict}
          title={
            event.conflict
              ? "Không xuất mốc có ngày mâu thuẫn"
              : "Tải sự kiện cả ngày theo chuẩn iCalendar"
          }
          onClick={() => onExport([event])}
        >
          Xuất lịch (.ics)
        </button>
      </div>
    </article>
  );
}

export default function EventsBlockV2({
  model,
  data,
  props,
}: {
  model: V2Model;
  data: TimeCenterResult;
  props: TimeCenterProps;
}) {
  const { context, v2 } = model;
  const { agenda } = v2;

  const [filter, setFilter] = useState<Filter>("all");
  const [notice, setNotice] = useState("");

  const dates = useMemo(
    () => new Set(context.closedDaily.map(bar => bar.date)),
    [context.closedDaily],
  );

  const events = useMemo(() => {
    const list = agenda.events.filter(event => {
      if (filter === "conflict") return event.conflict;

      if (filter === "past") return event.status.value === "PAST";

      if (filter === "upcoming") return event.status.value !== "PAST";

      return true;
    });

    const future = list.filter(event => event.status.value !== "PAST");
    const past = list.filter(event => event.status.value === "PAST");

    return [...future, ...past.reverse()];
  }, [agenda.events, filter]);

  function exportEvents(items: readonly CalendarEventV2[]) {
    try {
      const success = downloadTimeIcs(context.ticker, items);

      setNotice(success
        ? "Đã tạo tệp lịch."
        : "Không có mốc hợp lệ để xuất lịch.");
    } catch {
      setNotice("Trình duyệt chưa tải được tệp lịch.");
    }
  }

  return (
    <section
      className="tc-section"
      data-testid="time-block-f"
      aria-label="F. Lịch sự kiện"
    >
      <header className="tv2-heading">
        <span className="tc-letter" aria-hidden="true">F</span>

        <div>
          <h3>Lịch sự kiện</h3>
          <p className="tc-muted">
            Quyền, ĐHĐCĐ, cuộc họp và kết quả kinh doanh
          </p>
        </div>
      </header>

      <div className="tv2-grid">
        <SourceStatus
          name="Quyền và cuộc họp"
          state={agenda.corporate}
          received={agenda.corporateKnownAt}
          loading={data.corporateLoading}
          error={data.corporateError}
        />

        <SourceStatus
          name="Kết quả kinh doanh"
          state={agenda.earnings}
          received={agenda.earningsKnownAt}
          loading={data.earningsLoading}
          error={data.earningsError}
        />
      </div>

      {data.eventsWarning && (
        <p className="tc-warning">{data.eventsWarning}</p>
      )}

      {agenda.conflicts > 0 && (
        <p className="tc-warning">
          {agenda.conflicts} mốc có ngày mâu thuẫn.
          Các mốc này được giữ để đối chiếu và bị loại khỏi tệp lịch.
        </p>
      )}

      {agenda.nearest.value && (
        <div className="tv2-source-line">
          <strong>Mốc gần nhất</strong>

          <span>{agenda.nearest.value.label.value}</span>

          <span>
            {agenda.nearest.value.countdownText.value ??
              agenda.nearest.value.countdownText.reason}
          </span>
        </div>
      )}

      {!context.isIndex && (
        <div className="tv2-toolbar">
          <div
            className="tv2-controls"
            role="group"
            aria-label="Lọc lịch sự kiện"
          >
            {FILTERS.map(([key, label]) => (
              <button
                type="button"
                key={key}
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={!events.some(event => !event.conflict)}
            onClick={() => exportEvents(events)}
          >
            Xuất các mốc đang xem (.ics)
          </button>
        </div>
      )}

      <div role="status" aria-live="polite" className="tv2-notice">
        {notice}
      </div>

      <div className="tv2-event-list">
        {events.map(event => (
          <EventCard
            key={`${event.id}-${event.from.value}-${event.to.value}`}
            event={event}
            dates={dates}
            onJump={props.onJump}
            canJump={props.canJump}
            onExport={exportEvents}
          />
        ))}
      </div>

      {!events.length && (
        <p className="tc-empty">
          {context.isIndex
            ? "Chỉ số không áp dụng lịch quyền và lịch doanh nghiệp."
            : data.eventsLoading
              ? "Đang nhận lịch sự kiện…"
              : agenda.events.length
                ? "Không có sự kiện phù hợp bộ lọc."
                : agenda.nearest.reason}
        </p>
      )}

      <p className="tc-muted">
        Tới nến chỉ khả dụng với ngày thực đã có nến đóng trên biểu đồ.
        Lịch dự kiến có thể thay đổi khi doanh nghiệp công bố thông tin mới.
      </p>
    </section>
  );
}
