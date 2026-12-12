// Cycle3D v1.3 — job gộp scanPhaseStack với chuỗi nến giả lập: Cổng 0 tính một lần và xuất bản qua cong0.publish chỉ khi FEATURE_CONG0 bật,
// tóm tắt luôn MÔ TẢ, lịch sử cờ LECH_NGUOC giữ theo tuần, mã thiếu lịch sử bị bỏ qua, KV lỗi không làm hỏng job.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createCycle3dService, CYCLE3D_SCHEDULE, pushLech, priorLech } from "../src/market/cycle3d/cycle3dService.js";
import { createStructureDisk } from "../src/market/structure/structureDisk.js";
import { rng } from "../src/market/structure/ml.js";

const NOW = Date.parse("2026-12-11T09:00:00Z");
function tradingDays(n, end = "2026-12-11") {
  const out = []; const d = new Date(`${end}T00:00:00Z`);
  while (out.length < n) { if (d.getUTCDay() % 6) out.unshift(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() - 1); }
  return out;
}
function dailySeries(seed, n = 760) {
  const r = rng(seed); let p = 30_000;
  return tradingDays(n).map((date, i) => {
    const o = p; p = Math.max(6000, p * (1 + Math.sin(i / 60) * 0.006 + (r() - 0.5) * 0.025));
    return { date, open: o, high: Math.max(o, p) * 1.01, low: Math.min(o, p) * 0.99, close: p, volume: 1e6 * (1 + r()) };
  });
}
function fixture(features) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gq-c3d-"));
  const series = { FPT: dailySeries(3), HPG: dailySeries(5), NEW: dailySeries(9, 100) };
  const kv = new Map([["scanner:universe", { value: { tickers: [{ ticker: "FPT", exchange: "HOSE" }, { ticker: "HPG" }, { ticker: "NEW" }] } }]]);
  const store = { async getKv(k) { return kv.get(k) ?? null; }, async setKv() { throw new Error("HTTP 402"); } };
  const published = [];
  const cong0 = { async publish(doc) { published.push(doc); return { disk: true, kv: false }; } };
  const seriesSource = { async prepare() { return async (t) => ({ bars: series[t] }); } };
  const svc = createCycle3dService({ service: { store }, corporateActions: null, cong0, features, now: () => NOW,
    disk: createStructureDisk({ dir, log: { warn() {}, info() {} } }), seriesSource, log: { warn() {} } });
  return { svc, published };
}

test("scanPhaseStack: tóm tắt từng mã, MÔ TẢ, bỏ mã thiếu lịch sử, KV lỗi không làm hỏng job", async () => {
  const { svc, published } = fixture({ cong0: false, cycle3d: true });
  const out = await svc.jobs.scanPhaseStack();
  assert.equal(out.symbols, 2);
  assert.equal(out.skipped, 1);
  assert.equal(out.disk, true);
  assert.equal(out.kv, false);
  assert.equal(published.length, 0, "FEATURE_CONG0 tắt thì không xuất bản tóm tắt Cổng 0");
  const doc = await svc.summary();
  assert.equal(doc.evidence, "MO_TA");
  assert.match(doc.cfgHash, /^sha256:[0-9a-f]{64}$/);
  assert.match(doc.tuyenBo, /không phải khuyến nghị/);
  for (const r of doc.rows) {
    assert.ok(["DONG_THUAN_4", "DONG_THUAN_3", "LECH_NGUOC", "CHUA_RO", "THIEU_TIN_HIEU"].includes(r.nhan));
    assert.ok(["KHONG_DOI", "CO_DIEU_KIEN"].includes(r.buyCap));
    assert.equal(r.asOf, "2026-12-11");
    assert.ok(r.w.weinstein && r.w.cong0);
  }
  assert.ok(doc.chiPhi.heapPeakMb > 0);
  assert.equal(doc.lechHistory.FPT.length, 1);
});

test("scanPhaseStack: FEATURE_CONG0 bật thì xuất bản Cổng 0 từ cùng vòng quét (một lần mỗi mã)", async () => {
  const { svc, published } = fixture({ cong0: true, cycle3d: true });
  await svc.jobs.scanPhaseStack();
  assert.equal(published.length, 1);
  assert.equal(published[0].engine, "cong0");
  assert.equal(published[0].rows.length, 2);
});

