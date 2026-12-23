import test from "node:test";
import assert from "node:assert/strict";
import { legacyMarketApiBase, PROJECT_A_URL } from "../src/market/legacyBase.js";

test("cờ QMS_ROUTES tắt + không đặt biến: Project A như main (hành vi mặc định không đổi)", () => {
  assert.equal(legacyMarketApiBase({}), PROJECT_A_URL);
  assert.equal(legacyMarketApiBase({ FEATURE_QMS_ROUTES: "0" }), PROJECT_A_URL);
  assert.equal(legacyMarketApiBase({ FEATURE_QMS_ROUTES: "abc" }), PROJECT_A_URL);
});

test("cờ QMS_ROUTES bật + không đặt biến: Gateway tự gọi chính mình (cổng PORT, mặc định 4000)", () => {
  for (const v of ["1", "true", " ON ", "yes"]) assert.equal(legacyMarketApiBase({ FEATURE_QMS_ROUTES: v, PORT: "8080" }), "http://127.0.0.1:8080", v);
  assert.equal(legacyMarketApiBase({ FEATURE_QMS_ROUTES: "1" }), "http://127.0.0.1:4000");
});

test("LEGACY_MARKET_API_BASE đặt rõ luôn thắng (đường lùi về Project A khi sự cố), bỏ dấu / cuối", () => {
  assert.equal(legacyMarketApiBase({ FEATURE_QMS_ROUTES: "1", LEGACY_MARKET_API_BASE: "https://tuan-quant-scanner-psi.vercel.app/" }), PROJECT_A_URL);
  assert.equal(legacyMarketApiBase({ LEGACY_MARKET_API_BASE: "  http://x:1//  " }), "http://x:1");
  assert.equal(legacyMarketApiBase({ FEATURE_QMS_ROUTES: "1", LEGACY_MARKET_API_BASE: "" }), "http://127.0.0.1:4000");
});
