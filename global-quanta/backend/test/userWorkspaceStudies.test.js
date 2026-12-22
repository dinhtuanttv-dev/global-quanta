// T-147 (Chart Pro C4): bố cục tài khoản giữ bản thêm hợp lệ (giống hệt sanitizeStudies phía giao diện), bỏ giá trị lạ.
import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeStudies, sanitizeWorkspace } from "../src/market/watchlists/userWorkspace.js";

test("sanitizeStudies: khoá st1…st6, loại đã biết, kẹp chu kỳ / hệ số, màu #RRGGBB, tối đa 6", () => {
  assert.deepEqual(sanitizeStudies([
    { id: "st1", type: "ma", period: 9999, kind: "hull", color: "#ff0000" },
    { id: "st1", type: "rsi", period: 14 },
    { id: "st9", type: "rsi", period: 14 },
    { id: "st2", type: "__proto__", period: 14 },
    { id: "st3", type: "bb", period: 1, mult: 99, color: "red" },
    { id: "st4", type: "rsi", period: "14", hidden: true },
    null, "x",
  ]), [
    { id: "st1", type: "ma", period: 500, kind: "ema", color: "#ff0000" },
    { id: "st3", type: "bb", period: 2, mult: 5, color: "#E91E63" },
    { id: "st4", type: "rsi", period: 21, color: "#00BCD4", hidden: true },
  ]);
  assert.equal(sanitizeStudies(null), undefined);
  assert.equal(sanitizeStudies(Array.from({ length: 9 }, (_, i) => ({ id: `st${(i % 6) + 1}`, type: "cci", period: 20 }))).length, 6);
});

test("sanitizeWorkspace giữ studies; tài liệu cũ không có studies -> không thêm khoá", () => {
  assert.deepEqual(sanitizeWorkspace({ preset: "clean", studies: [{ id: "st2", type: "atr", period: 10, color: "#2962FF" }] }).studies, [{ id: "st2", type: "atr", period: 10, color: "#2962FF" }]);
  assert.equal("studies" in sanitizeWorkspace({ preset: "clean" }), false);
});
