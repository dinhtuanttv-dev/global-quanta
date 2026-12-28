// T-308: pane "Thời điểm và sự kiện" không cao hơn nội dung — phần dư trả cho pane giá, không để khoảng trống dưới các làn.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LaneScene } from "./lanes";

const box = vi.hoisted(() => ({ h: 684, reset: () => {} }));
vi.mock("lightweight-charts-v5", () => {
  type Pane = { f: number; getHeight: () => number; getStretchFactor: () => number; setStretchFactor: (x: number) => void };
  const panes: Pane[] = []; box.reset = () => { panes.length = 0; };
  const mkPane = (): Pane => { const p: Pane = { f: 1, getHeight: () => (p.f / panes.reduce((a, q) => a + q.f, 0)) * (box.h - 26 - (panes.length - 1)), getStretchFactor: () => p.f, setStretchFactor: (x) => { p.f = x; } }; return p; };
  const series = (idx: number) => {
    while (panes.length <= idx) panes.push(mkPane());
    const pane = panes[idx];
    return { options: () => ({ color: "#000000", lineWidth: 1, lineStyle: 0, visible: true }), applyOptions: () => {}, setData: () => {}, update: () => {},
      createPriceLine: () => ({}), removePriceLine: () => {}, attachPrimitive: () => {}, priceScale: () => ({ applyOptions: () => {} }), priceToCoordinate: () => 0,
      getPane: () => ({ paneIndex: () => panes.indexOf(pane) }) };
  };
  const ts = { getVisibleLogicalRange: () => null, setVisibleLogicalRange: () => {}, getVisibleRange: () => null, setVisibleRange: () => {}, fitContent: () => {}, options: () => ({ rightOffset: 15 }), applyOptions: () => {}, height: () => 26 };
  return {
    LineStyle: { Solid: 0, Dotted: 1, Dashed: 2, LargeDashed: 3 }, CrosshairMode: { Normal: 0, MagnetOHLC: 3 }, PriceScaleMode: { Normal: 0 }, LastPriceAnimationMode: { Disabled: 0 },
    CandlestickSeries: "C", LineSeries: "L", HistogramSeries: "H", BaselineSeries: "B", AreaSeries: "A", BarSeries: "Bar",
    createSeriesMarkers: () => ({ setMarkers: () => {} }),
    createChart: () => ({ addSeries: (_k: string, _o: unknown, idx = 0) => series(idx), removeSeries: () => {}, panes: () => panes, subscribeCrosshairMove: () => {},
      swapPanes: (a: number, b: number) => { [panes[a], panes[b]] = [panes[b], panes[a]]; },
      timeScale: () => ts, applyOptions: () => {}, paneSize: () => ({ width: 100, height: 100 }), takeScreenshot: () => null, resize: (_w: number, h: number) => { box.h = h; } }),
  };
});


const scene = (x: Partial<LaneScene> = {}): LaneScene => ({ names: ["a", "b", "c"], now: 0, rights: [], bands: [], reported: [], halts: [], cells: [], bridge: null, held: null, sel: null, ticks: [], message: null, room: 15, shares: [], sector: { label: "Ngành", segs: [] }, v2: { clear: 0 }, ...x }) as unknown as LaneScene;
/** Tỷ lệ người dùng đã lưu, đo từ ảnh báo lỗi: pane làn cao khoảng 182 px. */
const SAVED = { timeEvents: 0.275, macd: 0.095, rsi: 0.095, volume: 0.095 };
async function make(s: LaneScene, saved: Record<string, number> = SAVED) {
  const { TVChartManager } = await import("../TVChartManager");
  const el = { get clientWidth() { return 1360; }, get clientHeight() { return box.h; }, dataset: {} } as unknown as HTMLElement;
  const bars = Array.from({ length: 5 }, (_, i) => ({ date: `2026-01-0${i + 1}`, open: 10, high: 11, low: 9, close: 10, volume: 100 }));
  const tv = new TVChartManager(el, bars); tv.applyPaneStretch(saved);
  tv.setVolumeVisible(true); tv.setRsiVisible(true); tv.setMacdPane(bars.map((b) => ({ date: b.date, macd: 1, signal: 0.5, hist: 0.5 }))); tv.setTimeLanes(s);
  const px = (k: string) => tv.paneLayout().find((p) => p.kind === k)!.height, chart = (tv as unknown as { chart: { panes: () => { getStretchFactor: () => number; setStretchFactor: (x: number) => void }[] } }).chart;
  return { tv, px, chart };
}
beforeEach(() => { box.h = 684; box.reset(); });

describe("pane làn vừa nội dung", () => {
  it("tỷ lệ đã lưu quá cao: pane co về đúng nội dung, phần dư sang pane giá, pane khác giữ nguyên", async () => {
    const old = await make(scene({ v2: null })), h0 = old.px("timeEvents"), p0 = old.px("price"), r0 = old.px("rsi"); expect(h0).toBeGreaterThan(175);
    box.reset(); const { px } = await make(scene());
    expect(px("timeEvents")).toBeCloseTo(145, 0); expect(px("price") - p0).toBeCloseTo(h0 - 145, 0); expect(px("rsi")).toBeCloseTo(r0, 1);
  });
  it("người dùng kéo cao hơn nội dung thì về mức vừa; kéo thấp hơn thì giữ", async () => {
    const { tv, px, chart } = await make(scene()), i = tv.paneLayout().find((p) => p.kind === "timeEvents")!.index, lane = chart.panes()[i], price = chart.panes()[0];
    const drag = (d: number) => { lane.setStretchFactor(lane.getStretchFactor() + d); price.setStretchFactor(price.getStretchFactor() - d); tv.fitLanes(); };
    drag(0.15); expect(px("timeEvents")).toBeCloseTo(145, 0); drag(-0.08); expect(px("timeEvents")).toBeLessThan(100);
  });
  it("kéo xong rồi lưu: lần xếp pane sau giữ tỷ lệ vừa kéo", async () => {
    const { tv, px, chart } = await make(scene(), {}), i = tv.paneLayout().find((p) => p.kind === "timeEvents")!.index; chart.panes()[i].setStretchFactor(0.2); chart.panes()[0].setStretchFactor(0.5); tv.fitLanes();
    const h = px("timeEvents"); tv.rememberStretch(tv.paneStretch()); tv.setPaneTools({ order: [], collapsed: [], max: null }); expect(px("timeEvents")).toBeCloseTo(h, 0); expect(h).toBeGreaterThan(100);
  });
  it("toàn màn hình rồi trở lại, và lưu nhiều lần, không làm pane co dần", async () => {
    const { tv, px } = await make(scene()), saved = tv.paneStretch().timeEvents; expect(saved).toBeCloseTo(0.275, 2);
    tv.resize(1360, 1050); expect(px("timeEvents")).toBeCloseTo(145, 0); expect(tv.paneStretch().timeEvents).toBe(saved);
    tv.resize(1360, 684); expect(px("timeEvents")).toBeCloseTo(145, 0); expect(tv.paneStretch().timeEvents).toBe(saved);
  });
  it("đổi số làn hoặc dải mùa vụ thì chiều cao theo nội dung mới", async () => {
    const { tv, px } = await make(scene()); tv.setTimeLanes(scene({ names: ["a", "b", null] })); expect(px("timeEvents")).toBeCloseTo(112, 0);
    tv.setTimeLanes(scene({ season: [] })); expect(px("timeEvents")).toBeCloseTo(150, 0);
  });
});
