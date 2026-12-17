// Chuyển sàn HNX -> HOSE (28/12/2026, mã chuyển giao tạm ngừng 24–25/12). Chốt "sàn thiếu dữ liệu" của syncMarketDaily
// (bỏ cả phiên khi một sàn ≥ 100 mã còn < 80%) không được chặn phiên chỉ vì mã đổi sàn; vẫn phải chặn khi dữ liệu thiếu thật.
import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryStore } from "../src/market/store/memoryStore.js";
import { createScannerJobs, thinExchanges, EXCHANGE_TRANSITIONS } from "../src/market/scanner/scannerJobs.js";
import { rankByLiquidity } from "../src/market/scanner/universe.js";

const row = (symbol, date, exchange) => ({ symbol, date, exchange, open: 10, high: 10, low: 10, close: 10, closeAdj: 10, refPrice: 10, ceiling: 11, floor: 9, volume: 1, value: 1e9, foreignBuyVal: 0, foreignSellVal: 0 });
const hnx = [...new Set(Array.from({ length: 300 }, (_, i) => `N${String.fromCharCode(65 + Math.floor(i / 26) % 26)}${String.fromCharCode(65 + (i % 26))}`))].slice(0, 300);
const hose = Array.from({ length: 150 }, (_, i) => `S${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`);

async function setup(prevDate, todayRows, nowIso) {
  const store = createMemoryStore();
  await store.upsertMarketDaily([...hose.map((s) => row(s, prevDate, "HOSE")), ...hnx.map((s) => row(s, prevDate, "HNX"))]);
  const fetchDay = async (date) => ({ date, requests: 3, rows: todayRows(date) });
  const jobs = createScannerJobs({ store }, { now: () => Date.parse(nowIso), fetchDay, pauseMs: 0 });
  return { store, jobs };
}

test("28/12: 300 mã HNX hiện dưới HOSE -> vẫn ghi phiên cho cả thị trường (không awaitingData)", async () => {
  const { store, jobs } = await setup("2026-12-25", (d) => [...hose, ...hnx].map((s) => row(s, d, "HOSE")), "2026-12-28T09:00:00Z");
  const r = await jobs.syncMarketDaily();
  assert.equal(r.awaitingData, undefined, JSON.stringify(r.thinExchanges ?? r.reason ?? null));
  assert.equal(r.rows, 450);
  assert.equal((await store.getMarketDailyByDate("2026-12-28")).length, 450);
});

test("24/12: mã chuyển giao tạm ngừng (HNX không có dữ liệu) -> HOSE/UPCoM vẫn được ghi", async () => {
  const { store, jobs } = await setup("2026-12-23", (d) => hose.map((s) => row(s, d, "HOSE")), "2026-12-24T09:00:00Z");
  const r = await jobs.syncMarketDaily();
  assert.equal(r.awaitingData, undefined, JSON.stringify(r.thinExchanges ?? null));
  assert.equal((await store.getMarketDailyByDate("2026-12-24")).length, 150);
});

test("chốt an toàn vẫn chặn: ngoài lịch chuyển sàn, HNX mất dữ liệu mà không mã nào sang sàn khác", async () => {
  const { jobs } = await setup("2026-12-09", (d) => hose.map((s) => row(s, d, "HOSE")), "2026-12-10T09:00:00Z");
  const r = await jobs.syncMarketDaily();
  assert.equal(r.awaitingData, true);
  assert.deepEqual(r.thinExchanges, ["HNX"]);
});

test("chốt an toàn vẫn chặn: trong lịch chuyển sàn, HOSE thiếu dữ liệu thật", async () => {
  const { jobs } = await setup("2026-12-25", (d) => hnx.slice(0, 100).map((s) => row(s, d, "HOSE")), "2026-12-28T09:00:00Z");
  const r = await jobs.syncMarketDaily();
  assert.equal(r.awaitingData, true);
  assert.deepEqual(r.thinExchanges, ["HOSE"]);
});

test("thinExchanges: mã đổi sàn được tính cho sàn mới; cửa sổ chuyển giao chỉ miễn sàn nguồn", () => {
  const prev = [...hose.map((s) => ({ symbol: s, exchange: "HOSE" })), ...hnx.map((s) => ({ symbol: s, exchange: "HNX" }))];
  assert.deepEqual(thinExchanges(prev, [...hose, ...hnx].map((s) => ({ symbol: s, exchange: "HOSE" })), "2026-11-02"), []);
  assert.deepEqual(thinExchanges(prev, hose.map((s) => ({ symbol: s, exchange: "HOSE" })), "2026-11-02"), ["HNX"]);
  assert.deepEqual(thinExchanges(prev, hose.map((s) => ({ symbol: s, exchange: "HOSE" })), "2026-12-24"), []);
  assert.deepEqual(thinExchanges(prev, [], "2026-12-24"), ["HOSE"]);
  const t = EXCHANGE_TRANSITIONS.find((x) => x.from === "HNX" && x.to === "HOSE");
  assert.equal(t.effective, "2026-12-28");
});

test("rankByLiquidity: sàn lấy theo PHIÊN MỚI NHẤT, không phụ thuộc thứ tự dòng", () => {
  const rows = [
    { symbol: "SHS", exchange: "HOSE", value: 2e9, date: "2026-12-28" },
    { symbol: "SHS", exchange: "HNX", value: 2e9, date: "2026-12-23" },
  ];
  assert.equal(rankByLiquidity(rows, 2)[0].exchange, "HOSE");
  assert.equal(rankByLiquidity([...rows].reverse(), 2)[0].exchange, "HOSE");
});

test("currentExchangeMap: phiên mới nhất trong kho thắng universe cũ; kho lỗi -> universe", async () => {
  const { currentExchangeMap } = await import("../src/market/exchangeOf.js");
  const store = createMemoryStore();
  await store.upsertMarketDaily([row("SHS", "2026-12-23", "HNX"), row("SHS", "2026-12-28", "HOSE"), row("FPT", "2026-12-28", "HOSE")]);
  const m = await currentExchangeMap(store, [{ ticker: "SHS", exchange: "HNX" }, { ticker: "OLD", exchange: "UPCOM" }]);
  assert.equal(m.get("SHS"), "HOSE");
  assert.equal(m.get("FPT"), "HOSE");
  assert.equal(m.get("OLD"), "UPCOM");
  const broken = { getMarketDailyDates: async () => { throw new Error("kho lỗi"); } };
  assert.equal((await currentExchangeMap(broken, [{ ticker: "SHS", exchange: "HNX" }])).get("SHS"), "HNX");
});
