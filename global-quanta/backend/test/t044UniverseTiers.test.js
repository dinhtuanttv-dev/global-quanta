// T-044 U1/U2 — bậc Mở rộng của Siêu Quét (FEATURE_UNIVERSE_TIERS). Cờ tắt: y như main (không KV mới, không trường mới).
// Cờ bật: danh sách chính + kết quả quét của nó KHÔNG đổi; mã mở rộng chấm theo cùng bối cảnh, nằm ở doc.extended.
process.env.MARKET_ALERTS_ENABLED = "false";

import test from "node:test";
import assert from "node:assert/strict";
import { buildExtendedTier, tradedSessions } from "../src/market/scanner/universe.js";
import { createScannerJobs, tradingDatesBack, KV } from "../src/market/scanner/scannerJobs.js";
import { createMemoryStore } from "../src/market/store/memoryStore.js";

test("buildExtendedTier: ≥ ngưỡng sàn, ngoài danh sách chính, đủ số phiên có giao dịch, tối đa max", () => {
  const ranked = [
    { symbol: "AAA", exchange: "HOSE", avgValue: 5e9 },
    { symbol: "BBB", exchange: "HOSE", avgValue: 8e8 },
    { symbol: "CCC", exchange: "HNX", avgValue: 6e8 },
    { symbol: "DDD", exchange: "UPCOM", avgValue: 4e8 },
    { symbol: "EEE", exchange: "HOSE", avgValue: 3e8 },
    { symbol: "FFF", exchange: "HOSE", avgValue: 2e8 },
  ];
  const traded = new Map([["AAA", 20], ["BBB", 20], ["CCC", 10], ["DDD", 19], ["EEE", 18], ["FFF", 20]]);
  const ext = buildExtendedTier({ ranked, core: new Set(["AAA"]), traded, floor: 3e8, minSessions: 18, max: 200 });
  assert.deepEqual(ext.map((t) => t.ticker), ["BBB", "DDD", "EEE"]);
  assert.ok(ext.every((t) => t.tier === "ext" && t.pinned === false));
  assert.equal(ext[1].exchange, "UPCOM");
  assert.deepEqual(buildExtendedTier({ ranked, core: new Set(["AAA"]), traded, floor: 3e8, minSessions: 18, max: 2 }).map((t) => t.ticker), ["BBB", "DDD"]);
  assert.deepEqual([...tradedSessions([{ symbol: "X", value: 1 }, { symbol: "X", value: 0 }, { symbol: "Y", value: 5 }])], [["X", 1], ["Y", 1]]);
});

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

async function rig() {
  const store = createMemoryStore();
  const r = rng(99);
  const dates = tradingDatesBack("2026-10-01", 120);
  const symbols = Array.from({ length: 30 }, (_, i) => `S${String(i).padStart(2, "0")}`).concat(["FPT", "VNM"]);
  for (const date of dates) {
    await store.upsertMarketDaily(symbols.map((symbol, i) => {
      const close = 20_000 + r() * 1_000 + i * 100;
      return { symbol, date, exchange: "HOSE", open: close, high: close * 1.01, low: close * 0.99, close, closeAdj: close, volume: 1e5, value: (32 - i) * 2e8, foreignBuyVal: r() * 1e9, foreignSellVal: r() * 1e9 };
    }));
  }
  const indexBars = dates.map((date, i) => ({ date, open: 1700 + i, high: 1710 + i, low: 1690 + i, close: 1700 + i, volume: 1 }));
  const service = { store, getOhlcv: async () => ({ bars: indexBars, provenance: { source: "SSI_FC_V2" } }) };
  const fakeFetch = async (url) => {
    const json = (body) => ({ ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => body });
    if (String(url).includes("/api/sieu-quet-ai/scanner")) return json({ items: [] });
    if (String(url).includes("/api/universe")) return json({ tickers: [{ ticker: "VNM", sector: "Thực phẩm" }] });
    if (String(url).includes("/api/sieu-quet-ai/events")) return json({ events: [] });
    if (String(url).includes("tradingview")) return json({ data: [] });
    if (String(url).includes("vietcap")) return json({ successful: false, msg: "test" });
    throw new Error(`unexpected ${url}`);
  };
  return { store, service, fakeFetch };
}

async function run(tiersOn) {
  const { store, service, fakeFetch } = await rig();
  const jobs = createScannerJobs(service, { now: () => Date.parse("2026-10-01T09:00:00Z"), fetchImpl: fakeFetch, pauseMs: 0, tiers: () => tiersOn });
  const ub = await jobs.buildUniverse();
  const scan = await jobs.scanUniverse();
  return { store, ub, scan, doc: (await store.getKv(KV.latest)).value };
}

