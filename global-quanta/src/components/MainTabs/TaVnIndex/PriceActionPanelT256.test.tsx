// T-256: PriceActionPanel truyền `moved` xuống PriceActionPro (mã chuyển HNX -> HOSE).
import { act } from "react";
import { SWRConfig } from "swr";
import { expect, it, vi } from "vitest";
import { cleanup, render } from "../../../test/rtl-lite";
import PriceActionPanel from "./PriceActionPanel";
import { paParityBars } from "../../../lib/price-action/paParityFixture";
import { HNX_TO_HOSE } from "../../../lib/price-action/venueMove";

const got = vi.hoisted(() => [] as { moved?: unknown }[]);
vi.mock("./PriceActionPro", () => ({ default: (p: { moved?: unknown }) => { got.push(p); return null; } }));
vi.mock("../../../services/marketDataClient", () => ({
  fetchMarketJson: async (path: string) => path.includes("/price-limits") ? { limits: [{ symbol: "NAF", refPrice: 20_000, ceiling: 22_000, floor: 18_000 }] }
    : path.includes("/securities") ? { securities: [{ symbol: "NAF", exchange: "HOSE" }] } : { tickers: [] },
}));

it("T-256: mã đã chuyển sàn thì PriceActionPro nhận moved", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-01T09:00:00Z"));
  render(<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
    <PriceActionPanel ticker="NAF" dailyBars={paParityBars(7, 24_000)} timeframe="D" priceBasis="ADJUSTED_CUMULATIVE" onJump={() => {}} />
  </SWRConfig>);
  await act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); });
  expect(got.length).toBeGreaterThan(0);
  expect(got[got.length - 1].moved).toEqual(HNX_TO_HOSE);
  cleanup();
  vi.useRealTimers();
});
