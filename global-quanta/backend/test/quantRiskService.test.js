// Kế hoạch 0 đồng G3: dịch vụ Gateway RISK-r1 trên dữ liệu giả — huấn luyện lại tối đa mỗi 7 ngày, dự báo mỗi phiên, sổ tiến chấm khi đủ nhãn,
// KV chỉ trên volume (khoá local:), nối hook sau Top 20 không đổi Radar.
import { test } from "node:test";
import assert from "node:assert/strict";
import { RISK_KV, activeConfigs, chainAfterBuild, createRiskService, emptyLedger, evidenceLabel, forwardGates, publicRow, trainOperational } from "../src/market/quant/riskService.js";
import { buildPanel } from "../src/market/quant/riskFeatures.js";
import { FALLBACK } from "../src/market/quant/riskStatus.js";
import { RISK_LABEL, RISK_PREREG_HASH } from "../src/market/quant/riskDefs.js";
import { featureGate, readFeatureFlags } from "../src/market/featureFlags.js";
import { synthUniverse } from "./helpers/quantSynth.js";

const memStore = () => { const m = new Map(); return { m, getKv: async (k) => (m.has(k) ? { value: structuredClone(m.get(k)) } : null), setKv: async (k, v) => { m.set(k, structuredClone(v)); } }; };
const quiet = { info() {}, warn() {} };
// ~15 tháng như cửa sổ alpha (historyDays 460 ≈ 310 phiên), rồi chạy từng phiên tiếp theo
const U = synthUniverse({ n: 420, k: 70, seed: 31 });
const upTo = (i) => { const d = U.dates[i]; return { benchBars: U.benchBars.filter((b) => b.date <= d), seriesOf: new Map([...U.seriesOf].map(([t, b]) => [t, b.filter((x) => x.date <= d)])) }; };

test("công tắc FEATURE_QUANT_RISK mặc định tắt; route bị chặn 404 khi tắt", () => {
  assert.equal(readFeatureFlags({}).quantRisk, false);
  assert.equal(readFeatureFlags({ FEATURE_QUANT_RISK: "1" }).quantRisk, true);
  assert.equal(featureGate(readFeatureFlags({}), "quantRisk").status, 404);
  assert.equal(featureGate(readFeatureFlags({ FEATURE_QUANT_RISK: "on" }), "quantRisk"), null);
});

test("chainAfterBuild: không hook -> null; một hook -> đúng hook đó (Radar y như trước); nhiều hook -> lỗi hook này không chặn hook kia", async () => {
  assert.equal(chainAfterBuild([["radar", null], ["quant-risk", undefined]]), null);
  const radar = async () => "r";
  assert.equal(chainAfterBuild([["radar", radar], ["quant-risk", null]]), radar);
  const seen = [];
  const both = chainAfterBuild([["radar", async () => { throw new Error("hỏng"); }], ["quant-risk", async (a) => { seen.push(a.x); }]], quiet);
  await both({ x: 1 });
  assert.deepEqual(seen, [1]);
});

test("huấn luyện vận hành: cấu hình mặc định khi chưa chọn trên DEV, có khoảng 80%, nhãn Mô tả", () => {
  const notChosen = { selected: { V: null, D: null } };
  assert.deepEqual(activeConfigs(notChosen), { V: FALLBACK.V, D: FALLBACK.D, chosen: false });
  // DEV 22/12/2026 đã chọn λ (02_DEV_KET_QUA.md): Gateway dùng đúng cấu hình đó.
  assert.deepEqual(activeConfigs(), { V: "V-HARX-100", D: "D-LOGIT-1", chosen: true });
  const m = trainOperational(buildPanel(upTo(330)), activeConfigs(notChosen));
  assert.ok(m && m.models[FALLBACK.V] && m.models[FALLBACK.D] && m.models["V-HAR"] && m.models["D-BASE"]);
  assert.ok(m.q[FALLBACK.V] > 0, "q conformal");
  assert.equal(m.hash, RISK_PREREG_HASH);
  assert.equal(JSON.stringify(JSON.parse(JSON.stringify(m))), JSON.stringify(m), "lưu KV dạng JSON được");
  assert.equal(evidenceLabel(), RISK_LABEL);
});

