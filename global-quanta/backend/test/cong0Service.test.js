// Cổng 0 v0.4 — dịch vụ Gateway phần 1 Bộ Lọc với chuỗi nến giả lập: job ghi đĩa (KV lỗi không làm hỏng job), dòng đúng lược đồ tóm tắt,
// mã thiếu lịch sử bị bỏ qua, bản tóm tắt luôn gắn nhãn MÔ TẢ và tuyên bố giới hạn.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createCong0Service, CONG0_SCHEDULE, toCong0Bars, cong0SummaryHandler, cong0SymbolHandler, loadPart2History, part2Hits } from "../src/market/cong0/cong0Service.js";
import { CATCH_UP_CHAIN } from "../src/market/sessionCatchUp.js";
import { selectMemory } from "../src/market/store/memoryStore.js";
import * as Q from "../src/market/vendor/quantCore.mjs";
import { createStructureDisk } from "../src/market/structure/structureDisk.js";
import { rng } from "../src/market/structure/ml.js";

const NOW = Date.parse("2026-12-11T09:00:00Z");
function tradingDays(n, end = "2026-12-11") {
  const out = []; const d = new Date(`${end}T00:00:00Z`);
  while (out.length < n) { if (d.getUTCDay() % 6) out.unshift(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() - 1); }
  return out;
}
function dailySeries(seed, n = 900) {
  const r = rng(seed); let p = 30_000;
  return tradingDays(n).map((date, i) => {
    const o = p; p = Math.max(6000, p * (1 + Math.sin(i / 60) * 0.006 + (r() - 0.5) * 0.025));
    return { date, open: o, high: Math.max(o, p) * 1.01, low: Math.min(o, p) * 0.99, close: p, volume: 1e6 };
  });
}
function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gq-cong0-"));
  const series = { FPT: dailySeries(3), HPG: dailySeries(5), NEW: dailySeries(9, 100) };
  const kv = new Map([["scanner:universe", { value: { tickers: [{ ticker: "FPT", exchange: "HOSE" }, { ticker: "HPG" }, { ticker: "NEW" }] } }]]);
  const store = { async getKv(k) { return kv.get(k) ?? null; }, async setKv() { throw new Error("HTTP 402"); } };
  const seriesSource = { async prepare() { return async (t) => ({ bars: series[t] }); } };
  const svc = createCong0Service({ service: { store }, corporateActions: null, now: () => NOW, disk: createStructureDisk({ dir, log: { warn() {}, info() {} } }), seriesSource });
  return { svc, dir };
}

test("job scanCong0: tóm tắt từng mã, bỏ mã thiếu lịch sử, ghi đĩa; KV lỗi không làm hỏng job", async () => {
  const { svc } = fixture();
  const out = await svc.jobs.scanCong0();
  assert.equal(out.symbols, 2);
  assert.equal(out.skipped, 1);
  assert.equal(out.disk, true);
  assert.equal(out.kv, false);
  const doc = await svc.summary();
  assert.equal(doc.ruleVersion, "0.4");
  assert.equal(doc.evidence, "MO_TA");
  assert.match(doc.cfgHash, /^sha256:[0-9a-f]{64}$/);
  assert.match(doc.tuyenBo, /không phải khuyến nghị/);
  assert.deepEqual(doc.skipped, ["NEW"]);
  for (const r of doc.rows) {
    assert.ok(["P0", "P1", "P2", "P3", "P4", "P5", "P6"].includes(r.pha));
    assert.equal(r.asOf, "2026-12-11");
    assert.ok(["S1", "S2", "S3", "S4", "NA"].includes(r.giaiDoan));
    assert.equal(typeof r.suKienMuaGanDay, "boolean");
    assert.ok("dongThuan" in r.khung);
  }
  assert.ok(doc.batThuong.tyLe === null || doc.batThuong.tyLe < 0.2);
});

test("đọc lại từ đĩa ở tiến trình mới; lịch chạy sau job cấu trúc 15:47", async () => {
  const a = fixture();
  await a.svc.jobs.scanCong0();
  const again = createCong0Service({ service: { store: { async getKv() { return null; } } }, corporateActions: null, now: () => NOW, disk: createStructureDisk({ dir: a.dir, log: { warn() {}, info() {} } }) });
  assert.equal((await again.summary()).rows.length, 2);
  assert.deepEqual(CONG0_SCHEDULE, [{ name: "scanCong0", at: "15:50", tradingDayOnly: true }]);
});

