// Tiền có thể mất (T-258): số tính tay HSG 04/09/2025, làm tròn bước giá, và lời hứa "sau đúng 3 phiên sàn không mất quá số đã nhập".
import { describe, expect, it } from "vitest";
import { afterFloors, bandOf, maxQty, moneyOf, nextRange, pnl, tickDown, tickUp } from "./ladderMoney";
import type { Venue } from "../../price-action/market";

describe("giá sàn, bước giá", () => {
  it("HOSE: trần làm tròn xuống, sàn làm tròn lên; UPCoM và sàn chưa rõ không nói trần sàn", () => {
    expect(nextRange("HOSE", 16_100)).toEqual({ ceil: 17_200, floor: 15_000 });
    expect(nextRange("HNX", 16_100)).toEqual({ ceil: 17_700, floor: 14_500 });
    expect([nextRange("UPCOM", 16_100), nextRange(null, 16_100)]).toEqual([null, null]);
    expect(nextRange("HNX", 500)).toEqual({ ceil: 600, floor: 400 }); // biên độ nhỏ hơn một bước giá
  });
  it("giá hỏng làm tròn LÊN, mốc làm tròn XUỐNG", () => { expect([tickUp("HOSE", 14_821), tickDown("HOSE", 14_821), tickUp("HOSE", 14_850), tickUp("HNX", 14_821)]).toEqual([14_850, 14_800, 14_850, 14_900]); });
  it("ba phiên sàn liền từ giá hỏng 14.850: 13.850, 12.900, 12.000", () => { expect([1, 2, 3].map((n) => afterFloors("HOSE", 14_850, n))).toEqual([13_850, 12_900, 12_000]); });
});

describe("mất bao nhiêu", () => {
  it("HSG 04/09/2025: 1.000 cổ giá 16.100, hỏng 14.850, chịu mất 5 triệu", () => {
    const m = moneyOf([{ qty: 1000, price: 16_100, stop: 14_850 }], 16_100, "HOSE");
    expect(m.exits).toEqual([12_000]);
    expect(m.stuck).toBeCloseTo(1000 * (12_000 * 0.996 - 16_100 * 1.002), 3); // −4,18 triệu
    expect(Math.round(m.stuck / 1e4) / 100).toBe(-4.18);
    expect(Math.round(m.atStop / 1e4) / 100).toBe(-1.34);
    expect(maxQty(5e6, 0, 16_100, 14_850, "HOSE")).toBe(1100);
  });
  it("đang giữ 800 cổ giá 13.650: bán đúng giá hỏng còn lời, kẹt thì mất", () => {
    const m = moneyOf([{ qty: 800, price: 13_650, stop: 14_850 }], 16_100, "HOSE");
    expect(m.atStop).toBeGreaterThan(0.85e6);
    expect(Math.round(m.stuck / 1e5) / 10).toBe(-1.4);
  });
  it("đã đóng cửa dưới giá hỏng: tính tiếp từ giá đóng cửa, không từ giá hỏng", () => {
    expect(moneyOf([{ qty: 100, price: 16_100, stop: 14_850 }], 14_000, "HOSE").atStop).toBeCloseTo(pnl(100, 16_100, 14_000), 6);
    expect(moneyOf([{ qty: 100, price: 16_100, stop: Infinity }], 15_000, "HOSE").atStop).toBeCloseTo(pnl(100, 16_100, 15_000), 6);
  });
  it("2.000 ca ngẫu nhiên: mua tối đa rồi hỏng và kẹt đúng 3 phiên sàn không mất quá số đã nhập; thêm một lô thì quá", () => {
    let s = 5; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 2000; k++) {
      const v = (["HOSE", "HNX", "UPCOM"] as Venue[])[k % 3], price = tickUp(v, 3_000 + r() * 90_000), stop = tickUp(v, price * (0.75 + r() * 0.24)), risk = 1e6 * (1 + r() * 40), used = r() < 0.5 ? 0 : risk * r() * 1.2, q = maxQty(risk, used, price, stop, v);
      let x = stop; for (let i = 0; i < 3; i++) x = tickUp(v, x * (1 - bandOf(v)));
      expect(q % 100).toBe(0);
      if (q) expect(used - pnl(q, price, x)).toBeLessThanOrEqual(risk + 1e-6);
      if (used <= risk) expect(used - pnl(q + 100, price, x)).toBeGreaterThan(risk);
    }
  });
  it("số nhập hỏng hoặc không thể mất: 0 cổ", () => { expect([maxQty(0, 0, 100, 90, "HOSE"), maxQty(NaN, 0, 100, 90, "HOSE"), maxQty(1e6, 2e6, 16_100, 14_850, "HOSE")]).toEqual([0, 0, 0]); });
});
