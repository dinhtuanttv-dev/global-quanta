// T-147 (Chart Pro C4): pane của bản thêm (st1…st6) + 👁 ẩn bản — trên biểu đồ giả có pane thật.
import { describe, expect, it, vi } from "vitest";

vi.mock("lightweight-charts-v5", () => {
  type Pane = { f: number; getHeight: () => number; getStretchFactor: () => number; setStretchFactor: (x: number) => void };
  const panes: Pane[] = [];
  const mkPane = (): Pane => { const p: Pane = { f: 1, getHeight: () => 100, getStretchFactor: () => p.f, setStretchFactor: (x) => { p.f = x; } }; return p; };
  const series = (idx: number, opts: Record<string, unknown> = {}) => {
    while (panes.length <= idx) panes.push(mkPane());
    const pane = panes[idx];
    const o: Record<string, unknown> = { color: "#000000", lineWidth: 1, lineStyle: 0, visible: true, ...opts };
    return { options: () => o, applyOptions: (x: Record<string, unknown>) => { Object.assign(o, x); }, setData: () => {}, update: () => {},
      createPriceLine: () => ({}), removePriceLine: () => {}, attachPrimitive: () => {}, priceScale: () => ({ applyOptions: () => {} }), priceToCoordinate: () => 0,
      getPane: () => ({ paneIndex: () => panes.indexOf(pane) }) };
  };
  const ts = { getVisibleLogicalRange: () => null, setVisibleLogicalRange: () => {}, getVisibleRange: () => null, setVisibleRange: () => {}, fitContent: () => {}, options: () => ({ rightOffset: 15 }), applyOptions: () => {} };
  return {
    LineStyle: { Solid: 0, Dotted: 1, Dashed: 2, LargeDashed: 3 }, CrosshairMode: { Normal: 0, MagnetOHLC: 3 }, PriceScaleMode: { Normal: 0 }, LastPriceAnimationMode: { Disabled: 0 },
    CandlestickSeries: "C", LineSeries: "L", HistogramSeries: "H", BaselineSeries: "B", AreaSeries: "A", BarSeries: "Bar",
    createSeriesMarkers: () => ({ setMarkers: () => {} }),
    createChart: () => ({ addSeries: (_k: string, o: Record<string, unknown>, idx = 0) => series(idx, o), removeSeries: () => {}, panes: () => panes, subscribeCrosshairMove: () => {},
      swapPanes: (a: number, b: number) => { [panes[a], panes[b]] = [panes[b], panes[a]]; },
      timeScale: () => ts, applyOptions: () => {}, paneSize: () => ({ width: 100, height: 100 }), takeScreenshot: () => null }),
  };
});

describe("TVChartManager — bản thêm (C4)", () => {
  it("pane bản thêm mang khoá st1, gỡ được (series rời danh sách); ẩn bản chỉ ẩn đường của bản đó; lớp phủ bản thêm theo nhóm st2", async () => {
    const { TVChartManager } = await import("../TVChartManager");
    const el = { clientWidth: 800, clientHeight: 400, dataset: {} as Record<string, string> } as unknown as HTMLElement;
    const bars = Array.from({ length: 5 }, (_, i) => ({ date: `2026-01-0${i + 1}`, open: 10, high: 11, low: 9, close: 10, volume: 100 }));
    const tv = new TVChartManager(el, bars);
    const dates = bars.map((b) => b.date);
    tv.setOscPane("stoch", { dates, lines: [{ values: [1, 2, 3, 4, 5], color: "#2962FF" }] });
    tv.setOscPane("st1", { dates, lines: [{ values: [1, 2, 3, 4, 5], color: "#FF9800" }] });
    tv.setOverlayLines("st2", [{ id: "line", color: "#E91E63", values: [1, 2, 3, 4, 5] }]);
    expect(tv.paneLayout().map((p) => p.kind)).toEqual(["price", "stoch", "st1"]);
    const keys = tv.styledSeries().map(([k]) => k);
    expect(keys).toEqual(expect.arrayContaining(["stoch.k", "st1.line", "st2.line"]));
    const vis = (k: string) => (tv.styledSeries().find(([x]) => x === k)![1].options() as { visible: boolean }).visible;
    tv.setHiddenStudies(["st1", "st2"]);
    expect([vis("st1.line"), vis("st2.line"), vis("stoch.k")]).toEqual([false, false, true]);
    tv.setHiddenStudies([]);
    expect([vis("st1.line"), vis("st2.line")]).toEqual([true, true]);
    tv.setOscPane("st1", null);
    expect(tv.styledSeries().map(([k]) => k)).not.toContain("st1.line");
  });
  it("T-151: đổi màu bản đang vẽ áp ngay (lớp phủ + pane), kể cả sau khi đã ẩn / hiện (restyle không ghi đè màu cũ)", async () => {
    const { TVChartManager } = await import("../TVChartManager");
    const el = { clientWidth: 800, clientHeight: 400, dataset: {} as Record<string, string> } as unknown as HTMLElement;
    const bars = Array.from({ length: 5 }, (_, i) => ({ date: `2026-01-0${i + 1}`, open: 10, high: 11, low: 9, close: 10, volume: 100 }));
    const tv = new TVChartManager(el, bars);
    const dates = bars.map((b) => b.date), v = [1, 2, 3, 4, 5];
    const color = (k: string) => (tv.styledSeries().find(([x]) => x === k)![1].options() as { color: string }).color;
    tv.setOverlayLines("st3", [{ id: "line", color: "#FF9800", values: v }]);
    tv.setOscPane("st4", { dates, lines: [{ values: v, color: "#00BCD4" }] });
    tv.setOverlayLines("st3", [{ id: "line", color: "#E91E63", values: v }]);
    tv.setOscPane("st4", { dates, lines: [{ values: v, color: "#8BC34A" }] });
    expect([color("st3.line"), color("st4.line")]).toEqual(["#E91E63", "#8BC34A"]);
    tv.setHiddenStudies(["st3"]); tv.setHiddenStudies([]);
    tv.setOverlayLines("st3", [{ id: "line", color: "#7E57C2", values: v }]);
    tv.setOscPane("st4", { dates, lines: [{ values: v, color: "#2962FF" }] });
    tv.setHiddenStudies(["st4"]); tv.setHiddenStudies([]);
    expect([color("st3.line"), color("st4.line")]).toEqual(["#7E57C2", "#2962FF"]);
  });
});
