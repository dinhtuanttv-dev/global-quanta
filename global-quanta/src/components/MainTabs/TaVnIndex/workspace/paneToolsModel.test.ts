// T-145 (Chart Pro C3): bố cục máy / đám mây — paneOrder / paneCollapsed chỉ nhận loại pane có thật, không trùng.
import { describe, expect, it } from "vitest";
import { DEFAULT_WORKSPACE, sanitizeWorkspace } from "./workspaceModel";

describe("sanitizeWorkspace — paneOrder / paneCollapsed", () => {
  it("mặc định rỗng; giá trị lạ bị bỏ; trùng bị gộp", () => {
    expect(DEFAULT_WORKSPACE.paneOrder).toEqual([]);
    expect(DEFAULT_WORKSPACE.paneCollapsed).toEqual([]);
    const w = sanitizeWorkspace({ paneOrder: ["stoch", "macd", "stoch", "price", "x"], paneCollapsed: ["rsi", 3, "obv"] });
    expect(w.paneOrder).toEqual(["stoch", "macd"]);
    expect(w.paneCollapsed).toEqual(["rsi", "obv"]);
    expect(sanitizeWorkspace({ paneOrder: "macd" }).paneOrder).toEqual([]);
  });
});
