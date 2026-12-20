// @vitest-environment node
// T-075: tab dock "Thời gian" thay "Backtest" theo cờ timeCenter. Cờ tắt = y như main; giá trị đã lưu không bị ghi đè.
import { describe, expect, it } from "vitest";
import { DOCK_TABS, dockTabsFor, resolveDockTab, sanitizeWorkspace } from "./workspaceModel";
import { PARITY_MANIFEST, parityManifestFor } from "./parityManifest";

describe("tab Thời gian (T-075)", () => {
  it("cờ tắt: đúng DOCK_TABS của main; cờ bật: 'time' thay 'backtest' ở cùng vị trí", () => {
    expect(dockTabsFor(false)).toBe(DOCK_TABS);
    const on = dockTabsFor(true).map((t) => t.id);
    expect(on).toEqual(["structure", "elliott", "methods", "flow", "priceaction", "time", "log"]);
    expect(dockTabsFor(true).find((t) => t.id === "time")?.label).toBe("Thời gian");
    expect(dockTabsFor(true)).toBe(dockTabsFor(true));
    expect(dockTabsFor(true).some((t) => t.label === "Backtest")).toBe(false);
  });
  it("ma trận đọc giá trị đã lưu theo cờ", () => {
    expect(resolveDockTab("backtest")).toBe("backtest");
    expect(resolveDockTab("time")).toBe("backtest");
    expect(resolveDockTab("backtest", true)).toBe("time");
    expect(resolveDockTab("time", true)).toBe("time");
    expect(resolveDockTab("indicators", true)).toBe("priceaction");
    expect(resolveDockTab("indicators", false)).toBe("priceaction");
    expect(resolveDockTab("flow", true)).toBe("flow");
  });
  it("sanitizer giữ nguyên cả hai id (không ghi đè hàng loạt)", () => {
    expect(sanitizeWorkspace({ dockTab: "time" }).dockTab).toBe("time");
    expect(sanitizeWorkspace({ dockTab: "backtest" }).dockTab).toBe("backtest");
    expect(sanitizeWorkspace({ dockTab: "la" }).dockTab).toBe(sanitizeWorkspace({}).dockTab);
  });
  it("bản kê parity: cờ tắt = PARITY_MANIFEST; cờ bật thay đúng một mục backtest bằng time", () => {
    expect(parityManifestFor(false)).toBe(PARITY_MANIFEST);
    const on = parityManifestFor(true);
    expect(on.length).toBe(PARITY_MANIFEST.length);
    expect(on.some((x) => x.id === "backtest")).toBe(false);
    expect(on.filter((x) => x.id === "time")).toHaveLength(1);
  });
});
