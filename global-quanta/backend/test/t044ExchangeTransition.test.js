// T-044 U0 — chuyển sàn HNX -> HOSE 28/12/2026: sàn hiện tại đúng ngay phiên đầu (kho mới có phiên 23/12), danh sách Siêu Quét
// (dựng Chủ nhật 27/12 vẫn ghi HNX) được sửa, nến cũ của mã đã chuyển giữ biên độ sàn cũ.
import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryStore } from "../src/market/store/memoryStore.js";
import { createScannerJobs, KV, thinExchanges } from "../src/market/scanner/scannerJobs.js";
import { currentExchangeMap, exchangeOnDate, historicalExchange, movedSymbols } from "../src/market/exchangeOf.js";
import { toCong0Bars, loadMovedSymbols } from "../src/market/cong0/cong0Service.js";
import * as Q from "../src/market/vendor/quantCore.mjs";

const row = (symbol, date, exchange) => ({ symbol, date, exchange, open: 10, high: 10, low: 10, close: 10, closeAdj: 10, refPrice: 10, ceiling: 11, floor: 9, volume: 1, value: 1e9, foreignBuyVal: 0, foreignSellVal: 0 });

test("exchangeOnDate: phiên cuối trước ngày hiệu lực + ngày đã hiệu lực -> sàn đích; còn lại giữ", () => {
  assert.equal(exchangeOnDate("HNX", "2026-12-23", "2026-12-28"), "HOSE");
  assert.equal(exchangeOnDate("HNX", "2026-12-23", "2026-12-27"), "HNX");
  assert.equal(exchangeOnDate("HNX", "2026-12-28", "2026-12-29"), "HNX"); // phiên mới đã ghi HNX (không chuyển) -> tin dữ liệu
  assert.equal(exchangeOnDate("UPCOM", "2026-12-23", "2026-12-28"), "UPCOM");
  assert.equal(exchangeOnDate("HOSE", "2026-12-23", "2026-12-28"), "HOSE");
});

test("currentExchangeMap sáng 28/12 (kho mới có phiên 23/12): mã HNX -> HOSE; trước ngày hiệu lực giữ HNX", async () => {
  const store = createMemoryStore();
  await store.upsertMarketDaily([row("SHS", "2026-12-23", "HNX"), row("FPT", "2026-12-23", "HOSE"), row("ABC", "2026-12-23", "UPCOM")]);
  const m = await currentExchangeMap(store, [{ ticker: "SHS", exchange: "HNX" }], { date: "2026-12-28" });
  assert.equal(m.get("SHS"), "HOSE");
  assert.equal(m.get("FPT"), "HOSE");
  assert.equal(m.get("ABC"), "UPCOM");
  assert.equal((await currentExchangeMap(store, [], { date: "2026-12-23" })).get("SHS"), "HNX");
});

test("applyExchangeTransitions: sửa sàn trong scanner:universe từ 28/12, lưu mã đã chuyển; trước 24/12 không làm gì; chạy lại không đổi", async () => {
  const store = createMemoryStore();
  await store.upsertMarketDaily([row("SHS", "2026-12-23", "HNX"), row("PVS", "2026-12-23", "HNX"), row("FPT", "2026-12-23", "HOSE"), row("FPT", "2026-12-24", "HOSE")]);
  await store.setKv(KV.universe, { builtAt: "2026-12-27T13:00:00Z", criteria: { to: "2026-12-24" }, tickers: [{ ticker: "SHS", exchange: "HNX" }, { ticker: "FPT", exchange: "HOSE" }] });
  const jobs = createScannerJobs({ store }, { now: () => Date.parse("2026-12-27T23:00:00Z"), pauseMs: 0 });

  const early = await jobs.applyExchangeTransitions({ date: "2026-12-20" });
  assert.equal(early.universeFixed, 0);
  assert.equal(await store.getKv(KV.exchangeMoved), null);

  const sunday = await jobs.applyExchangeTransitions({ date: "2026-12-27" });
  assert.equal(sunday.universeFixed, 0, "Chủ nhật 27/12 chưa hiệu lực");
  assert.deepEqual((await store.getKv(KV.exchangeMoved)).value["2026-12-28"].symbols, ["PVS", "SHS"]);

  const r = await jobs.applyExchangeTransitions({ date: "2026-12-28" });
  assert.equal(r.universeFixed, 1);
  const tickers = (await store.getKv(KV.universe)).value.tickers;
  assert.equal(tickers.find((t) => t.ticker === "SHS").exchange, "HOSE");
  assert.equal(tickers.find((t) => t.ticker === "FPT").exchange, "HOSE");
  assert.equal((await jobs.applyExchangeTransitions({ date: "2026-12-29" })).universeFixed, 0);

  const moved = await loadMovedSymbols(store);
  assert.deepEqual(moved.get("SHS"), { from: "HNX", to: "HOSE", effective: "2026-12-28" });
  assert.equal(historicalExchange("SHS", "2026-12-23", "HOSE", moved), "HNX");
  assert.equal(historicalExchange("SHS", "2026-12-28", "HOSE", moved), "HOSE");
  assert.equal(movedSymbols(new Map([["X", "UPCOM"]])).size, 0);
});

// Nến kẹt trần +10% (HNX) trước ngày chuyển, +7% (HOSE) sau ngày chuyển.
const bar = (date, ref, c) => ({ date, open: c, high: c, low: c, close: c, volume: 1000, closeNominal: c, highNominal: c, lowNominal: c, refPrice: ref });

