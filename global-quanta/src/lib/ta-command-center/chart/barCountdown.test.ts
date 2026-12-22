// T-149 (Chart Pro C5b): đếm ngược đóng nến theo giờ sàn Việt Nam (UTC+7) + chọn nến Cao / Thấp vùng đang nhìn.
import { describe, expect, it } from "vitest";
import { fmtCountdown, msToBarClose } from "./barCountdown";
import { pickHiLo } from "./HighLowPrimitive";
import type { Time } from "lightweight-charts-v5";

/** Giờ Việt Nam -> ms epoch. */
const vn = (iso: string) => Date.parse(`${iso}+07:00`);
const min = (m: number) => m * 60_000;

describe("msToBarClose", () => {
  // 22/12/2026 là thứ Ba.
  it("khung trong ngày: tới mốc đồng hồ kế tiếp; nến cuối phiên cắt ở 11:30 / 15:00; nghỉ trưa / ngoài giờ -> null", () => {
    expect(msToBarClose("15m", vn("2026-12-22T10:07:30"))).toBe(min(7.5));
    expect(msToBarClose("1H", vn("2026-12-22T11:10:00"))).toBe(min(20));
    expect(msToBarClose("1H", vn("2026-12-22T14:30:00"))).toBe(min(30));
    expect(msToBarClose("1m", vn("2026-12-22T09:00:00"))).toBe(min(1));
    expect(msToBarClose("5m", vn("2026-12-22T12:00:00"))).toBeNull();
    expect(msToBarClose("5m", vn("2026-12-22T15:00:00"))).toBeNull();
    expect(msToBarClose("5m", vn("2026-12-22T08:59:00"))).toBeNull();
    expect(msToBarClose("5m", vn("2026-12-26T10:00:00"))).toBeNull(); // thứ Bảy
  });
  it("D: tới 15:00 hôm nay; sau 15:00 / cuối tuần -> null", () => {
    expect(msToBarClose("D", vn("2026-12-22T14:00:00"))).toBe(min(60));
    expect(msToBarClose("D", vn("2026-12-22T07:16:00"))).toBe(min(7 * 60 + 44));
    expect(msToBarClose("D", vn("2026-12-22T15:00:00"))).toBeNull();
    expect(msToBarClose("D", vn("2026-12-27T10:00:00"))).toBeNull();
  });
  it("W: tới 15:00 thứ Sáu; M: tới 15:00 ngày làm việc cuối tháng (31/12/2026 thứ Năm; 31/01/2027 Chủ nhật -> 29/01)", () => {
    expect(msToBarClose("W", vn("2026-12-22T15:00:00"))).toBe(3 * 86_400_000);
    expect(msToBarClose("W", vn("2026-12-25T15:30:00"))).toBeNull();
    expect(msToBarClose("M", vn("2026-12-22T15:00:00"))).toBe(9 * 86_400_000);
    expect(msToBarClose("M", vn("2027-01-29T14:00:00"))).toBe(min(60));
    expect(msToBarClose("M", vn("2027-01-30T10:00:00"))).toBeNull();
  });
  it("định dạng", () => {
    expect(fmtCountdown(75_000)).toBe("01:15");
    expect(fmtCountdown(3 * 3600_000 + 5_000)).toBe("03:00:05");
    expect(fmtCountdown(2 * 86_400_000 + 3 * 3600_000 + 60_000)).toBe("2n 03:01");
  });
});

describe("pickHiLo", () => {
  const bars = [10, 14, 12, 9, 15, 11].map((h, i) => ({ time: i as unknown as Time, high: h, low: h - 5 }));
  const xOf = (t: Time) => (t as unknown as number) * 100 - 100; // nến 0 ngoài khung (x = -100)
  it("chỉ xét nến trong khung; cao nhất / thấp nhất đúng nến", () => {
    expect(pickHiLo(bars, xOf, 250)).toEqual({ hi: { i: 1, x: 0, price: 14 }, lo: { i: 3, x: 200, price: 4 } });
    expect(pickHiLo(bars, xOf, 1000)!.hi).toMatchObject({ i: 4, price: 15 });
    expect(pickHiLo(bars, () => null, 1000)).toBeNull();
  });
});
