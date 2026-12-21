// T-143 (Chart Pro C1): kiểu dáng chỉ báo — chuẩn hoá dữ liệu vào, ghi đè tối thiểu, áp lên series của biểu đồ.
import { describe, expect, it, vi } from "vitest";
import { PLOT_SPEC, patchPlotStyle, plotColor, resetLayerStyles, sanitizePlotStyles } from "./plotStyles";
import { TV_STYLE } from "./indicatorStyle";

// Biểu đồ giả: mỗi series nhớ options và lần applyOptions — đủ để kiểm TVChartManager mà không cần canvas.
const created: { kind: string; opts: Record<string, unknown>; applied: Record<string, unknown>[] }[] = [];
vi.mock("lightweight-charts-v5", () => {
  const LineStyle = { Solid: 0, Dotted: 1, Dashed: 2, LargeDashed: 3, SparseDotted: 4 };
  const series = (kind: string, opts: Record<string, unknown>) => {
    const rec = { kind, opts: { lineWidth: 3, lineStyle: 0, visible: true, ...opts }, applied: [] as Record<string, unknown>[] };
    created.push(rec);
    return {
      options: () => rec.opts, applyOptions: (o: Record<string, unknown>) => { rec.applied.push(o); Object.assign(rec.opts, o); },
      setData: () => {}, update: () => {}, createPriceLine: () => ({}), removePriceLine: () => {}, attachPrimitive: () => {},
      getPane: () => ({ paneIndex: () => 1 }), priceScale: () => ({ applyOptions: () => {} }), priceToCoordinate: () => 0,
    };
  };
  const pane = { getHeight: () => 100, getStretchFactor: () => 1, setStretchFactor: () => {} };
  const ts = { getVisibleLogicalRange: () => null, setVisibleLogicalRange: () => {}, getVisibleRange: () => null, setVisibleRange: () => {}, fitContent: () => {}, options: () => ({ rightOffset: 15 }), applyOptions: () => {} };
  return {
    LineStyle, CrosshairMode: { Normal: 0, MagnetOHLC: 3 }, PriceScaleMode: { Normal: 0, Logarithmic: 1, Percentage: 2, IndexedTo100: 3 }, LastPriceAnimationMode: { Disabled: 0 },
    CandlestickSeries: "Candlestick", LineSeries: "Line", HistogramSeries: "Histogram", BaselineSeries: "Baseline", AreaSeries: "Area", BarSeries: "Bar",
    createSeriesMarkers: () => ({ setMarkers: () => {} }),
    createChart: () => ({ addSeries: (k: string, o: Record<string, unknown>) => series(k, o), removeSeries: () => {}, panes: () => [pane, pane], subscribeCrosshairMove: () => {},
      timeScale: () => ts, applyOptions: () => {}, paneSize: () => ({ width: 100, height: 100 }), takeScreenshot: () => null }),
  };
});

describe("sanitizePlotStyles", () => {
  it("chỉ nhận khoá đã biết và giá trị hợp lệ", () => {
    expect(sanitizePlotStyles({
      "rsi.line": { color: "#ff0000", width: 3, dash: "dashed", visible: false },
      "rsi.nope": { color: "#ff0000" }, "elliottV4.label": { color: "#ff0000" },
      "macd.macd": { color: "red", width: 9, dash: "wavy", visible: "no" },
      "maSet.ema21": { width: 2 },
    })).toEqual({ "rsi.line": { color: "#FF0000", width: 3, dash: "dashed", visible: false }, "maSet.ema21": { width: 2 } });
    expect(sanitizePlotStyles(null)).toEqual({});
    expect(sanitizePlotStyles([1, 2])).toEqual({});
  });
});

