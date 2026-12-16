// F1 (PA2, 16/12/2026): trong giờ giao dịch nến ngày cuối chưa đóng -> engine bỏ nến đó, phiên cuối của engine là phiên TRƯỚC.
// Thẻ Hồ sơ 360° từng báo "XÁC NHẬN KỸ THUẬT · kích hoạt hôm nay" cho setup kích hoạt ở phiên trước (Phòng họp AI thì đòi nến đã đóng).
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { SWRConfig } from "swr";
import { cleanup, render, screen } from "../../../test/rtl-lite";
import PriceActionConfirmation from "./PriceActionConfirmation";
import { paParityBars } from "../../../lib/price-action/paParityFixture";
import type { PriceActionEvidence } from "../../../lib/evidenceBrain/snapshot";

const bars = paParityBars(5, 18_000); // ca "HNX" của mẫu chuẩn: setup tiếp diễn kích hoạt ở phiên áp chót
vi.mock("../../../hooks/elite10/useAdjustedDaily", () => ({ useAdjustedDaily: () => ({ bars, priceBasis: "ADJUSTED_CUMULATIVE", isLoading: false, error: null, warnings: [], gapRepairs: [] }) }));
vi.mock("../../../services/marketDataClient", () => ({ fetchMarketJson: async (path: string) => (path.includes("/securities") ? { securities: [{ symbol: "SHS", exchange: "HNX" }] } : { tickers: [] }) }));
afterEach(() => { cleanup(); vi.useRealTimers(); });

async function at(iso: string) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(iso));
  let ev: PriceActionEvidence | null = null;
  render(<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}><PriceActionConfirmation ticker="SHS" onEvidence={(e) => { ev = e; }} /></SWRConfig>);
  await act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); });
  return ev as PriceActionEvidence | null;
}

describe("F1 — nến ngày chưa đóng", () => {
  const last = bars[bars.length - 1].date;
  it("14:00 phiên cuối: setup của phiên trước là '1 phiên trước', không 'hôm nay', không XÁC NHẬN", async () => {
    const ev = await at(`${last}T07:00:00Z`);
    expect(ev?.barClosed).toBe(false);
    expect(ev?.setup?.state).toBe("triggered");
    expect(ev?.confirmed).toBe(false);
    expect(screen.getByTestId("pa-status").textContent).not.toMatch(/XÁC NHẬN KỸ THUẬT/);
    const card = screen.getByTestId("pa-setup").textContent ?? "";
    expect(card).not.toContain("kích hoạt hôm nay");
    expect(card).toContain("kích hoạt 1 phiên trước");
  });
  it("hôm sau (nến đã đóng): tính đúng như cũ", async () => {
    const ev = await at("2026-12-01T09:00:00Z");
    expect(ev?.barClosed).toBe(true);
    expect(ev?.confirmed).toBe(false);
    expect(ev?.setup?.state).toBe("forming");
  });
});