test("Siêu Quét: cờ tắt y như main; cờ bật thêm bậc Mở rộng, danh sách chính và điểm của nó không đổi", async () => {
  process.env.SCANNER_MIN_AVG_VALUE = String(3e9);     // chính: 32-i >= 15 -> S00..S17 (+ mã ghim)
  process.env.SCANNER_EXT_MIN_AVG_VALUE = String(1e9); // mở rộng: S18..S27
  try {
    const off = await run(false);
    assert.equal(off.doc.extended, undefined);
    assert.equal(await off.store.getKv(KV.universeExt), null);
    assert.equal(await off.store.getKv(KV.universeHistory), null);
    assert.equal(off.ub.ext, undefined);

    const on = await run(true);
    assert.deepEqual((await on.store.getKv(KV.universe)).value.tickers, (await off.store.getKv(KV.universe)).value.tickers);
    assert.deepEqual(on.doc.items, off.doc.items, "điểm danh sách chính không đổi");
    assert.equal(on.doc.totalCount, off.doc.totalCount);
    assert.deepEqual(on.doc.meta, off.doc.meta);

    const ext = (await on.store.getKv(KV.universeExt)).value;
    const want = Array.from({ length: 10 }, (_, k) => `S${18 + k}`);
    assert.deepEqual(ext.tickers.map((t) => t.ticker).sort(), want);
    assert.equal(on.ub.ext, 10);
    assert.equal(on.doc.extended.size, 10);
    assert.deepEqual(on.doc.extended.items.map((i) => i.ticker).sort(), want);
    assert.ok(on.doc.extended.items.every((i) => i.tier === "ext" && Number.isFinite(i.smartScore)));
    assert.ok(!on.doc.items.some((i) => i.tier), "mục danh sách chính không mang nhãn bậc");

    const hist = (await on.store.getKv(KV.universeHistory)).value.entries;
    assert.equal(hist.length, 1);
    assert.deepEqual(hist[0].ext.sort(), want);
    assert.ok(hist[0].core.includes("S00") && !hist[0].core.includes("S18"));
  } finally {
    delete process.env.SCANNER_MIN_AVG_VALUE;
    delete process.env.SCANNER_EXT_MIN_AVG_VALUE;
  }
});

test("extendScan: lần quét có sẵn (cờ vừa bật) được bù bậc Mở rộng, items giữ nguyên; cờ tắt không làm gì; chạy lại không chấm lại", async () => {
  process.env.SCANNER_MIN_AVG_VALUE = String(3e9);
  process.env.SCANNER_EXT_MIN_AVG_VALUE = String(1e9);
  try {
    const { store, service, fakeFetch } = await rig();
    let on = false;
    const jobs = createScannerJobs(service, { now: () => Date.parse("2026-10-01T09:00:00Z"), fetchImpl: fakeFetch, pauseMs: 0, tiers: () => on });
    await jobs.buildUniverse();
    await jobs.scanUniverse();
    const before = (await store.getKv(KV.latest)).value;
    assert.deepEqual(await jobs.extendScan(), { skipped: "FLAG_OFF" });
    on = true;
    const r = await jobs.extendScan();
    assert.equal(r.size, 10);
    assert.equal(r.scored, 10);
    const after = (await store.getKv(KV.latest)).value;
    assert.deepEqual(after.items, before.items);
    assert.equal(after.generatedAt, before.generatedAt);
    assert.deepEqual(after.extended.items.map((i) => i.ticker).sort(), Array.from({ length: 10 }, (_, k) => `S${18 + k}`));
    assert.equal((await jobs.extendScan()).skipped, "DONE");
    // Cùng điểm với lần quét đầy đủ khi cờ bật (cùng công thức + bối cảnh).
    const full = await run(true);
    const byT = (d) => Object.fromEntries(d.extended.items.map((i) => [i.ticker, i.smartScore]));
    assert.deepEqual(byT(after), byT(full.doc));
  } finally {
    delete process.env.SCANNER_MIN_AVG_VALUE;
    delete process.env.SCANNER_EXT_MIN_AVG_VALUE;
  }
});

test("T-045 extendScan: bản mở rộng cũ hơn danh sách chính -> dựng lại; bậc Mở rộng sắp theo điểm", async () => {
  process.env.SCANNER_MIN_AVG_VALUE = String(3e9);
  process.env.SCANNER_EXT_MIN_AVG_VALUE = String(1e9);
  try {
    const { store, service, fakeFetch } = await rig();
    const jobs = createScannerJobs(service, { now: () => Date.parse("2026-10-01T09:00:00Z"), fetchImpl: fakeFetch, pauseMs: 0, tiers: () => true });
    await jobs.buildUniverse();
    await jobs.scanUniverse();
    // Giả lập dừng giữa lần dựng: ext còn của lần trước (chỉ 1 mã, builtAt cũ), latest chưa có extended.
    await store.setKv(KV.universeExt, { builtAt: "2026-09-01T00:00:00Z", tickers: [{ ticker: "S27", exchange: "HOSE", tier: "ext" }] });
    const latest = (await store.getKv(KV.latest)).value;
    delete latest.extended;
    await store.setKv(KV.latest, latest);
    const r = await jobs.extendScan();
    assert.equal(r.size, 10);
    const items = (await store.getKv(KV.latest)).value.extended.items;
    assert.ok(items.length > 1);
    assert.deepEqual(items.map((i) => i.ticker), (await import("../src/market/scanner/scanEngine.js")).sortScannerItems([...items]).map((i) => i.ticker));
  } finally {
    delete process.env.SCANNER_MIN_AVG_VALUE;
    delete process.env.SCANNER_EXT_MIN_AVG_VALUE;
  }
});
