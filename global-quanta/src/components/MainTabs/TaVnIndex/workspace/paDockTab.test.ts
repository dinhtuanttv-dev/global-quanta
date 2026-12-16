// @vitest-environment node
// PA2: công tắc FEATURE_PA_DOCK thay tab "Chỉ báo" bằng "Price Action" ở cùng vị trí; tắt -> y như main.
import { describe, expect, it } from "vitest";
import { dockTabsFor, resolveDockTab, sanitizeWorkspace } from "./workspaceModel";

describe("tab Price Action theo công tắc", () => {
  it("tắt: 7 tab y như main, có Chỉ báo, không có Price Action", () => {
    expect(dockTabsFor(false).map((t) => t.label)).toEqual(["Cấu trúc MTF", "Elliott Pro", "SMC · VSA · Wyckoff", "Dòng tiền", "Chỉ báo", "Backtest", "Nhật ký tín hiệu"]);
    expect(dockTabsFor(false).map((t) => t.id)).toContain("indicators");
  });
  it("bật: Price Action thay đúng chỗ Chỉ báo, các tab khác giữ nguyên thứ tự", () => {
    const on = dockTabsFor(true);
    expect(on.map((t) => t.id)).toEqual(["structure", "elliott", "methods", "flow", "priceaction", "backtest", "log"]);
    expect(on[4].label).toBe("Price Action");
    expect(on.some((t) => t.label === "Chỉ báo")).toBe(false);
  });
  it("lựa chọn đã lưu đọc theo công tắc, không phải chuyển đổi", () => {
    expect(resolveDockTab("indicators", true)).toBe("priceaction");
    expect(resolveDockTab("priceaction", false)).toBe("indicators");
    expect(resolveDockTab("priceaction", true)).toBe("priceaction");
    expect(resolveDockTab("indicators", false)).toBe("indicators");
    expect(resolveDockTab("elliott", true)).toBe("elliott");
  });
  it("bố cục đã lưu 'priceaction' hợp lệ (không bị đặt lại về mặc định)", () => {
    expect(sanitizeWorkspace({ dockTab: "priceaction" }).dockTab).toBe("priceaction");
    expect(sanitizeWorkspace({ dockTab: "indicators" }).dockTab).toBe("indicators");
  });
});
