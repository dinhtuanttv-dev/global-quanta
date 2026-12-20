
import { describe, expect, it } from "vitest";
import {
  buildTimeContext,
  calendarV2,
  closeTimestamp,
  liveEventSnapshots,
  toIcs,
  type CalendarEventV2,
  type SourceSnapshot,
  type TimeCenterInput,
} from "./index";
import type { CorpEvent } from "../events/calendar";

const at = closeTimestamp("2024-04-24");

function input(extra: Partial<TimeCenterInput> = {}): TimeCenterInput {
  return {
    ticker: "FPT",
    observedAt: at,
    priceBasis: "Giả lập",
    v2: true,
    calendar: {
      knownAt: at,
      version: "fixture",
      from: "2024-01-01",
      to: "2024-12-31",
      holidays: new Set<string>(),
    },
    bars: [
      {
        date: "2024-04-19",
        open: 100,
        high: 101,
        low: 99,
        close: 100,
        volume: 1000,
      },
      {
        date: "2024-04-24",
        open: 101,
        high: 102,
        low: 100,
        close: 101,
        volume: 1000,
      },
    ],
    ...extra,
  };
}

function corp(
  conflict = false,
  knownAt = at - 100,
): Extract<SourceSnapshot, { source: "corporate" }> {
  return {
    source: "corporate",
    ticker: "FPT",
    archived: true,
    knownAt,
    rows: [{
      id: "DIV-1",
      t: "FPT",
      ex: "2024-04-25",
      record: "2024-04-26",
      pay: null,
      meeting: null,
      disclosed: "2024-04-17",
      changed: null,
      type: "DIVIDEND",
      cat: "CASH",
      period: 1,
      year: 2023,
      check: { level: conflict ? "CONFLICT" : "CONFIRMED_2" },
    }],
  };
}

function earnings(
  knownAt = at - 200,
): Extract<SourceSnapshot, { source: "earnings" }> {
  return {
    source: "earnings",
    ticker: "FPT",
    knownAt,
    archived: true,
    rows: [{
      t: "FPT",
      fiscal: "2024Q1",
      status: "UPCOMING",
      date: null,
      source: null,
      expected: "2024-04-24",
      band: ["2024-04-22", "2024-04-26"],
      ownN: 8,
    }],
  };
}

function calculate(extra: Partial<TimeCenterInput> = {}) {
  const base = input(extra);
  return calendarV2(buildTimeContext(base), base);
}

