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
  // Trạng thái từng tuần cho màu của hình 3D: cùng ngày với điểm quỹ đạo, không có phiếu Elliott; quỹ đạo mang giá nến tuần.
  assert.ok(Array.isArray(d.history) && d.history.length === d.trajectory.points.length);
  assert.deepEqual(d.history.map((w) => w.date), d.trajectory.points.map((p) => p.date));
  assert.ok(d.history.every((w) => typeof w.label === "string" && !("elliott" in w.votes) && w.asOf > w.date));
  assert.ok(d.trajectory.points.every((p) => Number.isFinite(p.open) && p.high >= p.low));
  assert.equal(await svc.detail("FPT"), d);
});

test("detail: FEATURE_CYCLE3D_PHA tắt (mặc định) -> không có lớp cấu trúc, không gọi VN-Index (y như main)", async () => {
  const series = { FPT: dailySeries(3) };
  let indexCalls = 0;
  const kv = new Map([["scanner:universe", { value: { tickers: [{ ticker: "FPT", exchange: "HOSE" }] } }]]);
  const store = { async getKv(k) { return kv.get(k) ?? null; }, async setKv() {} };
  const service = { store, async getOhlcv() { indexCalls++; return { bars: dailySeries(7) }; } };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gq-c3d-pha0-"));
  const svc = createCycle3dService({ service, features: { cong0: true, cycle3d: true }, now: () => NOW,
    disk: createStructureDisk({ dir, log: { warn() {}, info() {} } }), seriesSource: { async prepare() { return async (t) => ({ bars: series[t] }); } }, log: { warn() {} } });
  const d = await svc.detail("FPT");
  assert.equal("structure" in d, false);
  assert.equal(indexCalls, 0);
});

test("detail: FEATURE_CYCLE3D_PHA bật -> lớp cấu trúc cùng tuần với quỹ đạo, có RS khi có VN-Index, MÔ TẢ", async () => {
  const series = { FPT: dailySeries(3) };
  let indexCalls = 0;
  const kv = new Map([["scanner:universe", { value: { tickers: [{ ticker: "FPT", exchange: "HOSE" }] } }]]);
  const store = { async getKv(k) { return kv.get(k) ?? null; }, async setKv() {} };
  const service = { store, async getOhlcv({ symbol }) { indexCalls++; assert.equal(symbol, "VNINDEX"); return { bars: dailySeries(7).map((b) => ({ ...b, close: b.close / 30 })) }; } };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gq-c3d-pha1-"));
  const svc = createCycle3dService({ service, features: { cong0: true, cycle3d: true, cycle3dPha: true }, now: () => NOW,
    disk: createStructureDisk({ dir, log: { warn() {}, info() {} } }), seriesSource: { async prepare() { return async (t) => ({ bars: series[t] }); } }, log: { warn() {} } });
  const d = await svc.detail("FPT");
  const st = d.structure;
  assert.ok(st, "có lớp cấu trúc");
  assert.equal(st.evidence, "MÔ TẢ");
  assert.equal(st.hasIndex, true);
  assert.ok(st.weeks.length >= d.trajectory.points.length);
  const dates = new Set(st.weeks.map((w) => w.date));
  assert.ok(d.trajectory.points.every((p) => dates.has(p.date)), "mọi tuần của quỹ đạo có nhãn cấu trúc");
  assert.equal(st.weeks[st.weeks.length - 1].date, d.trajectory.lastClosed);
  assert.ok(st.weeks.some((w) => [1, 2, 3, 4].includes(w.stage) && w.sub));
  assert.ok(st.latest && Array.isArray(st.latest.checks));
  assert.equal(indexCalls, 1);
});

