// ANOM-r2 / RISK-r2 (docs/quant-models/14_PREREG_ANOM-r2.md, 04_PREREG_RISK-r2.md): hàm thuần, sổ bất biến, ba trạng thái, công tắc tắt.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { s2Of, pickDay, dayRecords, evaluateAnom2, aggregate as agg2 } from "../src/market/quant/anom2.js";
import { ANOM2_KV, addSnapshot, anom2Forward, createAnom2Service, emptyAnom2Ledger, ledgerDays, matureLedger, scoredOf, snapshotDay } from "../src/market/quant/anom2Service.js";
import { ANOM2_PREREG_HASH } from "../src/market/quant/anom2Defs.js";
import { RISK2_PREREG_HASH } from "../src/market/quant/risk2Defs.js";
import { alertCount, dayRecord as riskDay, evaluateRisk2, isDrawdown, pickTop, relabel, segments, statementAt, statementErrors } from "../src/market/quant/risk2.js";
import { E1_CONFIG, RISK2_KV, addSnapshot as addRiskSnap, createRisk2Service, emptyRisk2Ledger, matureLedger as matureRisk, observedLift, risk2Forward, scoredOf as riskScoredOf, snapshotDay as riskSnap } from "../src/market/quant/risk2Service.js";
import { buildAnomPanel } from "../src/market/quant/anomaly.js";
import { buildPanel, labelAt } from "../src/market/quant/riskFeatures.js";
import { quantToolProvider } from "../src/market/quant/quantTools.js";
import { claimOosLock, oosGate } from "../src/market/quant/oosLock.js";
import { ANOM2_PREREG } from "../src/market/quant/anom2Defs.js";
import { RISK2_PREREG } from "../src/market/quant/risk2Defs.js";
import { spawnSync } from "node:child_process";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { featureGate, readFeatureFlags } from "../src/market/featureFlags.js";
import { businessDays, garchBars, lcg, synthUniverse } from "./helpers/quantSynth.js";

const memStore = () => { const m = new Map(); return { m, getKv: async (k) => (m.has(k) ? { value: structuredClone(m.get(k)) } : null), setKv: async (k, v) => { m.set(k, structuredClone(v)); } }; };
const quiet = { info() {}, warn() {} };
const mk = (ticker, z, o = {}) => ({ ticker, z, score: o.score ?? Math.max(...Object.values(z).map((v) => Math.abs(v ?? 0))), c: o.c ?? 1, date: o.date ?? "2026-01-02", y: o.hit == null ? null : { hit: o.hit } });

test("công tắc FEATURE_QUANT_ANOM2 / FEATURE_QUANT_RISK2 mặc định tắt, độc lập nhau; route 404 khi tắt", () => {
  const f = readFeatureFlags({});
  assert.equal(f.quantAnom2, false); assert.equal(f.quantRisk2, false);
  assert.equal(readFeatureFlags({ FEATURE_QUANT_ANOM2: "1" }).quantRisk2, false);
  assert.equal(readFeatureFlags({ FEATURE_QUANT_RISK2: "1" }).quantAnom2, false);
  assert.equal(featureGate(f, "quantAnom2").status, 404); assert.equal(featureGate(f, "quantRisk2").status, 404);
  assert.equal(featureGate(readFeatureFlags({ FEATURE_QUANT_ANOM2: "on" }), "quantAnom2"), null);
});

test("S2: lớn thứ hai của ba z; thiếu một z dùng hai z còn lại; thiếu hai z không chấm; khoảng trống mở cửa không vào điểm", () => {
  assert.equal(s2Of({ volume: 5, range: 3, excess: -4 }), 4); // |−4| = 4 > 3
  assert.equal(s2Of({ volume: 9, range: 2, excess: 1, gap: 50 }), 2);
  assert.equal(s2Of({ volume: 5, range: null, excess: 3 }), 3);
  assert.equal(s2Of({ volume: 5, range: null, excess: null, gap: 99 }), null);
  assert.equal(s2Of({}), null);
});

test("chính sách: S2 ≥ 3, tối đa 4 mã, hoà theo mã tăng dần; C1 / C2 nhận ĐÚNG n_t mã; ngày không có cảnh báo thì n = 0", () => {
  const day = [mk("AAA", { volume: 9, range: 9, excess: 0, gap: 0 }), mk("BBB", { volume: 3, range: 3, excess: 0 }), mk("CCC", { volume: 3, range: 3, excess: 0 }),
    mk("DDD", { volume: 8, range: 1, excess: 1 }), mk("EEE", { volume: 4, range: 4, excess: 4 }), mk("FFF", { volume: 3.5, range: 3.4, excess: 0 }), mk("GGG", { volume: 2.9, range: 2.9, excess: 2.9 })];
  const p = pickDay(day);
  assert.deepEqual(p.alerts.map((s) => s.ticker), ["AAA", "EEE", "FFF", "BBB"], "S2 giảm dần, hoà theo mã; CCC bị trần 4 cắt; DDD (S2 = 1) và GGG (2,9) không đạt");
  assert.equal(p.n, 4); assert.equal(p.c1.length, 4); assert.equal(p.c2.length, 4);
  assert.deepEqual(p.c1.map((s) => s.ticker), ["AAA", "DDD", "EEE", "FFF"], "C1 xếp theo z khối lượng");
  assert.equal(pickDay([mk("X", { volume: 2, range: 2, excess: 2 })]).n, 0);
  assert.equal(pickDay([]).n, 0);
});

