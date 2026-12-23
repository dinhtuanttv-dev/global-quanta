import test from "node:test";
import assert from "node:assert/strict";
import { legacyMarketApiBase } from "../src/market/legacyBase.js";

test("không đặt biến: Gateway tự gọi chính mình (cổng PORT, mặc định 4000), KHÔNG còn địa chỉ Project A", () => {
  assert.equal(legacyMarketApiBase({}), "http://127.0.0.1:4000");
  assert.equal(legacyMarketApiBase({ PORT: "8080" }), "http://127.0.0.1:8080");
  assert.equal(legacyMarketApiBase({ FEATURE_QMS_ROUTES: "0", PORT: "9" }), "http://127.0.0.1:9");
  assert.equal(legacyMarketApiBase({ LEGACY_MARKET_API_BASE: "   " }), "http://127.0.0.1:4000");
});

test("LEGACY_MARKET_API_BASE đặt rõ vẫn thắng (thử nghiệm), bỏ dấu / cuối", () => {
  assert.equal(legacyMarketApiBase({ LEGACY_MARKET_API_BASE: "  http://x:1//  " }), "http://x:1");
  assert.equal(legacyMarketApiBase({ FEATURE_QMS_ROUTES: "1", LEGACY_MARKET_API_BASE: "https://gw.example/" }), "https://gw.example");
});
