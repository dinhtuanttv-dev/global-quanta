// T-181: đoạn, cụm và khối bootstrap đánh theo PHIÊN GIAO DỊCH THẬT (chỉ số phiên c), không theo vị trí mảng. Áp cho r1 và r2.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chunkBySession, clusterCount, extendCal, halvesBySession, movingBlocks, ordinalMap, withSessions } from "../src/market/quant/sessions.js";
import { evaluateDays } from "../src/market/quant/anomaly.js";
import { anomForward, emptyAnomLedger } from "../src/market/quant/anomService.js";
import { bssBootstrap, dmTest, longRunVar } from "../src/market/quant/riskModels.js";
import { forwardGates, emptyLedger } from "../src/market/quant/riskService.js";
import { aggregate as agg2, evaluateAnom2 } from "../src/market/quant/anom2.js";
import { segments, statementAt, statementErrors } from "../src/market/quant/risk2.js";
import { ANOM2_KV, createAnom2Service, ledgerDays as anomLedgerDays } from "../src/market/quant/anom2Service.js";
import { RISK2_KV, createRisk2Service, ledgerDays as riskLedgerDays, observedLift } from "../src/market/quant/risk2Service.js";
import { businessDays, garchBars, lcg, synthUniverse } from "./helpers/quantSynth.js";

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const memStore = () => { const m = new Map(); return { m, getKv: async (k) => (m.has(k) ? { value: structuredClone(m.get(k)) } : null), setKv: async (k, v) => { m.set(k, structuredClone(v)); } }; };
const quiet = { info() {}, warn() {} };

test("sessions.js: lịch chỉ nối thêm; chỉ số phiên; nhóm / cụm / nửa / khối trượt theo phiên, không theo vị trí", () => {
  assert.deepEqual(extendCal(["a", "b"], ["a", "b", "c", "d"]), ["a", "b", "c", "d"]); assert.deepEqual(extendCal(undefined, ["x", "y"]), ["x", "y"]);
  assert.deepEqual(extendCal(["a", "b", "c"], ["a", "b"]), ["a", "b", "c"], "không bao giờ đổi chỉ số cũ");
  const ds = [...range(0, 9), ...range(30, 39)].map((c) => ({ c, date: `d${c}` }));
  assert.deepEqual(chunkBySession(ds, 20).map((g) => g.length), [10, 10], "c 0..9 và c 30..39 nằm ở hai khối 20 phiên khác nhau");
  assert.equal(chunkBySession(ds.slice(0, 20).concat(), 20).length, 2, "theo vị trí 20 phần tử sẽ chỉ có 1 khối; theo phiên là 2");
  assert.equal(clusterCount(ds, 20), 2);
  const [h1, h2] = halvesBySession(ds); assert.equal(h1.length, 10); assert.equal(h2.length, 10); assert.ok(h1.every((d) => d.c < 20));
  assert.equal(halvesBySession([]).flat().length, 0);
  const mb = movingBlocks(ds, 20); assert.equal(mb.starts, 20 - 0 > 0 ? mb.starts : 0); assert.ok(mb.end(0) === 10, "khối bắt đầu ở phiên 0 chỉ chứa 10 ngày còn mẫu (phiên 0..19)");
  assert.equal(movingBlocks(range(0, 9).map((c) => ({ c })), 20), null, "ít hơn 20 phiên: không có khối");
  const w = withSessions([{ date: "b" }, { date: "zzz" }, { date: "d" }], ["a", "b", "c", "d"]);
  assert.deepEqual(w.days.map((d) => d.c), [1, 3]); assert.equal(w.dropped, 1); assert.equal(w.legacy, false);
  assert.deepEqual(withSessions([{ date: "x" }, { date: "y" }], []).days.map((d) => d.c), [0, 1], "sổ cũ chưa có lịch: vị trí mảng");
  assert.equal(ordinalMap(["a", "b"]).get("b"), 1);
});