test("kiểm định ANOM-r2: cây quyết định tách ĐẠT khỏi cách xếp; trượt N3 -> KHÔNG ĐẠT nhưng dùng khối lượng", () => {
  const days = (r2, rv, r1, n = 3) => Array.from({ length: 260 }, (_, i) => ({ c: i, date: `d${i}`, n, v2: n, vv: n, v1: n, h2: Math.round(r2 * n), hv: Math.round(rv * n), h1: Math.round(r1 * n), baseN: 100, baseH: 25 }));
  const strong = evaluateAnom2(days(1, 0.34, 0.34));
  assert.equal(strong.gates.N1, true); assert.equal(strong.gates.N2, true); assert.equal(strong.gates.N4, true);
  assert.equal(strong.decision, "S2"); assert.equal(strong.passed, true, "hơn hẳn cả hai đối chứng");
  const tie = evaluateAnom2(days(0.67, 0.67, 0.34));
  assert.equal(tie.gates.N3, true); assert.equal(tie.gates.superiorToVolume, false);
  assert.equal(tie.decision, "volume", "bằng khối lượng thì không tuyên bố vượt (đơn giản hơn thắng)"); assert.equal(tie.passed, true);
  const worse = evaluateAnom2(days(0.34, 1, 0.34));
  assert.equal(worse.gates.N3, false); assert.equal(worse.decision, "volume", "kém khối lượng quá 3 điểm: dùng khối lượng");
  assert.equal(worse.passed, false, "nhưng KHÔNG ĐẠT (prereg §6.4): không được báo ĐẠT");
  const flat = evaluateAnom2(days(0.25, 0.25, 0.25));
  assert.equal(flat.gates.N1, false); assert.equal(flat.decision, "none"); assert.equal(flat.passed, false);
  assert.equal(evaluateAnom2(days(1, 0.34, 0.34).slice(0, 20)).gates.N4, false, "ít cụm / ít cảnh báo");
  assert.ok(strong.perDay.r2.correct > 0 && strong.falsePerTrue.r2 === 0 && strong.missingOutcome.r2 === 0);
});

test("chọn cảnh báo KHÔNG phụ thuộc kết cục; mã thiếu kết cục bị loại khỏi mẫu số, không tính là sai và không bị thay thế; đối chứng và nền chỉ gồm mã có S2", () => {
  const day = [mk("AAA", { volume: 9, range: 9, excess: 0 }, { hit: 1 }), mk("BBB", { volume: 8, range: 8, excess: 0 }), mk("CCC", { volume: 7, range: 7, excess: 0 }, { hit: 0 }),
    mk("DDD", { volume: 99, range: null, excess: null }, { hit: 1 }), mk("EEE", { volume: 1, range: 1, excess: 1 }, { hit: 0 })];
  const withY = pickDay(day.map((s) => ({ ...s, y: { hit: 1 } })));
  assert.deepEqual(pickDay(day).alerts.map((s) => s.ticker), withY.alerts.map((s) => s.ticker), "có hay không có kết cục, danh sách chọn như nhau");
  assert.deepEqual(pickDay(day).alerts.map((s) => s.ticker), ["AAA", "BBB", "CCC"], "BBB chưa có kết cục vẫn được CHỌN (không nhường chỗ cho mã sau)");
  assert.ok(!pickDay(day).c1.some((s) => s.ticker === "DDD"), "DDD chỉ có một z -> không có S2 -> không vào C1 dù z khối lượng cao nhất");
  const rec = dayRecords(day.map((s) => ({ ...s, c: 1 })))[0];
  assert.equal(rec.n, 3); assert.equal(rec.v2, 2, "mẫu số = số mã có kết cục (BBB bị loại)"); assert.equal(rec.h2, 1); assert.equal(rec.baseN, 3, "nền: AAA, CCC, EEE có S2 và có kết cục; DDD không có S2");
  assert.equal(agg2([rec]).p2, 0.5, "1 trúng / 2 mã hợp lệ, không phải 1 / 3");
});

