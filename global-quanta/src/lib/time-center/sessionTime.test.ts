
import { describe, expect, it } from "vitest";
import { buildTimeContext } from "./timeContext";
import { sessionTime, type SessionPhase } from "./sessionTime";
import type { Exchange, TimeCenterInput } from "./types";

function read(
  exchange: Exchange,
  time: string,
  extra: Partial<TimeCenterInput> = {},
) {
  const ctx = buildTimeContext({
    ticker: "TEST",
    bars: [],
    exchange,
    observedAt: Date.parse(`2024-04-19T${time}:00+07:00`),
    priceBasis: "Giá giả lập",
    ...extra,
  });

  return sessionTime(ctx);
}

const cases: [Exchange, string, SessionPhase][] = [
  ["HOSE", "08:59", "PRE"],
  ["HOSE", "09:00", "ATO"],
  ["HOSE", "09:15", "ATO"],
  ["HOSE", "09:16", "LO"],
  ["HOSE", "11:29", "LO"],
  ["HOSE", "11:30", "BREAK"],
  ["HOSE", "12:59", "BREAK"],
  ["HOSE", "13:00", "LO"],
  ["HOSE", "14:29", "LO"],
  ["HOSE", "14:30", "ATC"],
  ["HOSE", "14:45", "ATC"],
  ["HOSE", "14:46", "ATC"],
  ["HOSE", "15:01", "AFTER"],
  ["HNX", "09:00", "LO"],
  ["HNX", "14:45", "ATC"],
  ["HNX", "14:46", "PLO"],
  ["HNX", "15:00", "PLO"],
  ["HNX", "15:01", "AFTER"],
  ["UPCOM", "09:00", "LO"],
  ["UPCOM", "11:30", "BREAK"],
  ["UPCOM", "14:30", "LO"],
  ["UPCOM", "15:00", "LO"],
  ["UPCOM", "15:01", "AFTER"],
];

describe("Đồng hồ ba sàn", () => {
  it.each(cases)("%s lúc %s thuộc %s", (ex, time, phase) => {
    expect(read(ex, time).phase.value).toBe(phase);
  });

  it("sau phiên chưa đồng nghĩa D đã đóng", () => {
    expect(read("HOSE", "15:05").dailyCloseEligible.value).toBe(false);
    expect(read("HNX", "15:14").dailyCloseEligible.value).toBe(false);
    expect(read("UPCOM", "15:15").dailyCloseEligible.value).toBe(true);
    expect(read("HOSE", "15:15").dailyBarAvailable.value).toBe(false);
  });

  it("không gán chiều chủ động cho ATO, ATC và PLO", () => {
    expect(read("HOSE", "09:15").directionalVolume.value).toBe(false);
    expect(read("HOSE", "14:30").directionalVolume.value).toBe(false);
    expect(read("HNX", "14:46").directionalVolume.value).toBe(false);
    expect(read("UPCOM", "14:46").directionalVolume.value).toBe(true);
  });

  it("nghỉ Tết không có pha giao dịch", () => {
    const r = read("HOSE", "09:15", {
      observedAt: Date.parse("2026-02-17T09:15:00+07:00"),
    });

    expect(r.phase.value).toBe("HOLIDAY");
    expect(r.marketOpenDay.value).toBe(false);
  });

  it("lịch sử chuyển sàn ưu tiên hơn sàn hiện tại", () => {
    const history = [
      {
        from: "2020-01-01",
        to: "2026-12-23",
        exchange: "HNX" as const,
        knownAt: 0,
      },
      {
        from: "2026-12-28",
        exchange: "HOSE" as const,
        knownAt: 0,
      },
    ];

    const before = read("HOSE", "09:10", {
      replay: true,
      observedAt: Date.parse("2026-12-23T09:10:00+07:00"),
      exchangeHistory: history,
    });

    const after = read("HOSE", "09:10", {
      replay: true,
      observedAt: Date.parse("2026-12-28T09:10:00+07:00"),
      exchangeHistory: history,
    });

    expect(before.exchange.value).toBe("HNX");
    expect(before.phase.value).toBe("LO");
    expect(after.exchange.value).toBe("HOSE");
    expect(after.phase.value).toBe("ATO");
  });

  it("tạm ngừng chuyển sàn không biến thành ngày nghỉ toàn thị trường", () => {
    const r = read("HNX", "09:10", {
      observedAt: Date.parse("2026-12-24T09:10:00+07:00"),
      halts: [{
        from: "2026-12-24",
        to: "2026-12-25",
        knownAt: 0,
        reason: "Chuyển sàn",
      }],
    });

    expect(r.marketOpenDay.value).toBe(true);
    expect(r.phase.value).toBe("HALTED");
    expect(r.dailyCloseEligible.value).toBe(false);
  });

  it("không suy đoán HOSE trong hồi phát thiếu lịch sử sàn", () => {
    const result = read("HOSE", "09:10", { replay: true });

    expect(result.exchange.quality).toBe("na");
    expect(result.phase.quality).toBe("na");
  });
});