describe("patchPlotStyle / resetLayerStyles", () => {
  it("giá trị trùng mặc định bị bỏ khỏi ghi đè; về mặc định hết -> xoá khoá", () => {
    let s = patchPlotStyle({}, "rsi.line", { color: "#FF0000", width: 2 });
    expect(s).toEqual({ "rsi.line": { color: "#FF0000", width: 2 } });
    s = patchPlotStyle(s, "rsi.line", { color: TV_STYLE.rsi.line, width: 1 });
    expect(s).toEqual({});
    expect(patchPlotStyle({}, "rsi.line", { dash: "solid", visible: true })).toEqual({});
    expect(patchPlotStyle({}, "khong.co", { color: "#FF0000" })).toEqual({});
  });
  it("đặt lại một lớp không đụng lớp khác", () => {
    const s = { "macd.macd": { color: "#FF0000" }, "macd.signal": { width: 2 as const }, "rsi.line": { visible: false } };
    expect(resetLayerStyles(s, "macd")).toEqual({ "rsi.line": { visible: false } });
  });
  it("plotColor: ghi đè thắng, không có -> mặc định", () => {
    expect(plotColor({ "rsi.line": { color: "#123456" } }, "rsi.line", "#000000")).toBe("#123456");
    expect(plotColor(null, "rsi.line", "#000000")).toBe("#000000");
  });
  it("mọi màu mặc định trong PLOT_SPEC là #RRGGBB (ô chọn màu cần dạng này)", () => {
    for (const ps of Object.values(PLOT_SPEC)) for (const p of ps) expect(p.color, p.key).toMatch(/^#[0-9a-fA-F]{6}$/);
  });
});

describe("TVChartManager.setPlotStyles", () => {
  it("không có ghi đè -> không gọi applyOptions nào (chart y như trước); có ghi đè -> đổi đúng đường; gỡ ghi đè -> về mặc định", async () => {
    const { TVChartManager } = await import("../TVChartManager");
    const el = { clientWidth: 800, clientHeight: 400, dataset: {} } as unknown as HTMLElement;
    const bars = Array.from({ length: 5 }, (_, i) => ({ date: `2026-01-0${i + 1}`, open: 10, high: 11, low: 9, close: 10, volume: 100 }));
    const tv = new TVChartManager(el, bars);
    tv.setMacdPane(bars.map((b) => ({ date: b.date, macd: 1, signal: 0.5, hist: 0.5 })));
    tv.setPlotStyles({});
    const lines = created.filter((c) => c.kind === "Line");
    expect(lines.length).toBe(2);
    expect(lines.every((l) => l.applied.length === 0)).toBe(true);
    const [macd, signal] = lines;
    tv.setPlotStyles({ "macd.macd": { color: "#FF0000", width: 3, dash: "dotted" }, "macd.signal": { visible: false } });
    expect(macd.opts).toMatchObject({ color: "#FF0000", lineWidth: 3, lineStyle: 1 });
    expect(signal.opts).toMatchObject({ color: TV_STYLE.macd.signal, visible: false });
    tv.setPlotStyles({});
    expect(macd.opts).toMatchObject({ color: TV_STYLE.macd.macd, lineWidth: 1, lineStyle: 0 });
    expect(signal.opts.visible).toBe(true);
    // Pane tạo SAU khi đã có ghi đè cũng nhận kiểu dáng ngay.
    tv.setPlotStyles({ "rsi.line": { color: "#00FF00" } });
    tv.setRsiVisible(true);
    const rsi = created.filter((c) => c.kind === "Line").slice(-1)[0];
    expect(rsi.opts.color).toBe("#00FF00");
    // C2: rê chuột lên chú giải MACD -> 2 đường MACD dày thêm 1px, RSI không đổi; rời chuột -> về như cũ.
    tv.highlightLayer("macd");
    expect([macd.opts.lineWidth, signal.opts.lineWidth, rsi.opts.lineWidth]).toEqual([2, 2, 1]);
    tv.highlightLayer(null);
    expect([macd.opts.lineWidth, signal.opts.lineWidth, rsi.opts.lineWidth]).toEqual([1, 1, 1]);
  });
});
