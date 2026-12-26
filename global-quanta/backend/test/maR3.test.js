import test from "node:test";
import assert from "node:assert/strict";
import { rng } from "../src/market/structure/ml.js";
import { P3, prepareStock, crossSection, label, fillable, pickTargets, power, boot, spearman, mcs, bh, ols } from "../src/market/structure/maR3.js";
import { buildStudy, icSeries, run, PORTFOLIOS, s1Weights, analyse, describe } from "../src/market/structure/maR3Study.js";

const day = (i) => new Date(Date.UTC(2013, 0, 1) + i * 86400000).toISOString().slice(0, 10);
const CAL = (n) => new Map(Array.from({ length: n }, (_, i) => [day(i), i]));
/** Thị trường giả: drift riêng của mã đổi chậm (trend > 0 thì có đà để tìm ra; = 0 thì bước ngẫu nhiên). */
function market({ n = 70, days = 520, trend = 0, seed = 1, after = null } = {}) {
  const R = rng(seed), cal = CAL(days), N = () => Math.sqrt(-2 * Math.log(R() || 1e-12)) * Math.cos(2 * Math.PI * R());
  return Array.from({ length: n }, (_, k) => {
    let price = 20, drift = 0;
    const px = [], raw = new Map();
    for (let i = 0; i < days; i++) {
      drift = 0.99 * drift + 0.14 * trend * N();
      const open = price;
      price = open * Math.exp(drift + 0.015 * N());
      const c = after && i > after ? price * 3 : price, o = after && i > after ? open * 3 : open;
      px.push([day(i), o, Math.max(o, c) * 1.005, Math.min(o, c) * 0.995, c, c, 1e10 * (1 + R()), 1000]);
      raw.set(day(i), [day(i), o, o, o, c, o, null, null, 0, 0, "HOSE"]);
    }
    return prepareStock(`S${String(k).padStart(2, "0")}`, px, raw, cal);
  });
}

test("thay dữ liệu tương lai thì điểm hôm nay không đổi", () => {
  const a = crossSection(market({ days: 420 }), 300), b = crossSection(market({ days: 420, after: 300 }), 300);
  assert.equal(a.ok, true);
  assert.deepEqual(b.names.map((x) => [x.code, x.S0, x.mom]), a.names.map((x) => [x.code, x.S0, x.mom]));
});

test("cài sẵn đà thì IC dương rõ; bước ngẫu nhiên thì không", () => {
  const planted = buildStudy(market({ trend: 0.004, days: 700, seed: 3 }), 700);
  const p = boot(icSeries(planted, (x) => x.S0), { boot: 499 });
  assert.ok(p.lo > 0.03, `IC cài sẵn ${p.mean}`);
  const flat = Array.from({ length: 8 }, (_, k) => boot(icSeries(buildStudy(market({ days: 700, seed: 40 + k }), 700), (x) => x.S0), { boot: 99 }).mean);
  const avg = flat.reduce((x, y) => x + y, 0) / flat.length;
  assert.ok(Math.abs(avg) < 0.03, `IC bước ngẫu nhiên ${avg} (${flat.map((v) => v.toFixed(3))})`);
});

test("tỷ lệ báo nhầm của cổng IC trên chuỗi không tác dụng quanh mức danh nghĩa", () => {
  let hits = 0;
  for (let k = 0; k < 200; k++) {
    const R = rng(100 + k), x = Array.from({ length: 80 }, () => R() - 0.5);
    if (boot(x, { boot: 299, seed: k }).lo > 0) hits++;
  }
  assert.ok(hits / 200 <= 0.08, `${hits}/200`);
});

test("sức kiểm không trả trung bình", () => {
  const out = power([0.1, 0.2, 0.15, 0.05, 0.12, 0.18], 2.8, { boot: 99 });
  assert.deepEqual(Object.keys(out).sort(), ["mde", "n", "se"]);
});

test("nhãn mở-mở t+1 → t+21; thiếu phiên cuối dùng giá đóng cuối; mã huỷ có biến thể trừ 30%", () => {
  const [s] = market({ n: 1, days: 60 });
  assert.ok(Math.abs(label(s, 10) - (s.o[31] / s.o[11] - 1)) < 1e-12);
  const cal = CAL(60), px = Array.from({ length: 20 }, (_, i) => [day(i), 10 + i, 10 + i, 10 + i, 10 + i, 10 + i, 1e10, 1000]);
  const gone = prepareStock("X", px, new Map(), cal, true);
  assert.ok(Math.abs(label(gone, 10) - (29 / 21 - 1)) < 1e-12);
  assert.ok(Math.abs(label(gone, 10, { exitMult: 0.7 }) - ((29 * 0.7) / 21 - 1)) < 1e-12);
  assert.equal(label(gone, 30), 0);
});

