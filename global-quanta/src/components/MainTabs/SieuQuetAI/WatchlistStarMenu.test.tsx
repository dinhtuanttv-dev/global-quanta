// C1 (17/12/2026): bấm ★ trước mã chỉ mở menu danh mục, không tự thêm / bỏ mã. Bỏ mã có Hoàn tác (đúng vị trí, ghim, ghi chú).
// Trước C1: một lần chạm sao là mất mã khỏi danh mục kèm ghim và ghi chú (lỗi thiết kế bạn báo 17/12).
import { act } from "react";
import { createRoot } from "react-dom/client";
import { SWRConfig } from "swr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SieuQuetStockItem } from "../../../hooks/useSieuQuetScanner";
import { MAX_WATCHLIST_TICKERS, pinnedFirst, resetWatchlistsForTest, watchlistActions, watchlistStore, watchlistUndo } from "../../../hooks/useWatchlists";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const item = (ticker: string, smartScore: number): SieuQuetStockItem => ({
  ticker, companyName: null, sector: "Ngân hàng", price: 10_000, changePct: 0, faScore: 50, taScore: 50, eventImpactScore: 0, smartScore,
  rsRating: 50, riskAdjustedMomentum: 0, riskRewardRatio: 1, trendTag: "Up-Trend", qualityTag: null, confluenceStatusCode: null,
  confluenceStatusLabel: null, confluenceBoost: 0, confluenceReasonCodes: [], breakoutBoostBadge: false, piotroskiFScore: 6, fScoreMax: 9,
  foreignNetBuyFlag: false, computedAt: "2026-12-17", industry: "Ngân hàng", sectorGroup: "Tài chính",
});