test("nến: bỏ nến chưa đóng, giữ giá danh nghĩa và giá tham chiếu khi nguồn có", () => {
  const xs = toCong0Bars([
    { date: "2026-12-10", open: 1, high: 2, low: 1, close: 2, volume: 5, closeNominal: 20000, highNominal: 20000, lowNominal: 10000, refPrice: 18700 },
    { date: "2026-12-11", open: 1, high: 2, low: 1, close: 2, partial: true },
  ]);
  assert.equal(xs.length, 1);
  assert.equal(xs[0].refPrice, 18700);
  assert.equal(xs[0].closeNominal, 20000);
});

function fakeRes() {
  const r = { code: 200, body: null, headers: {} };
  r.status = (c) => { r.code = c; return r; };
  r.json = (b) => { r.body = b; return r; };
  r.set = (k, v) => { r.headers[k] = v; return r; };
  return r;
}

test("GET /cong0-summary: 404 kèm thông báo khi chưa có bảng; có bảng thì 200 và đệm 5 phút", async () => {
  const none = fakeRes();
  await cong0SummaryHandler(async () => null)({}, none);
  assert.equal(none.code, 404);
  assert.match(none.body.error, /Chưa có bản tóm tắt Cổng 0/);
  const ok = fakeRes();
  await cong0SummaryHandler(async () => ({ rows: [] }))({}, ok);
  assert.equal(ok.code, 200);
  assert.equal(ok.headers["Cache-Control"], "public, max-age=300");
});

test("GET /cong0/:symbol: chặn mã sai; đệm 60 giây trong phiên, 10 phút ngoài giờ", async () => {
  const bad = fakeRes();
  await cong0SymbolHandler({ analyze: async () => ({}), cacheWrap: async () => ({}), live: () => false })({ params: { symbol: "x;" } }, bad);
  assert.equal(bad.code, 400);
  const seen = [];
  const h = (live) => cong0SymbolHandler({ analyze: async (s) => ({ s }), cacheWrap: async (k, ttl, fn) => { seen.push([k, ttl]); return fn(); }, live: () => live });
  const a = fakeRes(); await h(true)({ params: { symbol: "fpt" } }, a);
  const b = fakeRes(); await h(false)({ params: { symbol: "FPT" } }, b);
  assert.deepEqual(seen, [["cong0:FPT", 60_000], ["cong0:FPT", 600_000]]);
  assert.deepEqual(a.body, { s: "FPT" });
  assert.equal(a.headers["Cache-Control"], "private, max-age=30");
});

test("analyze(symbol): bản ghi mục 13 cùng nguồn nến với job; mã thiếu lịch sử -> 404; mã sai -> lỗi kiểm tra", async () => {
  const { svc } = fixture();
  const out = await svc.analyze("fpt");
  assert.equal(out.evidence, "MO_TA");
  assert.equal(out.record.ma, "FPT");
  assert.equal(out.record.nhan_bang_chung, "MO_TA");
  assert.ok(["TANG", "GIAM", "NGANG", null].includes(out.record.khung.thang.huong));
  assert.equal(typeof out.record.khung.tuan.tren_ma === "boolean" || out.record.khung.tuan.tren_ma === null, true);
  assert.equal(out.summary.ma, "FPT");
  await svc.jobs.scanCong0();
  const row = (await svc.summary()).rows.find((r) => r.ma === "FPT");
  const { ketNoi, ...core } = row; // ketNoi do job gắn thêm từ bản quét bộ lọc; phần lõi phải trùng
  assert.ok(ketNoi);
  assert.deepEqual(out.summary, core); // thẻ chi tiết và bảng phần 1 cùng nghĩa
  await assert.rejects(() => svc.analyze("NEW"), (e) => e.statusCode === 404);
  await assert.rejects(() => svc.analyze("!!"), /không hợp lệ/);
});

test("H-JOIN: đọc sổ market_signal_ledger (chỉ SCR_*), ánh xạ bộ lọc bằng quant-core, bỏ phía bán", async () => {
  const rows = [
    { symbol: "FPT", signal_date: "2026-10-12", signal: "SCR_SEPA_READY", direction: 1 },
    { symbol: "HPG", signal_date: "2026-10-13", signal: "SCR_CV_SELL_READY", direction: -1 },
    { symbol: "VNM", signal_date: "2026-10-14", signal: "SQ_BUY", direction: 1 },
    { symbol: "MWG", signal_date: "2026-09-01", signal: "SCR_BB_BO", direction: 1 },
  ];
  const store = { async selectRows(table, q) { assert.equal(table, "market_signal_ledger"); return selectMemory(rows, q); } };
  const raw = await loadPart2History(store, { from: "2026-10-01" });
  assert.deepEqual(raw.map((r) => r.symbol), ["FPT", "HPG"]);
  const hist = Q.part2FromLedger(raw);
  assert.deepEqual(hist, [{ ma: "FPT", date: "2026-10-12", filter: "sepa", signal: "SCR_SEPA_READY" }]);
});

