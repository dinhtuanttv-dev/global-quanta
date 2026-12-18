// T-042 L4: gom quote 100 ms thành `quotes`, chỉ trường đổi, backpressure giữ bản mới nhất / mã.
import test from "node:test";
import assert from "node:assert/strict";
import { createBatchedSender, quoteDelta } from "../src/market/stream/batchSender.js";

function rig() {
  const out = [], drains = [];
  let ok = true, timer = null;
  const s = createBatchedSender({ write: (c) => { out.push(c); return ok; }, onDrain: (fn) => drains.push(fn),
    setTimer: (fn) => { timer = fn; return 1; }, clearTimer: () => { timer = null; } });
  const parse = () => out.map((c) => ({ ev: /event: (\w+)/.exec(c)[1], data: JSON.parse(/data: (.*)/.exec(c)[1]) }));
  return { s, out, drains, parse, fire: () => { const f = timer; timer = null; f?.(); }, setOk: (v) => { ok = v; }, hasTimer: () => Boolean(timer) };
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
