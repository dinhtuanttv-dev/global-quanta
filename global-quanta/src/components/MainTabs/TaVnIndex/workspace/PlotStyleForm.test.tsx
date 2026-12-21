// T-143 (Chart Pro C1): tab "Kiểu dáng" trong hộp Chỉ báo — chỉ có khi truyền plotStyle (cờ taIndicatorStyle); đổi kiểu -> ghi đè đúng khoá.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import IndicatorPicker from "./IndicatorPicker";
import { DEFAULT_LAYER_STATE } from "../../../../lib/ta-command-center/LayerManager";
import { DEFAULT_INDICATORS } from "./indicatorSettings";
import type { PlotStyles } from "../../../../lib/ta-command-center/chart/plotStyles";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });
const settings = { value: DEFAULT_INDICATORS, onChange: () => {}, ticker: "FPT", anchor: null, onPickAnchor: () => {}, onClearAnchor: () => {} };

function mount(plotStyle?: { styles: PlotStyles; onChange: (s: PlotStyles) => void }) {
  const el = document.createElement("div"); document.body.appendChild(el);
  root = createRoot(el);
  act(() => root!.render(<IndicatorPicker open onClose={() => {}} state={{ ...DEFAULT_LAYER_STATE, macd: true }} onToggle={() => {}} settings={settings} focus="macd" plotStyle={plotStyle} />));
  return document.body;
}
const q = (b: HTMLElement, s: string) => b.querySelector(s) as HTMLElement;

describe("T-143 — tab Kiểu dáng", () => {
  it("cờ tắt (không truyền plotStyle): không có tab, chỉ có tham số như trước", () => {
    const b = mount();
    expect(q(b, "[data-testid=picker-tab-style]")).toBeNull();
    expect(q(b, "[data-testid=plot-style-form]")).toBeNull();
  });
  it("đổi độ dày / ẩn đường / chọn màu -> onChange với ghi đè đúng khoá; Đặt lại xoá ghi đè của lớp", () => {
    const onChange = vi.fn();
    const b = mount({ styles: { "macd.signal": { width: 2 }, "rsi.line": { visible: false } }, onChange });
    act(() => q(b, "[data-testid=picker-tab-style]").click());
    expect(q(b, "[data-testid=plot-style-form]")).not.toBeNull();
    const width = q(b, '[data-testid="plot-width-macd.macd"]') as HTMLSelectElement;
    act(() => { width.value = "3"; width.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(onChange).toHaveBeenLastCalledWith({ "macd.signal": { width: 2 }, "macd.macd": { width: 3 }, "rsi.line": { visible: false } });
    act(() => q(b, '[data-testid="plot-visible-macd.signal"]').click());
    expect(onChange).toHaveBeenLastCalledWith({ "macd.signal": { width: 2, visible: false }, "rsi.line": { visible: false } });
    act(() => q(b, '[data-testid="plot-color-macd.macd"]').click());
    act(() => q(b, '[data-palette="#F23645"]').click());
    expect(onChange).toHaveBeenLastCalledWith({ "macd.signal": { width: 2 }, "macd.macd": { color: "#F23645" }, "rsi.line": { visible: false } });
    act(() => q(b, "[data-testid=plot-style-reset]").click());
    expect(onChange).toHaveBeenLastCalledWith({ "rsi.line": { visible: false } });
  });
});
