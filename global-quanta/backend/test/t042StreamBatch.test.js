// T-042 L4: gom quote 100 ms thành `quotes`, chỉ trường đổi, backpressure giữ bản mới nhất / mã.
import test from "node:test";
import assert from "node:assert/strict";
import { createBatchedSender, quoteDelta } from "../src/market/stream/batchSender.js";

function rig() {
  const out = [], drains = [];
  let ok = true, seq = 0, stuck = 0;
  const timers = new Map(); // id -> { fn, ms }
  const s = createBatchedSender({ write: (c) => { out.push(c); return ok; }, onDrain: (fn) => drains.push(fn), onStuck: () => { stuck++; },
    setTimer: (fn, ms) => { const id = ++seq; timers.set(id, { fn, ms }); return id; }, clearTimer: (id) => { timers.delete(id); } });
  const parse = () => out.map((c) => ({ ev: /event: (\w+)/.exec(c)[1], data: JSON.parse(/data: (.*)/.exec(c)[1]) }));
  const run = (pred) => { for (const [id, t] of [...timers]) if (pred(t.ms)) { timers.delete(id); t.fn(); } };
  return { s, out, drains, parse, fire: () => run((ms) => ms === 100), fireStuck: () => run((ms) => ms !== 100), stuck: () => stuck,
    setOk: (v) => { ok = v; }, hasTimer: () => [...timers.values()].some((t) => t.ms === 100) };
}

test("quoteDelta: chỉ trường đổi, luôn kèm symbol; không đổi -> null", () => {
  const a = { symbol: "FPT", price: 1, bid: [{ price: 1, volume: 2 }], ceiling: 9 };
  assert.deepEqual(quoteDelta(null, a), a);
  assert.deepEqual(quoteDelta(a, { ...a, price: 2 }), { symbol: "FPT", price: 2 });
  assert.deepEqual(quoteDelta(a, { ...a, bid: [{ price: 1, volume: 3 }] }), { symbol: "FPT", bid: [{ price: 1, volume: 3 }] });
  assert.equal(quoteDelta(a, { ...a }), null);
});

test("nhiều tick trong cửa sổ -> một sự kiện quotes, mỗi mã bản mới nhất; lần sau chỉ trường đổi", () => {
  const r = rig();
  r.s.send("quote", { symbol: "FPT", price: 1, ceiling: 9 });
  r.s.send("quote", { symbol: "FPT", price: 2, ceiling: 9 });
  r.s.send("quote", { symbol: "HPG", price: 5, ceiling: 7 });
  assert.equal(r.out.length, 0);
  r.fire();
  assert.deepEqual(r.parse(), [{ ev: "quotes", data: [{ symbol: "FPT", price: 2, ceiling: 9 }, { symbol: "HPG", price: 5, ceiling: 7 }] }]);
  r.s.send("quote", { symbol: "FPT", price: 3, ceiling: 9 });
  r.s.send("quote", { symbol: "HPG", price: 5, ceiling: 7 }); // trùng -> bỏ
  r.fire();
  assert.deepEqual(r.parse()[1], { ev: "quotes", data: [{ symbol: "FPT", price: 3 }] });
  assert.equal(r.s.stats().skipped, 1);
});

test("sự kiện khác gửi ngay; bản tin thiếu trường giữ giá trị cũ trong cửa sổ", () => {
  const r = rig();
  r.s.send("status", { live: [] });
  assert.equal(r.parse()[0].ev, "status");
  r.s.send("quote", { symbol: "FPT", price: 1, bid: [{ price: 1, volume: 1 }] });
  r.s.send("quote", { symbol: "FPT", price: 2, bid: [] });
  r.fire();
  assert.deepEqual(r.parse()[1].data, [{ symbol: "FPT", price: 2, bid: [{ price: 1, volume: 1 }] }]);
});

test("backpressure: write false -> không ghi tới drain, chỉ giữ bản mới nhất / mã", () => {
  const r = rig();
  r.setOk(false);
  r.s.send("quote", { symbol: "FPT", price: 1 });
  r.fire();
  assert.equal(r.s.stats().blocked, true);
  for (let i = 2; i <= 50; i++) r.s.send("quote", { symbol: "FPT", price: i });
  assert.equal(r.hasTimer(), false, "không hẹn ghi khi đang nghẽn");
  assert.equal(r.s.stats().pending, 1);
  r.setOk(true);
  r.drains.shift()();
  r.fire();
  assert.deepEqual(r.parse().map((x) => x.data), [[{ symbol: "FPT", price: 1 }], [{ symbol: "FPT", price: 50 }]]);
});

test("close: bỏ hàng chờ, không ghi gì thêm", () => {
  const r = rig();
  r.s.send("quote", { symbol: "FPT", price: 1 });
  r.s.close();
  r.fire();
  r.s.send("quote", { symbol: "FPT", price: 2 });
  assert.equal(r.out.length, 0);
});

test("T-043: forget -> mã thêm lại nhận bản đầy đủ, không bị bỏ vì trùng bản đã gửi", () => {
  const r = rig();
  const full = { symbol: "FPT", price: 1, ceiling: 9, floor: 7 };
  r.s.send("quote", full); r.fire();
  r.s.forget(["FPT"]);
  r.s.send("quote", full); r.fire();
  assert.deepEqual(r.parse().map((x) => x.data), [[full], [full]]);
});

test("T-043: khi nghẽn, sự kiện khác cũng chờ (giữ bản mới nhất / loại); nghẽn quá lâu -> onStuck", () => {
  const r = rig();
  r.setOk(false);
  r.s.send("quote", { symbol: "FPT", price: 1 }); r.fire();
  r.s.send("status", { n: 1 }); r.s.send("status", { n: 2 }); r.s.send("index", { code: "VNINDEX", v: 1 });
  assert.equal(r.out.length, 1, "không ghi gì khi đang nghẽn");
  r.setOk(true);
  r.drains.shift()();
  assert.deepEqual(r.parse().slice(1).map((x) => [x.ev, x.data]), [["status", { n: 2 }], ["index", { code: "VNINDEX", v: 1 }]]);
  r.setOk(false);
  r.s.send("status", { n: 3 });
  r.fireStuck();
  assert.equal(r.stuck(), 1);
});

test("T-043: delta luôn kèm số khối ngoại đang có (để trình duyệt không báo nhầm số cũ)", () => {
  const a = { symbol: "FPT", price: 1, foreignBuyVolume: 10, foreignSellVolume: 5 };
  assert.deepEqual(quoteDelta(a, { ...a, price: 2 }), { symbol: "FPT", price: 2, foreignBuyVolume: 10, foreignSellVolume: 5 });
  assert.equal(quoteDelta(a, { ...a }), null);
});
