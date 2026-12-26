import test from "node:test";
import assert from "node:assert/strict";
import { rng } from "../src/market/structure/ml.js";
import { prepareStock } from "../src/market/structure/maR3.js";
import { EZ } from "../src/market/structure/emaZones.js";
import { collect } from "../src/market/structure/emaZonesStudy.js";
import { CONDS, adx, context, conditions, enrich, analyse, general, select, threshold, score } from "../src/market/structure/emaRs.js";

const day = (i) => new Date(Date.UTC(2013, 0, 1) + i * 86400000).toISOString().slice(0, 10);
const stockOf = (bars, code = "X") => prepareStock(code, bars.map(([o, h, l, c], i) => [day(i), o, h, l, c, c, 1e10 * (1 + (i % 7) / 10), 1000]), new Map(bars.map((_, i) => [day(i), Object.assign(new Array(11).fill(null), { 0: day(i), 10: "HOSE" })])), new Map(bars.map((_, i) => [day(i), i])));
function market(seed, days, n = 80) {
  const R = rng(seed), N = () => Math.sqrt(-2 * Math.log(R() || 1e-12)) * Math.cos(2 * Math.PI * R());
  return Array.from({ length: n }, (_, k) => {
    let price = 20;
    return stockOf(Array.from({ length: days }, () => { const o = price; price = o * Math.exp(0.0008 + 0.015 * N()); return [o, Math.max(o, price) * 1.006, Math.min(o, price) * 0.994, price]; }), `S${String(k).padStart(2, "0")}`);
  });
}

test("ADX: tăng đều thì ADX cao và +DI trên −DI", () => {
  const out = adx(stockOf(Array.from({ length: 80 }, (_, i) => [10 + i, 11 + i, 9.5 + i, 10.8 + i])));
  assert.equal(out.adx[26], null);
  assert.ok(out.adx[27] > 90 && out.adx[79] > 90);
  assert.ok(out.pdi[79] > 0 && out.mdi[79] === 0);
});

test("đổi dữ liệu tương lai thì điều kiện hôm nay không đổi", () => {
  const stocks = market(3, 420), index = Array.from({ length: 420 }, (_, i) => 100 * 1.0005 ** i);
  const before = conditions(context(stocks, index), stocks[5], 320);
  const changed = stocks.map((s) => ({ ...s, c: s.c.map((v, i) => (i > 320 ? v * 3 : v)), h: s.h.map((v, i) => (i > 320 ? v * 3 : v)) }));
  assert.deepEqual(conditions(context(changed, index.map((v, i) => (i > 320 ? v / 2 : v))), changed[5], 320), before);
});

test("chọn đúng điều kiện được cài sẵn, không nhận nhiễu; điểm và ngưỡng", () => {
  const R = rng(5);
  const events = Array.from({ length: 2000 }, (_, k) => {
    const cond = Object.fromEntries(Object.keys(CONDS).map((n) => [n, R() < 0.4]));
    return { cond, year: String(2014 + (k % 4)), d20: (cond.hang60 ? 0.05 : 0) + (cond.diHoi ? 0.03 : 0) + (R() - 0.5) * 0.02 };
  });
  const { chosen } = select(events);
  assert.ok(chosen.includes("hang60") && chosen.includes("diHoi"), chosen.join());
  assert.equal(new Set(chosen.map((n) => CONDS[n])).size, chosen.length);
  const K = threshold(events, chosen);
  assert.ok(K == null || events.filter((e) => score(e, chosen) >= K).length <= 0.3 * events.length);
  assert.equal(threshold(events.map((e) => ({ ...e, cond: { ...e.cond, rs20: true } })), ["rs20"]), null);
});

test("chạy trọn trên giá giả lập, gộp trùng 20 phiên", () => {
  const days = 1900, stocks = market(11, days), dates = Array.from({ length: days }, (_, i) => day(i)), index = dates.map((_, i) => 100 * 1.0005 ** i);
  const raw = collect(stocks, dates), ctx = context(stocks, index), events = enrich(stocks, raw.events, ctx);
  assert.ok(events.length > 100);
  const last = new Map();
  for (const e of events) { assert.ok(!last.has(e.code) || e.day - last.get(e.code) > 20); last.set(e.code, e.day); }
  const split = dates.findIndex((d) => d >= EZ.split), out = analyse(events, { days, first: 365, split, boot: { boot: 199 } });
  assert.equal(out.board.length, 15);
  assert.ok(out.counts.cham > 0 && out.counts.chon > 0);
  assert.ok(typeof out.result.verdict === "string");
  assert.ok(general(events, ["rs20"], 1, ctx, days, split).cham.n > 0);
});
