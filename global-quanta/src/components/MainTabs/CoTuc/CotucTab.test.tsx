// T-277: trạng thái tải / lỗi của Bộ lọc, giá chưa khớp không thành −100%, mục Xếp hạng đã gỡ, nút hiện tất cả.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let ds: { data: unknown; error: string | null; isLoading: boolean; retry: () => void };
const retry = vi.fn();
const div = (o = {}) => ({ ttmCash: 1000, payments12m: 1, stockPct12m: 0, lastEx: "2026-03-01", lastCash: 1000, nextEx: null, nextCash: null, nextPay: null, nextRecord: null, agmNext: null, lastFy: 2025, lastFyCash: 1000, streak: 3, cagr3: null, cuts5: 0, years5: 3, history: [], ...o });
const row = (t: string, o = {}) => ({ t, name: t, sector: "Thép", price: 20000, trend: null, rsi14: 50, div: div(o), fund: null, ex: null, dq: null, fm: null });
vi.mock("../../../hooks/useCorpEvents", async (orig) => ({ ...(await orig<object>()), useDividendScreener: () => ds, useToOverview: () => ({ data: null, error: null, isLoading: false }), useFmLedger: () => null }));
vi.mock("../../../hooks/useBoardQuotes", () => ({ useBoardQuotes: () => ({ quotes: { TMB: { price: 0, changePct: -100 }, HPG: { price: 21000, changePct: 1.2 } }, flash: {}, now: 0 }) }));
vi.mock("../../../hooks/useDividendEvents", () => ({ useDividendEvents: () => ({ lifecycleEventsMap: {} }) }));
vi.mock("../../../hooks/useCotucUniverse", () => ({ useCotucUniverse: () => ({ rows: [] }) }));
vi.mock("../../../hooks/useBuyTimeline", () => ({ useBuyTimeline: () => ({ data: null }) }));
vi.mock("../../../hooks/useUniverseScores", () => ({ useUniverseScores: () => ({ universeStocks: [] }) }));
vi.mock("../../../hooks/useRealRsData", () => ({ useRealRsData: () => ({ realRsMap: {}, isRealRsLoading: false }) }));
vi.mock("../../../hooks/useScreenerPrefs", () => ({ useScreenerPrefs: () => ({ prefs: { schemaVersion: 1, screens: [], columns: {} }, loaded: true, update: () => {}, cloud: "idle", notice: null }) }));
vi.mock("./live/CotucScanStatusBar", () => ({ CotucScanStatusBar: () => null }));
const { default: CotucTab } = await import("./CotucTab");

describe("CotucTab — T-277", () => {
  let el: HTMLElement, root: Root;
  const q = (id: string) => el.querySelector(`[data-testid="${id}"]`);
  const render = async () => { await act(async () => { root.render(<CotucTab />); }); };
  beforeEach(() => { localStorage.setItem("gq.cotuc.view.v1", JSON.stringify({ view: "ranking", last: { cotuc: "ranking" } })); window.history.replaceState(null, "", "/"); el = document.createElement("div"); document.body.appendChild(el); root = createRoot(el); });
  afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ""; localStorage.clear(); });

  it("đang tải: không ghi '0 mã' hay KPI 0; đang nhớ mục Xếp hạng đã gỡ thì mở Bộ lọc", async () => {
    ds = { data: null, error: null, isLoading: true, retry }; await render();
    expect(q("screener-state")!.textContent).toContain("Đang tải"); expect(q("cotuc-kpis")!.textContent).toContain("…"); expect(q("cotuc-kpis")!.textContent).not.toMatch(/\b0\b(?! ngày)/);
    expect(el.textContent).not.toMatch(/0\s*\/\s*0 mã/);
    expect(q("cotuc-view-ranking")).toBeNull(); expect(q("cotuc-request")).toBeNull(); expect(el.querySelectorAll('[data-testid="screener-row"]')).toHaveLength(0);
  });
  it("lỗi: báo lỗi + thử lại", async () => {
    ds = { data: null, error: "HTTP 503", isLoading: false, retry }; await render();
    expect(q("screener-state")!.textContent).toContain("HTTP 503"); q("screener-state")!.querySelector("button")!.click(); expect(retry).toHaveBeenCalledTimes(1);
  });
  it("giá 0 (chưa khớp) không hiện −100%, dùng giá đóng cửa; mã không trả bị ẩn, bấm hiện tất cả", async () => {
    ds = { data: { asOf: {}, count: 3, rows: [row("TMB"), row("HPG"), row("NON", { ttmCash: 0, payments12m: 0, lastEx: null, lastCash: null })] }, error: null, isLoading: false, retry }; await render();
    const rows = () => [...el.querySelectorAll('[data-testid="screener-row"]')].map((r) => r.textContent ?? "");
    expect(rows()).toHaveLength(2); expect(rows().join()).not.toContain("100.00%"); expect(rows().find((r) => r.startsWith("HPG"))).toContain("+1.20%");
    expect(rows().find((r) => r.startsWith("TMB"))).toContain("5.0%");
    await act(async () => { (q("filter-show-all") as HTMLButtonElement).click(); }); expect(rows()).toHaveLength(3); expect(window.location.search).toBe("?onlyDividend12m=false");
  });
});
