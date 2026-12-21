// T-144 (Chart Pro C2): chú giải tương tác — 👁 ẩn / hiện, nhấp đúp mở cài đặt, rê chuột làm nổi đường; không có `live` -> y như trước.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import ChartLegend from "./ChartLegend";
import IndicatorPicker from "./IndicatorPicker";
import { DEFAULT_LAYER_STATE, type LayerKey } from "../../../../lib/ta-command-center/LayerManager";
import { DEFAULT_INDICATORS } from "./indicatorSettings";
import type { TVChartManager } from "../../../../lib/ta-command-center/TVChartManager";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.useRealTimers(); });

const bars = [{ date: "2026-01-02", open: 10, high: 11, low: 9, close: 10.5, volume: 100 }, { date: "2026-01-05", open: 10.5, high: 12, low: 10, close: 11, volume: 200 }];
const tv = { onCrosshair: () => () => {}, paneLayout: () => [{ index: 0, kind: "price", top: 0, height: 300 }, { index: 1, kind: "macd", top: 301, height: 100 }] } as unknown as TVChartManager;
const extras = () => [{ label: "EMA 21", color: "#2962FF", value: "10", group: "maSet" as LayerKey }];

function mount(live?: Parameters<typeof ChartLegend>[0]["live"], onSettings = vi.fn()) {
  vi.useFakeTimers();
  const el = document.createElement("div"); document.body.appendChild(el);
  root = createRoot(el);
  act(() => root!.render(<ChartLegend tv={tv} bars={bars} ticker="MBB" timeframe="D" layoutKey="x" onClosePane={() => {}} priceExtras={extras} onSettings={onSettings} live={live} />));
  act(() => { vi.advanceTimersByTime(100); });
  return document.body;
}
const q = (b: HTMLElement, s: string) => b.querySelector(s) as HTMLElement | null;

describe("T-144 — chú giải tương tác", () => {
  it("không có live (cờ tắt): không có 👁, dòng không nhận nhấp đúp", () => {
    const onSettings = vi.fn();
    const b = mount(undefined, onSettings);
    expect(q(b, "[data-testid=legend-eye-maSet]")).toBeNull();
    expect(q(b, "[data-testid=pane-eye-macd]")).toBeNull();
    act(() => { q(b, "[data-testid=legend-row-maSet]")!.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })); });
    expect(onSettings).not.toHaveBeenCalled();
    expect(q(b, "[data-testid=legend-row-maSet]")!.className).toBe("ws-legend-row");
  });
  it("có live: 👁 gọi ẩn / hiện, nhấp đúp mở cài đặt, rê chuột báo lớp, lớp ẩn bị mờ", () => {
    const live = { canHide: () => true, isHidden: (k: LayerKey) => k === "macd", onToggleVisible: vi.fn(), onHover: vi.fn() };
    const onSettings = vi.fn();
    const b = mount(live, onSettings);
    act(() => q(b, "[data-testid=legend-eye-maSet]")!.click());
    expect(live.onToggleVisible).toHaveBeenCalledWith("maSet");
    act(() => q(b, "[data-testid=pane-eye-macd]")!.click());
    expect(live.onToggleVisible).toHaveBeenLastCalledWith("macd");
    expect(q(b, "[data-testid=pane-eye-macd]")!.getAttribute("aria-pressed")).toBe("true");
    expect(q(b, "[data-testid=pane-title-macd]")!.className).toContain("is-hidden");
    expect(q(b, "[data-testid=legend-row-maSet]")!.className).not.toContain("is-hidden");
    act(() => { q(b, "[data-testid=legend-row-maSet]")!.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })); });
    expect(onSettings).toHaveBeenCalledWith("maSet");
    act(() => { q(b, "[data-testid=pane-title-macd]")!.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })); });
    expect(onSettings).toHaveBeenLastCalledWith("macd");
    act(() => { q(b, "[data-testid=legend-row-maSet]")!.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })); });
    expect(live.onHover).toHaveBeenCalledWith("maSet");
    act(() => { q(b, "[data-testid=legend-row-maSet]")!.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body })); });
    expect(live.onHover).toHaveBeenLastCalledWith(null);
  });
  it("hộp Chỉ báo: chỉ báo không có tham số (OBV) mở thẳng tab Kiểu dáng; có tham số (MACD) mở Đầu vào", () => {
    const settings = { value: DEFAULT_INDICATORS, onChange: () => {}, ticker: "MBB", anchor: null, onPickAnchor: () => {}, onClearAnchor: () => {} };
    const el = document.createElement("div"); document.body.appendChild(el);
    root = createRoot(el);
    const render = (focus: LayerKey) => act(() => root!.render(<IndicatorPicker open onClose={() => {}} state={DEFAULT_LAYER_STATE} onToggle={() => {}} settings={settings} focus={focus} plotStyle={{ styles: {}, onChange: () => {} }} />));
    render("obv");
    expect(q(document.body, "[data-testid=plot-style-form]")).not.toBeNull();
    render("macd");
    expect(q(document.body, "[data-testid=plot-style-form]")).toBeNull();
    expect(q(document.body, "[data-testid=picker-tab-inputs]")!.getAttribute("aria-selected")).toBe("true");
  });
});

