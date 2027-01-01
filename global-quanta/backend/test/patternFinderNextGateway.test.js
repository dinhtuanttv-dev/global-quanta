import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createMemoryStore } from "../src/market/store/memoryStore.js";
import { createFinder } from "../src/market/patternFinder/service.js";
import { mountFinder } from "../src/market/patternFinder/routes.js";
import { createNextLedger, LEDGER_PREFIX, MIN_FREE_BYTES } from "../src/market/patternFinder/nextLedger.js";
import { roundTick, nextSession } from "../src/market/patternFinder/rehearsal.js";
import { sessions } from "../src/market/patternFinder/sessions.js";
import { readFeatureFlags } from "../src/market/featureFlags.js";

// Chỉ dùng ngày trước 2025 (giai đoạn 2025+ khoá).
const raw = [];
for (let t = Date.parse("2023-01-02"); t <= Date.parse("2024-06-28"); t += 86_400_000) raw.push(new Date(t).toISOString().slice(0, 10));
const days = sessions(raw.filter((d) => new Date(d).getUTCDay() % 6), "2024-06-28").slice(-300);
const asOf = days.at(-1);
const walk = (seed) => {
  let s = seed, p = 30_000;
  const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
  return days.map((date) => {
    p = roundTick(p * (1 + (rnd() - 0.5) * 0.045), "HOSE");
    return { date, open: p, high: p, low: p, close: p, volume: 1e6, value: p * 1e6 };
  });
};
const tickers = Array.from({ length: 30 }, (_, i) => "A" + String(i).padStart(2, "0"));
const series = new Map(tickers.map((t, i) => [t, walk(i + 7)]));

async function fixture({ features = { finderNext: true }, rights = () => ({ events: [] }) } = {}) {
  const store = createMemoryStore();
  await store.setKv("scanner:universe", { tickers: tickers.map((ticker) => ({ ticker, exchange: "HOSE" })) });
  await store.upsertMarketDaily(tickers.map((symbol) => { const b = series.get(symbol).at(-1); return { symbol, date: asOf, exchange: "HOSE", open: b.close, high: b.close, low: b.close, close: b.close, volume: b.volume, value: b.value }; }));
  const finder = createFinder({
    store, features, day: () => asOf,
    corporateActions: { prefetch: async () => {}, get: async () => ({ covered: true, events: [] }) },
    nextSources: { rights, version: () => "v1" },
    load: async () => ({ universe: tickers.map((ticker) => ({ ticker, exchange: "HOSE" })), benchBars: series.get("A00"), seriesOf: series }),
  });
  return { store, finder };
}