test("detail: FEATURE_CYCLE3D_PHA bật nạp 5 năm cho lớp cấu trúc, nhưng quỹ đạo, phiếu, lịch sử tuần y như khi tắt (cắt về 1096 ngày)", async () => {
  const long = dailySeries(11, 1300);
  const from = new Date(Date.parse("2026-12-11T00:00:00Z") - 1096 * 86_400_000).toISOString().slice(0, 10);
  const short = long.filter((b) => b.date >= from);
  assert.ok(long.length - short.length > 400);
  const make = (bars, features) => {
    const kv = new Map([["scanner:universe", { value: { tickers: [{ ticker: "FPT", exchange: "HOSE" }] } }]]);
    const store = { async getKv(k) { return kv.get(k) ?? null; }, async setKv() {}, async getMarketDailyDates() { return ["2026-12-10", "2026-12-11"]; } };
    const service = { store, async getOhlcv() { return { bars: long.map((b) => ({ ...b, close: b.close / 30 })) }; } };
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gq-c3d-5y-"));
    return createCycle3dService({ service, features, now: () => NOW, disk: createStructureDisk({ dir, log: { warn() {}, info() {} } }),
      seriesSource: { async prepare() { return async () => ({ bars }); } }, log: { warn() {} } });
  };
  const off = await make(short, { cong0: true, cycle3d: true }).detail("FPT");
  const on = await make(long, { cong0: true, cycle3d: true, cycle3dPha: true }).detail("FPT");
  const { structure, ...rest } = on;
  assert.deepEqual(rest, off);
  assert.ok(structure.weeks.length === 104 && structure.weeks.every((w) => w.y !== null && w.z !== null), "đủ 5 năm: mọi tuần có Y, Z");
  // Số tuần trong giai đoạn tính trên 5 năm: có thể dài hơn số tuần của cửa sổ 1096 ngày chứa nó.
  const short3 = await make(short, { cong0: true, cycle3d: true, cycle3dPha: true }).detail("FPT");
  assert.ok(Math.max(...structure.weeks.map((w) => w.age)) >= Math.max(...short3.structure.weeks.map((w) => w.age)));
  assert.ok(short3.structure.weeks.filter((w) => w.y === null).length >= structure.weeks.filter((w) => w.y === null).length);
});

test("detail: FEATURE_CYCLE3D_PHA_SYMBOLS bật dần -> mã trong danh sách có lớp cấu trúc, mã ngoài danh sách y như công tắc tắt", async () => {
  const series = { FPT: dailySeries(3), HPG: dailySeries(5) };
  const make = (features, phaSymbols) => {
    const kv = new Map([["scanner:universe", { value: { tickers: [{ ticker: "FPT", exchange: "HOSE" }, { ticker: "HPG", exchange: "HOSE" }] } }]]);
    const store = { async getKv(k) { return kv.get(k) ?? null; }, async setKv() {} };
    const service = { store, async getOhlcv() { return { bars: series.FPT.map((b) => ({ ...b, close: b.close / 30 })) }; } };
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gq-c3d-sym-"));
    return createCycle3dService({ service, features, now: () => NOW, phaSymbols, disk: createStructureDisk({ dir, log: { warn() {}, info() {} } }),
      seriesSource: { async prepare() { return async (t) => ({ bars: series[t] }); } }, log: { warn() {} } });
  };
  const staged = make({ cong0: true, cycle3d: true, cycle3dPha: true }, new Set(["FPT"]));
  const off = make({ cong0: true, cycle3d: true });
  const fpt = await staged.detail("FPT");
  assert.ok(fpt.structure && fpt.structure.weeks.length > 0, "FPT trong danh sách: có lớp cấu trúc");
  const hpg = await staged.detail("HPG");
  assert.equal("structure" in hpg, false, "HPG ngoài danh sách: không có lớp cấu trúc");
  assert.deepEqual(hpg, await off.detail("HPG"));
  // Không đặt danh sách: mọi mã có lớp cấu trúc như trước.
  const all = make({ cong0: true, cycle3d: true, cycle3dPha: true });
  assert.ok((await all.detail("HPG")).structure);
});

