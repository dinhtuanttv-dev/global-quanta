// PA5: lớp Price Action luôn có trong menu Lớp và hộp Chỉ báo (bỏ công tắc FEATURE_PA_DOCK); mặc định vẫn tắt.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import IndicatorPicker from "./IndicatorPicker";
import LayerMenu from "./LayerMenu";
import { DEFAULT_LAYER_STATE } from "../../../../lib/ta-command-center/LayerManager";
import { DEFAULT_INDICATORS } from "./indicatorSettings";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

const settings = { value: DEFAULT_INDICATORS, onChange: () => {}, ticker: "FPT", anchor: null, onPickAnchor: () => {}, onClearAnchor: () => {} };
function mount(node: React.ReactNode) {
  const el = document.createElement("div"); document.body.appendChild(el);
  root = createRoot(el);
  act(() => root!.render(node));
  return el;
}

describe("PA5 — lớp Price Action không còn sau công tắc", () => {
  it("menu Lớp có nút priceAction", () => {
    const el = mount(<LayerMenu state={DEFAULT_LAYER_STATE} onToggle={() => {}} />);
    const keys = [...el.querySelectorAll("[data-layer]")].map((x) => x.getAttribute("data-layer"));
    expect(keys).toContain("priceAction");
  });

  it("hộp Chỉ báo có mục priceAction", () => {
    mount(<IndicatorPicker open onClose={() => {}} state={DEFAULT_LAYER_STATE} onToggle={() => {}} settings={settings} />);
    const keys = [...document.body.querySelectorAll("[data-picker-item]")].map((x) => x.getAttribute("data-picker-item"));
    expect(keys.length).toBeGreaterThan(10);
    expect(keys).toContain("priceAction");
  });

  it("T-238: Nền giá chỉ có trong hai danh sách khi cờ bật", () => {
    for (const on of [false, true]) {
      const el = mount(<><LayerMenu state={DEFAULT_LAYER_STATE} onToggle={() => {}} baseMap={on} /><IndicatorPicker open onClose={() => {}} state={DEFAULT_LAYER_STATE} onToggle={() => {}} settings={settings} baseMap={on} /></>);
      expect(el.querySelectorAll('[data-layer="baseMap"]').length).toBe(on ? 1 : 0);
      expect(document.body.querySelectorAll('[data-picker-item="baseMap"]').length).toBe(on ? 1 : 0);
      act(() => root!.unmount()); root = null; document.body.innerHTML = "";
    }
  });

  it("mặc định tắt", () => {
    expect(DEFAULT_LAYER_STATE.priceAction).toBe(false);
  });
});
