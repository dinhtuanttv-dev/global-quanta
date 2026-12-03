// (môi trường mặc định happy-dom: có localStorage)
// Smart Note Blueprint v2 — Bước 3: cảnh báo giá tương thích ngược 100% (gq.priceAlerts.v1 cũ) + giá động theo đường xu hướng.
import { afterEach, describe, expect, it } from "vitest";
import { alertActions, checkAlerts, readAlerts, resetPriceAlertsForTest, resolveAlertPrice, sessionsBetween, type PriceAlert } from "./priceAlerts";

afterEach(() => { window.localStorage.clear(); resetPriceAlertsForTest(); });

describe("cảnh báo giá — tương thích ngược", () => {
  it("dữ liệu cũ trong gq.priceAlerts.v1 (không có trường mới) đọc + kiểm như trước", () => {
    const old: PriceAlert = { id: "x", ticker: "FPT", kind: "above", price: 100000, label: null, createdAt: "2026-11-01T00:00:00Z", triggeredAt: null, triggeredPrice: null };
    window.localStorage.setItem("gq.priceAlerts.v1", JSON.stringify([old]));
    expect(readAlerts()).toEqual([old]);
    expect(checkAlerts(readAlerts(), { FPT: { price: 99999 } })).toEqual([]);
    expect(checkAlerts(readAlerts(), { FPT: { price: 100000 } })).toEqual([{ alert: old, price: 100000 }]);
  });

  it("add 4 tham số y như cũ; thêm nguồn + mô hình (tuỳ chọn); một mốc của một mô hình chỉ đặt một lần", () => {
    const a = alertActions.add("fpt", "below", 95000.4, "Dừng lỗ")!;
    expect(a).toMatchObject({ ticker: "FPT", kind: "below", price: 95000, label: "Dừng lỗ" });
    expect("source" in a).toBe(false);
    const meta = { patternKey: "D|SYM_TRIANGLE|2026-09-01", role: "breakout" as const, stars: 4 };
    const b = alertActions.add("NAB", "above", 13250, "Phá vỡ biên", { source: "smart-note", patternMeta: meta })!;
    expect(b).toMatchObject({ source: "smart-note", patternMeta: meta });
    expect(alertActions.add("NAB", "above", 13300, "Phá vỡ biên", { source: "smart-note", patternMeta: meta })).toBeNull();
    expect(alertActions.add("NAB", "below", 11725, "Thất bại", { source: "smart-note", patternMeta: { ...meta, role: "fail" } })).not.toBeNull();
  });
});

describe("giá động theo đường xu hướng (số phiên giao dịch VN)", () => {
  it("số phiên bỏ cuối tuần và ngày nghỉ lễ", () => {
    expect(sessionsBetween("2026-11-27", "2026-11-30")).toBe(1); // thứ 6 -> thứ 2
    expect(sessionsBetween("2026-11-30", "2026-11-27")).toBe(-1);
    expect(sessionsBetween("2026-08-31", "2026-09-03")).toBe(1); // nghỉ Quốc khánh 01–02/09
  });
  it("đường động: nội suy theo phiên; cảnh báo không có đường -> mức cố định", () => {
    const tl = { d0: "2026-11-02", p0: 100, d1: "2026-11-09", p1: 105 }; // 5 phiên, +1 / phiên
    const a = { price: 105, patternMeta: { patternKey: "k", role: "breakout" as const, trendline: tl } };
    expect(resolveAlertPrice(a, "2026-11-10")).toBe(106);
    expect(resolveAlertPrice(a, "2026-11-16")).toBe(110); // qua cuối tuần
    expect(resolveAlertPrice({ price: 99 }, "2026-11-16")).toBe(99);
  });
  it("checkAlerts dùng giá động: đường đã lên 110 thì giá 108 chưa vượt", () => {
    const al: PriceAlert = { id: "y", ticker: "NAB", kind: "above", price: 105, label: null, createdAt: "", triggeredAt: null, triggeredPrice: null,
      patternMeta: { patternKey: "k", role: "breakout", trendline: { d0: "2026-11-02", p0: 100, d1: "2026-11-09", p1: 105 } } };
    expect(checkAlerts([al], { NAB: { price: 108 } }, "2026-11-16")).toEqual([]);
    expect(checkAlerts([al], { NAB: { price: 110 } }, "2026-11-16")).toHaveLength(1);
  });
});