describe("T-145 — nút pane (↑ ↓ ⤢ —)", () => {
  const tv3 = { onCrosshair: () => () => {}, paneLayout: () => [{ index: 0, kind: "price", top: 0, height: 300 }, { index: 1, kind: "macd", top: 301, height: 100 }, { index: 2, kind: "rsi", top: 402, height: 100 }] } as unknown as TVChartManager;
  const render = (paneTools?: Parameters<typeof ChartLegend>[0]["paneTools"]) => {
    vi.useFakeTimers();
    const el = document.createElement("div"); document.body.appendChild(el);
    root = createRoot(el);
    act(() => root!.render(<ChartLegend tv={tv3} bars={bars} ticker="MBB" timeframe="D" layoutKey="x" onClosePane={() => {}} paneTools={paneTools} />));
    act(() => { vi.advanceTimersByTime(100); });
    return document.body;
  };
  it("cờ tắt: không có nút pane", () => {
    const b = render();
    expect(q(b, "[data-testid=pane-up-macd]")).toBeNull();
    expect(q(b, "[data-testid=pane-max-rsi]")).toBeNull();
  });
  it("pane đầu không lên được, pane cuối không xuống được; bấm gọi đúng loại pane", () => {
    const t = { max: null, collapsed: ["macd" as const], onMove: vi.fn(), onToggleMax: vi.fn(), onToggleCollapse: vi.fn() };
    const b = render(t);
    expect((q(b, "[data-testid=pane-up-macd]") as HTMLButtonElement).disabled).toBe(true);
    expect((q(b, "[data-testid=pane-down-rsi]") as HTMLButtonElement).disabled).toBe(true);
    act(() => q(b, "[data-testid=pane-down-macd]")!.click());
    expect(t.onMove).toHaveBeenCalledWith("macd", 1);
    act(() => q(b, "[data-testid=pane-up-rsi]")!.click());
    expect(t.onMove).toHaveBeenLastCalledWith("rsi", -1);
    expect(q(b, "[data-testid=pane-max-rsi]")!.getAttribute("aria-pressed")).toBe("false");
    act(() => q(b, "[data-testid=pane-max-macd]")!.click());
    expect(t.onToggleMax).toHaveBeenCalledWith("macd");
    expect(q(b, "[data-testid=pane-collapse-macd]")!.getAttribute("aria-pressed")).toBe("true");
    act(() => q(b, "[data-testid=pane-collapse-rsi]")!.click());
    expect(t.onToggleCollapse).toHaveBeenCalledWith("rsi");
  });
});

describe("T-145 — đang phóng to", () => {
  it("chỉ còn tiêu đề pane được phóng to (ẩn OHLC + pane khác); Esc gọi khôi phục", () => {
    const tv3 = { onCrosshair: () => () => {}, paneLayout: () => [{ index: 0, kind: "price", top: 0, height: 30 }, { index: 1, kind: "macd", top: 31, height: 30 }, { index: 2, kind: "rsi", top: 62, height: 400 }] } as unknown as TVChartManager;
    const t = { max: "rsi" as const, collapsed: [], onMove: vi.fn(), onToggleMax: vi.fn(), onToggleCollapse: vi.fn() };
    vi.useFakeTimers();
    const el = document.createElement("div"); document.body.appendChild(el);
    root = createRoot(el);
    act(() => root!.render(<ChartLegend tv={tv3} bars={bars} ticker="MBB" timeframe="D" layoutKey="x" onClosePane={() => {}} paneTools={t} />));
    act(() => { vi.advanceTimersByTime(100); });
    expect(q(document.body, "[data-testid=ohlc-legend]")).toBeNull();
    expect(q(document.body, "[data-testid=pane-title-macd]")).toBeNull();
    expect(q(document.body, "[data-testid=pane-title-rsi]")).not.toBeNull();
    expect(q(document.body, "[data-testid=pane-max-rsi]")!.getAttribute("aria-pressed")).toBe("true");
    act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
    expect(t.onToggleMax).toHaveBeenCalledWith("rsi");
  });
});
