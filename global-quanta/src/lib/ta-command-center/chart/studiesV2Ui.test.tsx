// T-150 (Chart Pro C6, cờ taStudiesV2): 10 loại bản mới — đọc dữ liệu, nhãn, neo kỳ, nối đúng hàm tính; hộp Chỉ báo chỉ hiện khi có prop; cờ tắt = y như C4.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { V2_TYPES, addStudy, computeStudy, isPaneStudy, resolveAnchor, sanitizeStudies, studyLabel, type Study } from "./studies";
import { donchian, fractals, keltner, pivotStandard, vwapAnchored } from "../detectors/studiesV2";
import IndicatorPicker from "../../../components/MainTabs/TaVnIndex/workspace/IndicatorPicker";
import StudyForm from "../../../components/MainTabs/TaVnIndex/workspace/StudyForm";
import { DEFAULT_LAYER_STATE } from "../LayerManager";
import { DEFAULT_INDICATORS } from "../../../components/MainTabs/TaVnIndex/workspace/indicatorSettings";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });
const render = (node: React.ReactNode) => { const el = document.createElement("div"); document.body.appendChild(el); root = createRoot(el); act(() => root!.render(node)); return document.body; };

const bars = Array.from({ length: 120 }, (_, i) => {
  const d = new Date(Date.UTC(2026, 0, 5) + i * 86_400_000).toISOString().slice(0, 10), c = 100 + Math.sin(i / 4) * 6 + i * 0.1;
  return { date: d, open: c, high: c + 2 + (i % 3), low: c - 2 - (i % 2), close: c, volume: 1000 + 13 * i };
});
const st = (o: Partial<Study>): Study => ({ id: "st1", type: "keltner", period: 20, color: "#FF9800", ...o });

describe("studies — 10 loại C6", () => {
  it("sanitize nhận loại mới, kẹp chu kỳ, neo lạ -> auto, Keltner có hệ số", () => {
    expect(sanitizeStudies([
      { id: "st1", type: "keltner", period: 999, mult: 9, color: "#123456" },
      { id: "st2", type: "vwap", period: 50, anchor: "Z" },
      { id: "st3", type: "pivot", anchor: "W" },
      { id: "st4", type: "fractals", period: 9 },
    ])).toEqual([
      { id: "st1", type: "keltner", period: 200, mult: 5, color: "#123456" },
      { id: "st2", type: "vwap", period: 1, anchor: "auto", color: "#E91E63" },
      { id: "st3", type: "pivot", period: 1, anchor: "W", color: "#00BCD4" },
      { id: "st4", type: "fractals", period: 5, color: "#8BC34A" },
    ]);
    for (const t of V2_TYPES) expect(addStudy([], t)).toHaveLength(1);
  });
  it("nhãn + pane / lớp phủ", () => {
    expect(studyLabel(st({ mult: 1.5 }))).toBe("KC 20 · 1,5");
    expect(studyLabel(st({ type: "vwap", anchor: "auto" }))).toBe("VWAP");
    expect(studyLabel(st({ type: "pivot", anchor: "M" }))).toBe("Pivot · Tháng");
    expect(["roc", "trix", "aroon", "ad"].every((t) => isPaneStudy(t as Study["type"]))).toBe(true);
    expect(["keltner", "donchian", "vwap", "pivot", "linreg", "fractals"].some((t) => isPaneStudy(t as Study["type"]))).toBe(false);
  });
  it("neo Tự động theo khung như TradingView", () => {
    const v = st({ type: "vwap", anchor: "auto" }), p = st({ type: "pivot", anchor: "auto" });
    expect([resolveAnchor(v, "15m"), resolveAnchor(v, "D"), resolveAnchor(v, "W"), resolveAnchor(v, "M")]).toEqual(["D", "W", "M", "Y"]);
    expect([resolveAnchor(p, "1H"), resolveAnchor(p, "D"), resolveAnchor(p, "W")]).toEqual(["D", "M", "Y"]);
    expect(resolveAnchor(st({ type: "vwap", anchor: "M" }), "15m")).toBe("M");
  });
  it("computeStudy gọi đúng hàm studiesV2 với tham số của bản", () => {
    const k = keltner(bars, 10, 1.5);
    expect(computeStudy(st({ period: 10, mult: 1.5 }), bars).lines.map((l) => l.values)).toEqual([k.upper, k.mid, k.lower]);
    const dc = donchian(bars, 30);
    expect(computeStudy(st({ type: "donchian", period: 30 }), bars).lines.map((l) => l.values)).toEqual([dc.upper, dc.mid, dc.lower]);
    expect(computeStudy(st({ type: "vwap", anchor: "auto" }), bars, "D").lines[0].values).toEqual(vwapAnchored(bars, "W"));
    expect(computeStudy(st({ type: "pivot", anchor: "auto" }), bars, "D").lines.find((l) => l.id === "p")!.values).toEqual(pivotStandard(bars, "M").p);
    const f = computeStudy(st({ type: "fractals", period: 2 }), bars);
    expect(f.lines.map((l) => l.style)).toEqual(["dots", "dots"]);
    expect(f.lines[0].values).toEqual(fractals(bars, 2).up);
    expect(computeStudy(st({ type: "ad" }), bars).format).toBe("volume");
  });
});

