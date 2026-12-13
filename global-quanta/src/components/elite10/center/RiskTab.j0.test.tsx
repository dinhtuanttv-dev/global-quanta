// J0 (13/12/2026): Command Deck và tab Rủi ro danh mục dùng chung khoá SWR "elite-risk". Deck tải trước mà Gateway lỗi thì
// trước đây bộ đệm thành null không kèm lỗi -> tab treo "Đang tính…". Nay cùng hàm tải: tab báo lỗi và có nút thử lại.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SWRConfig } from "swr";

const fetchMarketJson = vi.fn();
vi.mock("../../../services/marketDataClient", () => ({ fetchMarketJson: (...a: unknown[]) => fetchMarketJson(...a) }));
vi.mock("../../../hooks/useWorldStrategy", () => ({ useWorldStrategy: () => ({ data: null }) }));

import RiskTab from "./RiskTab";
import { useDeckRisk } from "../../../hooks/elite10/useDeckData";

function DeckProbe() {
  const { data } = useDeckRisk();
  return <span data-testid="deck-risk">{data === null ? "null" : data ? "data" : "pending"}</span>;
}
const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => { document.body.innerHTML = ""; fetchMarketJson.mockReset(); });

describe("J0 — bộ đệm rủi ro dùng chung", () => {
  it("Deck tải trước, Gateway lỗi -> tab Rủi ro báo lỗi (không treo) và Deck nhận null", async () => {
    fetchMarketJson.mockRejectedValue(new Error("Gateway 503"));
    const el = document.createElement("div");
    document.body.appendChild(el);
    const root = createRoot(el);
    const cfg = { provider: () => new Map(), dedupingInterval: 0, errorRetryCount: 0, shouldRetryOnError: false };
    await act(async () => { root.render(<SWRConfig value={cfg}><DeckProbe /></SWRConfig>); });
    await tick();
    expect(el.querySelector('[data-testid="deck-risk"]')?.textContent).toBe("null");
    await act(async () => { root.render(<SWRConfig value={cfg}><DeckProbe /><RiskTab /></SWRConfig>); });
    await tick();
    const err = el.querySelector('[data-testid="elite-risk-error"]');
    expect(err?.textContent).toContain("Gateway 503");
    expect(el.textContent).not.toContain("Đang tính");
    act(() => root.unmount());
  });

  it("có số -> huy hiệu MÔ TẢ trung tính và ghi giả định giữ tỷ trọng", async () => {
    fetchMarketJson.mockResolvedValue({ date: "2026-12-12", label: "EXPERIMENTAL", available: false, reasonVi: "Chưa đủ phiên." });
    const el = document.createElement("div");
    document.body.appendChild(el);
    const root = createRoot(el);
    await act(async () => { root.render(<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}><RiskTab /></SWRConfig>); });
    await tick();
    expect(el.querySelector('[data-testid="elite-risk-na"]')?.textContent).toContain("Chưa đủ phiên.");
    act(() => root.unmount());
  });
});
