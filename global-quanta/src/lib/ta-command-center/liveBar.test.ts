import { describe, expect, it } from "vitest";
import { applyLiveToFrame, closeMinuteOf, dailyBarState, inTradingWindow, liveBarFromQuote, liveIndexBar, mergeLiveDaily, vnDay } from "./liveBar";
import { aggregateToWeekly } from "./TimeframeController";
import type { OhlcvBar } from "./types";

const bar = (date: string, close: number, o: Partial<OhlcvBar> = {}): OhlcvBar => ({ date, open: close, high: close, low: close, close, volume: 100, ...o });
const daily = [bar("2026-12-01", 10), bar("2026-12-02", 11), bar("2026-12-03", 12), bar("2026-12-04", 13)];

describe("liveBarFromQuote", () => {
  it("dựng nến hôm nay từ giá khớp / mở / cao / thấp / tổng KL", () => {
    expect(liveBarFromQuote({ price: 14, open: 13.5, high: 14.2, low: 13.1, totalVolume: 5000, time: "2026-12-07T10:15:03+07:00" }, "2026-12-07"))
      .toEqual({ date: "2026-12-07", open: 13.5, high: 14.2, low: 13.1, close: 14, volume: 5000 });
  });
  it("bản tin của ngày khác (cuối tuần / trước giờ mở cửa) -> không có nến trực tiếp", () => {
    expect(liveBarFromQuote({ price: 46800, open: 45600, high: 47350, low: 45600, totalVolume: 1, time: "2026-12-04T00:00:00+07:00" }, "2026-12-05")).toBeNull();
  });
  it("chưa có giá khớp -> null; thiếu mở / cao / thấp -> lấy theo giá khớp", () => {
    expect(liveBarFromQuote({ price: null, open: 1, high: 1, low: 1, totalVolume: 0 }, "2026-12-07")).toBeNull();
    expect(liveBarFromQuote({ price: 20, open: null, high: null, low: null, totalVolume: null }, "2026-12-07"))
      .toEqual({ date: "2026-12-07", open: 20, high: 20, low: 20, close: 20, volume: 0 });
  });
});

describe("liveIndexBar", () => {
  it("chưa có nến hôm nay -> mở = điểm đầu tiên; sau đó cao / thấp theo cực trị đã thấy", () => {
    const a = liveIndexBar({ value: 1250 }, "2026-12-07", null, null)!;
    const b = liveIndexBar({ value: 1262 }, "2026-12-07", a, null)!;
    const c = liveIndexBar({ value: 1244 }, "2026-12-07", b, null)!;
    expect(c).toMatchObject({ open: 1250, high: 1262, low: 1244, close: 1244 });
  });
  it("đã có nến hôm nay trong chuỗi -> giữ mở cửa của chuỗi", () => {
    expect(liveIndexBar({ value: 1260 }, "2026-12-07", null, bar("2026-12-07", 1255, { open: 1240, high: 1258, low: 1238 })))
      .toMatchObject({ open: 1240, high: 1260, low: 1238, close: 1260 });
  });
});

describe("mergeLiveDaily / applyLiveToFrame", () => {
  const live = bar("2026-12-07", 15, { open: 13, high: 15.5, low: 12.8, volume: 900 });
  it("D: nối nến mới; cùng ngày -> thay; nến trực tiếp cũ hơn -> giữ nguyên", () => {
    expect(mergeLiveDaily(daily, live).slice(-1)[0]).toEqual(live);
    expect(mergeLiveDaily(daily, live)).toHaveLength(5);
    expect(mergeLiveDaily([...daily, bar("2026-12-07", 14)], live)).toHaveLength(5);
    expect(mergeLiveDaily(daily, bar("2026-12-02", 99))).toBe(daily);
    expect(applyLiveToFrame("D", daily, daily, live).slice(-1)[0]!.close).toBe(15);
  });
  it("W: gộp lại tuần từ nến ngày đã áp giá trực tiếp", () => {
    const w = applyLiveToFrame("W", aggregateToWeekly(daily), daily, live);
    expect(w.slice(-1)[0]).toMatchObject({ date: "2026-12-07", close: 15, high: 15.5, low: 12.8 });
    const sameWeek = applyLiveToFrame("W", aggregateToWeekly(daily), daily, bar("2026-12-04", 16, { open: 13, high: 16.2, low: 12.9, volume: 300 }));
    expect(sameWeek.slice(-1)[0]).toMatchObject({ date: "2026-11-30", close: 16, high: 16.2, volume: 600 });
  });
  it("khung phút: chỉ cập nhật nến cuối của hôm nay", () => {
    const intra = [bar("2026-12-07T10:14:00+07:00", 14.5, { high: 14.6, low: 14.4 }), bar("2026-12-07T10:15:00+07:00", 14.7)];
    const out = applyLiveToFrame("5m", intra, daily, live);
    expect(out.slice(-1)[0]).toMatchObject({ close: 15, high: 15, low: 14.7 });
    expect(applyLiveToFrame("5m", [bar("2026-12-04T14:45:00+07:00", 13)], daily, live).slice(-1)[0]!.close).toBe(13);
  });
  it("không có nến trực tiếp -> trả nguyên mảng", () => {
    expect(applyLiveToFrame("D", daily, daily, null)).toBe(daily);
  });
});

