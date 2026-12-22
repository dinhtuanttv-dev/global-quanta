// T-146 (Chart Pro C5a, cờ taToolbarV2): thanh trên gọn — ba chỉ số gộp một nút, dải KPI phiên gộp một nút, nút Cấu trúc MTF vào menu Lớp & pane.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../hooks/useSieuQuetScanner", () => ({ useSieuQuetScanner: () => ({ items: [] }) }));

import TickerSelector from "../TickerSelector";
import SessionKpiStrip, { SessionKpiButton } from "./SessionKpiStrip";
import { REVEAL } from "./parityManifest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom có thuộc tính popover nhưng không mở được popover gốc -> dùng nhánh dự phòng của Popover (hiện / ẩn bằng state).
delete (HTMLElement.prototype as unknown as { popover?: unknown }).popover;
let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });
const render = (node: React.ReactNode) => { const el = document.createElement("div"); document.body.appendChild(el); root = createRoot(el); act(() => root!.render(node)); return document.body; };
const bars = Array.from({ length: 30 }, (_, i) => ({ date: `2026-01-${String(i + 1).padStart(2, "0")}`, open: 100 + i, high: 103 + i, low: 98 + i, close: 101 + i, volume: 1000 + 10 * i }));

describe("T-146 — chỉ số gộp một nút", () => {
  it("cờ tắt: ba nút chỉ số như trước", () => {
    const b = render(<TickerSelector ticker="HDB" onChange={() => {}} />);
    expect(b.querySelectorAll(".ta-index-quick").length).toBe(3);
    expect(b.querySelector("[data-testid=index-menu-btn]")).toBeNull();
  });
  it("cờ bật: một nút, nhãn = chỉ số đang xem; chọn VN30 gọi onChange", () => {
    const onChange = vi.fn();
    const b = render(<TickerSelector ticker="VNINDEX" onChange={onChange} indexMenu />);
    expect(b.querySelectorAll(".ta-index-quick").length).toBe(0);
    expect(b.querySelector("[data-testid=index-menu-btn]")!.textContent).toContain("VN-Index");
    act(() => (b.querySelector("[data-testid=index-menu-btn]") as HTMLElement).click());
    act(() => (b.querySelector("[data-index=VN30]") as HTMLElement).click());
    expect(onChange).toHaveBeenCalledWith("VN30");
  });
  it("đang xem cổ phiếu: nhãn nút là 'Chỉ số'", () => {
    const b = render(<TickerSelector ticker="HDB" onChange={() => {}} indexMenu />);
    expect(b.querySelector("[data-testid=index-menu-btn]")!.textContent).toContain("Chỉ số");
  });
});

describe("T-146 — KPI phiên gộp một nút", () => {
  it("nút có cùng 3 chỉ số với dải cũ (cùng số liệu)", () => {
    const strip = render(<SessionKpiStrip bars={bars} timeframe="D" />);
    const cells = [...strip.querySelectorAll("[data-kpi]")].map((x) => [x.getAttribute("data-kpi"), x.querySelector(".ta-kpi-val")!.textContent]);
    act(() => root?.unmount()); document.body.innerHTML = "";
    const b = render(<SessionKpiButton bars={bars} timeframe="D" />);
    expect(b.querySelector("[data-testid=session-kpis-btn]")!.textContent).toContain("Phiên");
    act(() => (b.querySelector("[data-testid=session-kpis-btn]") as HTMLElement).click());
    const pop = [...b.querySelectorAll("[data-testid=session-kpis] [data-kpi]")].map((x) => [x.getAttribute("data-kpi"), x.querySelector(".k-val")!.textContent]);
    expect(pop).toEqual(cells);
    expect(pop.map((x) => x[0])).toEqual(["range", "vol", "atr"]);
  });
});

describe("T-146 — Cấu trúc MTF rời thanh trên", () => {
  it("thanh trên chỉ có structureBtn khi cờ tắt; menu Lớp & pane có structureBtn khi cờ bật; REVEAL mở được qua menu", () => {
    const src = readFileSync(path.resolve(process.cwd(), "src/components/MainTabs/TaVnIndex/TVChartPanel.tsx"), "utf8");
    expect(src).toContain("{!taToolbarV2 && structureBtn}");
    expect(src).toMatch(/\{taToolbarV2 && <div className="mb-2">\{structureBtn\}<\/div>\}\s*<LayerMenu/);
    expect(src.indexOf("const structureBtn = (")).toBeLessThan(src.indexOf("const layerPopover = layerState && ("));
    expect(REVEAL.some((r) => r.match.test("[data-testid=structure-open]") && r.by.docked?.[0]?.[0] === "[data-testid=layers-menu-btn]")).toBe(true);
  });
});
