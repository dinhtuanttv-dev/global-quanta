import test from "node:test";
import assert from "node:assert/strict";
import { rng } from "../src/market/structure/ml.js";
import { prepareStock } from "../src/market/structure/maR3.js";
import { EZ, zone, episodes, trade, isPin, holm, busy, makeBoot } from "../src/market/structure/emaZones.js";
import { collect, analyse } from "../src/market/structure/emaZonesStudy.js";

const day = (i) => new Date(Date.UTC(2013, 0, 1) + i * 86400000).toISOString().slice(0, 10);
const calOf = (n) => new Map(Array.from({ length: n }, (_, i) => [day(i), i]));
/** bars: [o, h, l, c] theo phiên. */
const stockOf = (bars, code = "X") => prepareStock(code, bars.map(([o, h, l, c], i) => [day(i), o, h, l, c, c, 1e10, 1000]), new Map(bars.map((_, i) => [day(i), Object.assign(new Array(11).fill(null), { 0: day(i), 10: "HOSE" })])), calOf(bars.length));
/** Xu hướng tăng đều 300 phiên, rồi các nến tuỳ chọn. */
function trendThen(extra) {
  const bars = Array.from({ length: 300 }, (_, i) => { const c = 10 * 1.003 ** i; return [c / 1.003, c * 1.004, c / 1.004, c]; });
  const s = stockOf(bars), u = zone(s, [["E", 21]]).U[299];
  return { bars: [...bars, ...extra(u, bars[299][3])], u };
}

test("chạm rồi hồi và tích lũy: đúng t0, r, nền", () => {
  const { bars } = trendThen((u, last) => [[last, last, u * 0.98, u * 0.99], [u, u * 1.03, u, u * 1.025], ...Array.from({ length: 8 }, () => [u * 1.025, u * 1.028, u * 1.022, u * 1.025])]);
  const s = stockOf(bars), [e] = episodes(s, zone(s, [["E", 21]]), 5);
  assert.equal(e.t0, 300);
  assert.equal(e.r, 301);
  assert.ok(e.base >= 305 && e.base <= 307, `base ${e.base}`);
  assert.equal(e.brk, null);
});

test("thủng sâu hơn 5% là gãy, không có điểm mua hồi", () => {
  const { bars } = trendThen((u, last) => [[last, last, u * 0.9, u * 0.92], [u, u * 1.05, u, u * 1.04]]);
  const s = stockOf(bars), [e] = episodes(s, zone(s, [["E", 21]]), 5);
  assert.deepEqual([e.t0, e.brk, e.r, e.base], [300, 300, null, null]);
});

test("đổi dữ liệu sau phiên tích lũy thì đợt không đổi", () => {
  const extra = (u, last) => [[last, last, u * 0.98, u * 0.99], [u, u * 1.03, u, u * 1.025], ...Array.from({ length: 12 }, () => [u * 1.025, u * 1.028, u * 1.022, u * 1.025])];
  const { bars } = trendThen(extra), a = stockOf(bars), ea = episodes(a, zone(a, [["E", 21]]), 5)[0];
  const changed = bars.map((b, i) => (i > ea.base ? b.map((v) => v * 0.5) : b)), c = stockOf(changed);
  assert.deepEqual(episodes(c, zone(c, [["E", 21]]), 5)[0], ea);
});

test("mua mở cửa phiên kế, phí hai chiều, chạm -7% trước +10% trong cùng phiên tính thua", () => {
  const bars = Array.from({ length: 90 }, () => [10, 10, 10, 10]);
  bars[5] = [10, 11.5, 9, 10];
  const t = trade(stockOf(bars), 0, 90);
  assert.ok(Math.abs(t.r20 - (0.997 / 1.003 - 1)) < 1e-12);
  assert.equal(t.bar, -1);
  const up = Array.from({ length: 90 }, () => [10, 10, 10, 10]);
  up[1] = [10.7, 10.7, 10.7, 10.7];
  assert.equal(trade(stockOf(up), 0, 90).miss, "kichTran", "mở cửa trần thì không mua được");
});

test("pinbar, Holm, đối chứng chỉ nhìn quá khứ, bootstrap", () => {
  const s = { o: [10, 10], h: [10, 10.05], l: [10, 9], c: [10, 10.02] };
  assert.equal(isPin(s, 1, [9.5, 9.5], 1), true);
  assert.deepEqual(holm([0.01, 0.04, 0.03]).map((x) => +x.toFixed(2)), [0.03, 0.06, 0.06]);
  const stock = { d: Array.from({ length: 100 }, (_, i) => i) }, eps = [{ t0: 50, end: 55 }];
  assert.equal(busy(stock, eps, 45), false, "đợt tương lai không được loại đối chứng");
  assert.equal(busy(stock, eps, 58), true);
  assert.equal(busy(stock, eps, 75), false);
  const out = makeBoot(100, { boot: 199, block: 5 })(Array.from({ length: 100 }, (_, day) => ({ day, v: 1 })));
  assert.deepEqual([out.mean, out.lo, out.hi], [1, 1, 1]);
});

test("collect và analyse chạy trọn trên giá giả lập; bước ngẫu nhiên không ra ứng viên", () => {
  const R = rng(11), N = () => Math.sqrt(-2 * Math.log(R() || 1e-12)) * Math.cos(2 * Math.PI * R()), days = 1300;
  const stocks = Array.from({ length: 80 }, (_, k) => {
    let price = 20;
    return stockOf(Array.from({ length: days }, () => { const o = price; price = o * Math.exp(0.0008 + 0.015 * N()); return [o, Math.max(o, price) * 1.006, Math.min(o, price) * 0.994, price]; }), `S${String(k).padStart(2, "0")}`);
  });
  const dates = Array.from({ length: days }, (_, i) => day(i));
  const study = collect(stocks, dates, { vniUp: (d) => d % 100 < 50 }), out = analyse(study, days, { boot: 199, first: 365, split: 900 });
  assert.equal(out.cells.length, 8);
  assert.ok(out.cells.every((c) => c.n > 20), JSON.stringify(out.cells.map((c) => c.n)));
  assert.ok(out.cells.every((c) => c.verdict === "KHÔNG ĐẠT"));
  assert.ok(out.funnel.G1.cham >= out.funnel.G1.hoi);
  assert.ok(Object.keys(EZ.fakes).every((g) => study.events.some((e) => e.g === g)));
});

test("mức nâng lấy lại cả hai tập trong cùng mẫu lặp", () => {
  const all = Array.from({ length: 100 }, (_, day) => ({ day, v: day % 2 }));
  const same = makeBoot(100, { boot: 199, block: 5 })(all, all);
  assert.deepEqual([same.mean, same.lo, same.hi], [0, 0, 0]);
});

test("đúng -5% chưa phải gãy", () => {
  const { bars } = trendThen((u, last) => [[last, last, u * 0.95, u * 0.97], [u, u * 1.05, u, u * 1.04]]);
  const s = stockOf(bars);
  assert.equal(episodes(s, zone(s, [["E", 21]]), 5)[0].brk, null);
});