const pickerProps = { open: true, onClose: () => {}, state: DEFAULT_LAYER_STATE, onToggle: () => {}, settings: { value: DEFAULT_INDICATORS, onChange: () => {} } } as unknown as React.ComponentProps<typeof IndicatorPicker>;
describe("IndicatorPicker — studiesV2", () => {
  it("không có prop studiesV2 -> không có mục mới (y như C4)", () => {
    const b = render(<IndicatorPicker {...pickerProps} studies={{ list: [], onChange: () => {} }} />);
    expect(b.querySelectorAll("[data-picker-study]").length).toBe(0);
  });
  it("có prop -> 10 mục, tìm được theo từ khoá, chọn -> Thêm bản ra Keltner", () => {
    let list: Study[] = [];
    const onChange = vi.fn((n: Study[]) => { list = n; });
    const b = render(<IndicatorPicker {...pickerProps} studies={{ list, onChange }} studiesV2={{}} />);
    expect(b.querySelectorAll("[data-picker-study]").length).toBe(10);
    act(() => (b.querySelector("[data-picker-study=keltner]") as HTMLElement).click());
    act(() => (b.querySelector("[data-testid=study-add]") as HTMLElement).click());
    expect(list).toMatchObject([{ id: "st1", type: "keltner", period: 20, mult: 2 }]);
  });
  it("focus mở thẳng loại được chỉ định (⚙ trên chú giải)", () => {
    const b = render(<IndicatorPicker {...pickerProps} studies={{ list: [], onChange: () => {} }} studiesV2={{ focus: "aroon" }} />);
    expect(b.querySelector(".ws-picker-title")?.textContent).toBe("Aroon");
  });
});

describe("StudyForm — loại C6", () => {
  it("VWAP: không có ô chu kỳ, có chọn kỳ neo; Keltner có hệ số", () => {
    const onChange = vi.fn();
    let b = render(<StudyForm type="vwap" list={[st({ type: "vwap", period: 1, anchor: "auto" })]} onChange={onChange} />);
    expect(b.querySelector("[data-testid=study-period-st1]")).toBeNull();
    const sel = b.querySelector("[data-testid=study-anchor-st1]") as HTMLSelectElement;
    act(() => { sel.value = "M"; sel.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(onChange.mock.calls[0][0][0]).toMatchObject({ type: "vwap", anchor: "M" });
    act(() => root!.unmount()); root = null;
    b = render(<StudyForm type="keltner" list={[st({ mult: 2 })]} onChange={onChange} />);
    expect(b.querySelector("[data-testid=study-mult-st1]")).not.toBeNull();
  });
});

describe("TVChartPanel — cờ taStudiesV2", () => {
  it("cờ tắt: bản loại mới bị lọc khỏi chart; hộp Chỉ báo chỉ nhận studiesV2 khi cả hai cờ bật", () => {
    const src = readFileSync(path.resolve(__dirname, "../../../components/MainTabs/TaVnIndex/TVChartPanel.tsx"), "utf8");
    expect(src).toContain("taStudiesV2 ? ws.studies : ws.studies.filter((s) => !V2_TYPES.includes(s.type))");
    expect(src).toContain("studiesV2={taMultiStudy && taStudiesV2 ? { focus: pickerStudy } : undefined}");
  });
});
