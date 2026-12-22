// T-147 (Chart Pro C4): bản thêm — bố cục lưu được, hộp Chỉ báo có mục "Bản thêm" (chỉ khi có prop), chú giải / pane của bản đóng, ẩn, mở cài đặt đúng khoá.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import ChartLegend from "./ChartLegend";
import IndicatorPicker from "./IndicatorPicker";
import StudyForm from "./StudyForm";
import { DEFAULT_WORKSPACE, sanitizeWorkspace } from "./workspaceModel";
import { DEFAULT_LAYER_STATE } from "../../../../lib/ta-command-center/LayerManager";
import { DEFAULT_INDICATORS } from "./indicatorSettings";
import type { TVChartManager } from "../../../../lib/ta-command-center/TVChartManager";
import type { Study } from "../../../../lib/ta-command-center/chart/studies";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.useRealTimers(); });
const render = (node: React.ReactNode) => { const el = document.createElement("div"); document.body.appendChild(el); root = createRoot(el); act(() => root!.render(node)); return document.body; };
const q = (b: HTMLElement, s: string) => b.querySelector(s) as HTMLElement | null;

describe("workspaceModel — studies", () => {
  it("mặc định rỗng; đọc qua sanitizeStudies; pane bản thêm vào được paneOrder", () => {
    expect(DEFAULT_WORKSPACE.studies).toEqual([]);
    const w = sanitizeWorkspace({ studies: [{ id: "st1", type: "rsi", period: 7, color: "#FF9800" }, { id: "x", type: "rsi" }], paneOrder: ["st1", "st7", "rsi"] });
    expect(w.studies).toEqual([{ id: "st1", type: "rsi", period: 7, color: "#FF9800" }]);
    expect(w.paneOrder).toEqual(["st1", "rsi"]);
    expect(sanitizeWorkspace({}).studies).toEqual([]);
  });
});

describe("StudyForm", () => {
  it("thêm bản, đổi chu kỳ, xoá; đủ 6 bản -> nút thêm bị khoá", () => {
    let list: Study[] = [];
    const onChange = vi.fn((n: Study[]) => { list = n; });
    let b = render(<StudyForm type="rsi" list={list} onChange={onChange} />);
    act(() => q(b, "[data-testid=study-add]")!.click());
    expect(list).toMatchObject([{ id: "st1", type: "rsi", period: 21 }]);
    act(() => root!.render(<StudyForm type="rsi" list={list} onChange={onChange} />));
    const input = q(b, "[data-testid=study-period-st1]") as HTMLInputElement;
    act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "9"); input.dispatchEvent(new Event("input", { bubbles: true })); });
    expect(list[0].period).toBe(9);
    act(() => q(b, "[data-testid=study-remove-st1]")!.click());
    expect(list).toEqual([]);
    const six = Array.from({ length: 6 }, (_, i) => ({ id: `st${i + 1}`, type: "cci", period: 20, color: "#FF9800" })) as Study[];
    act(() => root!.unmount()); document.body.innerHTML = "";
    b = render(<StudyForm type="rsi" list={six} onChange={onChange} />);
    expect((q(b, "[data-testid=study-add]") as HTMLButtonElement).disabled).toBe(true);
  });
  it("hộp Chỉ báo: có prop studies -> mục Bản thêm ở RSI; không có prop -> không có (y như trước)", () => {
    const settings = { value: DEFAULT_INDICATORS, onChange: () => {}, ticker: "MBB", anchor: "", onPickAnchor: () => {}, onClearAnchor: () => {} };
    let b = render(<IndicatorPicker open onClose={() => {}} state={DEFAULT_LAYER_STATE} onToggle={() => {}} settings={settings} focus="rsi" />);
    expect(q(b, "[data-testid=study-form]")).toBeNull();
    act(() => root!.unmount()); document.body.innerHTML = "";
    b = render(<IndicatorPicker open onClose={() => {}} state={DEFAULT_LAYER_STATE} onToggle={() => {}} settings={settings} focus="rsi" studies={{ list: [], onChange: () => {} }} />);
    expect(q(b, "[data-testid=study-form]")).not.toBeNull();
    act(() => root!.unmount()); document.body.innerHTML = "";
    b = render(<IndicatorPicker open onClose={() => {}} state={DEFAULT_LAYER_STATE} onToggle={() => {}} settings={settings} focus="obv" studies={{ list: [], onChange: () => {} }} />);
    expect(q(b, "[data-testid=study-form]")).toBeNull();
  });
});

describe("ChartLegend — pane / dòng của bản thêm", () => {
  it("pane st1: tiêu đề theo bản, ✕ đóng đúng khoá st1, ⚙ mở cài đặt st1, 👁 ẩn st1; dòng lớp phủ st2 cũng vậy", () => {
    vi.useFakeTimers();
    const bars = [{ date: "2026-01-02", open: 10, high: 11, low: 9, close: 10.5, volume: 100 }];
    const tv = { onCrosshair: () => () => {}, paneLayout: () => [{ index: 0, kind: "price", top: 0, height: 300 }, { index: 1, kind: "st1", top: 301, height: 100 }] } as unknown as TVChartManager;
    const onClose = vi.fn(), onSettings = vi.fn();
    const live = { canHide: () => true, isHidden: () => false, onToggleVisible: vi.fn(), onHover: vi.fn() };
    const b = render(<ChartLegend tv={tv} bars={bars} ticker="MBB" timeframe="D" layoutKey="x" onClosePane={onClose} onSettings={onSettings} hasSettings={() => true} live={live}
      paneTitle={{ st1: "RSI 7" }} paneValue={(k) => (k === "st1" ? "55,1" : null)} priceExtras={() => [{ label: "EMA 34", color: "#E91E63", value: "10", group: "st2" }]} />);
    act(() => { vi.advanceTimersByTime(100); });
    const title = q(b, "[data-testid=pane-title-st1]")!;
    expect(title.textContent).toContain("RSI 7");
    expect(title.textContent).toContain("55,1");
    act(() => (title.querySelector("[aria-label='Đóng pane RSI 7']") as HTMLElement).click());
    expect(onClose).toHaveBeenCalledWith("st1");
    act(() => q(b, "[data-testid=pane-settings-st1]")!.click());
    expect(onSettings).toHaveBeenCalledWith("st1");
    act(() => q(b, "[data-testid=pane-eye-st1]")!.click());
    expect(live.onToggleVisible).toHaveBeenCalledWith("st1");
    act(() => q(b, "[data-testid=legend-eye-st2]")!.click());
    expect(live.onToggleVisible).toHaveBeenCalledWith("st2");
  });
});

describe("TVChartPanel — cờ taMultiStudy", () => {
  it("cờ tắt: không có bản nào được vẽ (NO_STUDIES), hộp Chỉ báo không nhận prop studies", () => {
    const src = readFileSync(path.resolve(process.cwd(), "src/components/MainTabs/TaVnIndex/TVChartPanel.tsx"), "utf8");
    expect(src).toContain("const studies = useMemo(() => (taMultiStudy ? (taStudiesV2 ? ws.studies : ws.studies.filter((s) => !V2_TYPES.includes(s.type))) : NO_STUDIES)");
    expect(src).toContain("studies={taMultiStudy ? { list: ws.studies, onChange: setStudies } : undefined}");
  });
});
