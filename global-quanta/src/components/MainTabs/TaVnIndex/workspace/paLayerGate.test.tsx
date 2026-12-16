// PA3: lớp Price Action chỉ có trong menu Lớp / hộp Chỉ báo khi FEATURE_PA_DOCK bật (TVChartPanel truyền hidden = {priceAction} khi tắt).
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import IndicatorPicker from "./IndicatorPicker";
import LayerMenu from "./LayerMenu";
import { DEFAULT_LAYER_STATE, type LayerKey } from "../../../../lib/ta-command-center/LayerManager";
import { DEFAULT_INDICATORS } from "./indicatorSettings";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

const OFF = new Set<LayerKey>(["priceAction"]);
const settings = { value: DEFAULT_INDICATORS, onChange: () => {}, ticker: "FPT", anchor: null, onPickAnchor: () => {}, onClearAnchor: () => {} };
function mount(node: React.ReactNode) {
  const el = document.createElement("div"); document.body.appendChild(el);
  root = createRoot(el);
  act(() => root!.render(node));
  return el;
}

describe("PA3 — công tắc lớp Price Action", () => {
  it("menu Lớp: có nút priceAction khi bật, không có khi tắt; các lớp khác giữ nguyên", () => {
    const on = mount(<LayerMenu state={DEFAULT_LAYER_STATE} onToggle={() => {}} />);
    const keysOn = [...on.querySelectorAll("[data-layer]")].map((x) => x.getAttribute("data-layer"));
    expect(keysOn).toContain("priceAction");
    act(() => root!.unmount()); root = null; document.body.innerHTML = "";
    const off = mount(<LayerMenu state={DEFAULT_LAYER_STATE} onToggle={() => {}} hidden={OFF} />);
    const keysOff = [...off.querySelectorAll("[data-layer]")].map((x) => x.getAttribute("data-layer"));
    expect(keysOff).not.toContain("priceAction");
    expect(keysOff).toEqual(keysOn.filter((k) => k !== "priceAction"));
  });

  it("hộp Chỉ báo: có mục priceAction khi bật, không có khi tắt", () => {
    const items = (el: HTMLElement) => [...document.body.querySelectorAll("[data-picker-item]")].map((x) => x.getAttribute("data-picker-item")).concat(
      [...el.querySelectorAll("[data-picker-item]")].map((x) => x.getAttribute("data-picker-item")));
    const on = mount(<IndicatorPicker open onClose={() => {}} state={DEFAULT_LAYER_STATE} onToggle={() => {}} settings={settings} />);
    expect(items(on)).toContain("priceAction");
    act(() => root!.unmount()); root = null; document.body.innerHTML = "";
    const off = mount(<IndicatorPicker open onClose={() => {}} state={DEFAULT_LAYER_STATE} onToggle={() => {}} settings={settings} hidden={OFF} />);
    const keys = items(off);
    expect(keys.length).toBeGreaterThan(10);
    expect(keys).not.toContain("priceAction");
  });

  it("mặc định tắt", () => {
    expect(DEFAULT_LAYER_STATE.priceAction).toBe(false);
  });
});
