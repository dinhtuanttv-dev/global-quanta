// PR-2 tinh chỉnh bảng giá (18/12/2026): rổ Danh mục không còn thanh 2 hàng + dải chip mã; quản lý danh mục ở nút ▾, ghim / ghi chú ở sao.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { SWRConfig } from "swr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SieuQuetStockItem } from "../../../hooks/useSieuQuetScanner";
import { resetWatchlistsForTest, watchlistActions, watchlistStore } from "../../../hooks/useWatchlists";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const item = (ticker: string, smartScore: number): SieuQuetStockItem => ({
  ticker, companyName: null, sector: "Ngân hàng", price: 10_000, changePct: 0, faScore: 50, taScore: 50, eventImpactScore: 0, smartScore,
  rsRating: 50, riskAdjustedMomentum: 0, riskRewardRatio: 1, trendTag: "Up-Trend", qualityTag: null, confluenceStatusCode: null,
  confluenceStatusLabel: null, confluenceBoost: 0, confluenceReasonCodes: [], breakoutBoostBadge: false, piotroskiFScore: 6, fScoreMax: 9,
  foreignNetBuyFlag: false, computedAt: "2026-12-17", industry: "Ngân hàng", sectorGroup: "Tài chính",
});

const h = vi.hoisted(() => ({
  items: [] as SieuQuetStockItem[],
  sync: { mode: "synced" as const, at: "2026-12-18T02:30:00.000Z", error: null as string | null },
  store: { selectedTicker: null as string | null, selectTicker: (_t: string) => {}, scannerFocus: null, scanSectorFocus: null },
}));
vi.mock("../../../store/useAppStore", () => ({ useAppStore: (sel: (s: typeof h.store) => unknown) => sel(h.store) }));
vi.mock("../../../hooks/useSieuQuetScanner", () => ({
  useSieuQuetScanner: () => ({ indexState: null, items: h.items, isLoading: false, error: null, dataAsOf: "2026-12-17", generatedAt: null, usedSource: "gateway", universeSize: h.items.length, validation: null }),
}));
vi.mock("../../../hooks/useSectorRotation", () => ({ useSectorLadder: () => ({ data: null }) }));
vi.mock("../../../hooks/useMarketQuotesStream", () => ({ useMarketQuotesStream: () => ({ quotes: {}, enabled: true }) }));
vi.mock("../../../hooks/useBoardQuotes", () => ({ useBoardQuotes: () => ({ quotes: {}, flash: {}, now: 0 }) }));
vi.mock("./VnIndexBand", () => ({ default: () => null }));
vi.mock("../../../services/marketDataClient", async (orig) => ({ ...(await orig<typeof import("../../../services/marketDataClient")>()), isMarketGatewayEnabled: () => true }));
vi.mock("../../../lib/watchlistSync", async (orig) => ({ ...(await orig<typeof import("../../../lib/watchlistSync")>()), watchlistSyncStatus: { get: () => h.sync, subscribe: () => () => {} } }));
vi.mock("./VolumeAnalysisPanel", () => ({ default: ({ symbol }: { symbol: string }) => <div data-testid={`vol-${symbol}`} /> }));

import SieuQuetAiTab from "./SieuQuetAiTab";

const filters = { industries: new Set<string>(), setIndustries: () => {}, sectorScope: null, setSectorScope: () => {}, pickSector: () => {} };
const ref = () => ({ current: null as number | null });
const roots: ReturnType<typeof createRoot>[] = [];

async function render(mode: "board" | "scanner", basket: "ALL" | "WATCHLIST" = "ALL") {
  window.localStorage.setItem("gq.scannerMode", mode);
  window.localStorage.setItem("gq.scannerBasket", basket);
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  roots.push(root);
  await act(async () => {
    root.render(<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}><SieuQuetAiTab filters={filters} onOpenMarket={() => {}} handledFocus={ref()} handledSector={ref()} /></SWRConfig>);
  });
  return el;
}
const click = (el: Element | null) => act(async () => { (el as HTMLElement).click(); });
const active = () => watchlistStore.get().lists.find((l) => l.id === watchlistStore.get().activeId)!;
/** Danh mục mẫu: FPT · HPG · VCB, ghim VCB, ghi chú cho FPT. */
function seed() {
  watchlistActions.add(["FPT", "HPG", "VCB"]);
  watchlistActions.togglePin("VCB");
  watchlistActions.setNote("FPT", "Chờ KQKD quý 4");
}

