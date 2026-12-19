// T-065 Sổ phiên PR 3: tách pha, giá bình quân thật, đối soát I1, ngoại thiếu thành null; job ghi sổ chỉ khi cờ bật.
import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryStore } from "../src/market/store/memoryStore.js";
import { createResearchJobs, T } from "../src/market/research/researchJobs.js";
import { KV } from "../src/market/scanner/scannerJobs.js";
import { groupSessions } from "../src/market/scanner/intradayService.js";
import {
  reconcile, foreignOf, limitLockOf, buildLedgerRow, ledgerRowsFor, reconSummary, createSessionLedgerJobs, LEDGER_TABLE,
} from "../src/market/research/sessionLedger.js";

const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
/** Nến phút: HOSE có ATO 9:15 + ATC 14:45; HNX khớp liên tục từ 9:00, ATC 14:45, PLO 14:50. KL nến liên tục = 1.000. */
function bars(date, exchange) {
  const out = [];
  const add = (m, v) => out.push({ date: `${date}T${hhmm(m)}:00+07:00`, open: 20_000, high: 20_100, low: 19_900, close: 20_000, volume: v });
  if (exchange === "HOSE") add(9 * 60 + 15, 10_000);
  for (const m of [...range(exchange === "HOSE" ? 9 * 60 + 16 : 9 * 60, 11 * 60 + 30), ...range(13 * 60, 14 * 60 + 30)]) add(m, 1_000);
  add(14 * 60 + 45, 20_000);
  if (exchange === "HNX") add(14 * 60 + 50, 5_000);
  return out;
}
const sum = (bs) => bs.reduce((a, b) => a + b.volume, 0);
const daily = (symbol, date, exchange, volume, extra = {}) => ({
  symbol, date, exchange, open: 20_000, high: 20_100, low: 19_900, close: 20_000, closeAdj: 20_000, refPrice: 20_000, ceiling: 21_400, floor: 18_600,
  volume, value: volume * 20_050, dealVolume: 0, dealValue: 0, foreignBuyVol: 1000, foreignSellVol: 500, foreignBuyVal: 2e7, foreignSellVal: 1e7, foreignRoom: 5e6, ...extra,
});

test("đối soát I1: ✓ trong 1%, ⚠ lệch hơn, ∅ thiếu số sàn hoặc thiếu nến", () => {
  assert.deepEqual(reconcile(1005, 1000).status, "OK");
  assert.equal(reconcile(990, 1000).status, "OK");
  assert.equal(reconcile(1011, 1000).status, "MISMATCH");
  assert.ok(Math.abs(reconcile(1011, 1000).ratio - 0.011) < 1e-12);
  assert.deepEqual(reconcile(0, 1000), { status: "MISSING", ratio: null });
  assert.deepEqual(reconcile(1000, null), { status: "MISSING", ratio: null });
});

test("khối ngoại: thiếu số thành null kèm nguồn; 0 thật (có room) vẫn là 0", () => {
  assert.deepEqual(foreignOf({ foreignBuyVol: 0, foreignSellVol: 0, foreignBuyVal: 0, foreignSellVal: 0, foreignRoom: null }), { buyVal: null, sellVal: null, netVal: null, room: null, source: "MISSING" });
  assert.deepEqual(foreignOf({ foreignBuyVol: 0, foreignSellVol: 0, foreignBuyVal: 0, foreignSellVal: 0, foreignRoom: 1e6 }), { buyVal: 0, sellVal: 0, netVal: 0, room: 1e6, source: "MARKET_DAILY" });
  assert.equal(foreignOf({ foreignBuyVal: 3e9, foreignSellVal: 1e9, foreignRoom: 1 }).netVal, 2e9);
  assert.deepEqual(foreignOf(null), { buyVal: null, sellVal: null, netVal: null, room: null, source: null });
});

test("khoá biên độ: đóng ở trần / sàn", () => {
  assert.equal(limitLockOf({ close: 21_400, ceiling: 21_400, floor: 18_600 }), "CEILING");
  assert.equal(limitLockOf({ close: 18_600, ceiling: 21_400, floor: 18_600 }), "FLOOR");
  assert.equal(limitLockOf({ close: 20_000, ceiling: 21_400, floor: 18_600 }), null);
  assert.equal(limitLockOf(null), null);
});

test("dòng sổ HNX ngày 23/12: 9:00–9:15 vào khớp liên tục, ATC và PLO tách riêng, giá bình quân thật = GT ÷ KL", () => {
  const b = bars("2026-12-23", "HNX");
  const d = daily("SHS", "2026-12-23", "HNX", sum(b));
  const row = buildLedgerRow({ symbol: "SHS", date: "2026-12-23", bars: b, daily: d, exchange: "HNX", flow: { method: "BVC", delta: -5, bvcDelta: -5 } });
  assert.equal(row.vol_ato, 0);
  assert.equal(row.vol_continuous, 240 * 1000);
  assert.equal(row.vol_atc, 20_000);
  assert.equal(row.vol_plo, 5_000);
  assert.equal(row.vol_ato + row.vol_continuous + row.vol_atc + row.vol_plo + row.vol_other, row.match_volume, "phần chồng cộng đúng KL khớp");
  assert.equal(row.recon_status, "OK");
  assert.equal(row.vwap, 20_050);
  assert.equal(row.defs_version, "fd-1");
  assert.deepEqual([row.method, row.delta, row.bvc_delta], ["BVC", -5, -5]);
  assert.equal(row.foreign_net_val, 1e7);
});

