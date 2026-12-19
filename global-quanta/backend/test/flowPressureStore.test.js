// T-065 ĐĐ PR 2: bản khung gọn theo sàn, đối soát Σ khung, job researchFlow lưu khung chỉ khi cả hai cờ bật.
import test from "node:test";
import assert from "node:assert/strict";
import { slotFootprint, slotRecon, encodeSlots, decodeSlots, SLOTS_VERSION } from "../src/market/flowPressure.js";
import { createMemoryStore } from "../src/market/store/memoryStore.js";
import { createResearchJobs, T } from "../src/market/research/researchJobs.js";
import { KV } from "../src/market/scanner/scannerJobs.js";

const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
function bars(date, exchange, { up = 0, lockFrom = null, ceiling = 21_400 } = {}) {
  const out = [];
  let p = 20_000;
  const add = (m, v) => {
    if (lockFrom !== null && m >= lockFrom) p = ceiling;
    else p += up * 10;
    out.push({ date: `${date}T${hhmm(m)}:00+07:00`, open: p, high: p, low: lockFrom !== null && m >= lockFrom ? ceiling : p - 10, close: p, volume: v });
  };
  if (exchange === "HOSE") add(9 * 60 + 15, 10_000);
  for (const m of [...range(exchange === "HOSE" ? 9 * 60 + 16 : 9 * 60, 11 * 60 + 30), ...range(13 * 60, exchange === "UPCOM" ? 15 * 60 + 1 : 14 * 60 + 30)]) add(m, 1_000);
  if (exchange !== "UPCOM") add(14 * 60 + 45, 20_000);
  if (exchange === "HNX") add(14 * 60 + 50, 5_000);
  return out;
}
const total = (bs) => bs.reduce((a, b) => a + b.volume, 0);

test("khung HNX: ô 0 (9:00–9:15) có delta, ATC và PLO không có chiều, Σ khung = Σ nến", () => {
  const b = bars("2026-12-23", "HNX", { up: 1 });
  const fp = slotFootprint({ date: "2026-12-23", exchange: "HNX", bars: b, refPrice: 20_000 });
  assert.equal(fp.v[0], 15 * 1000);
  assert.ok(fp.d[0] > 0, "giá tăng -> BVC nghiêng mua");
  assert.equal(fp.d[16], null);
  assert.equal(fp.d[17], null);
  assert.equal(fp.v[17], 5_000);
  assert.equal(fp.total, total(b));
  assert.equal(fp.tick, 100, "HNX: bước giá 100 đ");
  assert.equal(slotRecon(fp, total(b)).status, "OK");
  assert.equal(slotRecon(fp, total(b) * 1.02).status, "MISMATCH");
  assert.equal(slotRecon(fp, 0).status, "MISSING");
});

test("khung HOSE: ô 17 không tồn tại; giá đóng ô theo bước giá", () => {
  const b = bars("2026-12-18", "HOSE", { up: 1 });
  const fp = slotFootprint({ date: "2026-12-18", exchange: "HOSE", bars: b, refPrice: 20_000 });
  assert.equal(fp.v[17], null);
  assert.equal(fp.d[0], null, "ATO không có chiều");
  assert.ok(fp.c[1] > 0);
  assert.equal(fp.c[1], Math.round((b.find((x) => x.date.includes("T09:29")).close - 20_000) / 50));
});

test("phút khoá trần: phần KL khoá của ô được ghi để giao diện ghi 'không xác định'", () => {
  const b = bars("2026-12-18", "HOSE", { lockFrom: 13 * 60 + 30 });
  const fp = slotFootprint({ date: "2026-12-18", exchange: "HOSE", bars: b, refPrice: 20_000, ceiling: 21_400, floor: 18_600 });
  assert.equal(fp.l[12], 1, "ô 13:30 khoá hẳn");
  assert.equal(fp.l[3], 0);
});