// PR-2 tinh chỉnh bảng giá (18/12/2026): bỏ dải chip mã + gom quản lý danh mục vào nút ▾ cạnh ★ Danh mục.
describe("PR-2 — rổ Danh mục gọn: không dải chip, menu ▾, chấm ở sao", () => {
  beforeEach(() => { h.items = [item("FPT", 80), item("HPG", 70), item("VCB", 60), item("SSI", 50)]; });
  afterEach(() => {
    act(() => { roots.splice(0).forEach((r) => r.unmount()); });
    window.localStorage.clear(); resetWatchlistsForTest(); document.body.innerHTML = "";
  });

  for (const mode of ["board", "scanner"] as const) {
    it(`${mode}: không còn thanh danh mục / dải chip; số mã chỉ hiện một lần; nút rổ mang tên danh mục`, async () => {
      seed();
      const el = await render(mode, "WATCHLIST");
      expect(el.querySelector('[data-testid="watchlist-bar"]')).toBeNull();
      expect(el.querySelector(".wl-chip")).toBeNull();
      expect(el.querySelector('[data-testid="scan-count"]')!.textContent).toBe("3 mã");
      expect(el.querySelector('[data-testid="basket-watchlist"]')!.textContent).toBe(`★ ${active().name}`);
      expect(el.querySelector('[data-testid="basket-summary"]')!.textContent).not.toContain("3 mã");
      expect(el.querySelector('[data-testid="basket-summary"]')!.textContent).not.toContain(active().name);
    });

    it(`${mode}: sao của dòng mang chấm ghim / ghi chú, đọc màn hình nghe được, rê chuột thấy ghi chú`, async () => {
      seed(); // ghim VCB, ghi chú FPT
      const el = await render(mode, "WATCHLIST");
      expect(el.querySelector('[data-testid="star-pin-VCB"]')).not.toBeNull();
      expect(el.querySelector('[data-testid="star-note-VCB"]')).toBeNull();
      expect(el.querySelector('[data-testid="star-note-FPT"]')).not.toBeNull();
      expect(el.querySelector('[data-testid="star-HPG"] .scan-mark')).toBeNull();
      expect(el.querySelector('[data-testid="star-VCB"]')!.getAttribute("aria-label")).toBe("VCB đang trong danh mục, đã ghim, mở tuỳ chọn");
      expect(el.querySelector('[data-testid="star-FPT"]')!.getAttribute("title")).toContain("Ghi chú: Chờ KQKD quý 4");
    });
  }

  it("rổ Tất cả: mã ngoài danh mục không có chấm; trong danh mục vẫn có", async () => {
    seed();
    const el = await render("board", "ALL");
    expect(el.querySelector('[data-testid="star-pin-VCB"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="star-SSI"] .scan-mark')).toBeNull();
    expect(el.querySelector('[data-testid="watchlist-sync-badge"]')).toBeNull(); // ☁ chỉ ở rổ Danh mục
    expect(el.querySelector('[data-testid="basket-watchlist"]')!.textContent).toBe("★ Danh mục (3)");
  });

  it("menu ▾: đổi danh mục kèm số mã → bảng chuyển sang rổ Danh mục; ☁ đồng bộ ở dòng trạng thái", async () => {
    seed();
    const firstId = active().id;
    watchlistActions.create("Theo dõi");
    watchlistActions.add(["SSI"]);
    const el = await render("board", "ALL");
    await click(el.querySelector('[data-testid="watchlist-menu-btn"]'));
    const menu = el.querySelector('[data-testid="watchlist-menu"]')!;
    expect(menu.getAttribute("role")).toBe("dialog");
    expect([...menu.querySelectorAll(".wl-list")].map((b) => b.textContent)).toEqual([`★ ${watchlistStore.get().lists[0].name}3`, "★ Theo dõi1"]);
    expect(menu.querySelector('[data-testid="watchlist-sync"]')!.textContent).toContain("Đã đồng bộ theo tài khoản");
    await click(menu.querySelector(`[data-testid="wl-list-${firstId}"]`));
    expect(active().id).toBe(firstId);
    expect(window.localStorage.getItem("gq.scannerBasket")).toBe("WATCHLIST");
    expect(el.querySelector('[data-testid="watchlist-menu"]')).toBeNull();
    expect([...el.querySelectorAll("tr[data-ticker]")].map((r) => r.getAttribute("data-ticker")).sort()).toEqual(["FPT", "HPG", "VCB"]);
    const badge = el.querySelector('[data-testid="watchlist-sync-badge"]')!;
    expect(badge.getAttribute("aria-label")).toContain("Đã đồng bộ theo tài khoản");
    expect(badge.className).toContain("is-synced");
  });

  it("menu ▾: Esc đóng và trả tiêu điểm; mở ra thì tiêu điểm ở ô thêm mã; Đổi tên ngay trong menu", async () => {
    seed();
    const el = await render("board", "WATCHLIST");
    const btn = el.querySelector('[data-testid="watchlist-menu-btn"]') as HTMLButtonElement;
    await click(btn);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Thêm mã vào danh mục");
    await click([...el.querySelectorAll(".wl-actions button")].find((b) => b.textContent === "Đổi tên")!);
    const name = el.querySelector('input[aria-label="Tên danh mục"]') as HTMLInputElement;
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    await act(async () => { setValue.call(name, "Cổ tức"); name.dispatchEvent(new Event("input", { bubbles: true })); });
    await act(async () => { name.blur(); });
    expect(active().name).toBe("Cổ tức");
    expect(el.querySelector('[data-testid="basket-watchlist"]')!.textContent).toBe("★ Cổ tức");
    await act(async () => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect(el.querySelector('[data-testid="watchlist-menu"]')).toBeNull();
    expect(document.activeElement).toBe(btn);
  });
});

// PR-3 (18/12/2026): đơn vị + chú giải màu rời dòng trạng thái, vào cuối menu Hiển thị (chỉ Bảng giá).
describe("PR-3 — đơn vị và chú giải màu trong menu Hiển thị", () => {
  beforeEach(() => { h.items = [item("FPT", 80), item("HPG", 70)]; });
  afterEach(() => {
    act(() => { roots.splice(0).forEach((r) => r.unmount()); });
    window.localStorage.clear(); resetWatchlistsForTest(); document.body.innerHTML = "";
  });

  it("Bảng giá: dòng trạng thái không còn đơn vị / chú giải; mở Hiển thị thấy đủ đơn vị + 5 màu", async () => {
    const el = await render("board");
    const status = el.querySelector('[data-testid="scan-status"]')!;
    expect(status.querySelector('[data-testid="board-units"], .scan-legend')).toBeNull();
    expect(el.querySelector('[data-testid="board-legend"]')).toBeNull(); // menu đóng
    await click(el.querySelector('[data-testid="board-display"]'));
    const legend = el.querySelector('[data-testid="board-display-pop"] [data-testid="board-legend"]')!;
    expect(legend.querySelector('[data-testid="board-units"]')!.textContent).toBe("Giá: nghìn đ · KL: cổ phiếu · GT: tỷ đ");
    expect([...legend.querySelectorAll('[role="listitem"]')].map((s) => s.textContent)).toEqual(["Trần", "Sàn", "TC", "Tăng", "Giảm"]);
    expect([...legend.querySelectorAll("i")].map((i) => (i as HTMLElement).style.background)).toEqual(
      ["#e879f9", "#22d3ee", "#facc15", "#22c55e", "#f43f5e"]);
  });

  it("Siêu Quét: menu Hiển thị không có chú giải bảng giá", async () => {
    const el = await render("scanner");
    await click(el.querySelector('[data-testid="board-display"]'));
    expect(el.querySelector('[data-testid="board-display-pop"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="board-legend"]')).toBeNull();
  });
});
