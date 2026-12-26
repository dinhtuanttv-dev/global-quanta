// T-237 V4 — chấm tiêu chí, ghim, cảnh báo theo vòng đời, mô hình vừa thất bại. Cờ FEATURE_SN_V4.
import test from "node:test";
import assert from "node:assert/strict";
import { dedupeChecks, fromPring, pringCheck } from "../src/market/strategies/patternNotes.js";
import { sanitizePin } from "../src/market/watchlists/userNotePins.js";
import { createMemoryStore } from "../src/market/store/memoryStore.js";
import { createElliottAlertEvaluator, listUserAlerts, saveUserAlerts } from "../src/market/watchlists/userElliottAlerts.js";
import { fromTaAlert } from "../src/market/watchlists/taAlerts.js";

const withV4 = async (on, fn) => {
  const prev = process.env.FEATURE_SN_V4;
  if (on) process.env.FEATURE_SN_V4 = "1"; else delete process.env.FEATURE_SN_V4;
  try { return await fn(); } finally { if (prev == null) delete process.env.FEATURE_SN_V4; else process.env.FEATURE_SN_V4 = prev; }
};

const checks = [
  { key: "vol", label: "KL co lại trong mô hình (ch6, ch9)", ok: true, value: -1 },
  { key: "prior", label: "Mô hình tiếp diễn theo xu hướng trước", ok: true },
  { key: "touches", label: "Tổng số lần chạm", ok: true, value: 5 },
  { key: "height", label: "Chiều cao mô hình", ok: false, value: 0.02 },
  { key: "volContract", label: "Khối lượng co lại khi hình thành", ok: true, value: -1 },
  { key: "boVol", label: "Khối lượng khi phá vỡ xuống (không bắt buộc)", ok: true, value: 0.8 },
];

test("T1–T3: điều kiện vốn bắt buộc thành mô tả, bỏ dòng khối lượng trùng; cờ tắt y như cũ", () => withV4(true, () => {
  const out = dedupeChecks(checks).map((c) => pringCheck(c, "D"));
  assert.equal(out.length, 5);
  assert.deepEqual(out.map((c) => [c.ok, c.info === true]), [[true, false], [null, true], [null, true], [false, false], [null, true]]);
}));

test("cờ tắt: tiêu chí và số dòng giữ nguyên", () => withV4(false, () => {
  assert.equal(dedupeChecks(checks).length, 6);
  assert.ok(dedupeChecks(checks).map((c) => pringCheck(c, "D")).every((c) => !c.info && typeof c.ok === "boolean"));
}));

test("thẻ mang biên đối diện (đang hình thành) và lý do thất bại", () => {
  const base = { timeframe: "D", type: "SYM_TRIANGLE", label: "x", startDate: "2026-01-01", endDate: "2026-02-01", checks: [], targets: [] };
  assert.equal(fromPring({ ...base, state: "FORMING", opposite: 96.123 }, null).borderOpposite, 96.12);
  const f = fromPring({ ...base, state: "FAILED", opposite: 96, failure: { date: "2026-02-10", reason: "quay lại thân" } }, null);
  assert.equal(f.borderOpposite, undefined);
  assert.deepEqual(f.failure, { date: "2026-02-10", reason: "quay lại thân" });
});

test("ghim giữ ngày cuối và phiên đầu tiên vắng; ngày sai dạng bị bỏ", () => {
  const pin = sanitizePin({ id: "a", source: "patterns", timeframe: "D", title: "t", end: "2026-02-01", missingSince: "hôm qua" });
  assert.equal(pin.end, "2026-02-01");
  assert.equal("missingSince" in pin, false);
});

const KEY = "D|SYM_TRIANGLE|2026-09-01";
const day = (d) => new Date(`${d}T03:00:00Z`);

async function run(on, steps, alert) {
  return withV4(on, async () => {
    const store = createMemoryStore();
    await saveUserAlerts(store, "u1", { alerts: [fromTaAlert(alert)] });
    let t, state, price = 0;
    const patterns = { doc: async () => ({ results: [{ ticker: "NAB", patterns: state ? [{ timeframe: "D", type: "SYM_TRIANGLE", startDate: "2026-09-01", state }] : [] }] }), detail: async () => null };
    const ev = createElliottAlertEvaluator({ store, patterns, service: { getQuotes: async () => ({ quotes: { NAB: { price } } }) }, now: () => t, log: { warn() {} } });
    const out = [];
    for (const [date, s, p] of steps) { t = day(date); state = s; price = p ?? 0; await ev.tick(); out.push((await listUserAlerts(store, "u1")).events); }
    return out;
  });
}
const stateAlert = { id: "s1", symbol: "NAB", label: "Tam giác", condition: { kind: "pattern_state_change", patternKey: KEY }, meta: { patternKey: KEY, role: "state" } };

test("T14: vắng dưới 5 phiên không báo hết hiệu lực; đủ 5 phiên mới báo; cờ tắt báo ngay", async () => {
  const steps = [["2026-10-19", "FORMING"], ["2026-10-20", null], ["2026-10-22", null], ["2026-10-27", null]];
  const on = await run(true, steps, stateAlert);
  assert.deepEqual(on.map((e) => e.length), [0, 0, 0, 1]);
  assert.match(on[3][0].message, /Hết hiệu lực/);
  const off = await run(false, steps, stateAlert);
  assert.equal(off[1].length, 1);
});

test("T14: thấy lại trước hạn thì xoá dấu vắng, không báo", async () => {
  const on = await run(true, [["2026-10-19", "FORMING"], ["2026-10-20", null], ["2026-10-21", "FORMING"], ["2026-10-28", null]], stateAlert);
  assert.deepEqual(on.map((e) => e.length), [0, 0, 0, 0]);
});

const lineAlert = { id: "p1", symbol: "NAB", label: "Tam giác", condition: { kind: "price_level", price: 13000, direction: "above" }, meta: { patternKey: KEY, role: "breakout" } };

test("T14: cảnh báo mức của mô hình đã thất bại không kêu; còn hiệu lực thì ghi rõ chỉ là chạm biên", async () => {
  const dead = await run(true, [["2026-10-23", "FAILED", 13300]], lineAlert);
  assert.equal(dead[0].length, 0);
  const live = await run(true, [["2026-10-23", "FORMING", 13300]], lineAlert);
  assert.match(live[0][0].message, /chạm đường biên, chưa phải phá vỡ/);
  const off = await run(false, [["2026-10-23", "FAILED", 13300]], lineAlert);
  assert.equal(off[0].length, 1);
});