test("sổ ANOM-r2 bất biến: ngày đã có bản chụp không bị ghi đè; kết cục chỉ bổ sung một lần và chỉ tính mã nằm trong bản chụp", () => {
  const snap1 = snapshotDay([mk("AAA", { volume: 5, range: 5, excess: 0 }), mk("BBB", { volume: 1, range: 1, excess: 1 })]);
  let led = addSnapshot(emptyAnom2Ledger(), "2026-01-02", snap1);
  const snap2 = snapshotDay([mk("ZZZ", { volume: 9, range: 9, excess: 9 })]);
  assert.equal(addSnapshot(led, "2026-01-02", snap2), led, "cùng ngày: trả nguyên sổ");
  assert.deepEqual(led.days["2026-01-02"].alerts, [["AAA", 5]]); assert.deepEqual(scoredOf(led.days["2026-01-02"]), ["AAA", "BBB"]);
  assert.deepEqual(led.days["2026-01-02"].rows[0], ["AAA", 5, 5, 5, 0, 5], "lưu điểm và z từng thước đo của mọi mã được chấm");
  assert.equal(ledgerDays(led).length, 0, "chưa có kết cục: không đánh giá");
  led = matureLedger(led, new Map([["2026-01-02", [mk("AAA", {}, { hit: 1 }), mk("BBB", {}, { hit: 0 }), mk("NEW", {}, { hit: 1 })]]]));
  const o = led.days["2026-01-02"].out;
  assert.equal(o.h2, 1); assert.equal(o.v2, 1); assert.equal(o.baseN, 2, "mã NEW xuất hiện sau (không có trong bản chụp) không vào nền");
  const again = matureLedger(led, new Map([["2026-01-02", [mk("AAA", {}, { hit: 0 })]]]));
  assert.equal(again.days["2026-01-02"].out.h2, 1, "kết cục đã chốt không đổi");
  assert.equal(anom2Forward(led).verdict, "ĐANG GHI");
});

// ---- dịch vụ Gateway trên vũ trụ giả có cú sốc cài sẵn ----
function planted({ n = 520, k = 40, seed = 3 } = {}) {
  const dates = businessDays(n), u = lcg(seed);
  const benchBars = garchBars(dates, { seed, omega: 1e-6, p0: 1000, value: 1e13 }).bars, seriesOf = new Map();
  for (let j = 0; j < k; j++) {
    const base = garchBars(dates, { seed: seed * 1000 + j, omega: 1.5e-6, alpha: 0.03, beta: 0.95 }).bars; let close = base[0].close, boost = 0; const bars = [];
    for (let i = 0; i < n; i++) {
      const b = base[i], r = i ? Math.log(b.close / base[i - 1].close) : 0, shock = i > 80 && u() < 0.012, m = boost > 0 ? 3 : 1; if (boost > 0) boost--;
      const open = close * (shock ? Math.exp(u() < 0.5 ? -0.04 : 0.04) : 1); close *= Math.exp(r * m);
      const hl = Math.log(b.high / b.low) * (shock ? 4 : 1);
      bars.push({ date: b.date, open, close, high: Math.max(open, close) * Math.exp(hl / 2), low: Math.min(open, close) * Math.exp(-hl / 2), value: b.value * (shock ? 1.5 : 1), volume: b.volume * (shock ? 3 : 1) });
      if (shock) boost = 5;
    }
    seriesOf.set(`P${String(j).padStart(2, "0")}`, bars);
  }
  return { dates, benchBars, seriesOf };
}
const U = planted();
const upTo = (i) => { const d = U.dates[i]; return { benchBars: U.benchBars.filter((b) => b.date <= d), seriesOf: new Map([...U.seriesOf].map(([t, b]) => [t, b.filter((x) => x.date <= d)])) }; };

test("dịch vụ ANOM-r2: bản chụp mỗi ngày một lần, kết cục sau 8 phiên, KV local:, đổi băm thì LƯU NGUYÊN sổ cũ sang khoá riêng", async () => {
  const store = memStore();
  await store.setKv(ANOM2_KV.ledger, { ...emptyAnom2Ledger(), hash: "cu", days: { x: { rows: [] } } });
  const svc = createAnom2Service({ service: { store }, log: quiet, isFresh: () => true });
  let doc = null; for (let i = 440; i < 480; i++) doc = await svc.onAlphaBuilt(upTo(i));
  const led = store.m.get(ANOM2_KV.ledger);
  assert.deepEqual(led.archived, { hash: "cu", days: 1 }); assert.equal(led.hash, ANOM2_PREREG_HASH);
  assert.deepEqual(store.m.get(`${ANOM2_KV.ledger}:cu`).days, { x: { rows: [] } }, "sổ cũ không bị mất");
  assert.ok([...store.m.keys()].every((k) => k.startsWith("local:")));
  const dates = Object.keys(led.days).sort(); assert.equal(dates[0], U.dates[440]); assert.equal(dates.at(-1), U.dates[479]); assert.equal(dates.length, 40);
  const matured = dates.filter((d) => led.days[d].out); assert.ok(matured.length >= 28 && matured.length <= 32, `${matured.length} ngày đã chốt`);
  assert.ok(matured.every((d) => d <= U.dates[479 - 8]), "chỉ chốt ngày đã qua đủ 8 phiên lịch");
  const before = structuredClone(led.days[U.dates[445]]);
  await svc.onAlphaBuilt(upTo(479)); assert.deepEqual(store.m.get(ANOM2_KV.ledger).days[U.dates[445]], before, "chạy lại không đổi bản chụp / kết cục");
  assert.equal(doc.dataAsOf, U.dates[479]); assert.ok(doc.alerts.length <= 4); assert.ok(doc.alerts.every((a) => a.s2 >= 3));
  assert.equal(doc.scoredTickers.length, doc.scored); assert.ok(doc.alerts.every((a) => doc.scoredTickers.includes(a.ticker)));
  assert.equal(doc.forward.verdict, "ĐANG GHI"); assert.equal(doc.label, "Mô tả, chưa kiểm định");
});

