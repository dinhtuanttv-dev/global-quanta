// T-143 (Chart Pro C1): bố cục tài khoản giữ kiểu dáng chỉ báo hợp lệ, bỏ khoá / giá trị lạ.
import test from "node:test";
import assert from "node:assert/strict";
import { sanitizePlotStyles, sanitizeWorkspace } from "../src/market/watchlists/userWorkspace.js";

test("sanitizePlotStyles: khoá đã biết, #RRGGBB, độ dày 1–4, nét hợp lệ", () => {
  assert.deepEqual(sanitizePlotStyles({ "rsi.line": { color: "#ff0000", width: 3, dash: "dashed", visible: false }, "macd.macd": { color: "red", width: 7 },
    "elliottV4.label": { color: "#ff0000" }, "__proto__.x": { color: "#ff0000" }, "maSet.ema21": { width: 2 } }),
  { "rsi.line": { color: "#FF0000", width: 3, dash: "dashed", visible: false }, "maSet.ema21": { width: 2 } });
  assert.equal(sanitizePlotStyles(null), undefined);
  assert.equal(sanitizePlotStyles([]), undefined);
});

test("sanitizeWorkspace giữ plotStyles; tài liệu cũ không có plotStyles -> không thêm khoá", () => {
  assert.deepEqual(sanitizeWorkspace({ preset: "clean", plotStyles: { "rsi.line": { width: 2 } } }).plotStyles, { "rsi.line": { width: 2 } });
  assert.equal("plotStyles" in sanitizeWorkspace({ preset: "clean" }), false);
});

test("T-145: paneOrder / paneCollapsed — chỉ chuỗi khoá hợp lệ, không trùng, ≤ 16; không có -> không thêm khoá", () => {
  const w = sanitizeWorkspace({ paneOrder: ["stoch", "macd", "stoch", 5, "x y", "<script>"], paneCollapsed: "rsi" });
  assert.deepEqual(w.paneOrder, ["stoch", "macd"]);
  assert.equal("paneCollapsed" in w, false);
  assert.equal(sanitizeWorkspace({ paneOrder: Array.from({ length: 30 }, (_, i) => `p${i}x`) }).paneOrder.length, 16);
});
