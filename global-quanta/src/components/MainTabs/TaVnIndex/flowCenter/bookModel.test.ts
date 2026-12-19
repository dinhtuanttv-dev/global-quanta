import { describe, expect, it } from "vitest";
import { bookImbalance, createMinuteAverager, historyPoints, imbalanceText, isLive, limitQueue, mergePoints, needleAngle, sideSum, type BookQuote } from "./bookModel";

const lv = (...p: [number, number][]) => p.map(([price, volume]) => ({ price, volume }));
const T = Date.parse("2026-12-18T10:05:20+07:00");
const quote = (o: Partial<BookQuote> = {}): BookQuote => ({ symbol: "HPG", price: 20_000, ceiling: 21_400, floor: 18_600, time: "2026-12-18T10:05:19", session: "LO",
  bid: lv([19_950, 300], [19_900, 200], [19_850, 100], [19_800, 9_999]), ask: lv([20_000, 100], [20_050, 100], [20_100, 100]), ...o });

describe("đồng hồ áp lực sổ lệnh: mô hình", () => {
  it("mất cân bằng trên 3 bước giá (bước 4 trở đi chỉ vào độ sâu)", () => {
    expect(bookImbalance(quote())).toEqual({ bid: 600, ask: 300, imb: 300 / 900 });
    expect(sideSum(quote().bid, 10)).toBe(10_599);
    expect(bookImbalance(quote({ bid: [], ask: [] })).imb).toBeNull();
  });
  it("khoá trần: chỉ còn dư mua ở trần; khoá sàn ngược lại; giá trần nhưng còn dư bán thì không khoá", () => {
    expect(limitQueue(quote({ price: 21_400, bid: lv([21_400, 1_900_000]), ask: [] }))).toEqual({ kind: "CEILING", price: 21_400, volume: 1_900_000 });
    expect(limitQueue(quote({ price: 18_600, ask: lv([18_600, 500_000]), bid: [] }))).toEqual({ kind: "FLOOR", price: 18_600, volume: 500_000 });
    expect(limitQueue(quote({ price: 21_400, bid: lv([21_400, 10]), ask: lv([21_400, 5]) }))).toBeNull();
  });
  it("trực tiếp chỉ khi phiên đang chạy, bản tin hôm nay, mới hơn 60 giây và sổ có lệnh", () => {
    expect(isLive(quote(), "LO", T - 1_000, T)).toBe(true);
    expect(isLive(quote(), "CLOSED", T - 1_000, T)).toBe(false);
    expect(isLive(quote(), "BREAK", T - 1_000, T)).toBe(false);
    expect(isLive(quote(), "LO", T - 61_000, T)).toBe(false);
    expect(isLive(quote({ time: "2026-12-17T14:45:00" }), "LO", T - 1_000, T)).toBe(false);
    expect(isLive(quote({ bid: [], ask: [] }), "LO", T - 1_000, T)).toBe(false);
    expect(isLive(null, "LO", T, T)).toBe(false);
  });
  it("trung bình theo phút, giữ 30 phút gần nhất, bỏ giá trị null", () => {
    const a = createMinuteAverager(30);
    a.push(0.2, T); a.push(0.4, T + 10_000); a.push(null, T + 20_000);
    expect(a.points()).toEqual([{ m: 605, imb: expect.closeTo(0.3, 10), n: 2 }]);
    for (let k = 1; k <= 40; k++) a.push(0, T + k * 60_000);
    expect(a.points()).toHaveLength(30);
    expect(a.points()[0].m).toBe(605 + 11);
  });
  it("lịch sử /book-minutes (×1000) gộp với phút trình duyệt, phút trình duyệt đè lên", () => {
    const h = historyPoints({ symbol: "HPG", date: "2026-12-18", source: "MEMORY", minutes: { m: [600, 601], i: [250, -500], n: [20, 18] } });
    expect(h).toEqual([{ m: 600, imb: 0.25, n: 20 }, { m: 601, imb: -0.5, n: 18 }]);
    expect(mergePoints(h, [{ m: 601, imb: 0.1, n: 3 }])).toEqual([{ m: 600, imb: 0.25, n: 20 }, { m: 601, imb: 0.1, n: 3 }]);
    expect(historyPoints(null)).toEqual([]);
  });
  it("câu chữ và góc kim", () => {
    expect(imbalanceText(0.5).tone).toBe("buy");
    expect(imbalanceText(-0.5).tone).toBe("sell");
    expect(imbalanceText(0.05).text).toContain("gần cân bằng");
    expect([needleAngle(-1), needleAngle(0), needleAngle(1), needleAngle(3)]).toEqual([180, 90, 0, 0]);
  });
});
