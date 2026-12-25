// Smart Note Blueprint v2 — Bước 4: cảnh báo mô hình trên Gateway (/ta/alerts = khung nhìn loại "pattern" của kho chung):
// đổi dạng API <-> kho, giữ cảnh báo khác khi PUT, đổi trạng thái mô hình, mô hình đúng mẫu nhất, xác nhận nến + KL sau phiên.
import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryStore } from "../src/market/store/memoryStore.js";
import { createElliottAlertEvaluator, isPostClose, listUserAlerts, sanitizeAlerts, saveUserAlerts } from "../src/market/watchlists/userElliottAlerts.js";
import { fromTaAlert, mergeTaAlerts, taView, toApiCondition, toStoreCondition } from "../src/market/watchlists/taAlerts.js";

const KEY = "D|SYM_TRIANGLE|2026-09-01";
const ta = (id, condition, over = {}) => ({ id, symbol: "NAB", label: "Tam giác đối xứng", condition, meta: { patternKey: KEY, role: "breakout", stars: 4 }, ...over });
const LIVE = new Date("2026-10-23T03:00:00Z"); // 10:00 VN thứ Sáu — trong phiên
const POST = new Date("2026-10-23T07:50:00Z"); // 14:50 VN — sau ATC

test("T-231: chuông Elliott (ewDone / ewTarget) giữ meta mô hình; vai trò lạ vẫn bị bỏ meta", () => {
  const c = { kind: "price_level", price: 91, direction: "above" };
  const out = sanitizeAlerts(["ewDone", "ewTarget", "laLung"].map((role, k) => fromTaAlert(ta(`e${k}`, c, { meta: { patternKey: KEY, role, stars: 3 } }))));
  assert.deepEqual(out.map((a) => a.meta ?? null), [{ patternKey: KEY, role: "ewDone", stars: 3 }, { patternKey: KEY, role: "ewTarget", stars: 3 }, null]);
});

test("đổi dạng API <-> kho (4 loại điều kiện) + kiểm dữ liệu kho giữ loại pattern, xác nhận nến, meta mô hình", () => {
  const api = [
    { kind: "price_level", price: 13250, direction: "above", confirm: true },
    { kind: "trendline_cross", d0: "2026-09-01", p0: 13500, d1: "2026-11-20", p1: 12900, direction: "above" },
    { kind: "pattern_state_change", patternKey: KEY, lastState: "FORMING" },
    { kind: "top_fit_developing" },
  ];
  for (const c of api) assert.deepEqual(toApiCondition(toStoreCondition(c)), c.kind === "top_fit_developing" ? { ...c, firedKeys: [] } : c);
  assert.equal(toStoreCondition({ kind: "rsi" }), null);
  const out = sanitizeAlerts(api.map((c, k) => fromTaAlert(ta(`a${k}`, c))));
  assert.deepEqual(out.map((a) => [a.kind, a.condition.type, a.condition.confirm ?? false, a.oneShot, a.cooldownMin]), [
    ["pattern", "level", true, true, 240], ["pattern", "line", false, true, 240], ["pattern", "pattern_state", false, false, 30], ["pattern", "top_fit", false, false, 30],
  ]);
  assert.deepEqual(out[0].meta, { patternKey: KEY, role: "breakout", stars: 4 });
  assert.equal(sanitizeAlerts([{ ...fromTaAlert(ta("x", api[2])), condition: { type: "pattern_state", key: "sai" } }]).length, 0);
});

test("PUT /ta/alerts chỉ thay cảnh báo loại pattern, giữ cảnh báo giá / Elliott; khung nhìn lọc theo loại + mã", () => {
  const cur = [{ id: "e1", kind: "invalidation", symbol: "FPT" }, { id: "p1", kind: "price", symbol: "NAB" }, { id: "old", kind: "pattern", symbol: "NAB" }];
  const merged = mergeTaAlerts(cur, [ta("n1", { kind: "price_level", price: 1, direction: "above" })]);
  assert.deepEqual(merged.map((a) => a.id), ["e1", "p1", "n1"]);
  const view = taView({ alerts: [...merged.slice(0, 2), { ...merged[2], condition: { type: "level", price: 1, side: "above" } }],
    events: [{ id: "v1", alertId: "n1", kind: "pattern", symbol: "NAB", read: false }, { id: "v2", alertId: "e1", kind: "invalidation", symbol: "FPT", read: false }], disclaimer: "d" }, "nab");
  assert.deepEqual(view.alerts.map((a) => [a.id, a.condition.kind]), [["n1", "price_level"]]);
  assert.deepEqual([view.events.map((e) => e.id), view.unread], [["v1"], 1]);
});

