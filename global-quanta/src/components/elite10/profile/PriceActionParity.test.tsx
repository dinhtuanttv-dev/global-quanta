// PA1 (16/12/2026): gom bối cảnh thị trường về hooks/usePriceAction + lib/price-action/market KHÔNG được đổi đầu ra của thẻ
// Hồ sơ 360°. Mẫu chuẩn __fixtures__/priceActionCard.main.json sinh bằng mã trên main 6b2b0395 (trước PA1), cùng chuỗi nến, cùng giờ.
// PA2 cập nhật CÓ CHỦ ĐÍCH đúng 2 ca 14:00 (sửa F1, xem PriceActionF1.test.tsx): "HOSE đã đóng|sameDay14h" (n phiên trước +1),
// "HNX|sameDay14h" (bỏ XÁC NHẬN khi nến chưa đóng). 16 ca còn lại vẫn trùng bản của main.
// pa-book-2.0.1 (F4) sinh lại: so với bản trên, chỉ khác chuỗi phiên bản engine (đã kiểm 18/18 ca sau khi thay 2.0.1 -> 2.0.0).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { SWRConfig } from "swr";
import { cleanup, render } from "../../../test/rtl-lite";
import PriceActionConfirmation from "./PriceActionConfirmation";
import { paParityBars, PA_PARITY_CASES } from "../../../lib/price-action/paParityFixture";
import type { PriceActionEvidence } from "../../../lib/evidenceBrain/snapshot";

const state = vi.hoisted(() => ({ bars: [] as unknown[], securities: [] as { symbol: string; exchange: string | null }[] }));
vi.mock("../../../hooks/elite10/useAdjustedDaily", () => ({ useAdjustedDaily: () => ({ bars: state.bars, priceBasis: "ADJUSTED_CUMULATIVE", isLoading: false, error: null, warnings: [], gapRepairs: [] }) }));
vi.mock("../../../services/marketDataClient", () => ({
  fetchMarketJson: async (path: string) => (path.includes("/securities") ? { securities: state.securities } : { tickers: [] }),
}));
const FIXTURE = resolve(process.cwd(), "src/lib/price-action/__fixtures__/priceActionCard.main.json");
const TIMES = { closed: "2026-12-01T09:00:00Z", sameDay14h: "T07:00:00Z", sameDay1515: "T08:15:00Z" } as const;

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

async function run(c: (typeof PA_PARITY_CASES)[number], tag: keyof typeof TIMES) {
  const bars = paParityBars(c.seed, c.base);
  const last = bars[bars.length - 1].date;
  vi.setSystemTime(new Date(tag === "closed" ? TIMES.closed : `${last}${TIMES[tag]}`));
  state.bars = bars;
  state.securities = c.exchange ? [{ symbol: c.ticker, exchange: c.exchange }] : [];
  let got: PriceActionEvidence | null = null;
  const view = render(<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}><PriceActionConfirmation ticker={c.ticker} onEvidence={(e) => { got = e; }} /></SWRConfig>);
  await act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); });
  const text = view.container.textContent;
  cleanup();
  return { evidence: got, text };
}

describe("PA1 — thẻ Price Action Hồ sơ 360° giữ nguyên đầu ra", () => {
  it("bằng chứng + chữ hiển thị trùng mẫu chuẩn của main ở 6 mã × 3 thời điểm", async () => {
    const out: Record<string, unknown> = {};
    for (const c of PA_PARITY_CASES) for (const tag of Object.keys(TIMES) as (keyof typeof TIMES)[]) out[`${c.name}|${tag}`] = await run(c, tag);
    if (process.env.PA_WRITE_FIXTURE) writeFileSync(FIXTURE, JSON.stringify(out, null, 1));
    const want = JSON.parse(readFileSync(FIXTURE, "utf8"));
    expect(Object.keys(want)).toHaveLength(18);
    expect(JSON.parse(JSON.stringify(out))).toEqual(want);
  });
});
