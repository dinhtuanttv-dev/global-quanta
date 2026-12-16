// PA4 (16/12/2026, docs/price-action-dock): cảnh báo mức giá "chỉ theo giá đóng cửa" (close: true) cho setup Price Action —
// kiểm sau phiên, không đòi khối lượng; cảnh báo cũ (không cờ) giữ nguyên hành vi trong phiên.
import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryStore } from "../src/market/store/memoryStore.js";
import { createElliottAlertEvaluator, listUserAlerts, sanitizeAlerts, saveUserAlerts } from "../src/market/watchlists/userElliottAlerts.js";
import { toApiCondition, toStoreCondition } from "../src/market/watchlists/taAlerts.js";

const LIVE = new Date("2026-10-23T03:00:00Z"); // 10:00 VN thứ Sáu — trong phiên
const POST = new Date("2026-10-23T07:50:00Z"); // 14:50 VN — sau ATC
const alert = (condition, over = {}) => ({ id: "p1", symbol: "HPG", timeframe: "D", kind: "price", label: "Price Action · cắt lỗ", condition, source: "mine",
  channels: { telegram: false }, enabled: true, oneShot: true, cooldownMin: 240, createdAt: "2026-10-22T00:00:00Z", lastFiredAt: null, firedCount: 0, ...over });

test("kiểm dữ liệu: giữ close cho mức giá; confirm thắng close; loại khác bỏ cờ", () => {
  const [a, b] = sanitizeAlerts([alert({ type: "level", price: 19650, side: "below", close: true }), { ...alert({ type: "level", price: 19650, side: "below", close: true, confirm: true }), id: "p2" }]);
  assert.deepEqual(a.condition, { type: "level", price: 19650, side: "below", close: true });
  assert.deepEqual(b.condition, { type: "level", price: 19650, side: "below", confirm: true });
  assert.deepEqual(sanitizeAlerts([alert({ type: "level", price: 1, side: "above", close: "yes" })])[0].condition, { type: "level", price: 1, side: "above" });
  // /ta/alerts: đổi dạng qua lại giữ cờ
  const api = { kind: "price_level", price: 20200, direction: "above", close: true };
  assert.deepEqual(toApiCondition(toStoreCondition(api)), api);
});

async function run(condition, t, price) {
  const store = createMemoryStore();
  await saveUserAlerts(store, "u1", { alerts: [alert(condition)] });
  const ev = createElliottAlertEvaluator({ store, service: { getQuotes: async () => ({ quotes: { HPG: { price, totalVolume: 10 } } }), getOhlcv: async () => ({ bars: [] }) }, now: () => t, log: { warn() {} } });
  return { res: await ev.tick(), list: await listUserAlerts(store, "u1") };
}

test("close: không báo trong phiên dù giá đã thủng; sau phiên báo theo giá đóng cửa, không cần khối lượng", async () => {
  const c = { type: "level", price: 19650, side: "below", close: true };
  assert.deepEqual((await run(c, LIVE, 19500)).res, { checked: 1, fired: 0 });
  const post = await run(c, POST, 19500);
  assert.deepEqual(post.res, { checked: 1, fired: 1 });
  assert.match(post.list.events[0].message, /^Cảnh báo HPG: giá 19\.500 chạm\/thủng mức 19\.650 · giá đóng cửa — Price Action · cắt lỗ\./);
  assert.deepEqual((await run(c, POST, 19700)).res, { checked: 1, fired: 0 });
});

test("không cờ: hành vi cũ — báo trong phiên, không kiểm sau phiên", async () => {
  const c = { type: "level", price: 19650, side: "below" };
  assert.deepEqual((await run(c, LIVE, 19500)).res, { checked: 1, fired: 1 });
  assert.deepEqual((await run(c, POST, 19500)).res, { checked: 1, fired: 0 });
});