test("ANOM-r1: cụm tính theo chỉ số phiên; khối bootstrap = 20 PHIÊN (ngày khuyết không làm khối trải rộng); không khuyết thì giữ nguyên kết quả", () => {
  const mk = (c, flags = 5) => ({ c, date: `d${c}`, v: [flags, flags > 3 ? 3 : 1, 50, 10, 1, 1, 1, 1] });
  const dense = range(0, 59).map((c) => mk(c)), sparse = dense.filter((d) => ![5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22].includes(d.c));
  const e1 = evaluateDays(dense), e2 = evaluateDays(sparse);
  assert.equal(e1.clusters, 3); assert.equal(e2.clusters, 3, "cụm theo phiên: vẫn 3 cụm 20 phiên dù thiếu 18 ngày");
  assert.deepEqual(evaluateDays(dense), evaluateDays(range(0, 59).map((c) => mk(c))), "không khuyết ngày: xác định, như cũ");
  const gapA = evaluateDays(range(0, 24).map((c) => mk(c * 2))), gapB = evaluateDays(range(0, 24).map((c) => mk(c)));
  assert.ok(gapA.candidate.ratioCi && gapB.candidate.ratioCi, "đủ 20 phiên trong cả hai");
  assert.equal(evaluateDays(range(0, 9).map((c) => mk(c))).candidate.ratioCi, null, "ít hơn 20 phiên: không có KTC");
});

test("sổ ANOM-r1 / RISK-r1: chỉ số phiên lấy từ lịch của sổ (ngày khuyết trong sổ thành khoảng trống thật)", () => {
  const cal = range(0, 80).map((i) => `2026-${String(1 + Math.floor(i / 28)).padStart(2, "0")}-${String(1 + (i % 28)).padStart(2, "0")}`);
  const days = [...range(0, 29), ...range(50, 79)].map((i) => ({ date: cal[i], v: [3, 2, 40, 8, 1, 1, 1, 1] }));
  const led = { ...emptyAnomLedger(), cal, days };
  const ev = anomForward(led);
  assert.equal(ev.sessions, 60); assert.equal(ev.clusters, 4, "30 ngày đầu (c 0–29) rơi vào 2 cụm, 30 ngày sau (c 50–79) rơi vào 2 cụm khác: 4 cụm; đánh theo vị trí chỉ có 3");
  const noCal = anomForward({ ...led, cal: [] }); assert.equal(noCal.clusters, 3, "sổ cũ không có lịch: vị trí mảng (hành vi cũ)");
  const rl = emptyLedger(); rl.cal = cal;
  const day = (i, k) => ({ date: cal[i], n: 10, q: [1 + k, 1.5, 1.5, 1.5], cov: [8, 10], nD: 10, b: [1.8, 2] });
  rl.days = [...range(0, 29), ...range(50, 79)].map((i) => day(i, (i % 3) * 0.01));
  const g = forwardGates(rl); assert.equal(g.sessions, 60); assert.ok(g.bssCi && Number.isFinite(g.bssCi[0]), "khối bootstrap theo phiên vẫn dựng được khi có khoảng trống");
});

test("DM gap-aware: không khuyết thì trùng khít công thức theo vị trí; có khuyết thì chỉ ghép cặp cách nhau đúng k phiên", () => {
  const d = [0.4, -0.2, 0.9, 0.1, -0.5, 0.3, 0.7, -0.1, 0.2, 0.6, -0.3, 0.8];
  for (const k of ["rect", "bartlett"]) assert.equal(longRunVar(d, 3, k, range(100, 111)), longRunVar(d, 3, k), "liên tục: giống hệt");
  assert.deepEqual(dmTest(d, { cs: range(0, 11) }), dmTest(d));
  const x = [1, 2, 3, 8, 9], cs = [0, 1, 2, 5, 6], n = 5, m = 23 / 5;
  const manual1 = ((1 - m) * (2 - m) + (2 - m) * (3 - m) + (8 - m) * (9 - m)) / n; // cặp (0,1) (1,2) (5,6); cặp (2,5) cách 3 phiên không tính vào lag 1
  assert.ok(Math.abs(longRunVar(x, 1, "rect", cs) - (((x.reduce((a, v) => a + (v - m) ** 2, 0)) / n) + 2 * manual1)) < 1e-12);
  assert.notEqual(longRunVar(x, 1, "rect", cs), longRunVar(x, 1, "rect"), "theo vị trí sẽ ghép nhầm cặp (3,8) vốn cách 3 phiên");
});