test("toCong0Bars: nến trước ngày hiệu lực của mã đã chuyển ghi sàn cũ; mã khác y như trước", () => {
  const moved = new Map([["SHS", { from: "HNX", effective: "2026-12-28" }]]);
  const raw = [bar("2026-12-22", 10, 10.8), bar("2026-12-23", 10, 11), bar("2026-12-28", 10, 10.7)];
  const bars = toCong0Bars(raw, { symbol: "SHS", exchange: "HOSE", moved });
  assert.deepEqual(bars.map((b) => b.exchange), ["HNX", "HNX", undefined]);
  const plain = toCong0Bars(raw, { symbol: "FPT", exchange: "HOSE", moved });
  assert.ok(plain.every((b) => !("exchange" in b)));
  assert.deepEqual(toCong0Bars(raw), plain);
  // Chưa có danh sách chuyển (trước 28/12) hoặc sàn hiện tại vẫn là sàn nguồn -> không đánh dấu.
  assert.deepEqual(toCong0Bars(raw, { symbol: "SHS", exchange: "HNX", moved }), plain);
  assert.deepEqual(toCong0Bars(raw, { symbol: "SHS", exchange: "HOSE", moved: new Map() }), plain);
});

test("Cổng 0 (bundle Gateway): mã đã chuyển — nến HNX +8% không còn bị coi là kẹt trần theo biên độ HOSE", () => {
  const moved = new Map([["SHS", { from: "HNX", effective: "2026-12-28" }]]);
  const days = [];
  let d = Date.parse("2021-01-04T00:00:00Z"), p = 10;
  while (days.length < 1400) { const dt = new Date(d); if (dt.getUTCDay() % 6) { const c = +(p * (1 + 0.004 * Math.sin(days.length / 7))).toFixed(3); days.push(bar(dt.toISOString().slice(0, 10), p, c)); p = c; } d += 86400000; }
  const last = days[days.length - 1];
  days.push(bar("2026-12-23", last.close, +(last.close * 1.08).toFixed(3)));
  const old = Q.analyzeCong0(toCong0Bars(days), { ma: "SHS", exchange: "HOSE" });
  const fixed = Q.analyzeCong0(toCong0Bars(days, { symbol: "SHS", exchange: "HOSE", moved }), { ma: "SHS", exchange: "HOSE" });
  const at = (a) => a.limits.ketTran[a.bars.length - 1];
  assert.equal(at(old), true, "cách cũ: +8% bị coi là kẹt trần HOSE");
  assert.equal(at(fixed), false);
});

// ---- T-045: sửa sau rà soát ngược
test("T-045 exchangeOnDate: không biết phiên cuối -> không đoán đổi sàn", () => {
  assert.equal(exchangeOnDate("HNX", null, "2027-01-05"), "HNX");
});

test("T-045 applyExchangeTransitions: phiên từ 28/12 ghi HNX (mã không chuyển) -> giữ HNX; phiên nguồn bù muộn -> danh sách chuyển được bổ sung", async () => {
  const store = createMemoryStore();
  await store.upsertMarketDaily([row("AAA", "2026-12-22", "HNX")]);
  await store.setKv(KV.universe, { criteria: { to: "2026-12-23" }, tickers: [{ ticker: "AAA", exchange: "HNX" }, { ticker: "BBB", exchange: "HNX" }] });
  const jobs = createScannerJobs({ store }, { now: () => Date.parse("2026-12-24T00:00:00Z"), pauseMs: 0 });
  await jobs.applyExchangeTransitions({ date: "2026-12-24" });
  assert.deepEqual((await store.getKv(KV.exchangeMoved)).value["2026-12-28"].symbols, ["AAA"]);
  await store.upsertMarketDaily([row("AAA", "2026-12-23", "HNX"), row("BBB", "2026-12-23", "HNX")]); // bù phiên 23/12
  await store.upsertMarketDaily([row("AAA", "2026-12-28", "HOSE"), row("BBB", "2026-12-28", "HNX")]); // BBB không chuyển
  const r = await jobs.applyExchangeTransitions({ date: "2026-12-28" });
  assert.deepEqual((await store.getKv(KV.exchangeMoved)).value["2026-12-28"].symbols, ["AAA", "BBB"]);
  const t = (await store.getKv(KV.universe)).value.tickers;
  assert.equal(t.find((x) => x.ticker === "AAA").exchange, "HOSE");
  assert.equal(t.find((x) => x.ticker === "BBB").exchange, "HNX", "dữ liệu phiên 28/12 là sự thật");
  assert.equal(r.universeFixed, 1);
});

test("T-045 thinExchanges: phiên 28/12 thiếu cả nhóm mã đã chuyển -> sàn đích bị coi là thiếu dữ liệu", () => {
  const hose = Array.from({ length: 150 }, (_, i) => ({ symbol: `H${i}`, exchange: "HOSE" }));
  const movedList = Array.from({ length: 120 }, (_, i) => `M${i}`);
  const moved = { "2026-12-28": { from: "HNX", to: "HOSE", symbols: movedList } };
  assert.deepEqual(thinExchanges(hose, hose, "2026-12-28", undefined, moved), ["HOSE"]);
  const full = [...hose, ...movedList.map((s) => ({ symbol: s, exchange: "HOSE" }))];
  assert.deepEqual(thinExchanges(hose, full, "2026-12-28", undefined, moved), []);
  assert.deepEqual(thinExchanges(hose, hose, "2026-12-28"), [], "không có danh sách -> như trước");
});

test("T-045 toCong0Bars: mã ngoài danh sách (không biết sàn) nhưng đã chuyển -> nến cũ vẫn ghi sàn nguồn", () => {
  const moved = new Map([["SHS", { from: "HNX", to: "HOSE", effective: "2026-12-28" }]]);
  const bars = toCong0Bars([bar("2026-12-23", 10, 11), bar("2026-12-28", 10, 10.7)], { symbol: "SHS", exchange: undefined, moved });
  assert.deepEqual(bars.map((b) => b.exchange), ["HNX", undefined]);
});