const h = vi.hoisted(() => ({
  items: [] as SieuQuetStockItem[],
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

describe("C1 — bấm sao mở menu danh mục, không xoá mã ngay", () => {
  beforeEach(() => { h.items = [item("FPT", 80), item("HPG", 70), item("VCB", 60), item("SSI", 50)]; });
  afterEach(() => {
    act(() => { roots.splice(0).forEach((r) => r.unmount()); });
    window.localStorage.clear(); resetWatchlistsForTest(); document.body.innerHTML = ""; vi.useRealTimers();
  });

  for (const mode of ["board", "scanner"] as const) {
    it(`${mode === "board" ? "Bảng giá" : "Bảng Siêu Quét"}: chạm sao của mã đang có chỉ mở menu, danh mục giữ nguyên`, async () => {
      seed();
      const el = await render(mode);
      // Tìm sao theo lớp (có cả ở bản cũ) để thấy rõ lỗi cũ: chạm sao từng bỏ FPT ngay.
      const star = el.querySelector('tr[data-ticker="FPT"] .scan-star')!;
      await click(star);
      expect(active().tickers).toEqual(["FPT", "HPG", "VCB"]);
      expect(star.getAttribute("aria-haspopup")).toBe("menu");
      expect(active().notes?.FPT).toBe("Chờ KQKD quý 4");
      expect(star.getAttribute("aria-expanded")).toBe("true");
      const menu = el.querySelector('[data-testid="star-menu-FPT"]')!;
      expect(menu.getAttribute("role")).toBe("menu");
      expect([...menu.querySelectorAll('[role^="menuitem"]')].map((b) => b.textContent)).toEqual(["Ghim lên đầu", "Sửa ghi chú", "Mở phân tích khối lượng", "Bỏ khỏi danh mục"]);
      // Chỉ một menu mở tại một thời điểm; chạm lại sao thì đóng.
      await click(el.querySelector('[data-testid="star-HPG"]'));
      expect(el.querySelector('[data-testid="star-menu-FPT"]')).toBeNull();
      expect(el.querySelector('[data-testid="star-menu-HPG"]')).not.toBeNull();
      await click(el.querySelector('[data-testid="star-HPG"]'));
      expect(el.querySelectorAll('[role="menu"]').length).toBe(0);
      expect(active().tickers).toEqual(["FPT", "HPG", "VCB"]);
    });
  }

  it("mã chưa có: chạm sao không tự thêm; chọn 'Thêm vào danh mục' mới thêm", async () => {
    seed();
    const el = await render("board");
    await click(el.querySelector('tr[data-ticker="SSI"] .scan-star'));
    expect(active().tickers).toEqual(["FPT", "HPG", "VCB"]);
    await click(el.querySelector('button[aria-label="Thêm SSI vào danh mục"]'));
    expect(active().tickers).toEqual(["FPT", "HPG", "VCB", "SSI"]);
    expect(el.querySelector('[data-testid="star-SSI"]')!.classList.contains("is-starred")).toBe(true);
    expect(el.querySelector('[role="menu"]')).toBeNull();
  });

  it("danh mục đủ 60 mã: mục thêm bị khoá và nói rõ lý do", async () => {
    watchlistActions.add(Array.from({ length: MAX_WATCHLIST_TICKERS }, (_, i) => `Z${String(i).padStart(2, "0")}`));
    const el = await render("board");
    await click(el.querySelector('[data-testid="star-SSI"]'));
    const add = el.querySelector('button[aria-label="Thêm SSI vào danh mục"]') as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    expect(add.textContent).toBe(`Danh mục đã đủ ${MAX_WATCHLIST_TICKERS} mã`);
  });

  it("Esc đóng menu và trả tiêu điểm về sao; phân tích khối lượng của dòng không bị đóng theo", async () => {
    seed();
    const el = await render("board");
    const star = el.querySelector('[data-testid="star-HPG"]') as HTMLButtonElement;
    await click(star);
    await click([...el.querySelectorAll('[data-testid="star-menu-HPG"] button')].find((x) => x.textContent === "Mở phân tích khối lượng")!);
    expect(el.querySelector('[data-testid="vol-HPG"]')).not.toBeNull();
    await click(star);
    const menu = el.querySelector('[data-testid="star-menu-HPG"]')!;
    expect(document.activeElement && menu.contains(document.activeElement)).toBe(true);
    await act(async () => { (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect(el.querySelector('[data-testid="star-menu-HPG"]')).toBeNull();
    expect(document.activeElement).toBe(star);
    expect(el.querySelector('[data-testid="vol-HPG"]')).not.toBeNull();
  });

  it("bỏ mã từ menu sao -> thông báo Hoàn tác; Hoàn tác đưa mã về đúng vị trí, ghim và ghi chú cũ", async () => {
    seed();
    watchlistActions.togglePin("FPT"); // thứ tự ghim: VCB rồi FPT
    const el = await render("board");
    await click(el.querySelector('[data-testid="star-FPT"]'));
    await click(el.querySelector('button[aria-label="Bỏ FPT khỏi danh mục"]'));
    expect(active().tickers).toEqual(["HPG", "VCB"]);
    expect(active().pinned).toEqual(["VCB"]);
    const toast = el.querySelector('[data-testid="watchlist-undo"]')!;
    expect(toast.textContent).toContain("Đã bỏ FPT khỏi ★ Danh mục của tôi.");
    await click([...toast.querySelectorAll("button")].find((b) => b.textContent === "Hoàn tác")!);
    expect(active().tickers).toEqual(["FPT", "HPG", "VCB"]);
    expect(active().pinned).toEqual(["VCB", "FPT"]);
    expect(active().notes?.FPT).toBe("Chờ KQKD quý 4");
    expect(el.querySelector('[data-testid="watchlist-undo"]')).toBeNull();
  });

  it("thông báo Hoàn tác tự tắt sau 6 giây", async () => {
    vi.useFakeTimers();
    seed();
    const el = await render("board");
    await click(el.querySelector('[data-testid="star-HPG"]'));
    await click(el.querySelector('button[aria-label="Bỏ HPG khỏi danh mục"]'));
    expect(el.querySelector('[data-testid="watchlist-undo"]')).not.toBeNull();
    await act(async () => { vi.advanceTimersByTime(6_100); });
    expect(el.querySelector('[data-testid="watchlist-undo"]')).toBeNull();
    expect(watchlistUndo.get()).toBeNull();
  });

  it("rổ Danh mục: bảng xếp mã ghim trước theo thứ tự bấm ghim; sao có chấm ghim (PR-2: thay dải chip)", async () => {
    watchlistActions.add(["FPT", "HPG", "VCB", "SSI"]);
    watchlistActions.togglePin("SSI");
    watchlistActions.togglePin("HPG");
    const el = await render("board", "WATCHLIST");
    const rows = [...el.querySelectorAll("tr[data-ticker]")].map((r) => r.getAttribute("data-ticker"));
    expect(rows.slice(0, 2)).toEqual(["SSI", "HPG"]);
    expect(el.querySelector(".wl-chip")).toBeNull();
    expect(el.querySelector('[data-testid="star-pin-SSI"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="star-pin-FPT"]')).toBeNull();
  });

  it("rổ Danh mục: sao của dòng mở menu mã; bỏ mã có Hoàn tác", async () => {
    seed();
    const el = await render("board", "WATCHLIST");
    await click(el.querySelector('[data-testid="star-HPG"]'));
    const menu = el.querySelector('[data-testid="star-menu-HPG"]')!;
    expect(menu.getAttribute("role")).toBe("menu");
    await click(menu.querySelector('button[aria-label="Bỏ HPG khỏi danh mục"]'));
    expect(active().tickers).toEqual(["FPT", "VCB"]);
    await click([...el.querySelectorAll('[data-testid="watchlist-undo"] button')].find((b) => b.textContent === "Hoàn tác")!);
    expect(active().tickers).toEqual(["FPT", "HPG", "VCB"]);
  });

  it("ghi chú sửa ngay trong menu (không dùng hộp thoại của trình duyệt)", async () => {
    const prompt = vi.fn(() => "không dùng");
    vi.stubGlobal("prompt", prompt);
    seed();
    const el = await render("board", "WATCHLIST");
    await click(el.querySelector('[data-testid="star-HPG"]'));
    await click(el.querySelector('button[aria-label="Ghi chú cho HPG"]'));
    const input = el.querySelector('input[aria-label="Nội dung ghi chú cho HPG"]') as HTMLInputElement;
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    await act(async () => { setValue.call(input, "Theo dõi giá thép"); input.dispatchEvent(new Event("input", { bubbles: true })); });
    await act(async () => { (input.form as HTMLFormElement).requestSubmit(); });
    expect(active().notes?.HPG).toBe("Theo dõi giá thép");
    expect(prompt).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe("C1 — dữ liệu danh mục: ghim ma, thứ tự ghim, hoàn tác", () => {
  afterEach(() => { window.localStorage.clear(); resetWatchlistsForTest(); });

  it("bỏ mã bằng toggle thì bỏ luôn ghim (không để ghim ma)", () => {
    watchlistActions.add(["FPT", "HPG"]);
    watchlistActions.togglePin("FPT");
    watchlistActions.toggle("FPT");
    expect(active().pinned).toEqual([]);
  });

  it("removeTicker bỏ luôn ghim và trả bản cũ để hoàn tác", () => {
    watchlistActions.add(["FPT", "HPG"]);
    watchlistActions.togglePin("HPG");
    const before = watchlistActions.removeTicker("HPG");
    expect(before?.tickers).toEqual(["FPT", "HPG"]);
    expect(active().pinned).toEqual([]);
  });

  it("ghim: thứ tự theo lần bấm, không ghim mã ngoài danh mục, dọn ghim ma cũ", () => {
    watchlistActions.add(["FPT", "HPG", "VCB"]);
    // Ghim ma do bản trước để lại (mã đã bỏ nhưng còn trong pinned).
    const s = watchlistStore.get();
    watchlistStore.replace({ ...s, lists: s.lists.map((l) => (l.id === s.activeId ? { ...l, pinned: ["OLD"] } : l)) });
    watchlistActions.togglePin("VCB");
    watchlistActions.togglePin("FPT");
    watchlistActions.togglePin("SSI");
    expect(active().pinned).toEqual(["VCB", "FPT"]);
  });

  it("pinnedFirst: ghim trước theo thứ tự ghim, phần còn lại giữ thứ tự", () => {
    expect(pinnedFirst(["A", "B", "C", "D"], ["D", "B", "X"], (t) => t)).toEqual(["D", "B", "A", "C"]);
    expect(pinnedFirst(["A", "B"], undefined, (t) => t)).toEqual(["A", "B"]);
  });

  it("restoreTicker giữ các thay đổi khác từ lúc bỏ và không vượt 60 mã", () => {
    watchlistActions.add(["FPT", "HPG", "VCB"]);
    const before = watchlistActions.removeTicker("HPG")!;
    watchlistActions.add(["SSI"]);
    expect(watchlistActions.restoreTicker(before, "HPG")).toBe(true);
    expect(active().tickers).toEqual(["FPT", "HPG", "VCB", "SSI"]);
    expect(watchlistActions.restoreTicker(before, "HPG")).toBe(false); // đã có, không thêm trùng
    const before2 = watchlistActions.removeTicker("SSI")!;
    watchlistActions.add(Array.from({ length: MAX_WATCHLIST_TICKERS }, (_, i) => `Z${String(i).padStart(2, "0")}`));
    expect(watchlistActions.restoreTicker(before2, "SSI")).toBe(false);
    expect(active().tickers.length).toBe(MAX_WATCHLIST_TICKERS);
  });
});