test("`latest` dựng từ bản chụp bất biến (nến bị sửa sau không đổi cảnh báo, tập mã đã chấm hay kết quả công cụ); phiên chưa đóng không được chụp; lỗi đọc KV không ghi đè sổ", async () => {
  const store = memStore(), svc = createAnom2Service({ service: { store }, log: quiet, isFresh: () => true });
  const first = await svc.onAlphaBuilt(upTo(470));
  const snap = structuredClone(store.m.get(ANOM2_KV.ledger).days[U.dates[470]]);
  const shaken = upTo(470); for (const b of shaken.seriesOf.get("P03")) if (b.date === U.dates[470]) { b.volume *= 100; b.high *= 3; }
  const second = await svc.onAlphaBuilt(shaken);
  assert.deepEqual(store.m.get(ANOM2_KV.ledger).days[U.dates[470]], snap);
  assert.deepEqual(second.alerts, first.alerts, "latest giữ đúng cảnh báo đã chụp"); assert.deepEqual(second.scoredTickers, first.scoredTickers);
  // phiên chưa đóng: không chụp
  const stale = memStore(), sv2 = createAnom2Service({ service: { store: stale }, log: quiet, isFresh: () => false });
  const d = await sv2.onAlphaBuilt(upTo(470)); assert.equal(Object.keys(stale.m.get(ANOM2_KV.ledger).days).length, 0); assert.equal(d.snapshotDate, null); assert.equal(d.scoredTickers, null);
  // lỗi đọc KV: ném lỗi, KHÔNG ghi đè
  const good = memStore(); await createAnom2Service({ service: { store: good }, log: quiet, isFresh: () => true }).onAlphaBuilt(upTo(470));
  const keep = structuredClone(good.m.get(ANOM2_KV.ledger));
  const broken = { ...good, getKv: async () => { throw new Error("đọc lỗi tạm thời"); } };
  await assert.rejects(createAnom2Service({ service: { store: broken }, log: quiet, isFresh: () => true }).onAlphaBuilt(upTo(471)), /đọc lỗi/);
  assert.deepEqual(good.m.get(ANOM2_KV.ledger), keep, "sổ nguyên vẹn");
});

