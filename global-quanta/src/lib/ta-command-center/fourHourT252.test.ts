// T-252 (cờ ta4h): nến 4 giờ của phiên Việt Nam — mỗi buổi một nến, không gộp qua nghỉ trưa, dùng nến giờ lịch sử dài khi có.
import { describe, expect, it } from "vitest";
import { TimeframeController, barsForFrame, isIntradayTf, type IntradayBar } from "./TimeframeController";
import { msToBarClose } from "./chart/barCountdown";
import { lastBarForming } from "./dataStatus";
import { rangesFor, rangeBars } from "../../components/MainTabs/TaVnIndex/workspace/workspaceModel";

const bar = (date: string, open: number, high: number, low: number, close: number, volume = 10): IntradayBar => ({ date, open, high, low, close, volume });
const H = (d: string, h: string) => `${d}T${h}:00+07:00`;
const day = (d: string, p: number) => [bar(H(d, "09:00"), p, p + 2, p - 1, p + 1), bar(H(d, "10:00"), p + 1, p + 3, p, p + 2), bar(H(d, "11:00"), p + 2, p + 2, p + 1, p + 1), bar(H(d, "13:00"), p + 1, p + 5, p - 2, p + 4), bar(H(d, "14:00"), p + 4, p + 4, p + 3, p + 3)];

describe("T-252 — nến 4 giờ", () => {
  const hours = [...day("2026-12-24", 100), ...day("2026-12-25", 110)];
  it("một phiên = hai nến neo 09:00 và 13:00; OHLC và khối lượng cộng đúng từng buổi", () => {
    const out = barsForFrame("4H", { daily: [], minutes: [], hours });
    expect(out.map((b) => b.date)).toEqual([H("2026-12-24", "09:00"), H("2026-12-24", "13:00"), H("2026-12-25", "09:00"), H("2026-12-25", "13:00")]);
    expect(out[0]).toMatchObject({ open: 100, high: 103, low: 99, close: 101, volume: 30 });
    expect(out[1]).toMatchObject({ open: 101, high: 105, low: 98, close: 103, volume: 20 });
  });
  it("có nến giờ thì dùng nến giờ (lịch sử dài); chưa có thì gộp từ nến phút", () => {
    const c = new TimeframeController();
    c.setIntradayBars(day("2026-12-25", 110)); c.setTimeframe("4H");
    expect(c.getBarsForCurrentTimeframe()).toHaveLength(2);
    c.setHourBars(hours);
    expect(c.hasHours()).toBe(true);
    expect(c.getBarsForCurrentTimeframe()).toHaveLength(4);
    c.setTimeframe("1H");
    expect(c.getBarsForCurrentTimeframe()).toHaveLength(5); // khung 1 giờ KHÔNG đổi nguồn
  });
  it("đếm ngược tới hết buổi, không tới mốc 13:00 của đồng hồ 4 tiếng", () => {
    expect(msToBarClose("4H", Date.parse("2026-12-22T09:30:00+07:00"))).toBe(120 * 60_000);
    expect(msToBarClose("4H", Date.parse("2026-12-22T14:00:00+07:00"))).toBe(60 * 60_000);
    expect(msToBarClose("4H", Date.parse("2026-12-22T12:00:00+07:00"))).toBeNull();
  });
  it("là khung trong ngày; nến cuối theo phiên đang chạy; khoảng nhìn tính hai nến một phiên", () => {
    expect(isIntradayTf("4H")).toBe(true);
    expect([lastBarForming("4H", "2026-12-25", true, true), lastBarForming("4H", "2026-12-25", true, false)]).toEqual([true, false]);
    expect(rangesFor("4H").map((r) => r.id)).toEqual(["1T", "3T", "6T", "1N", "all"]);
    expect(rangeBars("4H", "1N", [])).toBe(2 * rangeBars("D", "1N", [])!);
  });
});
