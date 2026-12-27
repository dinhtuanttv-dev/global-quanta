// Lớp Nền giá chạy thật trong React với bộ vẽ giả: tắt thì không đụng vào chart, bật thì vẽ, tắt lại thì gỡ; không dựng lại vô hạn.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MRNA, PICTURE_DAY, upTo } from "../../../../lib/quant-core/base-map/testkit";
import type { TVChartManager } from "../../../../lib/ta-command-center/TVChartManager";
import { BM_PREFS_KEY } from "./baseMapPrefs";
import { useBaseMapLayer, useBmPrefs, type BaseMapLayer } from "./useBaseMapLayer";

const summary = vi.hoisted(() => ({ asked: [] as boolean[] }));
vi.mock("../../../../hooks/useStructure", () => ({ useStructureSummary: (on: boolean) => { summary.asked.push(on); return { data: undefined, byTicker: new Map(), error: undefined, isLoading: false }; } }));
const kqkd = vi.hoisted(() => ({ asked: [] as (string | null)[] }));
vi.mock("../../../../hooks/useKqkd", () => ({ useKqkdTicker: (t: string | null) => { kqkd.asked.push(t); return { data: null, error: null, isLoading: false }; } }));
const corp = vi.hoisted(() => ({ asked: [] as (string | null)[] }));
vi.mock("../../../../hooks/useCorpEvents", () => ({ useCorpEventsTicker: (t: string | null) => { corp.asked.push(t); return null; } }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const bars = [...upTo(MRNA, PICTURE_DAY)], NO_MARKS = { marks: [] };
let view = { from: 0, to: 300 };
let root: ReturnType<typeof createRoot> | null = null, host: HTMLElement, out: BaseMapLayer, renders = 0;
const tv = { setLabelBlocks: vi.fn(), setOverlayLines: vi.fn(), setLabelRoom: vi.fn(), roomFor: vi.fn(() => 40), roomIn: vi.fn(() => 40), visibleLogicalRange: () => view, pricePaneSize: () => ({ width: 1200, height: 600 }), onVisibleRangeChange: vi.fn(() => () => {}) };
const NO_DATES: string[] = [];
function Probe({ on, beside = false, replay = null, steps, index = false, board }: { on: boolean; beside?: boolean; replay?: number | null; steps?: boolean; index?: boolean; board?: boolean }) {
  renders++;
  out = useBaseMapLayer({ on, state: useBmPrefs(), tv: tv as unknown as TVChartManager, ticker: index ? "VNINDEX" : "MRNA", isIndex: index, exchange: null, timeframe: "D", dailyBars: bars, chartBars: bars,
    priceBasis: "ADJUSTED_CUMULATIVE", dailyForming: false, replayIndex: replay, beside: beside ? NO_MARKS : null, compact: false, ...(steps == null ? {} : { steps: { on: steps, actions: NO_DATES, board } }) });
  return <>{out.panel}{out.card}</>;
}
const show = async (props: Parameters<typeof Probe>[0]) => { await act(async () => { root!.render(<Probe {...props} />); }); await act(async () => { await vi.dynamicImportSettled(); await new Promise((r) => requestAnimationFrame(() => r(null))); }); };
beforeEach(() => { localStorage.clear(); view = { from: 0, to: 300 }; corp.asked.length = 0; tv.setLabelRoom.mockClear(); tv.setOverlayLines.mockClear(); kqkd.asked.length = 0; renders = 0; host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

describe("useBaseMapLayer", () => {
  it("lớp tắt: không vẽ, không tải kết quả kinh doanh, không ghi bộ nhớ", async () => {
    await show({ on: false });
    expect([out.items.length, out.levels.length, out.rightBars, out.panel, out.card]).toEqual([0, 0, null, null, null]);
    expect(tv.setLabelRoom).not.toHaveBeenCalled();
    expect(corp.asked.every((t) => t === null)).toBe(true);
    expect(tv.setOverlayLines).not.toHaveBeenCalled();
    expect(kqkd.asked.every((t) => t === null)).toBe(true);
    expect(localStorage.getItem(BM_PREFS_KEY)).toBeNull();
  });
  it("bật: đủ lớp vẽ và bảng, giai đoạn theo MA150; tắt lại: gỡ đường trung bình", async () => {
    await show({ on: true });
    expect(out.items.some((x) => x.kind === "band")).toBe(true);
    expect(out.levels.map((l) => l.price).some((p) => Math.abs(p - 229.32) < 0.01)).toBe(true);
    expect(tv.setOverlayLines).toHaveBeenLastCalledWith("bm", expect.any(Array));
    expect(host.textContent).toContain("Nền 3 · 5 tuần · 32%");
    expect(host.querySelector('[data-bm-option="ma150"]')?.getAttribute("aria-pressed")).toBe("true");
    expect(renders).toBeLessThan(12);
    await show({ on: false });
    expect(tv.setOverlayLines).toHaveBeenLastCalledWith("bm", null);
  });
  it("đổi nguồn giai đoạn và tắt một lớp con: chart đổi theo, lựa chọn được nhớ", async () => {
    await show({ on: true });
    const first = JSON.stringify(out.items.filter((x) => x.kind === "band"));
    await act(async () => { host.querySelector<HTMLButtonElement>('[data-bm-option="mtf3"]')!.click(); });
    expect(JSON.stringify(out.items.filter((x) => x.kind === "band"))).not.toBe(first);
    await act(async () => { host.querySelector<HTMLButtonElement>('[data-bm-layer="stage"]')!.click(); });
    expect(out.items.some((x) => x.kind === "band")).toBe(false);
    expect(JSON.parse(localStorage.getItem(BM_PREFS_KEY)!)).toEqual({ stageSource: "mtf3", layers: { stage: false } }); // chỉ lưu phần khác mặc định
    await act(async () => { host.querySelector<HTMLButtonElement>('[data-testid="bm-reset-all"]')!.click(); });
    expect(JSON.parse(localStorage.getItem(BM_PREFS_KEY)!)).toEqual({});
    expect(out.items.some((x) => x.kind === "band")).toBe(true);
  });
  it("thẻ bên phải theo chỗ trống THẬT: kéo biểu đồ tới mức hết chỗ thì mức giá về bên trái, không biến mất", async () => {
    const n = bars.length, stop = () => out.items.find((x) => "label" in x && x.label?.text.startsWith("Cắt lỗ"))?.kind;
    view = { from: n - 200, to: n - 1 + 60 };
    await show({ on: true });
    expect([out.rightBars, stop()]).toEqual([40, "future"]);
    expect(tv.setLabelRoom).toHaveBeenLastCalledWith(160);
    view = { from: n - 300, to: n - 1 + 10 };
    await act(async () => { for (const [cb] of tv.onVisibleRangeChange.mock.calls as unknown as [() => void][]) cb(); });
    expect(stop()).toBe("text");
    view = { from: n - 200, to: n - 1 + 60 };
    await show({ on: true, replay: n - 40 });
    expect(out.items.some((x) => x.kind === "future")).toBe(false); // phát lại: không để thẻ che nến phía sau
    await show({ on: false });
    expect(tv.setLabelRoom).toHaveBeenLastCalledWith(0);
  });
  it("cùng Cấu trúc MTF: báo mức đang vẽ, bảng có dòng giải thích", async () => {
    await show({ on: true, beside: true });
    expect(out.drawn.stage).toBe(true);
    expect(out.drawn.prices.some((p) => Math.abs(p - 280.8) < 0.01)).toBe(true);
    expect(host.querySelector('[data-testid="bm-beside"]')).not.toBeNull();
    expect(renders).toBeLessThan(12);
  });
  it("phát lại: không vẽ gì sau phiên đang dừng, không có nhãn trục phải", async () => {
    await show({ on: true, replay: 600 });
    const last = bars[600].date, dates = out.items.flatMap((x) => ("t2" in x && x.t2 ? [x.t1, x.t2] : "t" in x ? [x.t] : []));
    expect(dates.length).toBeGreaterThan(0);
    expect(dates.every((d) => d <= last)).toBe(true);
    expect(out.levels).toEqual([]);
  });
  it("cờ thang 4 bước (T-258): tắt thì bảng và hình y như không có, không hỏi máy chủ; bật thì thẻ nằm trên phần còn lại", async () => {
    await show({ on: true });
    const html = host.innerHTML, items = JSON.stringify(out.items);
    await show({ on: true, steps: false });
    expect([host.innerHTML === html, JSON.stringify(out.items) === items]).toEqual([true, true]);
    expect(summary.asked.every((x) => x === false)).toBe(true);
    await show({ on: true, steps: true });
    const lead = host.querySelector('[data-testid="bm-lead"]')!;
    expect(lead.previousElementSibling!.className).toBe("bm-head");
    expect(lead.textContent).toContain("Thang 4 bước");
    expect(summary.asked[summary.asked.length - 1]).toBe(true);
    expect(JSON.parse(localStorage.getItem(BM_PREFS_KEY) ?? "{}")).toEqual({});
  });
  it("chỉ số (mã mặc định khi mở tab): nói rõ thang chỉ tính cho cổ phiếu thay vì im lặng; cờ tắt thì không có câu này", async () => {
    await show({ on: true, steps: true, index: true });
    expect(host.querySelector('[data-testid="bm-lead-index"]')!.textContent).toContain("Chọn một mã");
    expect(host.querySelector('[data-testid="bm-lead"]')).toBeNull();
    expect(summary.asked[summary.asked.length - 1]).toBe(false);
    await show({ on: true, steps: false, index: true });
    expect(host.querySelector('[data-testid="bm-lead-index"]')).toBeNull();
  });
  it("T-268: mở ở chỉ số với bố cục mới thì cũng là bố cục mới (có bản đồ, chi tiết gập), không rơi về bảng cũ", async () => {
    await show({ on: true, steps: true, index: true, board: true });
    for (let k = 0; k < 40 && !host.querySelector('[data-testid="bm-map"]'); k++) await act(async () => { await new Promise((r) => setTimeout(r, 25)); });
    expect(host.querySelector('[data-testid="bm-board"] [data-testid="bm-map"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="bm-fold-settings"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="bm-lead-index"]')!.textContent).toContain("Chọn một mã");
  });
});