test("detail: VN-Index lỗi -> lớp cấu trúc vẫn có, RS bỏ (hasIndex false)", async () => {
  const series = { FPT: dailySeries(3) };
  const kv = new Map([["scanner:universe", { value: { tickers: [{ ticker: "FPT", exchange: "HOSE" }] } }]]);
  const store = { async getKv(k) { return kv.get(k) ?? null; }, async setKv() {} };
  const service = { store, async getOhlcv() { throw new Error("HTTP 503"); } };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gq-c3d-pha2-"));
  const svc = createCycle3dService({ service, features: { cong0: true, cycle3d: true, cycle3dPha: true }, now: () => NOW,
    disk: createStructureDisk({ dir, log: { warn() {}, info() {} } }), seriesSource: { async prepare() { return async (t) => ({ bars: series[t] }); } }, log: { warn() {} } });
  const d = await svc.detail("FPT");
  assert.equal(d.structure.hasIndex, false);
  assert.ok(d.structure.weeks.every((w) => w.rs === null));
});

test("detail: lịch sử tuần tính từng phần, nhường vòng lặp sự kiện (API khác không bị chặn hơn 1 s trên Railway)", async () => {
  const { svc } = fixture({ cong0: true, cycle3d: true });
  let ticks = 0, stop = false;
  const spin = () => { if (stop) return; ticks++; setImmediate(spin); };
  spin();
  const d = await svc.detail("HPG");
  stop = true;
  assert.ok(d.history.length >= 80, `đủ lịch sử tuần (${d.history.length})`);
  // 104 tuần, nhường sau mỗi 8 tuần: vòng setImmediate song song phải chạy ít nhất ~10 lần trong lúc tính.
  assert.ok(ticks >= 10, `vòng lặp sự kiện chỉ chạy ${ticks} lần trong lúc tính chi tiết`);
});