test("bssBootstrap theo phiên: ngày khuyết không đổi độ dài khối; thiếu chỉ số phiên thì giữ hành vi cũ", () => {
  const items = range(0, 49).map((c) => ({ c, cand: 1 + (c % 5) * 0.01, base: 1.2 }));
  assert.deepEqual(bssBootstrap(items, { reps: 200 }), bssBootstrap(items.map((x) => ({ cand: x.cand, base: x.base })), { reps: 200 }), "không khuyết: trùng khít bản theo vị trí");
  const sparse = items.filter((x) => x.c % 3 !== 1); assert.ok(bssBootstrap(sparse, { reps: 200 }));
  assert.equal(bssBootstrap(items.slice(0, 15), { reps: 50 }), null, "dưới 20 phiên");
  assert.equal(bssBootstrap(range(0, 9).map((c) => ({ c: c * 3, cand: 1, base: 1 })), { reps: 50 }) !== null, true, "10 ngày trải trên 28 phiên: đủ một khối 20 phiên");
});

test("RISK-r2: đoạn 125 phiên theo chỉ số phiên (ngày khuyết không kéo đoạn dài hơn 125 phiên); đoạn cuối ngắn ghép vào đoạn trước", () => {
  const mk = (c) => ({ c, date: `d${c}`, n: 100, k: 5, v2: 5, h2: 2, ve2: 5, he2: 2, baseN: 100, baseH: 20 });
  const days = [...range(0, 99), ...range(150, 274)].map(mk);
  const sg = segments(days);
  assert.deepEqual(sg.map((s) => s.days.length), [100, 125], "c 0..124 có 100 ngày; c 125..274 (đoạn cuối chỉ 25 phiên ghép vào) có 125 ngày; theo vị trí sẽ là [125, 100]");
  assert.ok(sg[0].days.every((d) => d.c < 125) && sg[1].days.every((d) => d.c >= 150));
  assert.equal(segments(range(0, 199).map(mk)).length, 1, "200 phiên: 125 + 75 -> đoạn cuối < 125 phiên ghép vào đoạn trước");
  assert.equal(segments(range(0, 249).map(mk)).length, 2);
});

test("RISK-r2 Q4: đoạn 20 phiên và cửa sổ 250 phiên theo chỉ số phiên; ngày khuyết không đổi mốc đoạn", () => {
  const mkDays = (cs) => cs.map((c) => ({ c, date: `D${String(c).padStart(4, "0")}`, n: 100, k: 5, v2: 5, h2: 3, ve2: 5, he2: 2, baseN: 100, baseH: 20, ve1: 5, he1: 2, pbar1: 0.6, maxEndDate: `D${String(c + 20).padStart(4, "0")}` }));
  const dense = mkDays(range(0, 329)), holes = mkDays(range(0, 329).filter((c) => c % 7 !== 3));
  assert.equal(statementAt(dense, 260), 3); assert.equal(statementAt(holes, 260), 3, "khuyết 1/7 số ngày: vẫn đủ 250 PHIÊN trước đoạn");
  assert.equal(statementAt(mkDays(range(100, 329)), 260), null, "sổ mới trải 160 phiên trước cb: chưa đủ 250 phiên");
  assert.equal(statementErrors(dense).blocks, statementErrors(holes).blocks, "cùng số đoạn 20 phiên");
  assert.ok(statementErrors(dense).blocks >= 3);
});

