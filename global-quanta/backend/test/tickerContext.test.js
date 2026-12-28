// T-293 / T-294: bối cảnh ngành và vùng giá của một mã cho chỉ báo "Thời điểm và sự kiện".
import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { tickerSector } from "../src/market/sectors/tickerSector.js";
import { createHlWatch, PZ_KV } from "../src/market/elite/hlWatch.js";
import { createEliteRouter } from "../src/routes/elite.js";
import { createMemoryStore } from "../src/market/store/memoryStore.js";

const icb = { symbols: { NT2: { l2: "7500" }, FPT: { l2: "9500" }, SGB: {} }, levels: { 2: [{ code: "7500", name: "Tiện ích" }, { code: "9500", name: "Công nghệ" }] } };
const zonesDoc = { engine: "SZ", dataAsOf: "2026-12-25", sectors: { 7500: { state: "avoid", since: "2026-12-11", sessions: 11, zones: [{ kind: "avoid", from: "2026-12-11", to: null, ret: 0.1 }] }, 9500: { state: "buy", since: "2026-12-01", zones: [] } } };
const hist = (weights) => ({ sectors: { 7500: { rebalances: [{ weights: { X: 1 } }, { weights }] }, 9500: { rebalances: [{ weights: { FPT: 0.98, CMG: 0.01, ELC: 0.01 } }] } } });

test("ngành: trả trạng thái khi rổ đủ rộng; một mã chi phối, rổ mỏng, thiếu tỷ trọng thì ẩn kèm lý do", () => {
  const ok = tickerSector({ ticker: "NT2", icb, zonesDoc, history: hist({ GAS: 0.3, POW: 0.4, NT2: 0.3 }) });
  assert.equal(ok.hidden, null); assert.equal(ok.state, "avoid"); assert.deepEqual(ok.top, { ticker: "POW", weight: 0.4 }); assert.deepEqual(ok.zones, [{ kind: "avoid", from: "2026-12-11", to: null }]);
  for (const [t, w, re] of [["FPT", {}, /FPT chiếm 98%/], ["NT2", { GAS: 0.5, POW: 0.3, NT2: 0.2 }, /GAS chiếm 50%/], ["NT2", { GAS: 0.4, POW: 0.6 }, /chỉ có 2 mã/], ["NT2", {}, /tỷ trọng/], ["SGB", {}, /xếp ngành/]]) {
    const r = tickerSector({ ticker: t, icb, zonesDoc, history: hist(w) }); assert.match(r.hidden, re); assert.equal(r.state, null); assert.deepEqual(r.zones, []);
  }
});

const D = Array.from({ length: 90 }, (_, i) => new Date(Date.UTC(2026, 6, 1) + i * 864e5).toISOString().slice(0, 10)), last = D.at(-1);
const flat = D.map((date, i) => ({ date, open: 100, high: 101.5, low: 98.5, close: 100 + (i % 2 ? 0.5 : -0.5), volume: 1000 }));
async function world(extra = {}) {
  const store = createMemoryStore(), reads = [];
  await store.setKv(PZ_KV.index, { dates: [last] });
  await store.setKv(PZ_KV.snapshot(last), { version: "PZ", date: last, records: { AAA: { state: "COOLING", lane: "WAIT", since: "2026-09-01", sessions: 5, base: { source: "SEPA", pivot: 10, stop: 9 }, measures: { zoneLow: 9.7, zoneHigh: 10.5 } } } });
  const svc = createHlWatch({ store, ohlcBars: async (t) => { reads.push(...t); return new Map(t.map((x) => [x, x === "GAP" ? flat.slice(0, -1) : flat])); }, log: { warn() {} }, ...extra });
  return { store, svc, reads };
}
test("vùng giá: mã trong ảnh chụp trả nguyên bản ghi đã khoá, không tải giá; mã ngoài tính một phiên, có đệm, không ghi kho", async () => {
  const { store, svc, reads } = await world({ strategyDocs: async () => ({ sepa: { dataAsOf: last, results: [{ ticker: "BBB", metrics: { pivot: 101, stop: 95 }, status: "READY" }, { ticker: "DEP", metrics: { pivot: 101, stop: 80 } }] } }) });
  const before = JSON.stringify(await store.getKv(PZ_KV.snapshot(last)));
  const a = await svc.one("AAA"); assert.equal(a.scope, "ELITE"); assert.equal(a.state, "COOLING"); assert.equal(a.pivot, 10); assert.deepEqual(reads, []);
  const b = await svc.one("BBB"); assert.equal(b.scope, "SOLO"); assert.equal(b.state, "BUY_ZONE"); assert.equal(b.date, last); assert.ok(Math.abs(b.zoneLow - 97.97) < 0.01 && Math.abs(b.zoneHigh - 106.05) < 0.01);
  await svc.one("BBB"); assert.deepEqual(reads, ["BBB"]);
  assert.equal((await svc.one("DEP")).state, "IN_BASE", "rủi ro tới đáy nền quá 10% thì không phải vùng");
  assert.equal((await svc.one("GAP")).state, "UNKNOWN", "mã không có phiên cùng ngày ảnh chụp thì không đoán");
  assert.equal(JSON.stringify(await store.getKv(PZ_KV.snapshot(last))), before); assert.equal(await store.getKv(PZ_KV.log), null);
});
test("vùng giá: quét nền của phiên khác không được trộn", async () => {
  const { svc } = await world({ strategyDocs: async () => ({ sepa: { dataAsOf: "2026-01-01", results: [{ ticker: "BBB", metrics: { pivot: 80, stop: 79 } }] } }) });
  assert.notEqual((await svc.one("BBB")).pivot, 80);
});
test("route: tắt cờ thì 404 và không đọc gì; mã sai thì 400", async () => {
  let on = false, asked = 0; const app = express();
  app.use("/e", createEliteRouter({ getPanel: () => null, getFeatures: () => ({ taTimeZone: on }), getHlWatch: () => ({ one: async (t) => { asked++; return { ticker: t }; } }) }));
  const srv = app.listen(0), u = `http://127.0.0.1:${srv.address().port}/e/price-zone/`;
  try {
    const off = await fetch(u + "NT2"); assert.equal(off.status, 404); assert.equal((await off.json()).disabled, true); assert.equal(asked, 0);
    on = true; assert.equal((await fetch(u + "a-b")).status, 400); assert.equal((await (await fetch(u + "nt2")).json()).ticker, "NT2");
  } finally { srv.close(); }
});
