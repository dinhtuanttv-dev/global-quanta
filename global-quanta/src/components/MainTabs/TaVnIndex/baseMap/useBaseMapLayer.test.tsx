// Lớp Nền giá chạy thật trong React với bộ vẽ giả: tắt thì không đụng vào chart, bật thì vẽ, tắt lại thì gỡ; không dựng lại vô hạn.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MRNA, PICTURE_DAY, upTo } from "../../../../lib/quant-core/base-map/testkit";
import type { TVChartManager } from "../../../../lib/ta-command-center/TVChartManager";
import { BM_PREFS_KEY } from "./baseMapPrefs";
import { useBaseMapLayer, useBmPrefs, type BaseMapLayer } from "./useBaseMapLayer";

const kqkd = vi.hoisted(() => ({ asked: [] as (string | null)[] }));
vi.mock("../../../../hooks/useKqkd", () => ({ useKqkdTicker: (t: string | null) => { kqkd.asked.push(t); return { data: null, error: null, isLoading: false }; } }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const bars = [...upTo(MRNA, PICTURE_DAY)], NO_MARKS = { marks: [] };
let root: ReturnType<typeof createRoot> | null = null, host: HTMLElement, out: BaseMapLayer, renders = 0;
const tv = { setOverlayLines: vi.fn(), visibleLogicalRange: () => ({ from: 0, to: 300 }), pricePaneSize: () => ({ width: 1200, height: 600 }), onVisibleRangeChange: vi.fn(() => () => {}) };
function Probe({ on, beside = false, replay = null }: { on: boolean; beside?: boolean; replay?: number | null }) {
  renders++;
  out = useBaseMapLayer({ on, state: useBmPrefs(), tv: tv as unknown as TVChartManager, ticker: "MRNA", isIndex: false, exchange: null, timeframe: "D", dailyBars: bars, chartBars: bars,
    priceBasis: "ADJUSTED_CUMULATIVE", dailyForming: false, replayIndex: replay, beside: beside ? NO_MARKS : null, compact: false });
  return <>{out.panel}{out.card}</>;
}
const show = async (props: Parameters<typeof Probe>[0]) => { await act(async () => { root!.render(<Probe {...props} />); }); await act(async () => { await vi.dynamicImportSettled(); }); };
beforeEach(() => { localStorage.clear(); tv.setOverlayLines.mockClear(); kqkd.asked.length = 0; renders = 0; host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

describe("useBaseMapLayer", () => {
  it("lớp tắt: không vẽ, không tải kết quả kinh doanh, không ghi bộ nhớ", async () => {
    await show({ on: false });
    expect([out.items.length, out.levels.length, out.rightBars, out.panel, out.card]).toEqual([0, 0, 0, null, null]);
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
    expect(JSON.parse(localStorage.getItem(BM_PREFS_KEY)!)).toMatchObject({ stageSource: "mtf3", layers: { stage: false } });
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
});