describe("Lịch v2 và hồi quy sự kiện", () => {
  it("X3 còn nguồn quyền khi KQKD lỗi", () => {
    // useTimeCenter.ts cũ yêu cầu đủ corp và earnings để tạo snapshot.
    // Khi earnings lỗi, snapshot cũ bằng null và mất toàn bộ lịch quyền.
    const r = calculate({ sourceSnapshots: [corp()] });

    expect(r.agenda.corporate).toBe("available");
    expect(r.agenda.earnings).toBe("missing");
    expect(r.calendar.nearest.value?.kind).toBe("GDKHQ");
    expect(r.agenda.events[0].period).toBe(1);
    expect(r.agenda.events[0].year).toBe(2023);
    expect(r.agenda.events[0].category).toBe("CASH");
  });

  it("X3 còn KQKD khi nguồn quyền lỗi", () => {
    // Trên hook cũ, corp undefined khiến cả KQKD hợp lệ bị loại.
    const r = calculate({ sourceSnapshots: [earnings()] });

    expect(r.agenda.corporate).toBe("missing");
    expect(r.agenda.earnings).toBe("available");
    expect(r.agenda.nearest.value?.kind).toBe("KQKD");
    expect(r.agenda.nearest.quality).toBe("partial");
  });

  it("X3 cập nhật một nguồn không xóa nguồn còn lại", () => {
    // Bộ chọn cũ chỉ chọn một bản mới nhất của toàn bộ lịch.
    const r = calculate({
      sourceSnapshots: [
        corp(false, at - 300),
        earnings(at - 200),
        { ...corp(false, at - 100), rows: [] },
      ],
    });

    expect(r.agenda.events.map(e => e.kind)).toEqual(["KQKD"]);
    expect(r.agenda.corporate).toBe("available");
    expect(r.agenda.earnings).toBe("available");
  });

  it("adapter nhận nguồn corporate riêng và giữ trường meeting", () => {
    const event: CorpEvent = {
      id: "AGM-1",
      t: "FPT",
      type: "AGM",
      cat: "AGM",
      group: "MEETING",
      label: "Đại hội cổ đông",
      title: "Đại hội cổ đông thường niên",
      disclosed: "2024-04-01",
      date: "2024-04-19",
      ex: null,
      record: null,
      pay: null,
      meeting: "2024-04-19",
      end: null,
      cash: null,
      ratio: null,
      period: null,
      year: 2024,
      changed: null,
    };

    const snapshots = liveEventSnapshots({
      ticker: "FPT",
      corporate: {
        ticker: "FPT",
        events: [event],
        receivedAt: at - 100,
      },
    });

    const r = calculate({ sourceSnapshots: snapshots });

    expect(r.agenda.events).toHaveLength(1);
    expect(r.agenda.events[0].kind).toBe("MEETING");
    expect(r.agenda.events[0].jumpDate).toBe("2024-04-19");
  });

  it("replay chặn bản live, bản tương lai và bản khác mã", () => {
    const r = calculate({
      replay: true,
      sourceSnapshots: [
        { ...corp(), archived: false },
        earnings(at + 1),
        { ...corp(), ticker: "VNM" },
      ],
    });

    expect(r.agenda.events).toHaveLength(0);
    expect(r.agenda.nearest.quality).toBe("na");
    expect(r.calendar.marks).toHaveLength(0);
  });

  it("replay chấp nhận nguồn archive hợp lệ độc lập", () => {
    const r = calculate({
      replay: true,
      sourceSnapshots: [corp(), { ...earnings(), archived: false }],
    });

    expect(r.agenda.earnings).toBe("missing");
    expect(r.agenda.nearest.value?.kind).toBe("GDKHQ");
  });

  it("X4 không đưa ngày CONFLICT vào nearest hoặc hội tụ", () => {
    // calendarTime.ts cũ lấy future[0] trước khi lọc lý do mâu thuẫn.
    const r = calculate({ sourceSnapshots: [corp(true)] });

    expect(r.agenda.conflicts).toBe(2);
    expect(r.agenda.events[0].conflict).toBe(true);
    expect(r.agenda.nearest.value).toBeNull();
    expect(r.calendar.nearest.value).toBeNull();
    expect(r.calendar.marks).toHaveLength(0);
    expect(toIcs(r.agenda.events)).not.toContain("BEGIN:VEVENT");
  });

  it("X4 chọn mốc hợp lệ khác khi có mốc xung đột", () => {
    const e = earnings();

    const r = calculate({
      sourceSnapshots: [
        corp(true),
        {
          ...e,
          rows: [{
            ...e.rows[0],
            expected: "2024-05-06",
            band: ["2024-05-06", "2024-05-08"],
          }],
        },
      ],
    });

    expect(r.agenda.nearest.value?.kind).toBe("KQKD");
    expect(r.agenda.nearest.reason).toContain("xung đột");
  });

  it("X5 không có nguồn tạm ngừng phải trả chưa xác minh", () => {
    // settlementTime cũ gán false từ [].some(...) khi halts không có.
    const r = calculate({ purchaseDate: "2024-04-24" });

    expect(r.calendar.settlement.haltedAtSettlement.value).toBeNull();
    expect(r.calendar.settlement.haltedAtSettlement.quality).toBe("na");
    expect(r.calendar.settlement.haltedAtSettlement.reason)
      .toContain("Chưa xác minh");
  });

  it("X5 nguồn rỗng có độ phủ hợp lệ được trả false", () => {
    const r = calculate({
      purchaseDate: "2024-04-24",
      halts: [],
      haltCoverage: {
        from: "2024-04-01",
        to: "2024-04-30",
        knownAt: at,
        archived: true,
      },
    });

    expect(r.calendar.settlement.haltedAtSettlement.value).toBe(false);
  });

  it("X5 thông báo tạm ngừng đã biết được trả true", () => {
    const r = calculate({
      purchaseDate: "2024-04-24",
      halts: [{
        from: "2024-04-26",
        to: "2024-04-26",
        knownAt: at - 1,
        reason: "Thông báo giả lập",
      }],
    });

    expect(r.calendar.settlement.haltedAtSettlement.value).toBe(true);
  });

  it("X6 đang trong khoảng đếm tới cuối, giữ dấu ở sessionsToStart", () => {
    // calendarTime.ts cũ trả sessions=-2 cho khoảng 22–26 tại ngày 24.
    // Thẻ gần nhất cũ đọc trực tiếp giá trị âm này.
    const r = calculate({
      sourceSnapshots: [earnings()],
      purchaseDate: "2024-04-24",
    });

    const e = r.agenda.nearest.value!;

    expect(e.status.value).toBe("IN_RANGE");
    expect(e.sessionsToStart.value).toBe(-2);
    expect(e.sessionsToEnd.value).toBe(2);
    expect(e.sessions.value).toBe(2);
    expect(e.countdownText.value).toContain("còn 2 phiên đến cuối");
    expect(e.settlementPosition.value).toBe("INSIDE");
    expect(e.jumpDate).toBeUndefined();
  });

  it.each([
    ["2024-04-17", "BEFORE"],
    ["2024-04-22", "INSIDE"],
  ] as const)("thanh toán giả định ngày mua %s", (purchaseDate, expected) => {
    const r = calculate({
      sourceSnapshots: [earnings()],
      purchaseDate,
    });

    expect(r.agenda.nearest.value?.settlementPosition.value).toBe(expected);
  });

  it("ngày thanh toán nằm sau khoảng sự kiện", () => {
    const e = earnings();

    const r = calculate({
      sourceSnapshots: [{
        ...e,
        rows: [{
          ...e.rows[0],
          expected: "2024-04-24",
          band: ["2024-04-22", "2024-04-25"],
        }],
      }],
      purchaseDate: "2024-04-24",
    });

    expect(r.agenda.nearest.value?.settlementPosition.value).toBe("AFTER");
  });

  it("chỉ nhảy tới ngày quá khứ có nến trên biểu đồ", () => {
    const source = corp();

    const r = calculate({
      sourceSnapshots: [{
        ...source,
        rows: [{
          ...source.rows[0],
          ex: "2024-04-19",
          record: "2024-04-22",
          pay: "2024-04-25",
        }],
      }],
    });

    expect(r.agenda.events.find(e => e.kind === "GDKHQ")?.jumpDate)
      .toBe("2024-04-19");

    expect(r.agenda.events.find(e => e.kind === "RECORD")?.jumpDate)
      .toBeUndefined();

    expect(r.agenda.events.find(e => e.kind === "PAY")?.jumpDate)
      .toBeUndefined();
  });

  it("ICS có UID ổn định, DTSTAMP UTC, DTEND loại trừ và escape RFC5545", () => {
    const e = calculate({
      sourceSnapshots: [earnings()],
    }).agenda.events[0];

    const event: CalendarEventV2 = {
      ...e,
      label: {
        ...e.label,
        value: "ĐHĐCĐ, cổ tức; họp\\quý\nTiếng Việt ".repeat(8),
      },
    };

    const raw = toIcs([event, event]);
    const unfolded = raw.replace(/\r\n /g, "");

    expect(raw.endsWith("\r\n")).toBe(true);
    expect(raw.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);

    expect(unfolded).toContain("BEGIN:VCALENDAR");
    expect(unfolded).toContain("VERSION:2.0");
    expect(unfolded).toMatch(/DTSTAMP:\d{8}T\d{6}Z/);
    expect(unfolded).toContain("DTSTART;VALUE=DATE:20240422");
    expect(unfolded).toContain("DTEND;VALUE=DATE:20240427");
    expect(unfolded).toContain("STATUS:TENTATIVE");
    expect(unfolded).toContain("ĐHĐCĐ\\, cổ tức\\; họp\\\\quý\\n");
    expect(unfolded.match(/BEGIN:VEVENT/g)).toHaveLength(1);

    const encoder = new TextEncoder();

    for (const line of raw.split("\r\n")) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    }

    const changed = toIcs([{
      ...event,
      asOf: event.asOf + 10000,
    }]);

    expect(changed.match(/UID:[^\r]+/)?.[0])
      .toBe(raw.match(/UID:[^\r]+/)?.[0]);

    expect(toIcs([event])).toBe(toIcs([event]));
  });
});
