// T-330 VOL-SMART: cờ, route /volume-context và phần tính bối cảnh. Dữ liệu giả, không gọi mạng.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
import { readFeatureFlags, featureGate } from "../src/market/featureFlags.js";
import { buildVolumeDays, lockedSide, readVolumePace } from "../src/market/volumeContext.js";
import { createLocalStore } from "../src/market/store/localStore.js";
import { TtlCache } from "../src/market/util.js";

const row = (symbol, date, extra = {}) => ({ symbol, date, exchange: "HOSE", open: 50, high: 52, low: 49, close: 51, ceiling: 53, floor: 47, volume: 1000, dealVolume: 0, ...extra });

async function fixture(rows) {
  const store = createLocalStore({ dir: null });
  await store.upsertMarketDaily(rows);
  return store;
}

const ROWS = [
  row("FPT", "2024-03-04", { dealVolume: 250 }), row("VNM", "2024-03-04", { volume: 3000 }), row("HPG", "2024-03-04", { volume: 2000 }),
  row("SHS", "2024-03-04", { exchange: "HNX", volume: 9999 }),
  row("FPT", "2024-03-05", { high: 53, low: 53, close: 53 }), row("VNM", "2024-03-05", { volume: 500 }),
  row("FPT", "2024-03-06", { high: 47, low: 47, close: 47, volume: 0, dealVolume: 100 }),
  row("VNM", "2024-03-07"),
];

test("cờ FEATURE_TA_VOLUME_SMART mặc định tắt, chỉ 1/true/on/yes mới bật", () => {
  assert.equal(readFeatureFlags({}).taVolumeSmart, false);
  for (const v of ["1", "true", " on ", "YES"]) assert.equal(readFeatureFlags({ FEATURE_TA_VOLUME_SMART: v }).taVolumeSmart, true, v);
  for (const v of ["0", "", "2", "abc"]) assert.equal(readFeatureFlags({ FEATURE_TA_VOLUME_SMART: v }).taVolumeSmart, false, v);
  assert.equal(featureGate(readFeatureFlags({}), "taVolumeSmart").status, 404);
  assert.equal(featureGate(readFeatureFlags({ FEATURE_TA_VOLUME_SMART: "1" }), "taVolumeSmart"), null);
});

test("khoá trần / sàn chỉ khi cao = thấp = trần hoặc sàn", () => {
  assert.equal(lockedSide({ high: 53, low: 53, ceiling: 53, floor: 47 }), "CEIL");
  assert.equal(lockedSide({ high: 47, low: 47, ceiling: 53, floor: 47 }), "FLOOR");
  assert.equal(lockedSide({ high: 53, low: 52, ceiling: 53, floor: 47 }), null, "chạm trần nhưng không khoá");
  assert.equal(lockedSide({ high: 50, low: 50, ceiling: 53, floor: 47 }), null);
  assert.equal(lockedSide({ high: null, low: null, ceiling: null, floor: null }), null);
});

test("days: dealRatio, locked, marketVolume cả ba sàn trừ mã đang xem; đúng phiên mã có dòng", async () => {
  const days = await buildVolumeDays(await fixture(ROWS), "FPT");
  assert.deepEqual(days, [
    { date: "2024-03-04", dealRatio: 0.25, locked: null, marketVolume: 14999 },
    { date: "2024-03-05", dealRatio: 0, locked: "CEIL", marketVolume: 500 },
    { date: "2024-03-06", dealRatio: 0, locked: "FLOOR", marketVolume: null }, // không mã nào khác, KL khớp 0
  ]);
});

test("thiếu dữ liệu -> mảng rỗng; tối đa 300 phiên; tổng sàn được đệm theo phiên", async () => {
  assert.deepEqual(await buildVolumeDays(await fixture([]), "FPT"), []);
  assert.deepEqual(await buildVolumeDays(await fixture(ROWS), "XYZ"), []);
  const dates = Array.from({ length: 305 }, (_, i) => new Date(Date.UTC(2023, 0, 1) + i * 864e5).toISOString().slice(0, 10));
  const store = await fixture(dates.flatMap((d) => [row("FPT", d), row("VNM", d)]));
  let reads = 0;
  const byDate = store.getMarketDailyByDate;
  store.getMarketDailyByDate = (d) => { reads++; return byDate(d); };
  const now = () => 0;
  const days = await buildVolumeDays(store, "FPT", { now });
  assert.equal(days.length, 300);
  assert.equal(days[0].date, dates[5]);
  assert.equal(reads, 300);
  await buildVolumeDays(store, "VNM", { now });
  assert.equal(reads, 300, "mã thứ hai không đọc lại tổng sàn");
  await buildVolumeDays(store, "VNM", { now: () => 61_000 });
  assert.equal(reads, 302, "chỉ hai phiên mới nhất được tính lại sau 60 giây");
});

test("pace: lấy từ mẫu RVOL cùng phút; không mẫu, lỗi, quá hạn -> null", async () => {
  const sample = { session: "2024-03-07", ratio: 1.4, median: 100, traded: 140, asOfTime: "10:15", sessions: 20, ticker: "FPT" };
  assert.deepEqual(await readVolumePace({}, "FPT", { load: async () => ({ sample }) }), { date: "2024-03-07", ratio: 1.4, median: 100, traded: 140, asOfTime: "10:15", sessions: 20 });
  assert.equal(await readVolumePace({}, "FPT", { load: async () => ({ sample: null }) }), null);
  assert.equal(await readVolumePace({}, "FPT", { load: async () => null }), null);
  assert.equal(await readVolumePace({}, "FPT", { load: async () => { throw new Error("SSI"); } }), null);
  assert.equal(await readVolumePace({}, "FPT", { load: () => new Promise(() => {}), timeoutMs: 5 }), null);
});

const root = fs.mkdtempSync(path.join(os.tmpdir(), "volctx-"));
Object.assign(process.env, { DATA_DIR: root, MARKET_DATA_DIR: root, RAILWAY_VOLUME_MOUNT_PATH: root });

test("HTTP /volume-context: cờ tắt 404, bật trả { days, pace }", async () => {
  const { default: router } = await import("../src/routes/market.js");
  const { getMarketRuntime, stopMarketRuntime } = await import("../src/market/runtime.js");
  const rt = getMarketRuntime();
  rt.store = await fixture(ROWS);
  rt.service = { cache: new TtlCache(), router: { providers: {} } };
  const app = express();
  app.use("/api/market", router);
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  after(() => { server.close(); stopMarketRuntime(); setTimeout(() => process.exit(process.exitCode ?? 0), 50).unref(); });
  const call = async (q) => { const r = await fetch(`http://127.0.0.1:${server.address().port}/api/market/volume-context${q}`); return { status: r.status, body: await r.json() }; };

  rt.features = readFeatureFlags({});
  const off = await call("?ticker=FPT");
  assert.equal(off.status, 404);
  assert.equal(off.body.disabled, true);

  rt.features = readFeatureFlags({ FEATURE_TA_VOLUME_SMART: "1" });
  const on = await call("?ticker=fpt");
  assert.equal(on.status, 200);
  assert.equal(on.body.days.length, 3);
  assert.equal(on.body.pace, null);
  assert.deepEqual((await call("?ticker=XYZ")).body, { days: [], pace: null });
  assert.deepEqual((await call("?ticker=VNINDEX")).body, { days: [], pace: null });
  assert.equal((await call("")).status, 400);
});
