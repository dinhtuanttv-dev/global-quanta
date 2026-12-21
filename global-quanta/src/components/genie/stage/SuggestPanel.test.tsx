// T-129: đề xuất chờ duyệt — Đồng ý thêm mã vào ★ danh sách đang chọn rồi báo Gateway; Bỏ chỉ báo Gateway; không bấm thì không gì xảy ra;
// công tắc từng loại tin; công tắc brainSuggest cần brainAssist.
import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseMarketFeatures } from "../../../hooks/useMarketFeatures";
import { resetWatchlistsForTest, watchlistStore } from "../../../hooks/useWatchlists";

const api = vi.hoisted(() => ({ getSuggest: vi.fn(), decideSuggest: vi.fn(), setBrainPrefs: vi.fn() }));
vi.mock("../../../lib/obsidian/brainSuggestApi", () => api);
import { SuggestPanel } from "./SuggestPanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const render = (ui: ReactElement) => { const c = document.createElement("div"); document.body.appendChild(c); act(() => { createRoot(c).render(ui); }); return c; };
const flush = async () => { await act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); }); };
const item = (ticker: string) => ({ id: `2026-12-18:them-theo-doi:${ticker}`, kind: "them-theo-doi", ticker, at: "2026-12-18T09:10:00Z", status: "pending", questionVi: `Thêm ${ticker} vào danh sách theo dõi?`, reasonVi: `${ticker} được nhắc trong 3 / 5 bản tin gần nhất.` });
const PREFS = [{ key: "ban-tin-sang", labelVi: "Bản tin sáng", group: "ban-tin", on: true }, { key: "gan-muc-dung", labelVi: "Gần mức dừng", group: "theo-doi", on: false }];
beforeEach(() => { localStorage.clear(); resetWatchlistsForTest(); });
afterEach(() => { vi.clearAllMocks(); document.body.innerHTML = ""; });
const active = () => { const s = watchlistStore.get(); return s.lists.find((l) => l.id === s.activeId)!; };

describe("SuggestPanel", () => {
  it("không bấm → không thêm mã, không báo Gateway; Đồng ý → mã vào danh sách đang chọn rồi đánh dấu", async () => {
    api.getSuggest.mockResolvedValue({ items: [item("DGC"), item("FPT")], prefs: PREFS });
    api.decideSuggest.mockResolvedValue({ ok: true });
    const c = render(<SuggestPanel onTicker={() => {}} />);
    await flush();
    expect(c.querySelectorAll("[data-testid=genie-suggest-item]")).toHaveLength(2);
    expect(active().tickers).not.toContain("DGC");
    expect(api.decideSuggest).not.toHaveBeenCalled();
    await act(async () => { c.querySelector<HTMLButtonElement>("[data-testid=genie-suggest-yes]")?.click(); });
    await flush();
    expect(active().tickers).toContain("DGC");
    expect(api.decideSuggest).toHaveBeenCalledWith("2026-12-18:them-theo-doi:DGC", "approved");
    expect(c.querySelectorAll("[data-testid=genie-suggest-item]")).toHaveLength(1);
    expect(c.querySelector("[data-testid=genie-suggest-note]")?.textContent).toContain("Đã thêm DGC");
  });
  it("Bỏ → chỉ báo Gateway, không đụng danh sách; công tắc gửi đúng khoá", async () => {
    api.getSuggest.mockResolvedValue({ items: [item("FPT")], prefs: PREFS });
    api.decideSuggest.mockResolvedValue({ ok: true });
    api.setBrainPrefs.mockResolvedValue({ prefs: PREFS.map((p) => (p.key === "gan-muc-dung" ? { ...p, on: true } : p)) });
    const c = render(<SuggestPanel onTicker={() => {}} />);
    await flush();
    await act(async () => { c.querySelector<HTMLButtonElement>("[data-testid=genie-suggest-no]")?.click(); });
    await flush();
    expect(api.decideSuggest).toHaveBeenCalledWith("2026-12-18:them-theo-doi:FPT", "dismissed");
    expect(active().tickers).not.toContain("FPT");
    const box = c.querySelector<HTMLInputElement>("[data-testid=genie-pref-gan-muc-dung]");
    expect(box?.checked).toBe(false);
    await act(async () => { box?.click(); });
    await flush();
    expect(api.setBrainPrefs).toHaveBeenCalledWith({ "gan-muc-dung": true });
    expect(c.querySelector<HTMLInputElement>("[data-testid=genie-pref-gan-muc-dung]")?.checked).toBe(true);
  });
  it("công tắc brainSuggest: cần brainAssist", () => {
    expect(parseMarketFeatures({ brainSuggest: true }).brainSuggest).toBe(false);
    expect(parseMarketFeatures({ brainAssist: true, brainSuggest: true }).brainSuggest).toBe(true);
  });
});
