// T-065 ĐĐ PR 9: dải sai số 80% cho tỷ lệ chủ động BVC, hiệu chuẩn trên phiên có cả hai cách đo, kiểm walk-forward.
import test from "node:test";
import assert from "node:assert/strict";
import { BAND_KV, bandFor, calibrateBand, cellKey, createFlowBandJobs, magBucket, sampleOf } from "../src/market/research/flowBand.js";
import { summarizeSessions } from "../src/market/research/flowHistory.js";
import { buildPressureView } from "../src/market/flowPressureService.js";
import { decodeSlots } from "../src/market/flowPressure.js";
import { createMemoryStore } from "../src/market/store/memoryStore.js";

// Sinh mẫu: sai số ~ phân phối đều [−0.1, 0.1] (q10 = −0.08, q90 = 0.08), giả ngẫu nhiên có hạt giống.
function rng(seed = 1) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
function dates(n, start = Date.UTC(2026, 0, 2)) { return Array.from({ length: n }, (_, i) => new Date(start + i * 86_400_000).toISOString().slice(0, 10)); }
function samples({ days = 80, perDay = 3, exchange = "HOSE", spread = 0.1, bvc = 0.05, seed = 7 } = {}) {
  const r = rng(seed), out = [];
  for (const d of dates(days)) for (let k = 0; k < perDay; k++) {
    const err = (r() * 2 - 1) * spread;
    out.push(sampleOf({ symbol: `S${k}`, date: d, method: "LEE_READY", exchange, tickCoverage: 0.95, continuousVolume: 1e6, delta: (bvc + err) * 1e6, bvcDelta: bvc * 1e6 }));
  }
  return out;
}

test("mẫu: chỉ phiên Lee–Ready phủ tick ≥ 90% và có delta BVC", () => {
  const base = { date: "2026-12-18", method: "LEE_READY", exchange: "HNX", tickCoverage: 0.92, continuousVolume: 1000, delta: 300, bvcDelta: 100 };
  assert.deepEqual(sampleOf(base), { symbol: null, date: "2026-12-18", exchange: "HNX", lr: 0.3, bvc: 0.1, err: 0.19999999999999998, cell: "HNX:M" });
  assert.equal(sampleOf({ ...base, tickCoverage: 0.89 }), null, "phủ < 90%");
  assert.equal(sampleOf({ ...base, method: "BVC" }), null);
  assert.equal(sampleOf({ ...base, bvcDelta: null }), null, "dòng cũ chưa có bvc_delta");
  assert.equal(sampleOf({ ...base, continuousVolume: 0 }), null);
  assert.deepEqual([magBucket(0.05), magBucket(-0.2), magBucket(0.4)], ["S", "M", "L"]);
  assert.equal(cellKey(null, 0.01), "HOSE:S");
});

test("hiệu chuẩn: dải ~ [q10, q90] của sai số, walk-forward phủ trong 75–85% thì đạt", () => {
  const cal = calibrateBand(samples());
  const c = cal.cells["HOSE:S"];
  assert.equal(c.status, "OK", c.reason ?? "");
  assert.ok(Math.abs(c.lo + 0.08) < 0.02 && Math.abs(c.hi - 0.08) < 0.02, `dải ${c.lo}..${c.hi}`);
  assert.ok(c.coverage >= 0.75 && c.coverage <= 0.85, `phủ ${c.coverage}`);
  assert.equal(c.n, 240);
  assert.equal(c.tests, 240 - 30, "10 ngày đầu (30 mẫu) chỉ để huấn luyện, không kiểm");
});

test("không nhìn trước: mẫu một ngày không dùng để kiểm chính ngày đó", () => {
  // 30 mẫu cùng một ngày: đủ số mẫu huấn luyện nhưng không có ngày nào trước -> 0 lần kiểm -> chưa hiệu chuẩn.
  const one = samples({ days: 1, perDay: 30 });
  const cal = calibrateBand(one);
  assert.equal(cal.cells["HOSE:S"].tests, 0);
  assert.equal(cal.cells["HOSE:S"].status, "UNCALIBRATED");
  // Thêm ngày sau với sai số rất lớn: mẫu ngày sau không làm đổi kết quả kiểm của ngày trước.
  const a = calibrateBand(samples({ days: 40 }));
  const b = calibrateBand([...samples({ days: 40 }), ...samples({ days: 1, spread: 5 }).map((s) => ({ ...s, date: "2027-06-01" }))]);
  assert.equal(b.cells["HOSE:S"].tests, a.cells["HOSE:S"].tests + 3);
});

test("ô ít mẫu hoặc phủ lệch: chưa hiệu chuẩn, có lý do", () => {
  const few = calibrateBand(samples({ days: 5 }));
  assert.equal(few.cells["HOSE:S"].status, "UNCALIBRATED");
  assert.match(few.cells["HOSE:S"].reason, /cần ≥ 30/);
  // Sai số đổi chế độ giữa chừng (dải cũ quá hẹp): walk-forward phủ thấp -> không đạt.
  const shift = calibrateBand([...samples({ days: 40, spread: 0.01 }), ...samples({ days: 40, spread: 0.3, seed: 3 }).map((s) => ({ ...s, date: s.date.replace("2026", "2027") }))]);
  assert.equal(shift.cells["HOSE:S"].status, "UNCALIBRATED");
  assert.match(shift.cells["HOSE:S"].reason, /ngoài khoảng 75–85%/);
});

