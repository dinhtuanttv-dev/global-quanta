// @vitest-environment node
// PA5: tab "Price Action" thay hẳn "Chỉ báo" ở cùng vị trí (bỏ công tắc FEATURE_PA_DOCK).
import { describe, expect, it } from "vitest";
import { DOCK_TABS, resolveDockTab, sanitizeWorkspace } from "./workspaceModel";

describe("tab Price Action (PA5, không còn công tắc)", () => {
  it("Price Action đứng đúng chỗ Chỉ báo cũ, các tab khác giữ nguyên thứ tự", () => {
    expect(DOCK_TABS.map((t) => t.id)).toEqual(["structure", "elliott", "methods", "flow", "priceaction", "backtest", "log"]);
    expect(DOCK_TABS[4].label).toBe("Price Action");
    expect(DOCK_TABS.some((t) => t.id === "indicators" || t.label === "Chỉ báo")).toBe(false);
  });
  it("bố cục đã lưu 'indicators' mở Price Action; giá trị khác giữ nguyên", () => {
    expect(resolveDockTab("indicators")).toBe("priceaction");
    expect(resolveDockTab("priceaction")).toBe("priceaction");
    expect(resolveDockTab("elliott")).toBe("elliott");
  });
  it("bố cục đã lưu vẫn hợp lệ (không bị đặt lại về mặc định)", () => {
    expect(sanitizeWorkspace({ dockTab: "priceaction" }).dockTab).toBe("priceaction");
    expect(sanitizeWorkspace({ dockTab: "indicators" }).dockTab).toBe("indicators");
  });
});