test("kịch trần không mua được, kịch sàn không bán được", () => {
  const s = { ex: ["HOSE", "HOSE", "HOSE"], o: [10, 10.69, 9.31], c: [10, 10, 10], close: [10, 10, 10], ceil: [], floor: [] };
  assert.equal(fillable(s, 1, "buy"), false);
  assert.equal(fillable(s, 1, "sell"), true);
  assert.equal(fillable(s, 2, "sell"), false);
});

test("chọn mã: mua 20% đầu, giữ mã cũ còn trong 40% đầu", () => {
  const names = Array.from({ length: 10 }, (_, i) => ({ code: `M${i}`, v: 10 - i }));
  assert.deepEqual(pickTargets(names, (x) => x.v, new Set()).map((x) => x.code), ["M0", "M1"]);
  assert.deepEqual(pickTargets(names, (x) => x.v, new Set(["M3", "M9"])).map((x) => x.code), ["M0", "M3"]);
});

test("danh mục: không vay tiền, phí làm giảm lãi, đối chứng cùng số khối", () => {
  const study = buildStudy(market({ days: 520, seed: 5 }), 520);
  const cheap = run(study, PORTFOLIOS.S0, { fee: 0 }), dear = run(study, PORTFOLIOS.S0, { fee: 0.01 }), u = run(study, PORTFOLIOS.universe);
  assert.equal(cheap.blocks.length, u.blocks.length);
  assert.ok(cheap.blocks.reduce((a, b) => a + b, 0) > dear.blocks.reduce((a, b) => a + b, 0));
  assert.ok(cheap.turnover.every((t) => t.mean >= 0 && t.max <= 1.001));
});

test("S1 chỉ dùng ngày cùng lệch có nhãn kết thúc trước t", () => {
  const study = { t0: 0 }, coefs = new Map(Array.from({ length: 40 }, (_, k) => [20 * k, [1, 1, 1, 0, 0]]));
  coefs.set(20 * 39, [-100, 0, 0, 0, 0]); // ngày ngay trước t: nhãn chưa biết
  const w = s1Weights(study, 20 * 40, coefs);
  assert.ok(w.every((v, i) => Math.abs(v - (i < 3 ? 1 / 3 : 0)) < 1e-9));
  assert.equal(s1Weights(study, 20 * 20, coefs), null);
});

test("Spearman, OLS, BH, MCS cơ bản", () => {
  assert.equal(spearman([1, 2, 3], [10, 20, 30]), 1);
  assert.deepEqual(ols([[0], [1], [2]], [1, 3, 5]).map((x) => Math.round(x)), [1, 2]);
  assert.deepEqual(bh([0.01, 0.5, 0.04]), [true, false, true]);
  const R = rng(9), noise = Array.from({ length: 100 }, () => (R() - 0.5) / 10);
  assert.deepEqual(mcs({ tot: noise.map((x) => x + 0.2), kem: noise }, 0.1, { boot: 199 }), ["tot"]);
  assert.equal(P3.seed, 20261226);
});

test("hai bộ hạng cùng tổng thì S0 bằng nhau tuyệt đối", () => {
  const sec = crossSection(market({ n: 60, days: 420 }), 300), by = new Map();
  for (const x of sec.names) {
    const key = x.raw.V + x.raw.D + x.raw.K;
    if (by.has(key)) assert.equal(x.S0, by.get(key));
    else by.set(key, x.S0);
  }
  assert.ok(by.size < sec.names.length, "không có cặp nào cùng tổng");
});

test("đúng ngưỡng biên trừ 0,5 điểm thì bị chặn", () => {
  const s = { ex: ["HOSE", "HOSE", "HOSE"], o: [100, 106.5, 93.5], c: [100, 100, 100], close: [], ceil: [], floor: [] };
  assert.equal(fillable(s, 1, "buy"), false);
  assert.equal(fillable({ ...s, o: [100, 93.5], c: [100, 100] }, 1, "sell"), false);
});

test("analyse và describe chạy trọn trên giá giả lập", () => {
  const study = buildStudy(market({ days: 1100, seed: 7 }), 1100);
  const a = analyse(study, { placeboReps: 20 }), d = describe(study, { vniUp: new Map(Array.from({ length: 1100 }, (_, i) => [i, i % 200 < 100])) });
  assert.equal(Object.keys(a.gates).length, 7);
  assert.ok(Object.values(a.sensitivity).every((v) => Object.values(v).every(Number.isFinite)));
  assert.ok([a.ic.mean, a.excess.mean, a.vsMom.mean, a.residual.mean, a.placebo.persistentP95, d.s0GivenMom.mean, d.baseRate].every(Number.isFinite));
  assert.equal(Object.keys(d.lines).length, 18);
  assert.ok(d.mcs.length >= 1 && d.s1.periods > 0);
});
