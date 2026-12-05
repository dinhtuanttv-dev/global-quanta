import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanBars, computeObpR1, runObpR1Once, OBP_R1_KV, OBP_R1_RUNNING_KV } from "../src/market/strategies/obpR1.js";

// Dữ liệu TỔNG HỢP (không phải giá thật).
function series(n, seed) {
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const out = [];
  let close = 50_000;
  for (let i = 0; i < n; i++) {
    const open = close * (1 + (rnd() - 0.5) * 0.01);
    close = Math.max(5_000, open * (1 + Math.sin(i / 40) * 0.004 + (rnd() - 0.5) * 0.045));
    out.push({ date: new Date(Date.UTC(2023, 5, 1 + i)).toISOString(), open, high: Math.max(open, close) * (1 + rnd() * 0.012), low: Math.min(open, close) * (1 - rnd() * 0.012), close, volume: Math.round(1e6 * (0.3 + rnd() * 2)) });
  }
  return out;
}
const memStore = () => { const m = new Map(); return { m, getKv: async (k) => (m.has(k) ? { value: m.get(k) } : null), setKv: async (k, v) => { m.set(k, v); } }; };
const quiet = { log() {}, warn() {} };

test("cleanBars: bỏ nến dở, nến của ngày chạy trở đi, ngày trùng; chuẩn hoá YYYY-MM-DD", () => {
  const b = cleanBars([
    { date: "2025-01-02T00:00:00Z", open: 1, high: 1, low: 1, close: 1, volume: 5 },
    { date: "2025-01-02T07:00:00Z", open: 1, high: 1, low: 1, close: 1, volume: 5 },
    { date: "2025-01-03", open: 1, high: 0.9, low: 1.1, close: 1, volume: -3 },
    { date: "2025-01-06", open: 1, high: 1, low: 1, close: 1, volume: 5, partial: true },
    { date: "2025-01-07", open: 1, high: 1, low: 1, close: 1, volume: 5 },
  ], "2025-01-07");
  assert.deepEqual(b.map((x) => x.date), ["2025-01-02", "2025-01-03"]);
  assert.equal(b[1].high, 1);
  assert.equal(b[1].low, 1);
  assert.equal(b[1].volume, 0);
});

test("computeObpR1 trên dữ liệu tổng hợp: đủ trường, tất định (cùng mã băm ảnh chụp)", async () => {
  const data = { AAA: series(1000, 1), BBB: series(1000, 2), CCC: series(1000, 3) };
  const loadSeries = async (s) => ({ bars: data[s] });
  const a = await computeObpR1({ tickers: Object.keys(data), loadSeries, today: "2026-12-05", log: quiet });
  const b = await computeObpR1({ tickers: ["CCC", "AAA", "BBB"], loadSeries, today: "2026-12-05", log: quiet });
  assert.equal(a.rule, "OBP-r1");
  assert.equal(a.trials, 1);
  assert.equal(a.data.tickers, 3);
  assert.equal(a.data.snapshotHash, b.data.snapshotHash);
  assert.deepEqual(a.verdict.criteria, b.verdict.criteria);
  assert.ok(a.data.records > 0);
  assert.equal(typeof a.verdict.pass, "boolean");
  assert.equal(a.descriptive.calibrationBins.length, 5);
  assert.match(a.engineHash, /^[0-9a-f]{64}$/);
});

test("runObpR1Once: chạy một lần; lần sau trả ALREADY_DONE và không tải dữ liệu", async () => {
  const store = memStore();
  let loads = 0;
  const args = {
    store, today: "2026-12-05", log: quiet,
    tickersOf: async () => ["AAA", "BBB"],
    prepareSeries: async () => async (s) => { loads++; return { bars: series(900, s === "AAA" ? 5 : 6) }; },
  };
  const first = await runObpR1Once(args);
  assert.equal(first.ran, true);
  assert.equal(first.result.attempt, 1);
  assert.ok(store.m.get(OBP_R1_KV));
  const n = loads;
  const second = await runObpR1Once(args);
  assert.equal(second.ran, false);
  assert.equal(second.reason, "ALREADY_DONE");
  assert.equal(loads, n);
});

test("runObpR1Once: cờ đang chạy < 2 giờ -> không chạy trùng; cờ cũ (sập) -> chạy lại, ghi lần thử 2", async () => {
  const t0 = Date.parse("2026-12-05T10:00:00Z");
  const base = { today: "2026-12-05", log: quiet, tickersOf: async () => ["AAA"], prepareSeries: async () => async () => ({ bars: series(700, 9) }) };
  const s1 = memStore();
  s1.m.set(OBP_R1_RUNNING_KV, { startedAt: new Date(t0 - 30 * 60_000).toISOString(), attempt: 1 });
  assert.equal((await runObpR1Once({ ...base, store: s1, now: () => t0 })).reason, "RUNNING");
  const s2 = memStore();
  s2.m.set(OBP_R1_RUNNING_KV, { startedAt: new Date(t0 - 3 * 3600_000).toISOString(), attempt: 1 });
  const r = await runObpR1Once({ ...base, store: s2, now: () => t0 });
  assert.equal(r.ran, true);
  assert.equal(r.result.attempt, 2);
});
