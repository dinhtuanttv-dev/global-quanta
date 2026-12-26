process.env.MARKET_ALERTS_ENABLED = "false";

import test from "node:test";
import assert from "node:assert/strict";
import { createMarketDataService } from "../src/market/marketDataService.js";
import { createMemoryStore } from "../src/market/store/memoryStore.js";

test("T-256: từ 28/12/2026 mã nguồn còn ghi HNX được trả là HOSE, và bộ lọc theo sàn dùng sàn đó", async (t) => {
  const now = Date.parse("2026-12-28T03:00:00Z");
  t.mock.timers.enable({ apis: ["Date"], now });
  const store = createMemoryStore();
  await store.upsertMarketDaily([["SHS", "HNX"], ["FPT", "HOSE"]].map(([symbol, exchange]) => ({ symbol, date: "2026-12-23", exchange, open: 10, high: 10, low: 10, close: 10, closeAdj: 10, refPrice: 10, ceiling: 11, floor: 9, volume: 1, value: 1e9, foreignBuyVal: 0, foreignSellVal: 0 })));
  const ssi = { source: "SSI_FC_V2", isConfigured: () => true, getSecurities: async () => [{ symbol: "SHS", exchange: "HNX", name: "SHS" }, { symbol: "FPT", exchange: "HOSE", name: "FPT" }] };
  const service = createMarketDataService({ providers: { ssiFcV2: ssi }, store, now: () => now });
  const all = await service.getSecurities({});
  assert.equal(all.securities.find((s) => s.symbol === "SHS").exchange, "HOSE");
  assert.deepEqual((await service.getSecurities({ exchange: "HOSE" })).securities.map((s) => s.symbol).sort(), ["FPT", "SHS"]);
  assert.deepEqual((await service.getSecurities({ exchange: "HNX" })).securities, []);
});