test("cờ: phải bật riêng, dù Pattern Finder đã bật", () => {
  assert.equal(readFeatureFlags({ FEATURE_AI_PATTERN_FINDER: "1" }).finderNext, undefined);
  assert.equal(readFeatureFlags({ FEATURE_PATTERN_NEXT: "1" }).finderNext, undefined);
  assert.equal(readFeatureFlags({ FEATURE_AI_PATTERN_FINDER: "1", FEATURE_PATTERN_NEXT: "1" }).finderNext, true);
});
test("worker chạy nhiều lô; mã có quyền mua bị bỏ; kết quả được nhớ", async (t) => {
  const { finder } = await fixture({ rights: (s) => ({ events: s === "A01" ? [{ cat: "RIGHTS", ex: nextSession(asOf) }] : [] }) });
  t.after(() => finder.close());
  const first = await finder.tomorrow();
  assert.equal(first.asOf, asOf);
  assert.equal(first.session, nextSession(asOf));
  assert.equal(first.scanned + Object.values(first.skipped).reduce((a, b) => a + b, 0), 30);
  assert.equal(first.skipped.RIGHTS, 1);
  assert.ok(first.scanned > 25 && first.rows.length > 0);
  assert.equal(await finder.tomorrow(), first);
});
test("route: cờ tắt 404, chưa đăng nhập 401, đăng nhập thì trả danh sách không kèm dữ liệu sổ", async (t) => {
  const on = await fixture(), off = await fixture({ features: {} });
  t.after(() => { on.finder.close(); off.finder.close(); });
  const get = async ({ finder }, features, auth) => {
    const app = express(), router = express.Router();
    mountFinder(router, () => ({ finder, features }), (fn) => (req, res) => fn(req, res).catch((e) => res.status(e.statusCode ?? 500).json({ error: e.message })),
      async (h) => { if (h !== "Bearer ok") throw Object.assign(new Error("auth"), { statusCode: 401 }); return "u"; });
    app.use(router);
    const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
    try { const res = await fetch(`http://127.0.0.1:${server.address().port}/pattern-finder/tomorrow`, { headers: auth ? { authorization: auth } : {} }); return { status: res.status, body: await res.json() }; }
    finally { server.close(); }
  };
  assert.equal((await get(off, {}, "Bearer ok")).status, 404);
  assert.equal((await get(on, { finderNext: true })).status, 401);
  const ok = await get(on, { finderNext: true }, "Bearer ok");
  assert.equal(ok.status, 200);
  assert.ok(ok.body.rows.length);
  assert.equal(ok.body.raw, undefined);
  assert.equal(ok.body.controls, undefined);
});
test("sổ: ghi một lần, không đè khi đọc lỗi, không ghi khi không bền; chấm bằng giá thật", async () => {
  const kv = new Map();
  let broken = false;
  const store = { localFirst: true, getKv: async (k) => (!broken && kv.has(k) ? { value: structuredClone(kv.get(k)) } : null), setKv: async (k, v) => kv.set(k, structuredClone(v)), listKv: async (p) => [...kv.keys()].filter((k) => k.startsWith(p)) };
  const ledger = createNextLedger({ store, free: () => MIN_FREE_BYTES + 1 });
  const row = (symbol, extra) => ({ symbol, exchange: "HOSE", rule: "double", kind: "NEW", ref: 30_000, refBasis: "CLOSE", p: 0.4, runs: [{ from: 30_000, to: 30_500, p: 0.4 }], ...extra });
  const result = { asOf: "2024-06-27", session: "2024-06-28", version: "pf-next-1", rules: "pf-3.0", raw: [row("AAA"), row("BBB"), row("CCC"), row("DDD", { p: 0.01 }), row("EEE", { kind: "KEEP" })], controls: [{ symbol: "FFF", rules: ["vcp"], vol: 0.02 }] };
  assert.deepEqual(await ledger.record(result), { recorded: 3, controls: 1 });
  assert.deepEqual(await ledger.record({ ...result, raw: [] }), { skipped: "RECORDED" });
  broken = true;
  await assert.rejects(ledger.record({ ...result, session: "2024-06-29" }), /Không đọc được/);
  broken = false;
  assert.equal(kv.get(LEDGER_PREFIX + "2024-06").sessions["2024-06-28"].rows.length, 3);
  assert.deepEqual(await createNextLedger({ store, free: () => 1 }).record({ ...result, session: "2024-07-01" }), { skipped: "DISK_LOW" });
  assert.deepEqual(await createNextLedger({ store: { ...store, localFirst: false } }).record(result), { skipped: "NOT_LOCAL" });

  assert.deepEqual(await ledger.pending("2024-07-01"), ["2024-06-28"]);
  const daily = new Map([["AAA", { close: 30_200, volume: 10, refPrice: 30_000 }], ["BBB", { close: 30_200, volume: 0 }], ["CCC", { close: 30_200, volume: 10, refPrice: 27_000 }]]);
  await ledger.grade("2024-06-28", { daily, detectOn: async (items) => new Map(items.map((x) => [`${x.symbol}|${x.rule}`, x.symbol === "AAA"])) });
  const graded = kv.get(LEDGER_PREFIX + "2024-06").sessions["2024-06-28"].graded;
  assert.deepEqual(graded.excluded, { NO_TRADE: 1, REF_MOVED: 1 });
  assert.deepEqual(graded.rows, [{ symbol: "AAA", rule: "double", p: 0.4, estimated: false, appeared: true, inRange: true }]);
  assert.deepEqual(graded.controls, [{ symbol: "FFF", rule: "vcp", appeared: false }]);
  assert.deepEqual(await ledger.pending("2024-07-01"), []);
});
