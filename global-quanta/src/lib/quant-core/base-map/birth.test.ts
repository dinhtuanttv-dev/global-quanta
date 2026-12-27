// Giá hỏng đi theo lệnh (T-258): lấy mức tối trước ngày mua, chỉ nâng, tìm đúng phiên hỏng, ngày quyền bắt nhập lại.
import { describe, expect, it } from "vitest";
import { stopAtBuy, trackLot, type HeldLot } from "./birth";

const dates = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-07", "2026-12-08"], closes = [100, 104, 108, 110, 106, 97];
const plan = [90, 92, 99, 101, 95, null], lot = (p: Partial<HeldLot> = {}): HeldLot => ({ id: "a", qty: 100, price: 104, bought: "2026-12-02", plan: "step", stop0: 90, basis: "2026-12-08", ...p });

it("giá hỏng lúc mua = mức tối hôm trước ngày mua; mua ngày nghỉ thì tính từ phiên kế; không có thì null", () => {
  expect(stopAtBuy(dates, plan, "2026-12-02")).toBe(90);
  expect(stopAtBuy(dates, plan, "2026-12-05")).toBe(101); // thứ Bảy
  expect(stopAtBuy(dates, plan, "2026-12-01")).toBe(90); // không có tối trước: mức của chính ngày đó
  expect(stopAtBuy(dates, plan, "2026-12-30")).toBeNull();
  expect(stopAtBuy(dates, [], "2026-12-02")).toBeNull();
});
describe("trackLot", () => {
  it("chỉ nâng: kế hoạch hạ từ 101 xuống 95 thì lệnh vẫn 101, và hỏng đúng phiên đóng cửa dưới 101", () => {
    expect(trackLot(lot(), dates.slice(0, 5), closes, plan)).toMatchObject({ stop: 101, failed: null, sellable: true });
    expect(trackLot(lot(), dates, closes, plan)).toMatchObject({ stop: 101, failed: { index: 5, date: "2026-12-08", close: 97 } });
  });
  it("giá tự đặt không đổi theo kế hoạch nào; đóng cửa đúng bằng giá hỏng thì chưa hỏng", () => {
    expect(trackLot(lot({ plan: "own", stop0: 97 }), dates, closes, plan)).toMatchObject({ stop: 97, failed: null });
    expect(trackLot(lot({ plan: "own", stop0: 98 }), dates, closes, plan).failed?.date).toBe("2026-12-08");
  });
  it("đã hỏng thì giữ nguyên phiên hỏng đầu tiên, dù sau đó kế hoạch có mức mới", () => {
    const r = trackLot(lot({ stop0: 107 }), dates, closes, plan);
    expect(r.failed?.date).toBe("2026-12-02");
    expect(r.stop).toBe(107);
  });
  it("hàng về T+2: mua hôm nay hoặc phiên trước thì phiên sau chưa chắc bán được", () => {
    expect(["2026-12-04", "2026-12-07", "2026-12-08", "2026-12-09"].map((bought) => trackLot(lot({ bought, stop0: 1 }), dates, closes, []).sellable)).toEqual([true, true, false, false]);
  });
  it("ngày quyền sau ngày nhập: bắt nhập lại, không tự báo hỏng; quyền trước ngày nhập thì bỏ qua", () => {
    expect(trackLot(lot({ basis: "2026-12-04", stop0: 200 }), dates, closes, plan, ["2026-12-07"])).toMatchObject({ stale: "2026-12-07", failed: null });
    expect(trackLot(lot({ basis: "2026-12-07" }), dates, closes, plan, ["2026-12-07"]).stale).toBeNull();
    expect(trackLot(lot(), dates, closes, plan, ["2026-12-20"]).stale).toBeNull(); // quyền chưa tới
  });
});
