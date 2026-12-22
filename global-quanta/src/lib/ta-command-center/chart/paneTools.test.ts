// T-145 (Chart Pro C3): thứ tự pane, thu gọn, phóng to — trên biểu đồ giả có pane thật (thêm / đổi chỗ / hệ số co giãn).
import { describe, expect, it, vi } from "vitest";

vi.mock("lightweight-charts-v5", () => {
  type Pane = { f: number; getHeight: () => number; getStretchFactor: () => number; setStretchFactor: (x: number) => void };
  const panes: Pane[] = [];
  const mkPane = (): Pane => { const p: Pane = { f: 1, getHeight: () => 100, getStretchFactor: () => p.f, setStretchFactor: (x) => { p.f = x; } }; return p; };
  const series = (idx: number) => {
    while (panes.length <= idx) panes.push(mkPane());
    const pane = panes[idx];
    return { options: () => ({ color: "#000000", lineWidth: 1, lineStyle: 0, visible: true }), applyOptions: () => {}, setData: () => {}, update: () => {},
      createPriceLine: () => ({}), removePriceLine: () => {}, attachPrimitive: () => {}, priceScale: () => ({ applyOptions: () => {} }), priceToCoordinate: () => 0,
      getPane: () => ({ paneIndex: () => panes.indexOf(pane) }) };
  };
  const ts = { getVisibleLogicalRange: () => null, setVisibleLogicalRange: () => {}, getVisibleRange: () => null, setVisibleRange: () => {}, fitContent: () => {}, options: () => ({ rightOffset: 15 }), applyOptions: () => {} };
  return {
    LineStyle: { Solid: 0, Dotted: 1, Dashed: 2, LargeDashed: 3 }, CrosshairMode: { Normal: 0, MagnetOHLC: 3 }, PriceScaleMode: { Normal: 0 }, LastPriceAnimationMode: { Disabled: 0 },
    CandlestickSeries: "C", LineSeries: "L", HistogramSeries: "H", BaselineSeries: "B", AreaSeries: "A", BarSeries: "Bar",
    createSeriesMarkers: () => ({ setMarkers: () => {} }),
    createChart: () => ({ addSeries: (_k: string, _o: unknown, idx = 0) => series(idx), removeSeries: () => {}, panes: () => panes, subscribeCrosshairMove: () => {},
      swapPanes: (a: number, b: number) => { [panes[a], panes[b]] = [panes[b], panes[a]]; },
      timeScale: () => ts, applyOptions: () => {}, paneSize: () => ({ width: 100, height: 100 }), takeScreenshot: () => null }),
  };
});

describe("TVChartManager.setPaneTools", () => {
  it("đổi thứ tự theo order, thu gọn còn dải mỏng, phóng to một pane, tắt -> về bố cục mặc định", async () => {
    const { TVChartManager } = await import("../TVChartManager");
    const el = { clientWidth: 800, clientHeight: 400, dataset: {} as Record<string, string> } as unknown as HTMLElement;
    const bars = Array.from({ length: 5 }, (_, i) => ({ date: `2026-01-0${i + 1}`, open: 10, high: 11, low: 9, close: 10, volume: 100 }));
    const tv = new TVChartManager(el, bars);
    tv.setMacdPane(bars.map((b) => ({ date: b.date, macd: 1, signal: 0.5, hist: 0.5 })));
    tv.setRsiVisible(true);
    tv.setOscPane("stoch", { dates: bars.map((b) => b.date), lines: [{ values: [1, 2, 3, 4, 5], color: "#2962FF" }] });
    const kinds = () => tv.paneLayout().map((p) => p.kind);
    const factors = () => Object.fromEntries(tv.paneLayout().map((p) => [p.kind, Math.round((tv as unknown as { chart: { panes: () => { getStretchFactor: () => number }[] } }).chart.panes()[p.index].getStretchFactor() * 1000) / 1000]));
    expect(kinds()).toEqual(["price", "macd", "rsi", "stoch"]);
    const base = factors();
    // cờ tắt (null) khi chưa từng bật -> không đổi gì
    tv.setPaneTools(null);
    expect(kinds()).toEqual(["price", "macd", "rsi", "stoch"]);
    expect(factors()).toEqual(base);
    tv.setPaneTools({ order: ["stoch", "macd"], collapsed: [], max: null });
    expect(kinds()).toEqual(["price", "stoch", "macd", "rsi"]);
    tv.setPaneTools({ order: ["stoch", "macd"], collapsed: ["rsi"], max: null });
    const f1 = factors();
    expect(f1.rsi).toBeLessThan(f1.macd / 3);
    expect(f1.price).toBe(base.price);
    tv.setPaneTools({ order: ["stoch", "macd"], collapsed: ["rsi"], max: "macd" });
    const f2 = factors();
    expect(f2.macd).toBeGreaterThan(5 * (f2.price + f2.rsi + f2.stoch) / 3);
    expect(el.dataset.paneMax).toBe("macd");
    // pane thu gọn / phóng to không ghi đè tỷ lệ đã lưu
    expect(tv.paneStretch()).toEqual({});
    tv.setPaneTools({ order: ["stoch", "macd"], collapsed: ["rsi"], max: null });
    expect(Object.keys(tv.paneStretch()).sort()).toEqual(["macd", "stoch"]);
  });
});
