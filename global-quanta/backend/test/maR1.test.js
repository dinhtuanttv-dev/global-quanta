import test from "node:test";
import assert from "node:assert/strict";
import { P, prepare, zoneScan, matchControls, trade, extras, limitsOf, movingAverage, holm, blockBoot, balance, matchingOk } from "../src/market/structure/maR1.js";

const day = (i) => new Date(Date.UTC(2015, 0, 1) + i * 86400000).toISOString().slice(0, 10);
/** Chuỗi giả: xu hướng tăng đều, mỗi phiên rộng 2, điều chỉnh = hệ số 1. */
function series(n, { tweak = () => ({}), end = "2030-01-01", after = 0, ex = "HOSE" } = {}) {
  const px = [], raw = new Map();
  for (let i = 0; i < n; i++) {
    const c = 100 + i * 0.5;
    const b = { o: c, h: c + 1, l: c - 1, c, basic: c - 0.5, ...tweak(i, c) };
    px.push([day(i), b.o, b.h, b.l, b.c, b.c, 2e10]);
    raw.set(day(i), [day(i), b.o, b.h, b.l, b.c, b.basic, null, null, 0, 0, ex]);
  }
  for (let k = 0; k < after; k++) px.push([`2031-01-0${k + 1}`, 1, 2, 1, 1, 1, 0]);
  return prepare("AAA", px, raw, end);
}

test("trần/sàn theo sàn và giai đoạn", () => {
  assert.deepEqual(limitsOf("HOSE", 20, "2018-01-02"), { ceil: 21.400000000000002, floor: 18.6 });
  assert.ok(Math.abs(limitsOf("UPCOM", 10, "2015-06-30").ceil - 11) < 1e-9);
  assert.ok(Math.abs(limitsOf("UPCOM", 10, "2015-07-01").ceil - 11.5) < 1e-9);
});

test("không nạp dòng sau ranh giới phát triển", () => {
  const s = series(30, { end: day(19), after: 2 });
  assert.equal(s.n, 20);
  assert.equal(s.continues, true);
});

test("chạm chỉ tính sau khi đã nạp, khử trùng 10 phiên, mức lấy từ phiên trước", () => {
  const dips = new Set([700, 705, 730]);
  const s = series(760, { tweak: (i, c) => (dips.has(i) ? { l: c - 8 } : {}) });
  const { events, near } = zoneScan(s, [20]);
  assert.deepEqual(events.map((e) => e.i), [700, 730]);
  const sma = movingAverage(s.c, 20, "SMA"), ema = movingAverage(s.c, 20, "EMA");
  assert.equal(events[0].level, Math.max(sma[699], ema[699]));
  assert.equal(near[700], true);
  assert.equal(near[650], false);
});

test("mua mở cửa t+1, bán đóng cửa t+10; kịch trần không mua được", () => {
  const s = series(40);
  const t = trade(s, 10);
  assert.equal(t.exit, 20);
  assert.ok(Math.abs(t.ret - (s.c[20] / s.o[11] - 1)) < 1e-12);
  const locked = series(40, { tweak: (i, c) => (i === 11 ? { basic: c / 1.07 - 0.2 } : {}) });
  assert.equal(trade(locked, 10), null);
});

test("kịch sàn thì dời phiên bán", () => {
  const s = series(40, { tweak: (i, c) => (i === 20 ? { basic: c / 0.93 } : {}) });
  assert.equal(trade(s, 10).exit, 21);
});

test("ngừng giao dịch thì bán ở phiên cuối; vượt ranh giới phát triển thì bỏ", () => {
  assert.equal(trade(series(15), 10).exit, 14);
  assert.equal(trade(series(30, { end: day(14), after: 1 }), 10), null);
});

test("±1 ATR chỉ tính từ phiên bán được t+4; cùng nến là thua", () => {
  const s = series(40, { tweak: (i, c) => (i === 22 ? { l: c - 30 } : i === 24 ? { h: c + 30, l: c - 30 } : {}) });
  const x = extras(s, 20, null);
  assert.equal(x.hit, "thua");
  assert.ok(x.mae < -5);
});

test("ghép đối chứng: bỏ chính mã, chặn chênh r1 và độ sâu, gần nhất trước", () => {
  const f = (r1, depth, r5) => [r1, depth, 0.5, r5, 0, 0.02, 20];
  const ev = { sym: "A", f: f(-1, 1, 0) };
  const pool = [{ sym: "A", f: f(-1, 1, 0) }, { sym: "B", f: f(-1, 1, 2) }, { sym: "C", f: f(-1, 1, 1) }, { sym: "D", f: f(0, 1, 0) }, { sym: "E", f: f(-1, 2, 0) }];
  assert.deepEqual(matchControls(ev, pool, { sd: [1, 1, 1, 1, 1, 1, 1] }).map((c) => c.sym), ["C", "B"]);
});

test("độ cân bằng và ngưỡng ghép cặp", () => {
  const smd = balance([{ event: [1, 1, 1, 1, 1, 1, 1], controls: [[1, 1, 1, 1, 1, 1, 1]] }, { event: [3, 1, 1, 1, 1, 1, 1], controls: [[1, 1, 1, 1, 1, 1, 1]] }]);
  assert.equal(smd.r1, 1);
  assert.equal(matchingOk({ dropped: 0.1, smd }), false);
  assert.equal(matchingOk({ dropped: 0.31, smd: { r1: 0 } }), false);
  assert.equal(matchingOk({ dropped: 0.3, smd: { r1: 0.1 } }), true);
});

test("Holm và bootstrap theo tuần lặp lại được", () => {
  assert.deepEqual(holm([0.01, 0.04, 0.03, 0.5]).map((p) => Math.round(p * 1000) / 1000), [0.04, 0.09, 0.09, 0.5]);
  const rows = Array.from({ length: 60 }, (_, i) => ({ date: day(i * 3), x: 1 }));
  const a = blockBoot(rows, "x", { boot: 200 });
  assert.equal(a.mean, 1);
  assert.equal(a.p, 0);
  assert.deepEqual(a, blockBoot(rows, "x", { boot: 200 }));
  assert.equal(P.seed, 7);
});
