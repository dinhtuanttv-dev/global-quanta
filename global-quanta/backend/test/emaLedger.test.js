import test from "node:test";
import assert from "node:assert/strict";
import { rng } from "../src/market/structure/ml.js";
import { RULES, RULES_HASH, evaluateRules, score3 } from "../src/market/structure/emaRules.js";
import { toStock, buildDay, scoreDay, summarize, SETTLE } from "../src/market/structure/emaLedger.js";
import { createEma3Ledger, EMA3_EV_PREFIX, EMA3_INDEX_KV } from "../src/market/structure/emaLedgerService.js";
import { readFeatureFlags } from "../src/market/featureFlags.js";
import { backupPrefixes } from "../src/market/ledgerBackup.js";

const DAYS = 520;
const dates = Array.from({ length: DAYS }, (_, i) => new Date(Date.UTC(2025, 0, 1) + i * 86400000).toISOString().slice(0, 10));
const index = dates.map((_, i) => 100 * 1.0004 ** i);
function makeBars(seed, n = 80) {
  const R = rng(seed), N = () => Math.sqrt(-2 * Math.log(R() || 1e-12)) * Math.cos(2 * Math.PI * R());
  return Array.from({ length: n }, (_, k) => {
    let price = 20000;
    return [`S${String(k).padStart(2, "0")}`, dates.map((date) => { const open = price; price = open * Math.exp(0.001 + 0.018 * N()); return { date, open, high: Math.max(open, price) * 1.006, low: Math.min(open, price) * 0.994, close: price, volume: 1e6, value: 2e10 * (0.5 + R()) }; })];
  });
}
const BARS = makeBars(7);
const data = (to) => {
  const ds = dates.slice(0, to), cal = new Map(ds.map((d, i) => [d, i]));
  return { dates: ds, index: index.slice(0, to), stocks: BARS.map(([c, b]) => toStock(c, b.slice(0, to), cal, "HOSE")) };
};
/** Phiên đầu tiên từ 400 có ít nhất `min` tín hiệu. */
const busyDay = (min) => { for (let to = 400; to < 480; to++) { const d = data(to), doc = buildDay({ ...d, date: d.dates.at(-1) }); if (doc.events.length >= min) return { to, doc }; } throw new Error("không có phiên đủ tín hiệu"); };

test("quy tắc: thang 3 điểm, điều kiện loại trừ, mã băm cố định", () => {
  const cond = { rs20: true, ganDinh: true, adxManh: true, xacNhan: true, rsDinh: false, adxLen: true, doRong: false };
  assert.equal(score3(cond), 3);
  assert.deepEqual(evaluateRules(cond), { R1: true, R2: false, R3: true, R4: false, R5: false });
  assert.equal(RULES.length, 5);
  assert.equal(RULES_HASH, "b306fdc80e4671be");
});

test("dựng một phiên không đổi khi có thêm dữ liệu tương lai; chỉ chấm khi đủ phiên", () => {
  const { to, doc } = busyDay(3), full = data(DAYS);
  assert.deepEqual(buildDay({ ...full, date: doc.date }), doc);
  for (const e of doc.events) assert.equal(e.score, score3(e.cond));
  assert.equal(scoreDay(doc, data(to + SETTLE - 1)), null);
  const out = scoreDay(doc, data(to + SETTLE));
  assert.equal(out.events.length, doc.events.length);
  assert.ok(out.events.some((e) => Number.isFinite(e.d)));
  const sum = summarize([doc], [out]);
  assert.equal(sum.signals, doc.events.length);
  assert.equal(sum.byScore.reduce((a, x) => a + x.signals, 0), doc.events.length);
  for (const r of sum.rules) assert.equal(r.pass.n + r.rest.n, sum.scored);
});

test("mã đã ghi trong seen không được ghi lại", () => {
  const { to, doc } = busyDay(2), d = data(to), first = doc.events[0].symbol;
  const again = buildDay({ ...d, date: doc.date, seen: new Set([first]) });
  assert.equal(again.events.length, doc.events.length - 1);
  assert.ok(!again.events.some((e) => e.symbol === first));
});

const harness = (bars = BARS) => {
  const kv = new Map(), writes = [];
  const state = { to: 400, stale: new Set() };
  kv.set("scanner:universe", { tickers: bars.map(([ticker]) => ({ ticker, exchange: "HOSE" })) });
  const store = { getMarketDailyDates: async () => dates.slice(0, state.to), getKv: async (k) => (kv.has(k) ? { value: structuredClone(kv.get(k)) } : null), setKv: async (k, v) => { writes.push(k); kv.set(k, structuredClone(v)); } };
  const byCode = new Map(bars);
  const seriesSource = { prepare: async () => Object.assign(async (s) => ({ bars: byCode.get(s).slice(0, state.stale.has(s) ? state.to - 1 : state.to) }), { index: async () => dates.slice(0, state.to).map((date, i) => ({ date, close: index[i] })) }) };
  return { kv, writes, state, ledger: createEma3Ledger({ store, corporateActions: null, seriesSource, now: () => Date.parse(`${dates[state.clock ?? state.to - 1]}T09:25:00Z`) }) };
};