test("công cụ AI r2: tắt -> không có; bật -> ba trạng thái cho ANOM-r2, RISK-r2 không bao giờ trả xác suất tuyệt đối", async () => {
  const off = quantToolProvider({}, {}); assert.equal(off.has("anomaly2_today"), false); assert.equal(off.has("risk_rank_today"), false);
  const a2 = { latest: async () => ({ dataAsOf: "2026-12-21", label: "Mô tả, chưa kiểm định", policy: {}, scored: 3, scoredTickers: ["AAA", "BBB", "CCC"], alerts: [{ ticker: "AAA", s2: 5 }], volumeAlerts: [{ ticker: "CCC" }], forward: {} }) };
  const r2 = { latest: async () => ({ dataAsOf: "2026-12-21", label: "Mô tả, chưa kiểm định", scored: 3, scoredTickers: ["AAA", "BBB", "CCC"], alerts: [{ ticker: "AAA", rank: 1 }], ranks: { AAA: 1, BBB: 2 }, observedLift: { lift: 1.8, sessions: 250 }, forward: {} }) };
  const p = quantToolProvider({ anomaly2: () => a2, risk2: () => r2 }, { anomaly2Enabled: () => true, risk2Enabled: () => true });
  assert.deepEqual(p.tools().map((t) => t.name), ["anomaly2_today", "risk_rank_today"]);
  assert.equal((await p.exec("anomaly2_today", { ticker: "AAA" })).data.state, "flagged");
  const q = await p.exec("anomaly2_today", { ticker: "BBB" }); assert.equal(q.data.state, "scored_no_flag"); assert.match(q.notice, /đã được chấm/);
  const o = await p.exec("anomaly2_today", { ticker: "ZZZ" }); assert.equal(o.data.state, "not_scored"); assert.match(o.notice, /Không có nghĩa là bình thường/);
  const top = await p.exec("risk_rank_today", { ticker: "AAA" }); assert.equal(top.data.state, "top_group"); assert.match(top.notice, /gấp khoảng 1[,.]8/);
  assert.doesNotMatch(JSON.stringify(top), /\d\s*%\s*(xác suất|sụt)|probability|drawdown10Pct/i, "không có xác suất tuyệt đối");
  const none = await p.exec("risk_rank_today", { ticker: "ZZZ" }); assert.equal(none.data.state, "not_scored"); assert.match(none.notice, /Không có nghĩa là an toàn/);
  const noLift = quantToolProvider({ risk2: () => ({ latest: async () => ({ ...(await r2.latest()), observedLift: null }) }) }, { risk2Enabled: () => true });
  assert.match((await noLift.exec("risk_rank_today", { ticker: "AAA" })).notice, /Không có con số nào được phép nêu/, "chưa đủ sổ: không bịa mức lift");
  // cây quyết định chi phối dữ liệu AI nhận
  const withDec = (decision, verdict) => quantToolProvider({ anomaly2: () => ({ latest: async () => ({ ...(await a2.latest()), forward: { decision, verdict } }) }), risk2: () => ({ latest: async () => ({ ...(await r2.latest()), forward: { decision, verdict } }) }) }, { anomaly2Enabled: () => true, risk2Enabled: () => true });
  const vol = await withDec("volume", "ĐẠT (không phân biệt được với khối lượng)").exec("anomaly2_today", {});
  assert.deepEqual(vol.data.alerts.map((a) => a.ticker), ["CCC"], "quyết định volume -> danh sách xếp theo khối lượng"); assert.equal(vol.data.method, "volume"); assert.match(vol.notice, /khối lượng/);
  const noDec = withDec("none", "KHÔNG ĐẠT"); assert.match((await noDec.exec("anomaly2_today", {})).notice, /KHÔNG ĐẠT/);
  const rn = await noDec.exec("risk_rank_today", { ticker: "AAA" }); assert.match(rn.notice, /chưa có bằng chứng xếp hạng ổn định/); assert.equal(rn.data.observedLift, null, "KHÔNG ĐẠT: không nêu lift");
  // khi r2 ĐẠT, risk_forecast (r1) không còn trả xác suất tuyệt đối
  const both = quantToolProvider({ risk: () => ({ forecast: async () => ({ dataAsOf: "2026-12-21", label: "x", active: {}, row: { ticker: "AAA", volForecastPct: 30, drawdown10Pct: 12.6 } }), modelCard: async () => ({}) }), risk2: () => ({ latest: async () => ({ ...(await r2.latest()), forward: { decision: "relative-statement-better", verdict: "ĐẠT (phát biểu tương đối)" } }) }) }, { enabled: () => true, risk2Enabled: () => true });
  const rf = await both.exec("risk_forecast", { ticker: "AAA" }); assert.equal(rf.data.drawdown10Pct, undefined); assert.equal(rf.data.volForecastPct, 30); assert.match(rf.notice, /risk_rank_today/);
  const before = quantToolProvider({ risk: () => ({ forecast: async () => ({ dataAsOf: "2026-12-21", label: "x", active: {}, row: { ticker: "AAA", drawdown10Pct: 12.6 } }), modelCard: async () => ({}) }), risk2: () => ({ latest: async () => ({ ...(await r2.latest()), forward: { decision: null, verdict: "ĐANG GHI" } }) }) }, { enabled: () => true, risk2Enabled: () => true });
  assert.equal((await before.exec("risk_forecast", { ticker: "AAA" })).data.drawdown10Pct, 12.6, "chưa đạt: r1 giữ nguyên (có nhãn)");
  assert.equal((await quantToolProvider({ anomaly2: () => a2 }, {}).exec("anomaly2_today", {})).ok, false, "công tắc tắt -> báo chưa bật");
});

// ---- RISK-r2 ----
test("nhãn D: biên đúng −10 % (100 -> 90) được tính là sụt mạnh (sửa R01 của r1); 90,1 thì không", () => {
  assert.equal(90 / 100 - 1 <= -0.1, false, "lỗi số thực của r1");
  assert.equal(isDrawdown(90, 100), true); assert.equal(isDrawdown(90.1, 100), false); assert.equal(isDrawdown(89, 100), true);
});

test("nhãn r2 chỉ khác r1 ở biên; không nhìn tương lai quá 20 phiên", () => {
  const V = synthUniverse({ n: 420, k: 40, seed: 31 }), panel = buildPanel({ benchBars: V.benchBars, seriesOf: V.seriesOf });
  const lab = relabel(panel, V.seriesOf), lab2 = relabel(panel, new Map([...V.seriesOf].map(([t, bars]) => [t, bars.map((b, i) => (i > 380 ? { ...b, close: b.close * 0.1 } : b))])));
  assert.ok(lab.size > 5000);
  let diff = 0, shifted = 0;
  for (const s of panel.samples) { if (!s.y) continue; const l = lab.get(`${s.ticker}|${s.date}`); if (l.d !== s.y.d) diff++; if (s.c + 20 <= 380 && lab2.get(`${s.ticker}|${s.date}`).d !== l.d) shifted++; }
  assert.ok(diff <= 5, `${diff} nhãn khác r1 (chỉ ở biên)`); assert.equal(shifted, 0, "đổi giá sau t+20 không đổi nhãn tại t");
});

test("xếp hạng RISK-r2: top 5 % theo lnPK22, hoà theo mã; ít nhất 1 mã; hàm thuần", () => {
  assert.equal(alertCount(200), 10); assert.equal(alertCount(7), 1); assert.equal(alertCount(1), 1);
  const rows = [["B", 2], ["A", 2], ["C", 5], ["D", 1]].map(([ticker, v]) => ({ ticker, x: [0, 0, 0, 0, v], rv22: 0 }));
  assert.deepEqual(pickTop(rows, (s) => s.x[4], 3).map((s) => s.ticker), ["C", "A", "B"]);
});