test("mã hoá / giải mã bản gọn", () => {
  const fp = slotFootprint({ date: "2026-12-23", exchange: "UPCOM", bars: bars("2026-12-23", "UPCOM"), refPrice: 20_000 });
  const enc = encodeSlots(fp, { status: "OK", ratio: 0.001234 });
  assert.equal(enc.s, SLOTS_VERSION);
  assert.equal(enc.r, 0.0012);
  const dec = decodeSlots("2026-12-23", JSON.parse(JSON.stringify(enc)));
  assert.deepEqual([dec.v, dec.d, dec.c, dec.total], [fp.v, fp.d, fp.c, fp.total]);
  assert.equal(decodeSlots("2026-12-23", { s: "x" }), null);
  assert.equal(decodeSlots("2026-12-23", null), null);
});

function setup() {
  const store = createMemoryStore();
  const dates = [];
  for (let d = Date.UTC(2026, 8, 1); dates.length < 12; d += 86_400_000) {
    const wd = new Date(d).getUTCDay();
    if (wd !== 0 && wd !== 6) dates.push(new Date(d).toISOString().slice(0, 10));
  }
  const ex = (s) => (s === "SHS" ? "HNX" : "HOSE");
  const provider = {
    isConfigured: () => true,
    async getIntradayRange(symbol, from, to) { return dates.filter((d) => d >= from && d <= to).flatMap((d) => bars(d, ex(symbol))); },
    async getIntradayOhlcv(symbol, date) { return bars(date, ex(symbol)); },
  };
  return { store, dates, ex, service: { store, router: { providers: { ssiFcV2: provider } } } };
}
async function seed(store, dates, ex) {
  await store.setKv(KV.universe, { tickers: [{ ticker: "FPT", avgValue20: 2 }, { ticker: "SHS", avgValue20: 1 }] });
  await store.upsertMarketDaily(["FPT", "SHS"].flatMap((s) => dates.map((date) => ({
    symbol: s, date, exchange: ex(s), close: 20_000, closeAdj: 20_000, refPrice: 20_000, ceiling: 21_400, floor: 18_600,
    volume: total(bars(date, ex(s))), value: total(bars(date, ex(s))) * 20_000,
  }))));
}

for (const [label, env, expectSlots] of [
  ["chỉ FEATURE_FLOW_PRESSURE (thiếu sổ phiên)", { FEATURE_FLOW_PRESSURE: "1" }, false],
  ["cả hai cờ tắt", {}, false],
  ["cả hai cờ bật", { FEATURE_FLOW_PRESSURE: "1", FEATURE_FLOW_LEDGER: "1" }, true],
]) {
  test(`researchFlow ${label}: ${expectSlots ? "lưu" : "không lưu"} khung`, async () => {
    delete process.env.FEATURE_FLOW_PRESSURE; delete process.env.FEATURE_FLOW_LEDGER;
    Object.assign(process.env, env);
    try {
      const { store, dates, ex, service } = setup();
      await seed(store, dates, ex);
      const r = await createResearchJobs(service, { now: () => Date.parse(`${dates.at(-1)}T12:00:00Z`) }).researchFlow();
      const rows = await store.selectRows(T.flow, {});
      assert.equal(rows.length, 24);
      assert.equal(rows.every((x) => "slots" in x), expectSlots);
      assert.equal("slots" in r, expectSlots);
      if (expectSlots) {
        assert.deepEqual([r.slots.OK, r.slots.MISMATCH, r.slots.MISSING, r.slots.okPct], [24, 0, 0, 100]);
        assert.ok(Number.isFinite(r.slots.heapDeltaMb));
        const shs = rows.find((x) => x.symbol === "SHS");
        assert.equal(shs.slots.x, "HNX");
        assert.equal(shs.slots.v[0], 15_000);
        assert.ok(JSON.stringify(shs.slots).length < 1_000, "bản gọn < 1 KB mỗi phiên");
      }
    } finally {
      delete process.env.FEATURE_FLOW_PRESSURE; delete process.env.FEATURE_FLOW_LEDGER;
    }
  });
}
