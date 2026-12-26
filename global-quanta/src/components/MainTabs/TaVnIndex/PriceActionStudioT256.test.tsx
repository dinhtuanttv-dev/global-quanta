// T-256: phần phát lại nhận `moved` — nến trước ngày chuyển sàn phải xét theo sàn cũ. PriceActionPro -> Studio -> frame().
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { paParityBars } from "../../../lib/price-action/paParityFixture";
import { analyzeMarketPriceAction, limitFor } from "../../../lib/price-action/market";
import { buildPaView } from "../../../lib/price-action/view";
import { HNX_TO_HOSE } from "../../../lib/price-action/venueMove";
import PriceActionPro from "./PriceActionPro";

const seen = vi.hoisted(() => [] as { moved?: unknown }[]);
vi.mock("../../../lib/price-action/replay", async (orig) => ({ ...(await orig<object>()), frame: (input: { moved?: unknown }) => { seen.push(input); return []; } }));

it("T-256: mở Phát lại trên mã đã chuyển sàn thì frame() nhận moved", async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal("Worker", undefined);
  const bars = paParityBars(7, 24_000);
  const result = analyzeMarketPriceAction({ bars, ticker: "SHS", priceBasis: "ADJUSTED_CUMULATIVE", venue: "HOSE", moved: HNX_TO_HOSE, closed: true })!;
  const view = buildPaView(result, bars, true, limitFor("D", "HOSE", HNX_TO_HOSE));
  const el = document.createElement("div"); document.body.appendChild(el);
  const root = createRoot(el);
  const props = { ticker: "SHS", active: true, timeframe: "D", priceBasis: "ADJUSTED_CUMULATIVE", venue: "HOSE", moved: HNX_TO_HOSE, limit: limitFor("D", "HOSE", HNX_TO_HOSE), view, result, discarded: 0, bars, onJump: () => {}, trendText: "", otherText: "", context: null, sides: null, zones: null, patterns: () => null, swings: null, history: null, validation: null };
  await act(async () => { root.render(<PriceActionPro {...(props as unknown as Parameters<typeof PriceActionPro>[0])} />); });
  for (const b of el.querySelectorAll<HTMLButtonElement>("button")) if (/^Mở /.test(b.textContent ?? "")) await act(async () => { b.click(); });
  for (let i = 0; i < 20 && !seen.length; i++) await act(async () => { await new Promise((r) => setTimeout(r, 25)); });
  expect(seen.length).toBeGreaterThan(0);
  expect(seen.every((x) => x.moved === HNX_TO_HOSE)).toBe(true);
  act(() => root.unmount());
  vi.unstubAllGlobals();
});