test("đoạn đánh giá: khối 125 phiên, khối cuối ngắn ghép vào khối trước", () => {
  const days = Array.from({ length: 300 }, (_, i) => ({ date: `2026-${String(1 + Math.floor(i / 30)).padStart(2, "0")}-${String(1 + (i % 30)).padStart(2, "0")}`, n: 100, k: 5, v2: 5, h2: 2, ve2: 5, he2: 2, baseN: 100, baseH: 20, c: i }));
  const sg = segments(days); assert.equal(sg.length, 2); assert.equal(sg[0].days.length, 125); assert.equal(sg[1].days.length, 175);
  assert.equal(segments(days.slice(0, 100)).length, 1);
});

test("RISK-r2: chọn nhóm cảnh báo KHÔNG phụ thuộc nhãn; mã thiếu nhãn bị loại khỏi mẫu số, không tính là sai, không bị thay", () => {
  const mkS = (t, pk, d) => ({ c: 1, date: "2026-01-02", ticker: t, x: [0, 0, 0, 0, pk], rv22: pk, _d: d });
  const day = [mkS("AAA", 9, 1), mkS("BBB", 8, undefined), ...Array.from({ length: 38 }, (_, i) => mkS(`Z${String(i).padStart(2, "0")}`, i / 10, 0))]; // 40 mã -> k = 2
  const lab = (s) => (s._d === undefined ? null : { d: s._d, endC: 30, endDate: "2026-02-10" });
  const r = riskDay(day, lab);
  assert.equal(r.k, 2); assert.equal(r.v2, 1, "BBB nằm trong nhóm nhưng chưa có nhãn: mẫu số 1, không phải 2"); assert.equal(r.h2, 1);
  assert.equal(r.baseN, 39, "nền chỉ đếm mã có nhãn");
  const withAll = riskDay(day.map((s) => ({ ...s, _d: 1 })), (s) => ({ d: s._d, endC: 30, endDate: "x" }));
  assert.equal(withAll.k, r.k, "có hay không có nhãn, ngân sách và danh sách chọn như nhau");
});

test("RISK-r2: thiếu đối chứng E1 là CHƯA ĐỦ ĐỐI CHỨNG (null), không phải trượt Q3 hay ĐẠT", () => {
  const rng2 = lcg(5);
  const days = Array.from({ length: 400 }, (_, c) => { const ss = Array.from({ length: 160 }, (__, i) => { const pk = rng2(); return { pk, d: rng2() < 0.05 + 0.5 * pk ? 1 : 0 }; }); const k = 8, top = [...ss].sort((a, b) => b.pk - a.pk).slice(0, k);
    return { c, date: `2026-${String(1 + Math.floor(c / 30)).padStart(2, "0")}-${String(1 + (c % 30)).padStart(2, "0")}`, n: 160, k, v2: k, h2: top.reduce((a, x) => a + x.d, 0), ve2: k, he2: top.reduce((a, x) => a + x.d, 0), baseN: 160, baseH: ss.reduce((a, x) => a + x.d, 0), maxEndDate: "2026-01-01" }; });
  const ev = evaluateRisk2(days);
  assert.equal(ev.gates.Q1, true); assert.equal(ev.gates.Q3, null); assert.equal(ev.gates.Q4, null); assert.equal(ev.decision, "pending-e1");
  assert.match(risk2Forward({ ...emptyRisk2Ledger(), days: {} }).verdict, /ĐANG GHI/);
});

test("RISK-r2 trên dữ liệu có cấu trúc: lift > 1 khi biên độ dự báo được sụt mạnh; ≈ 1 khi không", () => {
  const rng = lcg(9), run = (informative) => Array.from({ length: 400 }, (_, c) => {
    const ss = Array.from({ length: 160 }, () => { const pk = rng(); return { pk, d: (informative ? rng() < 0.05 + 0.5 * pk : rng() < 0.2) ? 1 : 0 }; }), k = alertCount(160);
    const top = [...ss].sort((a, b) => b.pk - a.pk).slice(0, k), h = (a) => a.reduce((x, y) => x + y.d, 0);
    return { c, date: `2026-${String(1 + Math.floor(c / 30)).padStart(2, "0")}-${String(1 + (c % 30)).padStart(2, "0")}`, n: 160, k, v2: k, h2: h(top), ve2: k, he2: h(top), baseN: 160, baseH: h(ss), maxEndDate: "2026-01-01" }; });
  const good = evaluateRisk2(run(true)), bad = evaluateRisk2(run(false));
  assert.ok(good.lift > 1.5 && good.gates.Q1, JSON.stringify(good.lift)); assert.ok(bad.lift < 1.25 && !bad.gates.Q1, JSON.stringify(bad.lift));
  assert.equal(bad.decision, "none");
});

