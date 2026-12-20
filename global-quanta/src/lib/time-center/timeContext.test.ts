
import { describe, expect, it } from "vitest";
import {
  buildTimeContext,
  countSessions,
  isMarketDay,
  validDate,
  vnClock,
} from "./timeContext";
import type { InputBar, TimeCenterInput } from "./types";

const bar = (date: string, close = 100): InputBar => ({
  date,
  open: close,
  high: close + 1,
  low: close - 1,
  close,
  volume: 1000,
});

const input = (at: string, bars: InputBar[]): TimeCenterInput => ({
  ticker: "FPT",
  observedAt: Date.parse(at),
  priceBasis: "Giá điều chỉnh",
  bars,
  exchange: "HOSE",
});

describe("TimeContext Việt Nam", () => {
  it("không phụ thuộc múi giờ của máy", () => {
    const c = vnClock(Date.parse("2024-04-19T08:15:00Z"));

    expect(c.date).toBe("2024-04-19");
    expect(c.minute).toBe(915);
    expect(c.iso).toBe("2024-04-19T15:15:00+07:00");
  });

  it.each([
    ["15:05:00", 0],
    ["15:14:59", 0],
    ["15:15:00", 1],
    ["15:16:00", 1],
  ] as const)("chốt D tại %s", (time, expected) => {
    const c = buildTimeContext(input(
      `2024-04-19T${time}+07:00`,
      [bar("2024-04-19")],
    ));

    expect(c.closedDaily).toHaveLength(expected);
  });

  it("không chốt nến partial sau 15:15", () => {
    const c = buildTimeContext(input(
      "2024-04-19T16:00:00+07:00",
      [{ ...bar("2024-04-19"), partial: true }],
    ));

    expect(c.closedDaily).toHaveLength(0);
  });

  it("tuần thiếu thứ Sáu chỉ đóng khi xuất hiện nến tuần sau", () => {
    const calendar = {
      version: "test",
      knownAt: 0,
      from: "2024-05-01",
      to: "2024-05-31",
      holidays: new Set(["2024-05-01", "2024-05-03"]),
    };

    const bars = [
      bar("2024-05-02"),
      bar("2024-05-03"),
      bar("2024-05-06"),
    ];

    const before = buildTimeContext({
      ...input("2024-05-03T16:00:00+07:00", bars),
      calendar,
    });

    const after = buildTimeContext({
      ...input("2024-05-06T16:00:00+07:00", bars),
      calendar,
    });

    expect(before.closedWeekly).toHaveLength(0);
    expect(after.closedWeekly).toHaveLength(1);
    expect(after.closedWeekly[0].date).toBe("2024-05-02");
  });

  it("cuối tháng rơi vào cuối tuần", () => {
    const bars = [bar("2024-03-29"), bar("2024-04-01")];

    const before = buildTimeContext(input(
      "2024-03-31T20:00:00+07:00",
      bars,
    ));

    const after = buildTimeContext(input(
      "2024-04-01T15:15:00+07:00",
      bars,
    ));

    expect(before.closedMonthly).toHaveLength(0);
    expect(after.closedMonthly[0].date).toBe("2024-03-29");
  });

  it("loại Tết, Giỗ Tổ và cuối tuần", () => {
    const ctx = buildTimeContext(input(
      "2026-02-24T16:00:00+07:00",
      [],
    ));

    expect(countSessions(ctx, "2026-02-13", "2026-02-23").value).toBe(1);
    expect(isMarketDay(ctx, "2024-04-18")).toBe(false);
    expect(isMarketDay(ctx, "2024-04-20")).toBe(false);
  });

  it("ưu tiên lịch Gateway và sao chép danh sách ngày nghỉ", () => {
    const holidays = new Set(["2026-08-31", "2026-09-01", "2026-09-02"]);

    const c = buildTimeContext({
      ...input("2026-09-03T16:00:00+07:00", []),
      calendar: {
        version: "gw-1",
        knownAt: 0,
        holidays,
        from: "2026-01-01",
        to: "2026-12-31",
      },
    });

    holidays.clear();

    expect(countSessions(c, "2026-08-28", "2026-09-03").value).toBe(1);
    expect(countSessions(c, "2026-08-28", "2026-09-03").quality).toBe("ok");
  });

  it("không đọc lịch được lưu sau mốc quan sát", () => {
    const c = buildTimeContext({
      ...input("2024-04-19T16:00:00+07:00", [bar("2024-04-19")]),
      replay: true,
      calendar: {
        version: "future",
        knownAt: Date.parse("2024-04-20T00:00:00Z"),
        holidays: new Set(["2024-04-19"]),
        from: "2024-01-01",
        to: "2024-12-31",
      },
    });

    expect(c.calendarVersion).toBe("vn-rule");
    expect(c.closedDaily).toHaveLength(1);
  });

  it("xử lý ngày sai, giá 0, NaN, trùng và đảo thứ tự", () => {
    const bars = [
      bar("2024-04-19"),
      bar("2024-04-17"),
      bar("2024-04-17"),
      bar("2024-04-16", 101),
      bar("2024-04-16", 102),
      bar("2024-04-15", 0),
      bar("2024-04-12", NaN),
      bar("2024-02-31"),
    ];

    const c = buildTimeContext(input("2024-04-19T16:00:00+07:00", bars));

    expect(c.closedDaily.map(b => b.date)).toEqual([
      "2024-04-17",
      "2024-04-19",
    ]);

    expect(c.quality).toBe("partial");
    expect(validDate("2024-02-31")).toBe(false);
  });

  it("tách phiên thiếu và phiên tạm ngừng", () => {
    const c = buildTimeContext({
      ...input("2024-04-17T16:00:00+07:00", [
        bar("2024-04-12"),
        bar("2024-04-17"),
      ]),
      halts: [{
        from: "2024-04-15",
        to: "2024-04-15",
        knownAt: 0,
        reason: "Tạm ngừng",
      }],
    });

    expect(c.haltedSessions.value).toBe(1);
    expect(c.missingSessions.value).toBe(1);
    expect(c.elapsedSessions.value).toBe(3);
  });

  it("không dùng nến được biết muộn", () => {
    const c = buildTimeContext(input("2024-04-19T15:15:00+07:00", [
      {
        ...bar("2024-04-19"),
        knownAt: Date.parse("2024-04-19T15:16:00+07:00"),
      },
    ]));

    expect(c.closedDaily).toHaveLength(0);
  });

  it("bất biến sâu và không giữ tham chiếu nến đầu vào", () => {
    const b = bar("2024-04-19");
    const c = buildTimeContext(input("2024-04-19T16:00:00+07:00", [b]));

    b.close = 999;

    expect(c.closedDaily[0].close).toBe(100);
    expect(Object.isFrozen(c)).toBe(true);
    expect(Object.isFrozen(c.closedDaily)).toBe(true);
    expect(Object.isFrozen(c.closedDaily[0])).toBe(true);
    expect(Object.isFrozen(c.calendar.holidays)).toBe(true);
  });
});
