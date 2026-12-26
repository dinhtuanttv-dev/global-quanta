process.env.MARKET_ALERTS_ENABLED = "false";

import test from "node:test";
import assert from "node:assert/strict";
import { CHART_LIMITS, getUserChartState, normalizeChartSymbol, sanitizeChartPrimitives, saveUserChartState, MAX_BYTES, MAX_PRIMITIVES } from "../src/market/watchlists/userChartState.js";
import { createMemoryStore } from "../src/market/store/memoryStore.js";

const line = (id) => ({ id, toolType: "trendline", p1: { date: "2026-09-01", price: 60000 }, p2: { date: "2026-09-20", price: 62000 }, createdAt: 1 });

test("sanitizeChartPrimitives: giữ hình hợp lệ, bỏ sai dạng, Elliott đủ 6 điểm", () => {
  const out = sanitizeChartPrimitives([
    line("a"),
    { id: "b", toolType: "laser", p1: {}, p2: {} },
    { id: "c", toolType: "rectangle", p1: { date: "bad", price: 1 }, p2: { date: "2026-01-01", price: 2 } },
    { id: "d", toolType: "elliott", points: [1, 2, 3].map((i) => ({ date: `2026-01-0${i}`, price: i })) },
    { id: "e", toolType: "fibTimeZone", anchor: { date: "2026-02-03T00:00:00Z", price: 5 } },
    { id: "f", toolType: "fibonacci", p1: { date: "2026-01-01", price: 10 }, p2: { date: "2026-01-09", price: 20 }, levels: [{ ratio: 0.5, price: 15 }, { ratio: "x" }] },
  ]);
  assert.deepEqual(out.map((p) => p.id), ["a", "e", "f"]);
  assert.equal(out[1].anchor.date, "2026-02-03T00:00:00Z", "giữ nguyên giờ phút (hình vẽ trên khung intraday)");
  assert.deepEqual(out[2].levels, [{ ratio: 0.5, price: 15 }]);
  assert.throws(() => sanitizeChartPrimitives("x"), /mảng/);
  assert.throws(() => normalizeChartSymbol("vn index"), /symbol/);
  assert.equal(normalizeChartSymbol("vnindex"), "VNINDEX");
});

test("lưu/đọc theo tài khoản + mã; người dùng khác / mã khác không thấy", async () => {
  const store = createMemoryStore();
  const saved = await saveUserChartState(store, "u1", "FPT", { primitives: [line("a")] }, new Date("2026-10-03T12:00:00Z"));
  assert.equal(saved.updatedAt, "2026-10-03T12:00:00.000Z");
  assert.equal((await getUserChartState(store, "u1", "FPT")).primitives.length, 1);
  assert.equal((await getUserChartState(store, "u1", "VNM")).primitives.length, 0);
  assert.equal((await getUserChartState(store, "u2", "FPT")).primitives.length, 0);
  await saveUserChartState(store, "u1", "FPT", { primitives: [] });
  assert.equal((await getUserChartState(store, "u1", "FPT")).primitives.length, 0, "xoá hết hình vẽ được lưu");
});

test("TA-T6a hình chung: kiểu hợp lệ + điểm + chữ được lưu; tên kiểu sai dạng / điểm hỏng bị bỏ", () => {
  const ok = { id: "s1", toolType: "shape", kind: "long", points: [{ date: "2026-10-01", price: 100 }, { date: "2026-10-10", price: 110 }, { date: "2026-10-10", price: 95 }], createdAt: 1 };
  const txt = { id: "s2", toolType: "shape", kind: "text", points: [{ date: "2026-10-02", price: 101 }], text: "  Vùng mua  ", createdAt: 1 };
  const bad = [
    { id: "x1", toolType: "shape", kind: "<b>", points: [{ date: "2026-10-01", price: 1 }] },
    { id: "x2", toolType: "shape", kind: "hline", points: [] },
    { id: "x3", toolType: "shape", kind: "ray", points: [{ date: "<x>", price: 1 }, { date: "2026-10-01", price: 2 }] },
  ];
  const out = sanitizeChartPrimitives([ok, txt, ...bad]);
  assert.deepEqual(out.map((p) => p.id), ["s1", "s2"]);
  assert.equal(out[0].points.length, 3);
  assert.equal(out[1].text, "Vùng mua");
});