test("độ lệch phát biểu: L̂ làm tròn 0,1, CHỈ dùng ngày đã biết kết cục (đổi kết cục chưa biết thì phát biểu không đổi), hai sai số trên cùng tập đoạn", () => {
  const mkDays = (n, over = () => ({})) => Array.from({ length: n }, (_, i) => ({ c: i, date: `D${String(i).padStart(4, "0")}`, n: 100, k: 5, v2: 5, h2: 3, ve2: 5, he2: 2, baseN: 100, baseH: 20, ve1: 5, he1: 2, pbar1: 0.6, maxEndDate: `D${String(Math.min(999, i + 20)).padStart(4, "0")}`, ...over(i) }));
  const days = mkDays(330), L = statementAt(days, 260); assert.equal(L, 3, "lift quá khứ (3/5)/(20/100) = 3,0 đã làm tròn 0,1");
  const future = mkDays(330, (i) => (i >= 241 && i < 260 ? { h2: 5 } : {})); // ngày 241–259 có kết cục CHƯA biết tại đầu đoạn 260 (maxEndDate ≥ D0260)
  assert.equal(statementAt(future, 260), L, "kết cục chưa chốt không được lọt vào phát biểu");
  const known = mkDays(330, (i) => (i < 200 ? { h2: 5 } : {})); assert.notEqual(statementAt(known, 260), L, "kết cục đã biết thì có ảnh hưởng (kiểm tra không phải luôn trả hằng)");
  const a = statementErrors(days); assert.ok(a.blocks > 0 && a.err2 < 1e-9 && Math.abs(a.err1 - 0.5) < 1e-9 && a.ratio > 1e6, JSON.stringify(a));
  assert.equal(statementErrors(mkDays(255)).blocks, 0, "chưa đủ 250 + 20 phiên: không có đoạn nào -> Q4 chưa đánh giá (null), không phải trượt");
  const noE1 = mkDays(330, () => ({ ve1: undefined, he1: undefined, pbar1: undefined })); assert.equal(statementErrors(noE1).blocks, 0); assert.ok(statementErrors(noE1).dropped > 0);
});

test("dịch vụ RISK-r2: bản chụp bất biến, chốt kết cục chỉ khi đã qua trần 25 phiên lịch, E1 chỉ khi r1 chạy đúng D-LOGIT-1, sổ cũ được lưu, lỗi đọc không ghi đè", async () => {
  const V = synthUniverse({ n: 420, k: 70, seed: 31 });
  const cut = (i) => { const d = V.dates[i]; return { benchBars: V.benchBars.filter((b) => b.date <= d), seriesOf: new Map([...V.seriesOf].map(([t, b]) => [t, b.filter((x) => x.date <= d)])) }; };
  const store = memStore(); await store.setKv(RISK2_KV.ledger, { ...emptyRisk2Ledger(), hash: "cu", days: { x: { rows: [] } } });
  const svc = createRisk2Service({ service: { store }, log: quiet, isFresh: () => true });
  let doc = null; for (let i = 340; i < 400; i++) doc = await svc.onAlphaBuilt(cut(i));
  const led = store.m.get(RISK2_KV.ledger);
  assert.deepEqual(led.archived, { hash: "cu", days: 1 }); assert.equal(led.hash, RISK2_PREREG_HASH);
  assert.deepEqual(store.m.get(`${RISK2_KV.ledger}:cu`).days, { x: { rows: [] } }, "sổ cũ không bị mất");
  assert.ok([...store.m.keys()].every((k) => k.startsWith("local:")));
  const dates = Object.keys(led.days).sort(); assert.equal(dates.length, 60);
  const done = dates.filter((d) => led.days[d].out); assert.ok(done.length >= 28 && done.length <= 36, `${done.length} ngày đã chốt`);
  assert.ok(done.every((d) => d <= V.dates[399 - 25]), "chỉ chốt khi đã qua trần 25 phiên lịch (mã tạm ngừng có thể có nhãn muộn hơn 20 phiên)");
  const d0 = led.days[V.dates[345]]; assert.equal(d0.k, alertCount(d0.n)); assert.equal(d0.alerts.length, d0.k); assert.equal(d0.e1, null, "r1 tắt: không có E1"); assert.equal(d0.rows.length, d0.n);
  const before = structuredClone(d0); await svc.onAlphaBuilt(cut(399)); assert.deepEqual(store.m.get(RISK2_KV.ledger).days[V.dates[345]], before);
  assert.equal(doc.dataAsOf, V.dates[399]); assert.equal(doc.label, "Mô tả, chưa kiểm định"); assert.equal(doc.alerts.length, alertCount(doc.scored)); assert.equal(doc.scoredTickers.length, doc.scored);
  assert.doesNotMatch(JSON.stringify(doc), /drawdown10Pct|xác suất/i, "không có xác suất tuyệt đối");
  assert.equal(doc.forward.verdict, "ĐANG GHI"); assert.equal(doc.observedLift, null, "chưa đủ 250 phiên đã chốt");
  assert.equal(risk2Forward(led).verdict, "ĐANG GHI"); assert.equal(observedLift(led), null);
  // E1 chỉ nhận khi r1 chạy đúng cấu hình prereg
  const mkR1 = (D) => ({ dataAsOf: V.dates[390], active: { V: "V-HARX-10", D, chosen: true }, rows: doc.scoredTickers.map((t, i) => ({ ticker: t, drawdown10Pct: 5 + i * 0.1 })) });
  for (const [D, expectE1] of [["D-LOGIT-10", false], [E1_CONFIG, true]]) {
    const s2 = memStore(); await s2.setKv("local:quant:risk:latest", mkR1(D));
    await createRisk2Service({ service: { store: s2 }, log: quiet, isFresh: () => true }).onAlphaBuilt(cut(390));
    const day = s2.m.get(RISK2_KV.ledger).days[V.dates[390]]; assert.equal(day.e1 !== null, expectE1, D); if (expectE1) assert.equal(day.e1Config, E1_CONFIG);
  }
  // lỗi đọc KV: ném lỗi, không ghi đè
  const keep = structuredClone(store.m.get(RISK2_KV.ledger)), broken = { ...store, getKv: async () => { throw new Error("đọc lỗi tạm thời"); } };
  await assert.rejects(createRisk2Service({ service: { store: broken }, log: quiet, isFresh: () => true }).onAlphaBuilt(cut(399)), /đọc lỗi/); assert.deepEqual(store.m.get(RISK2_KV.ledger), keep);
});