test("detail: hai yêu cầu cùng mã gửi cùng lúc dùng chung một lần tính", async () => {
  const series = { FPT: dailySeries(3) };
  let prepares = 0;
  const kv = new Map([["scanner:universe", { value: { tickers: [{ ticker: "FPT", exchange: "HOSE" }] } }]]);
  const store = { async getKv(k) { return kv.get(k) ?? null; }, async setKv() {} };
  const seriesSource = { async prepare() { prepares++; return async (t) => ({ bars: series[t] }); } };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gq-c3d-inf-"));
  const svc = createCycle3dService({ service: { store }, features: { cong0: true, cycle3d: true }, now: () => NOW,
    disk: createStructureDisk({ dir, log: { warn() {}, info() {} } }), seriesSource, log: { warn() {} } });
  const [a, b] = await Promise.all([svc.detail("FPT"), svc.detail("fpt")]);
  assert.equal(prepares, 1);
  assert.equal(a, b);
  assert.equal(await svc.detail("FPT"), a, "lần sau lấy từ bộ nhớ đệm");
  assert.equal(prepares, 1);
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

test("scanPhaseStack: danh sách bỏ qua và BẤT THƯỜNG của Cổng 0 trùng scanCong0 cả khi có mã lỗi (nạp lỗi, giá đứng yên, nến NaN, sàn HNX)", async () => {
  const { createCong0Service } = await import("../src/market/cong0/cong0Service.js");
  const flat = tradingDays(760).map((date) => ({ date, open: 10_000, high: 10_000, low: 10_000, close: 10_000, volume: 0 }));
  const nan = dailySeries(11).map((b, i) => (i % 97 === 5 ? { ...b, close: NaN, high: NaN } : b));
  // BAD: một nến có ngày hỏng — Cổng 0 vẫn tính được, cycle3d ném lỗi (bản cũ để mã này vừa có dòng Cổng 0 vừa nằm trong danh sách bỏ qua).
  const bad = dailySeries(13).map((b, i) => (i === 500 ? { ...b, date: "xx" } : b));
  const series = { FPT: dailySeries(3), HNXA: dailySeries(21), FLAT: flat, NANV: nan, BAD: bad, NEW: dailySeries(9, 100) };
  const universe = [{ ticker: "FPT", exchange: "HOSE" }, { ticker: "HNXA", exchange: "HNX" }, { ticker: "ERR" }, { ticker: "FLAT" }, { ticker: "NANV" }, { ticker: "BAD" }, { ticker: "NEW" }];
  const kv = new Map([["scanner:universe", { value: { tickers: universe } }]]);
  const seriesSource = { async prepare() { return async (t) => { if (!series[t]) throw new Error("nạp lỗi"); return { bars: series[t] }; }; } };
  const run = async (mode) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gq-c3d-sk-"));
    const store = { async getKv(k) { return kv.get(k) ?? null; }, async setKv() {} };
    const disk = createStructureDisk({ dir, log: { warn() {}, info() {} } });
    const cong0 = createCong0Service({ service: { store }, now: () => NOW, disk, seriesSource });
    if (mode === "cong0") await cong0.jobs.scanCong0();
    else await createCycle3dService({ service: { store }, cong0, features: { cong0: true, cycle3d: true }, now: () => NOW, disk, seriesSource, log: { warn() {} } }).jobs.scanPhaseStack();
    return cong0.summary();
  };
  const a = await run("cong0"), b = await run("stack");
  assert.ok(a.skipped.includes("ERR") && a.skipped.includes("NEW"));
  assert.ok(a.rows.some((r) => r.ma === "BAD"), "Cổng 0 tính được mã BAD");
  for (const t of a.skipped) assert.ok(!a.rows.some((r) => r.ma === t), `${t} không được vừa có dòng vừa bị bỏ qua`);
  assert.deepEqual([...b.skipped].sort(), [...a.skipped].sort());
  assert.deepEqual(b.batThuong, a.batThuong);
  const strip = ({ generatedAt, ...d }) => d;
  assert.deepEqual(strip(b), strip(a));
});

test("detail: Cổng 0 trong bảng 3D dùng đúng sàn của mã (biên độ trần/sàn HNX), trùng Cổng 0 /cong0/:symbol", async () => {
  const { createCong0Service } = await import("../src/market/cong0/cong0Service.js");
  // Cứ 10 phiên có một phiên đóng đúng +7% và đóng ở giá cao nhất, kèm giá tham chiếu: là kẹt trần theo HOSE (mặc định) nhưng không theo HNX (10%).
  const r = rng(31); let p = 30_000;
  const bars = tradingDays(760).map((date, i) => {
    const ref = p, up = i % 10 === 3;
    p = up ? ref * 1.07 : Math.max(6000, ref * (1 + Math.sin(i / 60) * 0.006 + (r() - 0.5) * 0.025));
    const high = up ? p : Math.max(ref, p) * 1.01, low = Math.min(ref, p) * 0.99;
    return { date, open: ref, high, low, close: p, volume: 1e6 * (1 + r()), refPrice: ref, closeNominal: p, highNominal: high, lowNominal: low };
  });
  const kv = new Map([["scanner:universe", { value: { tickers: [{ ticker: "HNXB", exchange: "HNX" }] } }]]);
  const store = { async getKv(k) { return kv.get(k) ?? null; }, async setKv() {} };
  const seriesSource = { async prepare() { return async () => ({ bars }); } };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gq-c3d-ex-"));
  const disk = createStructureDisk({ dir, log: { warn() {}, info() {} } });
  const cong0 = createCong0Service({ service: { store }, now: () => NOW, disk, seriesSource });
  const svc = createCycle3dService({ service: { store }, cong0, features: { cong0: true, cycle3d: true }, now: () => NOW, disk, seriesSource, log: { warn() {} } });
  const d = await svc.detail("HNXB");
  const Q = await import("../src/market/vendor/quantCore.mjs");
  const { toCong0Bars } = await import("../src/market/cong0/cong0Service.js");
  const hnx = Q.analyzeCycle3d({ symbol: "HNXB", daily: toCong0Bars(bars), exchange: "HNX" });
  const hose = Q.analyzeCycle3d({ symbol: "HNXB", daily: toCong0Bars(bars) });
  const pick = (x) => JSON.stringify(["M", "W", "D"].map((f) => x.views[f].filter((v) => v.school === "cong0")));
  assert.notEqual(pick(hnx), pick(hose), "chuỗi thử phải nhạy với sàn, nếu không test không kiểm được gì");
  assert.equal(pick(d), pick(hnx), "bảng 3D phải dùng sàn HNX của mã");
});