test("lịch sử LECH_NGUOC: cùng tuần ghi đè, tuần mới thêm ô, giữ 52 ô", () => {
  let h = pushLech([], "2026-12-07", false);
  h = pushLech(h, "2026-12-07", true);
  assert.deepEqual(h, [{ w: "2026-12-07", l: true }]);
  for (let i = 0; i < 60; i++) h = pushLech(h, `2027-${String(i).padStart(3, "0")}`, i % 2 === 0);
  assert.equal(h.length, 52);
});

test("lịch: scanPhaseStack 15:50 ngày giao dịch", () => {
  assert.deepEqual(CYCLE3D_SCHEDULE, [{ name: "scanPhaseStack", at: "15:50", tradingDayOnly: true }]);
});

test("detail: mã sai hoặc thiếu lịch sử trả null; mã đủ dữ liệu có quỹ đạo 3D theo tuần đã đóng, và được nhớ", async () => {
  const { svc } = fixture({ cong0: false, cycle3d: true });
  assert.equal(await svc.detail("../etc"), null);
  assert.equal(await svc.detail("NEW"), null);
  const d = await svc.detail("fpt");
  assert.equal(d.symbol, "FPT");
  assert.ok(d.trajectory.points.length > 0 && d.trajectory.points.length <= 104);
  assert.ok(d.trajectory.points.every((p) => Number.isFinite(p.y) && Number.isFinite(p.z)));
  assert.equal(typeof d.statuses["C3D/H-ENS-3"], "string");
  assert.equal(d.row.ma, "FPT");
  assert.equal(d.bars, undefined);
  assert.equal(await svc.detail("FPT"), d);
});

test("priorLech: bỏ ô của chính tuần đang đánh giá để cờ tuần này không bị đếm hai lần khi job chạy lại trong tuần", () => {
  const h = [{ w: "2026-11-23", l: true }, { w: "2026-11-30", l: false }, { w: "2026-12-07", l: true }];
  assert.deepEqual(priorLech(h, "2026-12-11"), [true, false]);
  assert.deepEqual(priorLech(h, "2026-12-14"), [true, false, true]);
  assert.deepEqual(priorLech(undefined, "2026-12-11"), []);
  assert.deepEqual(priorLech(h, null), [true, false, true]);
});

test("scanPhaseStack ghi bản Cổng 0 TRÙNG scanCong0 (kể cả Kết nối phần 2 / ketNoi, part2) — Cycle3D không làm mất tính năng của main", async () => {
  const { createCong0Service } = await import("../src/market/cong0/cong0Service.js");
  const series = { FPT: dailySeries(3), HPG: dailySeries(5), NEW: dailySeries(9, 100) };
  const strat = (results) => ({ value: { dataAsOf: "2026-12-11", results } });
  const kv = new Map([
    ["scanner:universe", { value: { tickers: [{ ticker: "FPT", exchange: "HOSE" }, { ticker: "HPG" }, { ticker: "NEW" }] } }],
    ["strategies:camslim", strat([{ ticker: "FPT" }])], ["strategies:base-breakout", strat([])], ["strategies:convergence", strat([{ ticker: "HPG", side: "buy" }])],
    ["strategies:sepa", strat([{ ticker: "FPT", list: "THEO DÕI" }])], ["strategies:patterns", strat([])],
  ]);
  const seriesSource = { async prepare() { return async (t) => ({ bars: series[t] }); } };
  const run = async (mode) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gq-c3d-c0-"));
    const store = { async getKv(k) { return kv.get(k) ?? null; }, async setKv() {} };
    const disk = createStructureDisk({ dir, log: { warn() {}, info() {} } });
    const cong0 = createCong0Service({ service: { store }, now: () => NOW, disk, seriesSource });
    if (mode === "cong0") await cong0.jobs.scanCong0();
    else await createCycle3dService({ service: { store }, cong0, features: { cong0: true, cycle3d: true }, now: () => NOW, disk, seriesSource, log: { warn() {} } }).jobs.scanPhaseStack();
    return cong0.summary();
  };
  const a = await run("cong0"), b = await run("stack");
  assert.deepEqual(b.part2, { used: ["camslim", "base-breakout", "convergence", "sepa", "patterns"], stale: [], complete: true });
  assert.deepEqual(b.rows.find((r) => r.ma === "FPT").ketNoi.boLoc, ["camslim", "sepa", "golden"]);
  assert.deepEqual(b.rows.find((r) => r.ma === "HPG").ketNoi.boLoc, ["convergence"]);
  const strip = ({ generatedAt, ...d }) => d;
  assert.deepEqual(strip(b), strip(a));
});