const pts = [{ date: "2026-10-01", price: 1 }, { date: "2026-10-05", price: 2 }];
test("T-248: giữ kiểu dáng, tham số, thứ tự, khung hiện, phần lẻ của nến, kiểu hình của bản giao diện mới hơn", () => {
  const style = { color: "#ffffff", width: 2, dash: 1, bold: true, levels: [{ r: 0.618, c: "#fff", on: true }, { r: 1 }] };
  const [a, b, c] = sanitizeChartPrimitives([
    { ...line("a"), style, params: { fee: 0.4 }, z: 3, tf: ["D", "W", "D"] },
    { id: "b", toolType: "shape", kind: "pitchfork", points: [{ ...pts[0], f: 0.25 }, pts[1]], createdAt: 2 },
    { id: "c", toolType: "fibonacci", p1: pts[0], p2: pts[1], levels: Array.from({ length: 24 }, (_, i) => ({ ratio: i / 10, price: i })), style },
  ]);
  assert.deepEqual({ style: a.style, params: a.params, z: a.z, tf: a.tf }, { style, params: { fee: 0.4 }, z: 3, tf: ["D", "W"] });
  assert.equal(b.kind, "pitchfork");
  assert.deepEqual(b.points, [{ ...pts[0], f: 0.25 }, pts[1]]);
  assert.equal(c.levels.length, 24);
  assert.deepEqual(c.style, style);
});
test("T-248: kiểu dáng sai dạng bị lọc, hình vẫn còn; hình cũ không thêm trường nào", () => {
  const long = "x".repeat(500);
  const [a, b, c] = sanitizeChartPrimitives([
    { ...line("a"), style: { "__proto__x": 1, "Bad key": 1, ok: 1, nan: NaN, fn: { deep: 1 }, txt: long, arr: [NaN, { "bad key": 1 }] }, z: "3", tf: ["<x>"], params: [] },
    line("b"),
    { ...line("c"), style: "red", params: null },
  ]);
  assert.deepEqual(a.style, { ok: 1, txt: "x".repeat(120) });
  assert.deepEqual(Object.keys(a).sort(), ["createdAt", "id", "p1", "p2", "style", "toolType"]);
  assert.deepEqual(b, line("b"));
  assert.deepEqual(c, line("c"));
});
test("T-248: quá mức thì từ chối (không cắt bớt hình mới nhất), mức được gửi cho giao diện", async () => {
  assert.equal(sanitizeChartPrimitives(Array.from({ length: MAX_PRIMITIVES }, (_, i) => line(`l${i}`))).length, MAX_PRIMITIVES);
  assert.throws(() => sanitizeChartPrimitives(Array.from({ length: MAX_PRIMITIVES + 1 }, (_, i) => line(`l${i}`))), (e) => e.statusCode === 400 && /500 hình/.test(e.message));
  const stroke = (i) => ({ id: `s${i}`, toolType: "shape", kind: "brush", points: Array.from({ length: 400 }, (_, k) => ({ date: `2026-10-${String(1 + (k % 28)).padStart(2, "0")}`, price: 113500 + k })), createdAt: 1 });
  assert.throws(() => sanitizeChartPrimitives(Array.from({ length: 30 }, (_, i) => stroke(i))), /256KB/);
  const store = createMemoryStore();
  assert.deepEqual((await getUserChartState(store, "u1", "FPT")).limits, { primitives: 500, bytes: MAX_BYTES });
  assert.deepEqual((await saveUserChartState(store, "u1", "FPT", { primitives: [line("a")] })).limits, CHART_LIMITS);
});
test("T-251: giao diện cũ lưu lại không xoá hình kiểu mới; giao diện mới khai kiểu nên xoá là xoá", async () => {
  const store = createMemoryStore(), fork = { id: "k", toolType: "shape", kind: "pitchfork", points: [...pts, pts[0]], createdAt: 2, style: { color: "#ffffff" } };
  await saveUserChartState(store, "u1", "FPT", { primitives: [{ ...line("a"), style: { width: 3 } }, line("b"), fork], kinds: ["pitchfork"] });
  const old = await saveUserChartState(store, "u1", "FPT", { primitives: [line("a")] });
  assert.deepEqual(old.primitives.map((p) => p.id), ["a", "k"], "xoá b là thật, k được giữ");
  assert.deepEqual(old.primitives[0].style, { width: 3 }, "màu / độ dày giao diện cũ không biết thì trả lại");
  assert.deepEqual((await saveUserChartState(store, "u1", "FPT", { primitives: [], kinds: ["hline", "pitchfork"] })).primitives, []);
});