test("job: ghi mỗi phiên một lần, gộp trùng giữa các phiên, chấm sau, báo cáo", async () => {
  const h = harness(), { to } = busyDay(3);
  h.state.to = to;
  const a = await h.ledger.jobs.ema3Ledger(), day = dates[to - 1];
  assert.ok(a.added >= 3);
  const saved = structuredClone(h.kv.get(EMA3_EV_PREFIX + day));
  const b = await h.ledger.jobs.ema3Ledger();
  assert.equal(b.added, null);
  assert.deepEqual(h.kv.get(EMA3_EV_PREFIX + day), saved);
  assert.equal(h.writes.filter((k) => k === EMA3_EV_PREFIX + day).length, 1);
  h.state.to = to + 1;
  await h.ledger.jobs.ema3Ledger();
  const first = new Set(saved.events.map((e) => e.symbol));
  assert.ok(h.kv.get(EMA3_EV_PREFIX + dates[to]).events.every((e) => !first.has(e.symbol)));
  h.state.to = to + SETTLE;
  const c = await h.ledger.jobs.ema3Ledger();
  assert.equal(c.scored, 1);
  const report = await h.ledger.report();
  assert.equal(report.hashOk, true);
  assert.equal(report.scoredDays, 1);
  assert.equal(report.label, "Mô tả, chưa kiểm định");
  assert.ok(report.summary.scored > 0);
  assert.ok(report.latest.every((e) => !("controls" in e)));
});

test("job: phiên còn thiếu nến ở nhiều mã thì báo lỗi, không ghi", async () => {
  const h = harness();
  h.state.stale = new Set(BARS.slice(0, 30).map(([c]) => c));
  await assert.rejects(h.ledger.jobs.ema3Ledger(), /chưa ghi/);
  assert.equal(h.writes.length, 0);
  assert.equal(h.kv.has(EMA3_INDEX_KV), false);
});

test("job: không ghi bù phiên cũ; đứt giữa chỉ mục và tài liệu thì chạy lại vẫn ghi", async () => {
  const h = harness();
  h.state.clock = h.state.to; // hôm nay đã sang phiên sau mà dữ liệu chưa về
  await assert.rejects(h.ledger.jobs.ema3Ledger(), /không ghi/);
  assert.equal(h.writes.length, 0);
  delete h.state.clock;
  const day = dates[h.state.to - 1];
  h.kv.set(EMA3_INDEX_KV, { events: [day], scored: [] });
  await h.ledger.jobs.ema3Ledger();
  assert.ok(h.kv.has(EMA3_EV_PREFIX + day));
  assert.deepEqual(h.kv.get(EMA3_INDEX_KV).events, [day]);
});

test("job: mã rời rổ sau khi ghi vẫn được chấm", async () => {
  const h = harness(), { to, doc } = busyDay(3);
  h.state.to = to;
  await h.ledger.jobs.ema3Ledger();
  const gone = doc.events[0].symbol;
  h.kv.set("scanner:universe", { tickers: BARS.filter(([c]) => c !== gone).map(([ticker]) => ({ ticker, exchange: "HOSE" })) });
  h.state.to = to + SETTLE;
  await h.ledger.jobs.ema3Ledger();
  const out = h.kv.get(`ema3:out:${dates[to - 1]}`);
  assert.ok(Number.isFinite(out.events.find((e) => e.symbol === gone).r20));
});

test("chưa bán được thì chờ, quá 60 phiên mới chốt theo giá đóng cuối", () => {
  const { to, doc } = busyDay(1), code = doc.events[0].symbol;
  const halted = (len) => { const d = data(len); d.stocks = d.stocks.map((s) => (s.code === code ? toStock(code, BARS.find(([c]) => c === code)[1].slice(0, to + 5), new Map(d.dates.map((x, i) => [x, i])), "HOSE") : s)); return d; };
  assert.equal(scoreDay(doc, halted(to + SETTLE)), null);
  assert.ok(Number.isFinite(scoreDay(doc, halted(to + 60)).events.find((e) => e.symbol === code).r20));
});

test("cờ mặc định tắt: không sao lưu tiền tố ema3", () => {
  assert.equal(readFeatureFlags({}).ema3Ledger, false);
  assert.ok(!backupPrefixes(readFeatureFlags({})).includes("ema3:"));
  assert.ok(backupPrefixes(readFeatureFlags({ FEATURE_EMA3_LEDGER: "1" })).includes("ema3:"));
});
