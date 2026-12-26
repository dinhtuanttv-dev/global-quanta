import test from "node:test";
import assert from "node:assert/strict";
import { prepare } from "../src/market/structure/maR1.js";
import { P2, fakeFactors, touches, linesOf, zoneEvents, smd, balanced, tradeOf, bootDiff, romanoWolf, weekly } from "../src/market/structure/maR2.js";

const day = (i) => new Date(Date.UTC(2015, 0, 1) + i * 86400000).toISOString().slice(0, 10);
function series(n, { tweak = () => ({}), dates = day, sym = "AAA" } = {}) {
  const px = [], raw = new Map();
  for (let i = 0; i < n; i++) {
    const c = 100 + i * 0.5, b = { o: c, h: c + 1, l: c - 1, c, ...tweak(i, c) };
    px.push([dates(i), b.o, b.h, b.l, b.c, b.c, 2e10]);
    raw.set(dates(i), [dates(i), b.o, b.h, b.l, b.c, c - 0.5, null, null, 1000, 2e10, "HOSE"]);
  }
  return prepare(sym, px, raw, "2030-01-01");
}

test("hệ số đường giả: hai chiều đối xứng quanh 1, trong khoảng, lặp lại được", () => {
  const f = fakeFactors(50, [0.02, 0.06]);
  assert.deepEqual(f, fakeFactors(50, [0.02, 0.06]));
  for (const [up, down] of f) {
    assert.ok(up >= Math.exp(0.02) && up <= Math.exp(0.06));
    assert.ok(down <= Math.exp(-0.02) && down >= Math.exp(-0.06));
  }
});

test("sự kiện giả trùng phiên với sự kiện thật bị bỏ và đếm lại", () => {
  const s = series(760, { tweak: (i, c) => (i === 700 ? { l: c - 40 } : {}) });
  const lines = linesOf(s, [34]);
  assert.deepEqual(touches(s, lines), [700]);
  const ev = zoneEvents([s], [34], [[1.001, 0.999]]);
  assert.deepEqual(ev.real.map((e) => e.i), [700]);
  assert.equal(ev.overlap, 2);
  assert.equal(ev.fake.length, 0);
});

test("đường giả thấp hơn chỉ chạm khi giá xuống sâu hơn", () => {
  const s = series(760, { tweak: (i, c) => (i === 700 ? { l: c - 12 } : {}) }), lines = linesOf(s, [34]);
  assert.deepEqual(touches(s, lines, 1), [700]);
  assert.deepEqual(touches(s, lines, 0.9), []);
});

test("phiên kế cách quá 14 ngày lịch thì không mua", () => {
  const gap = series(40, { dates: (i) => day(i <= 10 ? i : i + 20) });
  assert.equal(tradeOf(gap, 10), null);
  assert.ok(tradeOf(gap, 12));
});

test("cân bằng: hai tập giống hệt thì SMD bằng 0", () => {
  const s = series(760), e = [{ s, i: 700 }, { s, i: 720 }];
  assert.ok(balanced(smd(e, e)));
  assert.equal(P2.smd, 0.1);
});

test("bootstrap hiệu: cùng tuần cho hai nhóm, hiệu không đổi thì p nhỏ nhất", () => {
  const a = Array.from({ length: 60 }, (_, i) => ({ date: day(i * 3), y: 3 })), b = a.map((r) => ({ date: r.date, y: 1 }));
  assert.equal(weekly(a, b, "y").reduce((s, w) => s + w[1] + w[3], 0), 120);
  const r = bootDiff(a, b, "y", { boot: 199 });
  assert.equal(r.mean, 2);
  assert.deepEqual(r.ci, [2, 2]);
  assert.equal(r.p, 1 / 200);
  assert.equal(bootDiff(b, a, "y", { boot: 199 }).p, 1);
});

test("Romano–Wolf: hiệu ứng thật p nhỏ, nhiễu p lớn, p không nhỏ hơn khi đứng một mình", () => {
  const rows = (f) => Array.from({ length: 200 }, (_, i) => ({ date: day(i * 2), y: f(i) }));
  const noise = (i) => ((i * 7919) % 11) - 5;
  const out = romanoWolf([{ a: rows((i) => noise(i) + 4), b: rows(noise) }, { a: rows(noise), b: rows((i) => noise(i + 3)) }], "y", { boot: 499 });
  assert.ok(out[0].p < 0.05);
  assert.ok(out[1].p > 0.05);
  assert.ok(out[1].p >= out[0].p);
});