describe("giờ VN", () => {
  it("vnDay / inTradingWindow", () => {
    expect(vnDay(Date.parse("2026-12-06T18:00:00Z"))).toBe("2026-12-07");
    expect(inTradingWindow(Date.parse("2026-12-07T03:00:00Z"))).toBe(true);   // thứ Hai 10:00
    expect(inTradingWindow(Date.parse("2026-12-05T03:00:00Z"))).toBe(false);  // thứ Bảy
    expect(inTradingWindow(Date.parse("2026-12-07T09:00:00Z"))).toBe(false);  // 16:00
  });
});

// T-236 (L1, N1): giờ VN = UTC+7. Kịch bản thật SAB 25/12: 17:20 luồng vẫn gửi quote 14:45 + phiên CLOSED.
const vnAt = (d: string, hm: string) => Date.parse(`${d}T${hm}:00+07:00`);
describe("T-236 dailyBarState", () => {
  const base = { lastDate: "2026-12-25", partialToday: false, liveDate: "2026-12-25", session: "LO", sessionAt: null, exchange: "HOSE" };
  it("trong phiên (10:00) và nghỉ trưa (12:00): nến hôm nay đang hình thành", () => {
    expect(dailyBarState({ ...base, now: vnAt("2026-12-25", "10:00") })).toEqual({ forming: true, provisional: false });
    expect(dailyBarState({ ...base, session: "BREAK", sessionAt: new Date(vnAt("2026-12-25", "12:00")).toISOString(), now: vnAt("2026-12-25", "12:00") }).forming).toBe(true);
  });
  it("SAB 17:20 sau giờ đóng: KHÔNG còn hình thành, đánh dấu tạm chốt (mã cũ: so ngày → true)", () => {
    const now = vnAt("2026-12-25", "17:20");
    expect(dailyBarState({ ...base, session: "CLOSED", sessionAt: new Date(now - 5_000).toISOString(), now })).toEqual({ forming: false, provisional: true });
    // Mất luồng (trạng thái cũ "LO" từ 14:40): vẫn theo đồng hồ.
    expect(dailyBarState({ ...base, sessionAt: new Date(vnAt("2026-12-25", "14:40")).toISOString(), now })).toEqual({ forming: false, provisional: true });
  });
  it("mốc chốt theo sàn: HOSE/HNX 14:45, UPCoM 15:00", () => {
    expect(closeMinuteOf("HOSE")).toBe(885); expect(closeMinuteOf("HNX")).toBe(885); expect(closeMinuteOf("UPCOM")).toBe(900); expect(closeMinuteOf(null)).toBe(885);
    const at = vnAt("2026-12-25", "14:50");
    expect(dailyBarState({ ...base, now: at }).forming).toBe(false);
    expect(dailyBarState({ ...base, exchange: "UPCOM", now: at }).forming).toBe(true);
    expect(dailyBarState({ ...base, exchange: "UPCOM", now: vnAt("2026-12-25", "15:00") }).forming).toBe(false);
  });
  it("trạng thái CLOSED cũ hơn 2 phút không được dùng; CLOSED mới trong giờ thì dừng (ngày nghỉ đột xuất)", () => {
    const now = vnAt("2026-12-25", "10:00");
    expect(dailyBarState({ ...base, session: "CLOSED", sessionAt: new Date(now - 10 * 60_000).toISOString(), now }).forming).toBe(true);
    expect(dailyBarState({ ...base, session: "CLOSED", sessionAt: new Date(now - 30_000).toISOString(), now }).forming).toBe(false);
  });
  it("N1: sáng hôm sau / cuối tuần nến trực tiếp hôm trước còn kẹt → đã đóng (mã cũ: true)", () => {
    expect(dailyBarState({ ...base, now: vnAt("2026-12-26", "08:30") })).toEqual({ forming: false, provisional: false });
    expect(dailyBarState({ ...base, now: vnAt("2026-12-28", "08:50") })).toEqual({ forming: false, provisional: false });
  });
  it("không có nến tạm lẫn nến trực tiếp hôm nay: nến chính thức, đã đóng; partialToday trong phiên vẫn hình thành", () => {
    expect(dailyBarState({ ...base, liveDate: null, now: vnAt("2026-12-25", "10:00") }).forming).toBe(false);
    expect(dailyBarState({ ...base, liveDate: null, partialToday: true, now: vnAt("2026-12-25", "10:00") }).forming).toBe(true);
    expect(dailyBarState({ ...base, liveDate: null, partialToday: true, now: vnAt("2026-12-25", "15:30") })).toEqual({ forming: false, provisional: true });
  });
});
