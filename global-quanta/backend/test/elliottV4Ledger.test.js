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
