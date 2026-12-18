// T-044 U2: bậc Mở rộng (FEATURE_UNIVERSE_TIERS) — tab Siêu Quét gộp thêm mã mở rộng khi cờ bật; cờ tắt y như trước.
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
  ext: [] as SieuQuetStockItem[],
  tiers: false,
  sync: { mode: "synced" as const, at: "2026-12-18T02:30:00.000Z", error: null as string | null },
  store: { selectedTicker: null as string | null, selectTicker: (_t: string) => {}, scannerFocus: null, scanSectorFocus: null },
}));
vi.mock("../../../store/useAppStore", () => ({ useAppStore: (sel: (s: typeof h.store) => unknown) => sel(h.store) }));
vi.mock("../../../hooks/useSieuQuetScanner", () => ({
  useSieuQuetScanner: () => ({ indexState: null, items: h.items, isLoading: false, error: null, dataAsOf: "2026-12-17", generatedAt: null, usedSource: "gateway", universeSize: h.items.length, validation: null, extendedItems: h.ext }),
}));
vi.mock("../../../hooks/useSectorRotation", () => ({ useSectorLadder: () => ({ data: null }) }));
vi.mock("../../../hooks/useMarketQuotesStream", () => ({ useMarketQuotesStream: () => ({ quotes: {}, enabled: true }) }));
vi.mock("../../../hooks/useBoardQuotes", () => ({ useBoardQuotes: () => ({ quotes: {}, flash: {}, now: 0 }) }));
vi.mock("../../../hooks/useMarketFeatures", async (orig) => {
  const real = await orig<typeof import("../../../hooks/useMarketFeatures")>();
  return { ...real, useMarketFeatures: () => ({ ...real.FEATURES_DEFAULT, universeTiers: h.tiers }) };
});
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

describe("T-044 U2 — bậc Mở rộng trong Siêu Quét", () => {
  beforeEach(() => { h.items = [item("FPT", 80), item("HPG", 70)]; h.ext = [{ ...item("ABC", 75), tier: "ext" }, { ...item("HPG", 10), tier: "ext" }]; });
  afterEach(() => {
    act(() => { roots.splice(0).forEach((r) => r.unmount()); });
    window.localStorage.clear(); resetWatchlistsForTest(); document.body.innerHTML = ""; h.tiers = false;
  });

  for (const mode of ["board", "scanner"] as const) {
    it(`${mode}: cờ tắt -> chỉ danh sách chính`, async () => {
      const el = await render(mode);
      expect(el.querySelector('[data-testid="scan-count"]')!.textContent).toBe("2 mã");
      expect(el.querySelector('[data-testid="star-ABC"]')).toBeNull();
    });
    it(`${mode}: cờ bật -> thêm mã mở rộng, mã trùng giữ bản của danh sách chính`, async () => {
      h.tiers = true;
      const el = await render(mode);
      expect(el.querySelector('[data-testid="scan-count"]')!.textContent).toBe("3 mã");
      expect(el.querySelector('[data-testid="star-ABC"]')).not.toBeNull();
      expect(el.querySelectorAll('[data-testid="star-HPG"]').length).toBe(1);
      // Xếp chung theo điểm: ABC (75) nằm giữa FPT (80) và HPG (70).
      const order = [...el.querySelectorAll("tr[data-ticker]")].map((tr) => tr.getAttribute("data-ticker"));
      expect(order.filter((t) => ["FPT", "ABC", "HPG"].includes(t!))).toEqual(["FPT", "ABC", "HPG"]);
    });
  }
});
