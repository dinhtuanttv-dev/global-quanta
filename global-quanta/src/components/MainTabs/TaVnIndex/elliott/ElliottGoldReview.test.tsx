// Elliott Pro v4 · EW0/EW1: trang duyệt nhãn chuẩn + phân tích dữ liệu lịch sử dài.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import gold from "../../../../lib/quant-core/elliott/gold/vnindex.gold.json";
import { parseElliottHistory } from "../../../../hooks/useElliottHistory";

const { setMarkers } = vi.hoisted(() => ({ setMarkers: vi.fn() }));
vi.mock("lightweight-charts-v5", () => ({
  createChart: () => ({ addSeries: () => ({ setData: vi.fn() }), applyOptions: vi.fn(), priceScale: () => ({ applyOptions: vi.fn() }), timeScale: () => ({ fitContent: vi.fn() }), remove: vi.fn() }),
  createSeriesMarkers: () => ({ setMarkers }),
  CandlestickSeries: {}, PriceScaleMode: { Normal: 0, Logarithmic: 1 },
}));
vi.mock("../../../../hooks/useElliottHistory", async (orig) => {
  const real = await orig<typeof import("../../../../hooks/useElliottHistory")>();
  const bars = [...gold.frames.W.pivots, ...gold.frames.D.pivots].map((p) => ({ date: p.date, open: p.price, high: p.price, low: p.price, close: p.price, volume: 1 }));
  return { ...real, useElliottHistory: () => ({ data: { symbol: "VNINDEX", tf: "W", asOf: "2026-12-03", fetchedAt: "", stale: false, sources: [{ source: "DNSE", from: "2000-07-28", to: "2017-08-23" }, { source: "VNDIRECT_FINFO", from: "2017-08-24", to: "2026-12-03" }], gaps: [], closeOnlyUntil: "2006-04-10", total: bars.length, bars }, error: undefined, isLoading: false, enabled: true }) };
});
globalThis.ResizeObserver ??= class { observe() {} disconnect() {} unobserve() {} } as unknown as typeof ResizeObserver;

import ElliottGoldReview from "./ElliottGoldReview";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const roots: ReturnType<typeof createRoot>[] = [];
async function render() {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  roots.push(root);
  await act(async () => { root.render(<ElliottGoldReview />); });
  return el;
}
const q = (el: HTMLElement, id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`);
afterEach(() => { act(() => { for (const r of roots.splice(0)) r.unmount(); }); document.body.innerHTML = ""; localStorage.clear(); setMarkers.mockClear(); });

describe("parseElliottHistory", () => {
  it("đổi cột -> nến; từ chối dữ liệu sai dạng", () => {
    const h = parseElliottHistory({ symbol: "VNINDEX", tf: "W", asOf: "2026-12-03", sources: [], gaps: [], closeOnlyUntil: null, total: 1, cols: ["date", "open", "high", "low", "close", "volume"], rows: [["2026-12-03", 1, 2, 0.5, 1.5, 10]] });
    expect(h.bars).toEqual([{ date: "2026-12-03", open: 1, high: 2, low: 0.5, close: 1.5, volume: 10 }]);
    expect(() => parseElliottHistory({ rows: [], cols: ["x"] })).toThrow(/không hợp lệ/);
    expect(() => parseElliottHistory(null)).toThrow();
  });
});

describe("ElliottGoldReview", () => {
  it("hiện nhãn khung Tuần, nguồn dữ liệu, kiểm luật sạch; chuyển sang khung Ngày", async () => {
    const el = await render();
    expect(el.querySelectorAll('[data-testid="elliott-gold-row"]').length).toBe(gold.frames.W.pivots.length);
    expect(q(el, "elliott-gold-rules")!.textContent).toContain("Không vi phạm");
    expect(q(el, "elliott-gold-provenance")!.textContent).toContain("DNSE 2000-07-28 → 2017-08-23");
    const last = setMarkers.mock.calls[setMarkers.mock.calls.length - 1][0] as { text: string }[];
    expect(last.some((m) => m.text.includes("III"))).toBe(true);
    expect(last.some((m) => m.text.includes("③"))).toBe(true);
    await act(async () => { q(el, "elliott-gold-tf-D")!.click(); });
    expect(el.querySelectorAll('[data-testid="elliott-gold-row"]').length).toBe(gold.frames.D.pivots.length);
  });

  it("sửa nhãn -> lưu trên máy, bật nút khôi phục; khôi phục -> về bản nháp", async () => {
    const el = await render();
    expect((q(el, "elliott-gold-reset") as HTMLButtonElement).disabled).toBe(true);
    const sel = el.querySelector<HTMLSelectElement>('[data-testid="elliott-gold-row"] select[aria-label="Sóng"]')!;
    await act(async () => { sel.value = "A"; sel.dispatchEvent(new Event("change", { bubbles: true })); });
    expect((q(el, "elliott-gold-reset") as HTMLButtonElement).disabled).toBe(false);
    expect(localStorage.getItem("gq.elliott.goldReview.v1")).toContain("\"label\":\"A\"");
    await act(async () => { q(el, "elliott-gold-reset")!.click(); });
    expect((q(el, "elliott-gold-reset") as HTMLButtonElement).disabled).toBe(true);
  });
});
