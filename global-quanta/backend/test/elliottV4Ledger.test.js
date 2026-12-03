import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryStore } from "../src/market/store/memoryStore.js";
import { isLocalOnlyTable } from "../src/market/store/localFirstStore.js";
import { createElliottV4Ledger, V4_LEDGER_TABLE, V4_SNAP_TABLE } from "../src/market/elliott/v4Ledger.js";

const day = (i) => new Date(Date.UTC(2015, 0, 1 + i)).toISOString().slice(0, 10);
function series(n, seed = 7) {
  let x = 100, d = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  return Array.from({ length: n }, (_, i) => {
    if (rnd() < 0.04) d = -d; // xu hướng đổi chiều thỉnh thoảng -> có sóng nhiều bậc
    x *= 1 + d * 0.004 + (rnd() - 0.5) * 0.025;
    return [day(i), x, x * 1.01, x * 0.99, x, 1000];
  });
}

test("EW6: hai bảng chỉ ở kho cục bộ", () => {
  assert.equal(isLocalOnlyTable(V4_SNAP_TABLE), true);
  assert.equal(isLocalOnlyTable(V4_LEDGER_TABLE), true);
});

test("EW6: chụp mỗi phiên (không trùng), ghi kịch bản một lần, chấm bằng nến sau ngày ghi sổ, tóm tắt + độ ổn định", async () => {
  const store = createMemoryStore();
  await store.setKv("scanner:universe", { tickers: [{ ticker: "AAA" }] });
  const full = { VNINDEX: series(2000, 7), AAA: series(2000, 11) };
  let upTo = 1800;
  const history = { get: async ({ symbol }) => ({ rows: full[symbol].slice(0, upTo) }) };
  const L = createElliottV4Ledger({ store, history, log: { warn() {} } });
  const r1 = await L.run();
  assert.equal(r1.symbols, 2);
  assert.equal(r1.failed, 0);
  await L.run(); // cùng ngày dữ liệu -> không thêm ảnh chụp / kịch bản trùng
  const snaps = await store.selectRows(V4_SNAP_TABLE, {});
  assert.equal(snaps.length, 2);
  const led1 = await store.selectRows(V4_LEDGER_TABLE, {});
  for (const r of led1) { assert.equal(r.doc.outcome, null); assert.equal(r.doc.loggedAt, day(1799)); }
  for (upTo = 1801; upTo <= 2000; upTo += 1) await L.updateSymbol("VNINDEX");
  const s = await L.snapshots("VNINDEX", 500);
  assert.ok(s.rows.length > 100, "mỗi phiên một ảnh chụp");
  assert.ok(s.stability.pairs > 100 && s.stability.per20 != null);
  const led = (await store.selectRows(V4_LEDGER_TABLE, {})).map((r) => r.doc);
  for (const d of led.filter((x) => x.outcome)) assert.ok(d.closedAt > d.loggedAt, "chỉ nến sau ngày ghi sổ");
  const sum = await L.summary();
  assert.equal(sum.total, led.length);
  assert.ok(["chưa đủ mẫu", "ĐẠT", "KHÔNG ĐẠT"].includes(sum.verdict));
  assert.equal(sum.prereg.minClosed, 60);
});

test("T-003: lịch sử stale -> không mở kịch bản mới; chia tách sau ngày ghi sổ -> không bị chấm 'miss' sai", async () => {
  const store = createMemoryStore();
  const full = series(2000, 11);
  let rows = full.slice(0, 1800), stale = true;
  const history = { get: async () => ({ rows, stale }) };
  const L = createElliottV4Ledger({ store, history, log: { warn() {} } });
  const r0 = await L.updateSymbol("AAA");
  assert.equal(r0.stale, true);
  assert.equal(r0.logged, 0);
  assert.equal((await store.selectRows(V4_SNAP_TABLE, {})).length, 1, "vẫn chụp ảnh khi stale");
  assert.equal((await store.selectRows(V4_LEDGER_TABLE, {})).length, 0, "không ghi kịch bản trên dữ liệu cũ");
  stale = false;
  const r1 = await L.updateSymbol("AAA");
  const led = (await store.selectRows(V4_LEDGER_TABLE, {})).map((r) => r.doc);
  assert.equal(r1.logged, 1, "seed 11 / 1800 nến có kịch bản");
  const sc = led[0].scenario;
  // Chia tách 2:1: Gateway dựng lại cả chuỗi ở cơ sở 1/2; nến mới đi ngang quanh giá vào lệnh (đã quy đổi).
  const half = (r) => [r[0], r[1] / 2, r[2] / 2, r[3] / 2, r[4] / 2, r[5] * 2];
  const flat = Array.from({ length: 5 }, (_, i) => { const p = sc.entry / 2; return [`2030-01-0${i + 1}`, p, p * 1.001, p * 0.999, p, 1000]; });
  rows = [...rows.map(half), ...flat];
  await L.updateSymbol("AAA");
  const after = (await store.selectRows(V4_LEDGER_TABLE, { eq: { id: sc.id } }))[0].doc;
  assert.equal(after.outcome, null, "giá đi ngang sau chia tách không phải vô hiệu");
  const { v4OutcomeOf } = await import("../src/market/vendor/quantCore.mjs");
  assert.equal(v4OutcomeOf(sc, rows.map(([date, , high, low, close]) => ({ date, high, low, close }))).adj, 0.5);
});