test("dịch vụ: dự báo mỗi phiên, huấn luyện lại sau 7 ngày, sổ tiến chấm khi đủ 25 phiên lịch, KV chỉ khoá local:", async () => {
  const store = memStore();
  let clock = Date.parse("2023-06-01T09:10:00Z");
  const svc = createRiskService({ service: { store }, now: () => clock, log: quiet });
  const trained = [];
  let doc = null;
  for (let i = 330; i < 400; i++) {
    clock += 86_400_000;
    doc = await svc.onAlphaBuilt(upTo(i));
    trained.push(store.m.get(RISK_KV.model).trainedAt);
  }
  assert.ok([...store.m.keys()].every((k) => k.startsWith("local:")), "không ghi KV sao chép sang Supabase");
  const retrains = new Set(trained).size;
  assert.ok(retrains >= 9 && retrains <= 11, `${retrains} lần huấn luyện cho 70 ngày`);
  assert.equal(doc.dataAsOf, U.dates[399]);
  assert.ok(doc.rows.length >= 20, `${doc.rows.length} mã`);
  const r = doc.rows[0];
  assert.ok(r.volForecastPct > 0 && r.drawdown10Pct >= 0 && r.drawdown10Pct <= 100 && Array.isArray(r.volRange80Pct));
  assert.equal(doc.label, RISK_LABEL);
  const led = store.m.get(RISK_KV.ledger);
  assert.equal(led.days.length, 70 - 25, "ngày đã chấm = số ngày đã qua đủ 25 phiên");
  assert.ok(Object.keys(led.pending).length === 25);
  assert.ok(led.days.every((d) => d.n > 0 && d.nD > 0));
  assert.equal(doc.forward.verdict, "ĐANG GHI", "chưa đủ 60 phiên");
  // ghi một lần mỗi ngày: chạy lại cùng ngày không thêm bản ghi
  await svc.onAlphaBuilt(upTo(399));
  assert.equal(Object.keys(store.m.get(RISK_KV.ledger).pending).length, 25);
  const f = await svc.forecast(doc.rows[0].ticker);
  assert.equal(f.row.ticker, doc.rows[0].ticker);
  assert.equal((await svc.forecast("KHONGCO")).row, null);
  const card = await svc.modelCard();
  assert.equal(card.active.chosenOnDev, true);
  assert.deepEqual([card.active.vol, card.active.drawdown], ["V-HARX-100", "D-LOGIT-1"]);
  assert.match(card.validation.oos, /chưa chạy/);
  assert.ok(card.limits.some((x) => /thiên lệch sống sót/.test(x)));
});

test("sổ tiến: ≥ 60 phiên đã chấm mới có phán quyết", () => {
  const day = (i, good) => ({ date: `2025-01-${String(i).padStart(2, "0")}`, n: 100, q: good ? [10, 12, 13, 15] : [12, 12, 12, 12], cov: [80, 100], nD: 100, b: good ? [6, 9] : [9, 9] });
  const few = { ...emptyLedger(), days: Array.from({ length: 30 }, (_, i) => day(i + 1, true)), pairs: {} };
  assert.equal(forwardGates(few).verdict, "ĐANG GHI");
  const many = { ...emptyLedger(), days: Array.from({ length: 70 }, (_, i) => ({ ...day(i + 1, true), q: [10 + (i % 3) * 0.1, 12, 13, 15] })), pairs: {} };
  const g = forwardGates(many);
  assert.equal(g.sessions, 70);
  assert.equal(g.gates.V1, true);
  assert.equal(g.gates.D1, false, "thiếu cặp (p, y) cho ECE / AUC -> không đạt D1");
  assert.equal(g.verdict, "KHÔNG ĐẠT");
  assert.equal(publicRow({ ticker: "AAA", regime: "UPTREND", h: 0.0004, yhat: Math.log(0.02), lo: Math.log(0.015), hi: Math.log(0.027), hHar: 0.0004, hEwma: 0.0004, hRv22: 0.0004, p: 0.1234, pBase: 0.1 }).volForecastPct, 31.6);
});

test("sổ tiến của băm prereg khác được lưu trữ, sổ mới bắt đầu lại", async () => {
  const store = memStore();
  await store.setKv(RISK_KV.ledger, { ...emptyLedger(), hash: "cu", days: [{ date: "2024-01-02" }] });
  const svc = createRiskService({ service: { store }, now: () => Date.parse("2023-06-01T09:10:00Z"), log: quiet });
  await svc.onAlphaBuilt(upTo(340));
  const led = store.m.get(RISK_KV.ledger);
  assert.equal(led.hash, RISK_PREREG_HASH);
  assert.deepEqual(led.archived, { hash: "cu", days: 1 });
  assert.equal(led.days.length, 0);
});