test("chuỗi chạy bù: scanCong0 ngay sau scanStructure", () => {
  const i = CATCH_UP_CHAIN.indexOf("scanStructure");
  assert.ok(i >= 0);
  assert.equal(CATCH_UP_CHAIN[i + 1], "scanCong0");
});

test("Kết nối phần 2: bộ lọc đang bắt mã (phía mua, cùng ngày); bản quét khác ngày không tính; Golden = SEPA", () => {
  const docs = {
    camslim: { dataAsOf: "2026-12-11", results: [{ ticker: "FPT" }] },
    "base-breakout": { dataAsOf: "2026-12-10", results: [{ ticker: "FPT" }] },
    convergence: { dataAsOf: "2026-12-11", results: [{ ticker: "HPG", side: "sell" }, { ticker: "FPT", side: "buy" }] },
    sepa: { dataAsOf: "2026-12-11", results: [{ ticker: "FPT", list: "SẴN SÀNG MUA" }, { ticker: "HPG", list: "LOẠI" }] },
    patterns: { dataAsOf: "2026-12-11", results: [{ ticker: "VNM", patterns: [{ dir: "bull", state: "CONFIRMED" }] }, { ticker: "HPG", patterns: [{ dir: "bear", state: "CONFIRMED" }] }] },
  };
  const { hits, used, stale } = part2Hits(docs, "2026-12-11");
  assert.deepEqual(hits.get("FPT"), ["camslim", "convergence", "sepa", "golden"]);
  assert.deepEqual(hits.get("VNM"), ["pattern"]);
  assert.equal(hits.has("HPG"), false);
  assert.deepEqual(stale, ["base-breakout"]);
  assert.equal(used.length, 4);
});

test("job scanCong0 gắn ketNoi vào từng dòng; thiếu bản quét bộ lọc thì choMoHinh = null (không đoán)", async () => {
  const { svc } = fixture();
  await svc.jobs.scanCong0();
  const doc = await svc.summary();
  assert.equal(doc.part2.complete, false);
  for (const r of doc.rows) { assert.deepEqual(r.ketNoi.boLoc, []); assert.equal(r.ketNoi.choMoHinh, null); }
});

test("BẤT THƯỜNG (Q-13): phân rã theo ô cấm / đợt / trước mốc khóa 2025 khớp tổng; tyLe giữ nghĩa cũ (nến bất thường / nến W1)", async () => {
  const { addAnomalies, newAnomalyAcc, cong0DocFrom, CONG0_LOCK_START } = await import("../src/market/cong0/cong0Service.js");
  const wk = (i) => new Date(Date.UTC(2024, 9, 7) + i * 7 * 864e5).toISOString().slice(0, 10); // tuần 0 = 2024-10-07, sang 2025 từ tuần 13
  const a = { frames: { w1: { bars: Array.from({ length: 20 }, (_, i) => ({ date: wk(i) })) } },
    phaseRun: { transitions: [{ kind: "INIT", date: wk(0) }, { kind: "T", date: wk(3) }, { kind: "H", date: wk(15) }],
      anomalies: [{ w: 1, cell: "P1>P4" }, { w: 2, cell: "P1>P4" }, { w: 5, cell: "P4>P6" }, { w: 14, cell: "P1>P4" }, { w: 15, cell: "P1>P4" }] } };
  const acc = addAnomalies(newAnomalyAcc(), a);
  assert.equal(CONG0_LOCK_START, "2025-01-01");
  assert.deepEqual(acc.oCam, { "P1>P4": 4, "P4>P6": 1 });
  assert.equal(acc.so, 5); assert.equal(acc.dot, 3); assert.equal(acc.chuyen, 2);
  assert.deepEqual(acc.truocMocKhoa, { so: 3, nenW1: 13, dot: 2, chuyen: 1 });
  const doc = cong0DocFrom({ rows: [], skipped: [], anomalies: acc, cfgHash: "x", now: 0 });
  assert.equal(doc.batThuong.tyLe, 5 / 20);
  assert.equal(doc.batThuong.tyLeDot, 3 / 2);
  assert.equal(doc.batThuong.truocMocKhoa.tyLe, 3 / 13);
  assert.equal(doc.batThuong.mocKhoa, "2025-01-01");
  // bộ đếm cũ (chỉ so / nenW1) vẫn ra đúng tỷ lệ cũ
  assert.equal(cong0DocFrom({ rows: [], skipped: [], anomalies: { so: 1, nenW1: 4 }, cfgHash: "x", now: 0 }).batThuong.tyLe, 0.25);
});
