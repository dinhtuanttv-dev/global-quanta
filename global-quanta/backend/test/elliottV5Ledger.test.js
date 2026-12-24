import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryStore } from "../src/market/store/memoryStore.js";
import { isLocalOnlyTable } from "../src/market/store/localFirstStore.js";
import { createElliottV5Ledger, SCR1_PREREG, V5_LEDGER_TABLE, V5_LIBRARY_TABLE, V5_PROJ_TABLE } from "../src/market/elliott/v5Ledger.js";
import { ELLIOTT_MAP_TABLE, getUserElliottMap, sanitizeMapDoc, saveUserElliottMap } from "../src/market/watchlists/userElliottMap.js";
import { FEATURE_DEFAULTS, featureGate, readFeatureFlags } from "../src/market/featureFlags.js";

const day = (i) => new Date(Date.UTC(2015, 0, 1 + i)).toISOString().slice(0, 10);
function series(n, seed = 7) {
  let x = 100, d = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  return Array.from({ length: n }, (_, i) => {
    if (rnd() < 0.04) d = -d;
    x *= 1 + d * 0.004 + (rnd() - 0.5) * 0.025;
    return [day(i), x, x * 1.01, x * 0.99, x, 1000];
  });
}

test("v5: cờ mặc định TẮT; route bị chặn 404 khi tắt", () => {
  assert.equal(FEATURE_DEFAULTS.elliottMap, false);
  assert.equal(readFeatureFlags({}).elliottMap, false);
  assert.equal(readFeatureFlags({ FEATURE_ELLIOTT_MAP: "1" }).elliottMap, true);
  assert.equal(featureGate({ elliottMap: false }, "elliottMap").status, 404);
  assert.equal(featureGate({ elliottMap: true }, "elliottMap"), null);
});

test("v5: bốn bảng chỉ ở kho cục bộ", () => {
  for (const t of [V5_LIBRARY_TABLE, V5_LEDGER_TABLE, V5_PROJ_TABLE, ELLIOTT_MAP_TABLE]) assert.equal(isLocalOnlyTable(t), true, t);
});

test("v5: ghi thư viện + kịch bản một lần, chấm chỉ bằng nến sau ngày ghi, giữ thư viện giữa các phiên", async () => {
  const store = createMemoryStore();
  await store.setKv("scanner:universe", { tickers: [{ ticker: "AAA" }] });
  const full = { VNINDEX: series(2000, 7), AAA: series(2000, 11) };
  let upTo = 1700;
  const history = { get: async ({ symbol }) => ({ rows: full[symbol].slice(0, upTo) }) };
  const L = createElliottV5Ledger({ store, history, log: { warn() {} } });
  const r1 = await L.run();
  assert.equal(r1.symbols, 2);
  assert.equal(r1.failed, 0);
  const n1 = (await store.selectRows(V5_LEDGER_TABLE, {})).length;
  assert.ok(n1 > 0, "có kịch bản được ghi");
  await L.run(); // cùng ngày dữ liệu -> không ghi trùng
  assert.equal((await store.selectRows(V5_LEDGER_TABLE, {})).length, n1);
  for (upTo = 1705; upTo <= 2000; upTo += 5) await L.updateSymbol("VNINDEX");
  const lib = (await store.selectRows(V5_LIBRARY_TABLE, { eq: { id: "VNINDEX" } }))[0].doc;
  assert.equal(lib.asOf, day(1999));
  assert.ok(lib.counts.some((c) => c.createdAt < lib.asOf), "cách đếm cũ được giữ, createdAt không bị ghi đè");
  const led = (await store.selectRows(V5_LEDGER_TABLE, {})).map((r) => r.doc);
  const done = led.filter((d) => d.closedAt);
  assert.ok(done.length > 0, "có kịch bản kết thúc");
  for (const d of done) assert.ok(d.closedAt > d.loggedAt, "chỉ nến sau ngày ghi sổ");
  const sum = await L.summary();
  assert.equal(sum.prereg.minClosed, SCR1_PREREG.minClosed);
  assert.equal(sum.label, "MÔ TẢ · chưa kiểm định");
  assert.equal(sum.enough, false);
  const e = await L.engine("VNINDEX");
  assert.ok(e.library && e.scenarios.length > 0);
});

test("v5: lịch sử stale -> không ghi kịch bản mới", async () => {
  const store = createMemoryStore();
  const rows = series(1500, 5);
  const L = createElliottV5Ledger({ store, history: { get: async () => ({ rows, stale: true }) }, log: { warn() {} } });
  await L.updateSymbol("VNINDEX");
  assert.equal((await store.selectRows(V5_LEDGER_TABLE, {})).length, 0);
  assert.equal((await store.selectRows(V5_PROJ_TABLE, {})).length, 0);
});

test("v5 thư viện người dùng: chuẩn hoá, giới hạn, 409 khi bản khác vừa lưu", async () => {
  const doc = sanitizeMapDoc({ pins: ["A|eng|cycle|IM|2020-03-31", "A|eng|cycle|IM|2020-03-31", "<script>"],
    projections: [{ id: "p1", countId: "A|eng|cycle|IM|2020-03-31", workStart: "2020-03-31", steps: [{ wave: "3", price: 1500, ratio: 1.6, form: "impulse" }, { wave: "Q", price: 1, ratio: 1 }] },
      { id: "p2", countId: "A|eng|cycle|IM|2020-03-31", workStart: "2020-03-31", steps: [{ wave: "3", price: 1500, ratio: 1.6 }] }] });
  assert.deepEqual(doc.pins, ["A|eng|cycle|IM|2020-03-31"]);
  assert.equal(doc.projections.length, 1, "phương án có bước sai bị bỏ");
  assert.throws(() => sanitizeMapDoc({ projections: [doc.projections[0], doc.projections[0]] }), /trùng/);
  const store = createMemoryStore();
  const a = await saveUserElliottMap(store, "u1", "FPT", { pins: ["x"], baseUpdatedAt: null });
  assert.deepEqual((await getUserElliottMap(store, "u1", "FPT")).pins, ["x"]);
  await assert.rejects(() => saveUserElliottMap(store, "u1", "FPT", { pins: ["y"], baseUpdatedAt: null }), (e) => e.statusCode === 409);
  const b = await saveUserElliottMap(store, "u1", "FPT", { pins: ["y"], baseUpdatedAt: a.updatedAt });
  assert.ok(b.updatedAt > a.updatedAt);
  assert.deepEqual((await getUserElliottMap(store, "u2", "FPT")).pins, [], "tách theo tài khoản");
});