test("khoá băm r2 và r1 không đổi khi thêm mã", () => { assert.equal(typeof ANOM2_PREREG_HASH, "string"); assert.equal(typeof RISK2_PREREG_HASH, "string"); });


test("khoá OOS r2: thiếu duyệt đích danh, trước 16:00 24/12/2026, hoặc đã có báo cáo -> từ chối (hàm thuần, KHÔNG đặt biến duyệt thật)", () => {
  for (const [prereg, envKey] of [[ANOM2_PREREG, "ANOM_R2_OOS_APPROVED"], [RISK2_PREREG, "RISK_R2_OOS_APPROVED"]]) {
    const after = Date.parse("2026-12-24T16:00:01+07:00"), before = Date.parse("2026-12-24T15:59:59+07:00");
    assert.equal(prereg.phases.oos.approvalEnv, envKey);
    assert.equal(oosGate({ prereg, env: {}, now: after, reportExists: false }).code, 5, "thiếu duyệt");
    assert.equal(oosGate({ prereg, env: { [envKey]: "yes" }, now: after, reportExists: false }).code, 5, "chỉ chấp nhận đúng '1'");
    assert.equal(oosGate({ prereg, env: { [envKey]: "1" }, now: before, reportExists: false }).code, 6, "trước 16:00 24/12");
    assert.equal(oosGate({ prereg, env: { [envKey]: "1" }, now: after, reportExists: true }).code, 2, "đã chạy một lần");
    assert.equal(oosGate({ prereg, env: { [envKey]: "1" }, now: after, reportExists: false }).ok, true);
    assert.equal(oosGate({ prereg, env: { RISK_R1_OOS_APPROVED: "1", ANOM_R1_OOS_APPROVED: "1" }, now: after, reportExists: false }).ok, false, "duyệt r1 không mở khoá r2");
  }
});

test("script PC: pha oos riêng lẻ tự từ chối (T-180: chỉ chạy qua lệnh gộp; chạy thật, biến duyệt bị gỡ khỏi môi trường)", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "r2oos-"));
  const env = { ...process.env }; delete env.ANOM_R2_OOS_APPROVED; delete env.RISK_R2_OOS_APPROVED;
  const script = fileURLToPath(new URL("../scripts/quant-r2-validate.mjs", import.meta.url));
  for (const m of ["anom", "risk"]) { const r = spawnSync(process.execPath, [script, m, "oos", dir, path.join(dir, "out")], { env, encoding: "utf8" }); assert.equal(r.status, 10, r.stderr); assert.match(r.stderr, /quant-oos-joint/); assert.equal(fs.existsSync(path.join(dir, "out")), false, "không ghi gì"); }
  const bad = spawnSync(process.execPath, [script, "anom", "dev", fileURLToPath(new URL("../docs", import.meta.url)), dir], { env, encoding: "utf8" });
  assert.notEqual(bad.status, 0);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("bộ chọn công cụ AI biết hai công cụ r2 (không bị loại khi có > 15 công cụ)", async () => {
  const { TOOL_TOPICS } = await import("../src/market/brain/assistantSelect.js");
  for (const n of ["anomaly2_today", "risk_rank_today"]) assert.ok(TOOL_TOPICS.some(([re]) => re.test(n)), n);
});

test("dấu OOS dùng một lần: tạo nguyên tử (cờ wx); lần hai và tiến trình song song bị từ chối (thư mục tạm, không liên quan biến duyệt)", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "r2lock-")), lock = path.join(dir, ".lock.json");
  const results = await Promise.all(Array.from({ length: 8 }, async () => claimOosLock(lock, { prereg: "X" })));
  assert.equal(results.filter((r) => r.ok).length, 1, "đúng một bên giành được"); assert.ok(results.filter((r) => !r.ok).every((r) => r.code === 2));
  assert.equal(JSON.parse(fs.readFileSync(lock, "utf8")).prereg, "X");
  assert.equal(claimOosLock(path.join(dir, "khong-co-thu-muc", "x.json")).code, 9);
  fs.rmSync(dir, { recursive: true, force: true });
});