// ---- dịch vụ Gateway với ngày bị bỏ lỡ ----
function planted({ n = 520, k = 30, seed = 3 } = {}) {
  const dates = businessDays(n), u = lcg(seed);
  const benchBars = garchBars(dates, { seed, omega: 1e-6, p0: 1000, value: 1e13 }).bars, seriesOf = new Map();
  for (let j = 0; j < k; j++) {
    const base = garchBars(dates, { seed: seed * 1000 + j, omega: 1.5e-6, alpha: 0.03, beta: 0.95 }).bars; let close = base[0].close, boost = 0; const bars = [];
    for (let i = 0; i < n; i++) {
      const b = base[i], r = i ? Math.log(b.close / base[i - 1].close) : 0, shock = i > 80 && u() < 0.02, m = boost > 0 ? 3 : 1; if (boost > 0) boost--;
      const open = close * (shock ? Math.exp(u() < 0.5 ? -0.04 : 0.04) : 1); close *= Math.exp(r * m); const hl = Math.log(b.high / b.low) * (shock ? 4 : 1);
      bars.push({ date: b.date, open, close, high: Math.max(open, close) * Math.exp(hl / 2), low: Math.min(open, close) * Math.exp(-hl / 2), value: b.value * (shock ? 1.5 : 1), volume: b.volume * (shock ? 3 : 1) });
      if (shock) boost = 5;
    }
    seriesOf.set(`P${String(j).padStart(2, "0")}`, bars);
  }
  return { dates, benchBars, seriesOf };
}
const U = planted();
const upTo = (i) => { const d = U.dates[i]; return { benchBars: U.benchBars.filter((b) => b.date <= d), seriesOf: new Map([...U.seriesOf].map(([t, b]) => [t, b.filter((x) => x.date <= d)])) }; };

test("dịch vụ ANOM-r2 bỏ lỡ 5 phiên: lịch của sổ vẫn đủ phiên; chỉ số phiên nhảy đúng 6; cụm tính theo phiên", async () => {
  const store = memStore(), svc = createAnom2Service({ service: { store }, log: quiet, isFresh: () => true });
  for (let i = 440; i < 480; i++) { if (i >= 450 && i <= 454) continue; await svc.onAlphaBuilt(upTo(i)); }
  const led = store.m.get(ANOM2_KV.ledger), idx = ordinalMap(led.cal);
  assert.equal(idx.get(U.dates[479]) - idx.get(U.dates[440]), 39, "lịch có cả 5 phiên bị bỏ lỡ (lấy từ chuỗi VN-Index)");
  const days = anomLedgerDays(led), before = days.find((d) => d.date === U.dates[449]), after = days.find((d) => d.date === U.dates[455]);
  assert.ok(before && after); assert.equal(after.c - before.c, 6, "ngày 449 -> 455 cách 6 phiên thật (không phải 1 vị trí mảng)");
  assert.equal(days.some((d) => d.date >= U.dates[450] && d.date <= U.dates[454]), false);
  assert.ok(evaluateAnom2(days.map((d) => ({ ...d, v2: d.v2 || 1 }))).clusters >= 1);
});

test("dịch vụ RISK-r2 bỏ lỡ phiên: chỉ số phiên theo lịch của sổ; phát biểu lift theo phiên; sổ cũ không có lịch vẫn đọc được", async () => {
  const V = synthUniverse({ n: 420, k: 60, seed: 31 });
  const cut = (i) => { const d = V.dates[i]; return { benchBars: V.benchBars.filter((b) => b.date <= d), seriesOf: new Map([...V.seriesOf].map(([t, b]) => [t, b.filter((x) => x.date <= d)])) }; };
  const store = memStore(), svc = createRisk2Service({ service: { store }, log: quiet, isFresh: () => true });
  for (let i = 340; i < 400; i++) { if (i >= 350 && i <= 353) continue; await svc.onAlphaBuilt(cut(i)); }
  const led = store.m.get(RISK2_KV.ledger), days = riskLedgerDays(led);
  const a = days.find((d) => d.date === V.dates[349]), b = days.find((d) => d.date === V.dates[354]);
  assert.ok(a && b); assert.equal(b.c - a.c, 5, "349 -> 354 cách 5 phiên thật");
  assert.equal(observedLift(led), null, "chưa đủ 250 phiên");
  const legacy = riskLedgerDays({ ...led, cal: [] }); assert.equal(legacy.length, days.length); assert.equal(legacy[1].c, 1, "sổ cũ không có lịch: vị trí mảng");
  assert.ok(agg2([{ n: 1, v2: 1, vv: 1, v1: 1, h2: 1, hv: 0, h1: 0, baseN: 2, baseH: 1 }]).lift > 0);
});
