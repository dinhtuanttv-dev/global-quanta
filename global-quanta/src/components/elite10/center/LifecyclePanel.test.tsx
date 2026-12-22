// T-190 R3: công tắc kiểu sơ đồ — mặc định kiểu cũ (như main), bật thì nhớ trên trình duyệt.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "../../../test/rtl-lite";
import fx from "../../../lib/elite10/__fixtures__/lifecycle-2026-12-04.json";
import type { EliteDecision } from "../../../lib/elite10/decisionTypes";
import type { HistSessionLite, WatchLogEntry } from "../../../lib/elite10/cockpit";
import { resolveLifecycle } from "../../../lib/elite10/lifecycle";
import LifecyclePanel, { ROUTER_KEY } from "./LifecyclePanel";

const lc = resolveLifecycle(fx.d04 as unknown as EliteDecision);
const log = fx.log as WatchLogEntry[], hist = fx.history.sessions as unknown as HistSessionLite[];
const mount = () => render(<LifecyclePanel lc={lc} sessions={hist} log={log} highlight={new Set()} today={new Set()} onOpenTicker={() => {}} />);
beforeEach(() => window.localStorage.removeItem(ROUTER_KEY));
afterEach(() => { cleanup(); window.localStorage.removeItem(ROUTER_KEY); });

describe("LifecyclePanel", () => {
  it("mặc định: kiểu cũ, không có kiểu mới", () => {
    mount();
    expect(screen.getByTestId("lifecycle-panel").getAttribute("data-view")).toBe("graph");
    expect(screen.getByTestId("cockpit-map")).toBeTruthy();
    expect(screen.queryByTestId("router-map")).toBeNull();
    expect(screen.getByTestId("lifecycle-switch").textContent).toMatch(/kiểu mới/);
  });
  it("bấm nút: sang kiểu mới và ghi nhớ; bấm lại: về kiểu cũ và ghi nhớ", () => {
    mount();
    fireEvent.click(screen.getByTestId("lifecycle-switch"));
    expect(screen.getByTestId("router-map")).toBeTruthy();
    expect(screen.queryByTestId("cockpit-map")).toBeNull();
    expect(window.localStorage.getItem(ROUTER_KEY)).toBe("1");
    fireEvent.click(screen.getByTestId("lifecycle-switch"));
    expect(screen.getByTestId("cockpit-map")).toBeTruthy();
    expect(window.localStorage.getItem(ROUTER_KEY)).toBe("0");
  });
  it("lần mở sau đọc lại lựa chọn đã lưu", () => {
    window.localStorage.setItem(ROUTER_KEY, "1");
    mount();
    expect(screen.getByTestId("lifecycle-panel").getAttribute("data-view")).toBe("router");
    expect(screen.getByTestId("lifecycle-switch").textContent).toMatch(/Về kiểu cũ/);
  });
});
