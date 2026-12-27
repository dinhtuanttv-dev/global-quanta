import test from "node:test";
import assert from "node:assert/strict";
import { rng } from "../src/market/structure/ml.js";
import { prepareStock } from "../src/market/structure/maR3.js";
import { signals, collect, analyse, chainPnl, money, ARMS, PLAN_RISK } from "../src/market/structure/nen4.js";

const day = (i) => new Date(Date.UTC(2013, 0, 1) + i * 86400000).toISOString().slice(0, 10);
const make = (bars, code = "X") => prepareStock(code, bars.map(([o, h, l, c, v = 1e10], i) => [day(i), o, h, l, c, c, v, 1000]), new Map(bars.map((_, i) => [day(i), Object.assign(new Array(11).fill(null), { 10: "HOSE" })])), new Map(bars.map((_, i) => [day(i), i])));
const flat = (n, p = 100) => Array.from({ length: n }, () => [p, p + 0.5, p - 0.5, p]);
const index = new Array(3000).fill(1000);

test("A rồi B: vượt đỉnh, lùi 6% trong 8 phiên, phá lại", () => {
  const bars = [...flat(260), [101, 104, 101, 104, 3e10], ...Array.from({ length: 8 }, () => [99, 100, 97.8, 99, 1e9]), [100, 105.5, 100, 105], ...flat(5, 105)];
  const x = signals(make(bars), index);
  assert.deepEqual(x.map((e) => [e.kind, e.i]), [["A", 260], ["B", 269]]);
  assert.ok(Math.abs(x[1].back - (1 - 97.8 / 104)) < 1e-12);
  assert.equal(x[1].can, true);
});

test("lùi quá 12%, quá nông hoặc quá nhanh thì không có B", () => {
  const run = (low, len) => signals(make([...flat(260), [101, 104, 101, 104], ...Array.from({ length: len }, () => [low + 0.5, low + 1, low, low + 0.5]), [100, 105.5, 100, 105], ...flat(3, 105)]), index).filter((e) => e.kind === "B").length;
  assert.equal(run(97.8, 8), 1);
  assert.equal(run(90, 8), 0);
  assert.equal(run(101.5, 8), 0);
  assert.equal(run(97.8, 3), 0);
  assert.equal(run(97.8, 26), 0);
});

test("dữ liệu tương lai không đổi tín hiệu đã có; nhiễu không đạt", () => {
  const days = 2920, R = rng(4), N = () => Math.sqrt(-2 * Math.log(R() || 1e-12)) * Math.cos(2 * Math.PI * R());
  const raw = Array.from({ length: 45 }, () => { let p = 20; return Array.from({ length: days }, () => { const o = p; p = o * Math.exp(0.0006 + 0.018 * N()); return [o, Math.max(o, p) * 1.004, Math.min(o, p) * 0.996, p, 1e10 * (0.5 + R())]; }); });
  const full = raw.map((b, k) => make(b, `S${k}`)), dates = Array.from({ length: days }, (_, i) => day(i)), idx = dates.map((_, i) => 100 * 1.0003 ** i);
  for (const k of [0, 5, 9]) assert.deepEqual(signals(make(raw[k].slice(0, 1200)), idx), signals(full[k], idx).filter((e) => e.i < 1200));
  const { events } = collect(full, dates, idx), r = analyse(events, { days, split: dates.findIndex((d) => d >= "2018-01-01"), boot: { boot: 199 } });
  assert.ok(events.filter((e) => e.kind === "B").length > 50);
  assert.ok(!r.verdict.startsWith("ĐẠT"), r.verdict);
});

test("chia tiền: bốn cách cùng R; mua đủ bốn bước rồi hỏng", () => {
  for (const w of Object.values(ARMS)) assert.ok(Math.abs(w[0] * 0.2 + (w[1] + w[2] + w[3]) * 0.08 - PLAN_RISK) < 1e-9);
  // giá mở cửa sau bốn bước: 100, 110, 125, 132; thoát 121,44
  const o = [97, 100, 105, 110, 118, 125, 128, 132, 128, 121.44, 121], s = make(o.map((p) => [p, p + 1, p - 1, p])), r = chainPnl(s, { at: [0, 2, 4, 6], end: 8, why: "stop" });
  const f = (p) => (121.44 * 0.997) / (p * 1.003) - 1;
  assert.ok(Math.abs(r.chia - (5 * f(100) + 10 * f(110) + 25 * f(125) + 50 * f(132)) / PLAN_RISK) < 1e-9);
  assert.ok(Math.abs(r.buoc3 - (97.5 * f(125)) / PLAN_RISK) < 1e-9);
  assert.equal(chainPnl(s, { at: [0], end: 3, why: "stop" }).buoc3, 0);
  assert.equal(money([s], Array.from({ length: 11 }, (_, i) => `2014-01-${10 + i}`), () => [{ start: 0, end: 8, at: [0, 2, 4, 6], why: "stop" }], { boot: 50 }).verdict, "KHÔNG ĐỦ MẪU");
});
