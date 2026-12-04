// Wyckoff Pro · WP0: trang duyệt nhãn chuẩn Wyckoff.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import gold from "../../../../lib/quant-core/wyckoffPro/gold/wp0.gold.json";
import type { WyGoldSet } from "../../../../lib/quant-core/wyckoffPro/eval/gold";

const G = gold as unknown as WyGoldSet;
const { setMarkers } = vi.hoisted(() => ({ setMarkers: vi.fn() }));
vi.mock("lightweight-charts-v5", () => ({
  createChart: () => ({ addSeries: () => ({ setData: vi.fn() }), removeSeries: vi.fn(), applyOptions: vi.fn(), priceScale: () => ({ applyOptions: vi.fn() }), timeScale: () => ({ fitContent: vi.fn(), setVisibleRange: vi.fn() }), remove: vi.fn() }),
  createSeriesMarkers: () => ({ setMarkers }),
  CandlestickSeries: {}, HistogramSeries: {}, LineSeries: {},
}));
vi.mock("../../../../hooks/useElliottHistory", async (orig) => {
  const real = await orig<typeof import("../../../../hooks/useElliottHistory")>();
  // Nến tại mọi ngày xuất hiện trong bản nháp (đủ để vẽ dấu sự kiện / mốc pha).
  const dates = [...new Set((gold as unknown as WyGoldSet).symbols.flatMap((s) => [s.frames.D, s.frames.W].flatMap((f) => f.structures.flatMap((x) => [x.start, ...x.phases.map((p) => p.from), ...x.events.map((e) => e.date)]))))].sort();
  const bars = dates.map((d) => ({ date: d, open: 10, high: 11, low: 9, close: 10.5, volume: 100 }));
  return { ...real, useElliottHistory: () => ({ data: { symbol: "VNINDEX", tf: "W", asOf: "2026-12-03", fetchedAt: "", stale: false, sources: [{ source: "VNDIRECT_ADJUSTED", from: "2013-01-02", to: "2026-12-03" }], gaps: [], closeOnlyUntil: null, total: bars.length, bars }, error: undefined, isLoading: false, enabled: true }) };
});
globalThis.ResizeObserver ??= class { observe() {} disconnect() {} unobserve() {} } as unknown as typeof ResizeObserver;

import WyckoffGoldReview from "./WyckoffGoldReview";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const roots: ReturnType<typeof createRoot>[] = [];
async function render() {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  roots.push(root);
  await act(async () => { root.render(<WyckoffGoldReview />); });
  return el;
}
const q = (el: HTMLElement, id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`);
afterEach(() => { act(() => { for (const r of roots.splice(0)) r.unmount(); }); document.body.innerHTML = ""; localStorage.clear(); setMarkers.mockClear(); });

describe("WP0 — bộ nhãn chuẩn đã khoá", () => {
  it("giai đoạn 1 = 10 mã × Ngày + Tuần, đã khoá đúng mã băm, không vi phạm tiêu chí", async () => {
    const { goldViolations } = await import("../../../../lib/quant-core/wyckoffPro/eval/gold");
    const { createHash } = await import("node:crypto");
    expect(G.stage).toBe(1);
    expect(G.status).toBe("approved");
    expect(createHash("sha256").update(JSON.stringify(G.symbols)).digest("hex")).toBe(G.sha256);
    expect(G.symbols.map((s) => s.symbol)).toHaveLength(10);
    for (const s of G.symbols) for (const f of [s.frames.D, s.frames.W]) {
      expect(goldViolations(f)).toEqual([]);
      expect(f.structures.length).toBeGreaterThan(0);
    }
  });
});

describe("WyckoffGoldReview", () => {
  it("hiện cấu trúc khung Tuần của mã đầu, vẽ dấu sự kiện + mốc pha; chuyển mã / khung", async () => {
    const el = await render();
    const first = G.symbols[0];
    expect(el.querySelectorAll('[data-testid="wyckoff-gold-structure"]').length).toBe(first.frames.W.structures.length);
    expect(q(el, "wyckoff-gold-rules")!.textContent).toContain("không vi phạm");
    const last = setMarkers.mock.calls[setMarkers.mock.calls.length - 1][0] as { text: string }[];
    expect(last.some((m) => m.text === "A")).toBe(true);
    expect(last.some((m) => m.text === "AR")).toBe(true);
    await act(async () => { q(el, "wyckoff-gold-tf-D")!.click(); });
    expect(el.querySelectorAll('[data-testid="wyckoff-gold-structure"]').length).toBe(first.frames.D.structures.length);
    const sel = q(el, "wyckoff-gold-symbol") as HTMLSelectElement;
    await act(async () => { sel.value = G.symbols[1].symbol; sel.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(el.querySelectorAll('[data-testid="wyckoff-gold-structure"]').length).toBe(G.symbols[1].frames.D.structures.length);
  });

  it("sửa cấu trúc -> lưu trên máy + bắt vi phạm ngay; khôi phục -> về bản nháp", async () => {
    const el = await render();
    expect((q(el, "wyckoff-gold-reset") as HTMLButtonElement).disabled).toBe(true);
    const sup = el.querySelector<HTMLInputElement>('[data-testid="wyckoff-gold-structure"] input[aria-label="Hỗ trợ"]')!;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    await act(async () => { setter.call(sup, "999999"); sup.dispatchEvent(new Event("input", { bubbles: true })); });
    expect(q(el, "wyckoff-gold-rules")!.textContent).toMatch(/hỗ trợ phải < kháng cự/);
    expect(localStorage.getItem("gq.wyckoff.goldReview.v1")).toContain("999999");
    expect((q(el, "wyckoff-gold-reset") as HTMLButtonElement).disabled).toBe(false);
    await act(async () => { q(el, "wyckoff-gold-reset")!.click(); });
    expect(q(el, "wyckoff-gold-rules")!.textContent).toContain("không vi phạm");
  });
});