test("dòng sổ HOSE lệch số sàn > 1% -> MISMATCH (giao diện không vẽ pha); ngày tạm ngừng 24/12 không có số -> mọi trường trống", () => {
  const b = bars("2026-12-22", "HOSE");
  const row = buildLedgerRow({ symbol: "FPT", date: "2026-12-22", bars: b, daily: daily("FPT", "2026-12-22", "HOSE", Math.round(sum(b) * 1.05)), exchange: "HOSE" });
  assert.equal(row.recon_status, "MISMATCH");
  assert.equal(row.vol_ato, 10_000);
  const halt = buildLedgerRow({ symbol: "SHS", date: "2026-12-24", bars: [], daily: null, exchange: "HNX" });
  assert.equal(halt.recon_status, "MISSING");
  for (const k of ["vol_ato", "vol_continuous", "match_volume", "vwap", "foreign_buy_val", "foreign_net_val", "method", "delta"]) assert.equal(halt[k], null, k);
});

test("mã chuyển sàn: phiên 23/12 theo HNX, phiên 28/12 theo HOSE (có ATO)", () => {
  const g = groupSessions([...bars("2026-12-23", "HNX"), ...bars("2026-12-28", "HOSE")]);
  const rows = ledgerRowsFor("SHS", g, [daily("SHS", "2026-12-23", "HNX", sum(bars("2026-12-23", "HNX"))), daily("SHS", "2026-12-28", "HOSE", sum(bars("2026-12-28", "HOSE")))]);
  assert.deepEqual(rows.map((r) => [r.trading_date, r.exchange, r.vol_ato > 0]), [["2026-12-23", "HNX", false], ["2026-12-28", "HOSE", true]]);
  assert.deepEqual(reconSummary(rows), { rows: 2, ok: 2, mismatch: 0, missing: 0, okPct: 100 });
});

function setup() {
  const store = createMemoryStore();
  const dates = [];
  for (let d = Date.UTC(2026, 8, 1); dates.length < 15; d += 86_400_000) {
    const wd = new Date(d).getUTCDay();
    if (wd !== 0 && wd !== 6) dates.push(new Date(d).toISOString().slice(0, 10));
  }
  const provider = {
    isConfigured: () => true,
    async getIntradayRange(symbol, from, to) { return dates.filter((d) => d >= from && d <= to).flatMap((d) => bars(d, symbol === "SHS" ? "HNX" : "HOSE")); },
    async getIntradayOhlcv(symbol, date) { return bars(date, symbol === "SHS" ? "HNX" : "HOSE"); },
  };
  return { store, dates, service: { store, router: { providers: { ssiFcV2: provider } } } };
}

async function seed(store, dates) {
  await store.setKv(KV.universe, { tickers: [{ ticker: "FPT", avgValue20: 2 }, { ticker: "SHS", avgValue20: 1 }] });
  await store.upsertMarketDaily([
    ...dates.map((d) => daily("FPT", d, "HOSE", sum(bars(d, "HOSE")))),
    ...dates.map((d) => daily("SHS", d, "HNX", sum(bars(d, "HNX")))),
  ]);
}

test("researchFlow cờ tắt: không ghi sổ phiên, dòng flow không có cột mới (y như main)", async () => {
  delete process.env.FEATURE_FLOW_LEDGER;
  const { store, dates, service } = setup();
  await seed(store, dates);
  const r = await createResearchJobs(service, { now: () => Date.parse(`${dates.at(-1)}T12:00:00Z`) }).researchFlow();
  assert.equal("ledger" in r, false);
  assert.equal((await store.selectRows(LEDGER_TABLE, {})).length, 0);
  const flow = await store.selectRows(T.flow, {});
  assert.ok(flow.length > 0);
  assert.equal(flow.some((f) => "defs_version" in f || "bvc_delta" in f), false);
});

test("researchFlow cờ bật: ghi sổ phiên cùng lúc với market_flow_daily, báo tỷ lệ đạt đối soát", async () => {
  process.env.FEATURE_FLOW_LEDGER = "1";
  try {
    const { store, dates, service } = setup();
    await seed(store, dates);
    const r = await createResearchJobs(service, { now: () => Date.parse(`${dates.at(-1)}T12:00:00Z`) }).researchFlow();
    assert.deepEqual(r.ledger, { rows: 30, ok: 30, mismatch: 0, missing: 0, okPct: 100 });
    const led = await store.selectRows(LEDGER_TABLE, { eq: { symbol: "SHS" } });
    assert.equal(led.length, 15);
    assert.ok(led.every((x) => x.exchange === "HNX" && x.vol_ato === 0 && x.vol_plo === 5_000));
    const flow = await store.selectRows(T.flow, { eq: { symbol: "SHS" } });
    assert.ok(flow.every((f) => f.defs_version === "fd-1" && f.exchange === "HNX" && Number.isFinite(f.bvc_delta)));
  } finally {
    delete process.env.FEATURE_FLOW_LEDGER;
  }
});

test("job lấp sổ phiên: chỉ mã còn thiếu, không ghi market_flow_daily, chạy lại không làm gì", async () => {
  const { store, dates, service } = setup();
  await seed(store, dates);
  const jobs = createSessionLedgerJobs(service, { now: () => Date.parse(`${dates.at(-1)}T12:00:00Z`), maxSymbols: () => 1 });
  const r1 = await jobs.flowLedgerBackfill();
  assert.equal(r1.symbols, 1);
  assert.equal(r1.remaining, 1);
  assert.equal(r1.recon.ok, 15);
  assert.equal((await store.selectRows(T.flow, {})).length, 0);
  await jobs.flowLedgerBackfill();
  const r3 = await jobs.flowLedgerBackfill();
  assert.equal(r3.symbols, 0);
  assert.equal((await store.selectRows(LEDGER_TABLE, {})).length, 30);
});
