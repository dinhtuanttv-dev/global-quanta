// @vitest-environment node
// T-238: lớp + tab dock "Nền giá" chỉ có khi cờ mtfBaseMap bật. Cờ tắt = y như main, kể cả khi bố cục đã lưu còn lớp / tab này.
import { describe, expect, it } from "vitest";
import { DEFAULT_LAYER_STATE } from "../../../../lib/ta-command-center/LayerManager";
import { DOCK_TABS, PRESETS, dockTabsFor, fullLayers, resolveDockTab, sanitizeWorkspace } from "./workspaceModel";

describe("lớp Nền giá theo cờ", () => {
  it("tab dock: cờ tắt giữ nguyên mảng của main; cờ bật thêm ngay sau Cấu trúc MTF", () => {
    expect(dockTabsFor(false)).toBe(DOCK_TABS);
    expect(dockTabsFor(false, false).some((t) => t.id === "basemap")).toBe(false);
    expect(dockTabsFor(true).some((t) => t.id === "basemap")).toBe(false);
    for (const time of [false, true]) {
      const on = dockTabsFor(time, true);
      expect(on.map((t) => t.id).slice(0, 3)).toEqual(["structure", "basemap", "elliott"]);
      expect(on.filter((t) => t.id !== "basemap")).toEqual([...dockTabsFor(time)]);
      expect(dockTabsFor(time, true)).toBe(on);
    }
  });
  it("tab đã lưu: cờ tắt đọc thành Cấu trúc MTF, không mất giá trị đã lưu", () => {
    expect(sanitizeWorkspace({ dockTab: "basemap" }).dockTab).toBe("basemap");
    expect(resolveDockTab("basemap")).toBe("structure");
    expect(resolveDockTab("basemap", true, true)).toBe("basemap");
  });
  it("lớp mặc định tắt, không nằm trong preset nào, đọc lại được từ bố cục đã lưu", () => {
    expect(DEFAULT_LAYER_STATE.baseMap).toBe(false);
    expect(PRESETS.some((p) => p.layers.includes("baseMap"))).toBe(false);
    expect(fullLayers(sanitizeWorkspace({ layers: { baseMap: true, structure: true } }).layers, DEFAULT_LAYER_STATE)).toMatchObject({ baseMap: true, structure: true });
  });
});