test("dải cho một phiên: Lee–Ready là ĐO, BVC ô đạt có dải (cắt trong [−1, 1]), ô chưa đạt không dải", () => {
  const cal = calibrateBand(samples());
  assert.deepEqual(bandFor(cal, { method: "LEE_READY", exchange: "HOSE", ratio: 0.05 }), { status: "MEASURED", band: null, cell: null });
  const ok = bandFor(cal, { method: "BVC", exchange: "HOSE", ratio: 0.05 });
  assert.equal(ok.status, "OK");
  assert.ok(ok.band[0] < 0.05 && ok.band[1] > 0.05);
  assert.equal(bandFor(cal, { method: "BVC", exchange: "UPCOM", ratio: 0.05 }).status, "UNCALIBRATED");
  assert.equal(bandFor(cal, { method: "BVC", exchange: "HOSE", ratio: 0.5 }).status, "UNCALIBRATED", "ô HOSE:L chưa có mẫu");
  const wide = { cells: { "HOSE:L": { status: "OK", lo: -0.5, hi: 0.9 } } };
  assert.deepEqual(bandFor(wide, { method: "BVC", exchange: "HOSE", ratio: 0.6 }).band, [0.1, 1]);
});

test("sessionFlowRow ghi độ phủ tick khi phiên đã gắn sàn (cờ Sổ phiên); không gắn sàn thì như main", () => {
  const bars = Array.from({ length: 30 }, (_, i) => ({ date: `2026-12-18T${String(9 + Math.floor((20 + i) / 60)).padStart(2, "0")}:${String((20 + i) % 60).padStart(2, "0")}:00`, open: 100, high: 101, low: 99, close: 100 + (i % 3) - 1, volume: 1000 }));
  const s = { date: "2026-12-18", refPrice: 100, bars };
  const tick = { date: "2026-12-18", classifiedVolume: 27_000, minutes: [] };
  const withEx = summarizeSessions([s], { tickByDate: new Map([["2026-12-18", tick]]), exchangeByDate: new Map([["2026-12-18", "HOSE"]]) }).flow[0];
  assert.equal(withEx.tickCoverage, 0.9);
  const main = summarizeSessions([s], { tickByDate: new Map([["2026-12-18", tick]]) }).flow[0];
  assert.equal(main.tickCoverage, undefined);
});

test("job hiệu chuẩn: đọc phiên phủ ≥ 90%, lưu KV; API làn có dải khi cờ bật, không có trường khi cờ tắt", async () => {
  const store = createMemoryStore();
  const rows = samples().map((x) => ({ symbol: x.symbol, trading_date: x.date, method: "LEE_READY", exchange: "HOSE", continuous_volume: 1e6, delta: x.lr * 1e6, bvc_delta: x.bvc * 1e6, tick_coverage: 0.95 }));
  rows.push({ symbol: "LOW", trading_date: "2026-03-01", method: "LEE_READY", exchange: "HOSE", continuous_volume: 1e6, delta: 9e5, bvc_delta: 0, tick_coverage: 0.7 });
  await store.upsertRows("market_flow_daily", rows, "symbol,trading_date");
  const jobs = createFlowBandJobs({ store, now: () => Date.UTC(2026, 11, 19) });
  const r = await jobs.flowBandCalibrate();
  assert.equal(r.samples, 240, "phiên phủ 70% bị loại");
  assert.equal(r.calibrated, 1);
  const cal = (await store.getKv(BAND_KV)).value;
  const raw = (date, method, r) => decodeSlots(date, { s: "fs-1", x: "HOSE", m: method, t: 50, v: Array(18).fill(1000), d: Array(18).fill(50), c: Array(18).fill(0), r });
  const fp = raw("2026-12-18", "BVC", 0);
  const off = buildPressureView({ symbol: "HPG", fps: [fp] });
  assert.equal("band" in off.sessions[0], false);
  assert.equal("bandInfo" in off, false);
  const on = buildPressureView({ symbol: "HPG", fps: [fp, raw("2026-12-17", "LEE_READY", 0), raw("2026-12-16", "BVC", 0.05)], band: cal });
  const by = Object.fromEntries(on.sessions.map((x) => [x.date, x.band]));
  assert.equal(by["2026-12-18"].status, "OK");
  assert.ok(by["2026-12-18"].band[0] < 0.05 && by["2026-12-18"].band[1] > 0.05);
  assert.equal(by["2026-12-17"].status, "MEASURED");
  assert.equal(by["2026-12-16"].status, "UNCALIBRATED", "phiên lệch số sàn: không dải");
  assert.equal(on.bandInfo.cells["HOSE:S"].status, "OK");
  assert.equal(on.bandInfo.samples, 240);
  // Cờ bật nhưng job chưa chạy: dải rỗng -> phiên BVC "chưa hiệu chuẩn".
  assert.equal(buildPressureView({ symbol: "HPG", fps: [fp], band: { cells: {} } }).sessions[0].band.status, "UNCALIBRATED");
});