test("đổi trạng thái mô hình: lượt đầu ghi trạng thái (không báo); đổi -> báo + Telegram; không còn trong danh sách -> hết hiệu lực", async () => {
  const store = createMemoryStore();
  await saveUserAlerts(store, "u1", { alerts: [fromTaAlert(ta("s1", { kind: "pattern_state_change", patternKey: KEY }, { channels: { telegram: true } }))] }, { allowTelegram: true });
  let state = "FORMING", listed = true; const sent = []; let t = LIVE;
  const patterns = { doc: async () => ({ results: [{ ticker: "NAB", patterns: listed ? [{ timeframe: "D", type: "SYM_TRIANGLE", startDate: "2026-09-01", state }] : [] }] }), detail: async () => null };
  const ev = createElliottAlertEvaluator({ store, service: { getQuotes: async () => ({ quotes: {} }) }, patterns, send: (m) => sent.push(m), now: () => t, log: { warn() {} } });
  assert.deepEqual(await ev.tick(), { checked: 1, fired: 0 });
  assert.equal((await listUserAlerts(store, "u1")).alerts[0].condition.lastState, "FORMING");
  state = "BREAKOUT"; t = new Date(LIVE.getTime() + 60_000);
  assert.deepEqual(await ev.tick(), { checked: 1, fired: 1 });
  const l = await listUserAlerts(store, "u1");
  assert.match(l.events[0].message, /^Mô hình NAB: Tam giác đối xứng chuyển Đang hình thành → Phá vỡ\./);
  assert.equal(l.alerts[0].enabled, true); // báo lặp, không tự tắt
  assert.match(sent[0], /Cảnh báo do bạn đặt/);
  listed = false; t = new Date(LIVE.getTime() + 40 * 60_000);
  await ev.tick();
  assert.match((await listUserAlerts(store, "u1")).events[0].message, /Phá vỡ → Hết hiệu lực/);
});

test("đúng mẫu nhất: báo một lần cho mỗi mô hình Top-Fit mới (cùng công thức với giao diện)", async () => {
  const store = createMemoryStore();
  await saveUserAlerts(store, "u1", { alerts: [fromTaAlert({ id: "f1", symbol: "NAB", label: "", condition: { kind: "top_fit_developing" } })] });
  const day = (i) => new Date(Date.UTC(2026, 0, 5) + i * 864e5).toISOString().slice(0, 10);
  const bars = Array.from({ length: 40 }, (_, i) => { const w = 2 - (1.5 * i) / 39; return [day(i), 100, 100 + w, 100 - w, 100, 2000 - (1500 * i) / 39]; });
  const pts = [[0, 104], [8, 96.6], [16, 102.4], [24, 98.2], [30, 101]].map(([d, price], k) => ({ name: String(k + 1), i: d, date: day(d), price }));
  const p = { timeframe: "D", type: "SYM_TRIANGLE", label: "Tam giác đối xứng", dir: "bull", state: "FORMING", startDate: day(0), endDate: day(39), width: 40, heightPct: 8, distancePct: 1.2, apexBarsAhead: 12,
    points: pts, lines: [{ name: "t", p0: 104, p1: 101, d0: day(0), d1: day(30) }, { name: "b", p0: 96, p1: 99, d0: day(2), d1: day(32) }],
    checks: [{ key: "volContract", ok: true }], context: { withTrend: true, counterTrend: false, divergence: false, trianglePosition: null },
    plan: { rr: 3.5 }, barSignals: { warn: [], confirm: [{}] }, breakout: null };
  let t = LIVE;
  const ev = createElliottAlertEvaluator({ store, service: { getQuotes: async () => ({ quotes: {} }) }, patterns: { doc: async () => null, detail: async () => ({ daily: [p], weekly: [], bars: { daily: bars, weekly: [] } }) }, now: () => t, log: { warn() {} } });
  assert.deepEqual(await ev.tick(), { checked: 1, fired: 1 });
  assert.match((await listUserAlerts(store, "u1")).events[0].message, /^Mô hình NAB: ĐÚNG MẪU NHẤT — Tam giác đối xứng \(khung ngày\) Form-Fit 100% · 4★/);
  t = new Date(LIVE.getTime() + 40 * 60_000);
  assert.deepEqual(await ev.tick(), { checked: 1, fired: 0 }); // cùng mô hình -> không báo lại
});

test("kèm xác nhận nến + KL: không kiểm trong phiên; sau phiên chỉ báo khi KL ≥ 1,5× TB 20 phiên", async () => {
  assert.equal(isPostClose(POST), true); assert.equal(isPostClose(LIVE), false);
  const run = async (vol, t) => {
    const store = createMemoryStore();
    await saveUserAlerts(store, "u1", { alerts: [fromTaAlert(ta("c1", { kind: "price_level", price: 13000, direction: "above", confirm: true }))] });
    const bars = Array.from({ length: 25 }, (_, i) => ({ date: `2026-09-${String(i + 1).padStart(2, "0")}`, volume: 1000 }));
    const ev = createElliottAlertEvaluator({ store, service: { getQuotes: async () => ({ quotes: { NAB: { price: 13300, totalVolume: vol } } }), getOhlcv: async () => ({ bars }) }, now: () => t, log: { warn() {} } });
    return { res: await ev.tick(), list: await listUserAlerts(store, "u1") };
  };
  assert.deepEqual((await run(2000, LIVE)).res, { checked: 1, fired: 0 });
  const ok = await run(1600, POST);
  assert.deepEqual(ok.res, { checked: 1, fired: 1 });
  assert.match(ok.list.events[0].message, /^Mô hình NAB: giá 13\.300 chạm\/vượt mức 13\.000 · đóng cửa xác nhận, KL 1,6× TB20/);
  assert.deepEqual((await run(1400, POST)).res, { checked: 1, fired: 0 });
});
