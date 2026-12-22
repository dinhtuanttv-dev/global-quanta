// RANK-r1 G4: đặc trưng cắt ngang không nhìn tương lai, nhãn 20 phiên, tín hiệu cài sẵn được bắt, sổ tiến Gateway, script có khoá OOS
// (docs/quant-models/21_PREREG_RANK-r1.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { prepareAlpha } from "../src/market/alpha/factors.js";
import { createCache, crossSection, evaluateRank, exportModel, firstDecision, labelRows, selectLambda, simulateRank, srVarianceOf } from "../src/market/quant/rank.js";
import { RANK, RANK_PREREG_HASH } from "../src/market/quant/rankDefs.js";
import { RANK_KV, createRankService } from "../src/market/quant/rankService.js";
import { businessDays, garchBars, lcg, writeSynthData } from "./helpers/quantSynth.js";

test("khoá băm prereg RANK-r1", () => { assert.equal(RANK_PREREG_HASH, "5ff0d031d87fbd54"); });

/** Universe giả có tín hiệu thật: mỗi mã có độ trôi riêng ổn định (mã thắng tiếp tục thắng) -> mom63 báo trước lợi suất. */
function signalUniverse({ n = 900, k = 140, seed = 4, strength = 0.0012 } = {}) {
  const dates = businessDays(n), u = lcg(seed);
  const benchBars = garchBars(dates, { seed, omega: 1e-6, p0: 1000, value: 1e13 }).bars;
  const seriesOf = new Map(), sectorOf = new Map();
  for (let j = 0; j < k; j++) {
    const t = `R${String(j).padStart(3, "0")}`;
    seriesOf.set(t, garchBars(dates, { seed: seed * 1000 + j, omega: 2e-6, alpha: 0.05, beta: 0.9, value: 9e9, drift: (u() - 0.5) * 2 * strength }).bars);
    sectorOf.set(t, `S${j % 10}`);
  }
  return { dates, benchBars, seriesOf, sectorOf };
}
const S = signalUniverse();
const data = prepareAlpha(S);

test("đặc trưng tại ce không đổi khi đổi dữ liệu sau ce; phân vị cắt ngang trong (−0,5; 0,5); nhãn = lợi suất ce+1 -> ce+21 so trung vị", () => {
  const ce = 400, cut = data.cal.dates[ce];
  const shaken = prepareAlpha({ ...S, benchBars: S.benchBars.map((b) => (b.date > cut ? { ...b, close: b.close * 2 } : b)), seriesOf: new Map([...S.seriesOf].map(([t, bars]) => [t, bars.map((b) => (b.date > cut ? { ...b, close: b.close * 3, high: b.high * 3, low: b.low, value: b.value * 9 } : b))])) });
  const a = crossSection(data, ce), b = crossSection(shaken, ce);
  assert.ok(a.length >= 100, `${a.length} mã`);
  assert.deepEqual(b.map((r) => [r.ticker, r.x]), a.map((r) => [r.ticker, r.x]));
  assert.ok(a.every((r) => r.x.length === RANK.features.length && r.x.every((v) => v > -0.5 && v < 0.5)));
  const L = labelRows(data, ce, a);
  const it = data.items.find((x) => x.ticker === L[0].ticker);
  const e1 = it.pos.get(ce + 1), e2 = it.pos.get(ce + 21);
  assert.ok(Math.abs(L[0].ret - Math.log(it.c[e2] / it.c[e1])) < 1e-12);
  assert.equal(L.filter((r) => r.y === 1).length, Math.floor(L.length / 2));
  assert.equal(labelRows(data, data.cal.dates.length - 10, a), null, "chưa đủ 21 phiên -> null");
});

test("tín hiệu cài sẵn: IC > 0 và danh mục R thắng universe trên DEV; dữ liệu không tín hiệu thì IC quanh 0", () => {
  const ce0 = firstDecision(data), last = data.cal.dates.length - 1, cache = createCache(data);
  const grid = []; for (let c = ce0; c + 1 + RANK.horizon <= last; c += 20) grid.push(c);
  const p1 = simulateRank(data, grid, { c0: ce0, cache, placeboPaths: 20 });
  assert.ok(p1.windows.length >= 15, `${p1.windows.length} kỳ`);
  const sel = selectLambda(p1.windows);
  assert.ok(sel.ic > 0.05, `IC ${sel.ic}`);
  const ev = evaluateRank(p1.windows, { phase: "oos", lambda: sel.lambda });
  assert.ok(ev.gates.G2.mean > 0, JSON.stringify(ev.gates.G2));
  assert.ok(srVarianceOf(p1.windows) >= 0);
  const flat = prepareAlpha(signalUniverse({ strength: 0, seed: 6 }));
  const c0f = firstDecision(flat), gridF = []; for (let c = c0f; c + 21 <= flat.cal.dates.length - 1; c += 20) gridF.push(c);
  const pf = simulateRank(flat, gridF, { c0: c0f, placeboPaths: 20 });
  assert.ok(Math.abs(selectLambda(pf.windows).ic) < 0.06, `IC không tín hiệu ${selectLambda(pf.windows).ic}`);
});

test("sổ tiến Gateway: chưa có hệ số -> chỉ báo trạng thái; có hệ số -> ghi kỳ mỗi 20 phiên, chấm khi đủ 21 phiên, KV local:", async () => {
  const mk = () => { const m = new Map(); return { m, store: { getKv: async (k) => (m.has(k) ? { value: structuredClone(m.get(k)) } : null), setKv: async (k, v) => { m.set(k, structuredClone(v)); } } }; };
  const a = mk();
  const none = await createRankService({ service: { store: a.store }, model: null, log: { info() {} } }).onAlphaBuilt({ data });
  assert.match(none.status, /chưa có hệ số/); assert.deepEqual(none.rows, []);
  const model = { hash: RANK_PREREG_HASH, ...exportModel(prepareAlpha({ ...S, benchBars: S.benchBars.slice(0, 600), seriesOf: new Map([...S.seriesOf].map(([t, b]) => [t, b.slice(0, 600)])) }), { lambda: 10, c0: 300, srVariance: 0.01 }) };
  assert.ok(model.w?.length === RANK.features.length + 1);
  const b = mk(), svc = createRankService({ service: { store: b.store }, model, log: { info() {} } });
  const cut = (i) => prepareAlpha({ ...S, benchBars: S.benchBars.slice(0, i + 1), seriesOf: new Map([...S.seriesOf].map(([t, x]) => [t, x.slice(0, i + 1)])) });
  let doc = null;
  for (let i = 600; i <= 690; i += 5) doc = await svc.onAlphaBuilt({ data: cut(i) });
  const led = b.m.get(RANK_KV.ledger);
  assert.ok([...b.m.keys()].every((k) => k.startsWith("local:")));
  assert.equal(led.records.length, 5, "kỳ ở phiên 600, 620, 640, 660, 680");
  assert.ok(led.records.every((r) => r.R.length === 20 && r.R.every((t) => r.uni.some((u) => u[0] === t))));
  assert.equal(led.windows.length, 4, "kỳ 600–660 đã đủ 21 phiên tới phiên 690");
  assert.ok(led.windows.every((w) => Number.isFinite(w.R[10].net) && Number.isFinite(w.placebo) && Number.isFinite(w.mom.net)));
  assert.equal(doc.forward.verdict, "ĐANG GHI");
  assert.equal(doc.top.length, 30); assert.equal(doc.label, "Mô tả, chưa kiểm định");
  const bad = await createRankService({ service: { store: mk().store }, model: { ...model, hash: "khac" }, log: { info() {} } }).onAlphaBuilt({ data });
  assert.match(bad.status, /không khớp băm/);
});

const SCRIPT = fileURLToPath(new URL("../scripts/rank-r1-validate.mjs", import.meta.url));
test("script: dev chọn λ, ghi báo cáo + hệ số đóng băng; OOS khoá khi chưa duyệt và chỉ chạy một lần", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rank-r1-")), out = fs.mkdtempSync(path.join(os.tmpdir(), "rank-r1-out-"));
  writeSynthData(dir, { n: 1300, k: 120, seed: 8, value: 9e9 });
  const env = (ok) => ({ ...process.env, RANK_R1_OOS_APPROVED: ok ? "1" : "" });
  const dev = spawnSync(process.execPath, [SCRIPT, "dev", dir, out], { encoding: "utf8", env: env(false) });
  assert.equal(dev.status, 0, dev.stderr);
  const rep = JSON.parse(fs.readFileSync(path.join(out, "rank-r1-dev-report.json"), "utf8"));
  assert.ok(RANK.lambdas.includes(rep.selected.lambda)); assert.match(rep.verdict, /chỉ mô tả/);
  assert.ok(rep.windows >= 10, `${rep.windows} kỳ DEV`); assert.ok(rep.lastDecision <= "2024-12-31");
  const model = JSON.parse(fs.readFileSync(path.join(out, "rank-r1-model.json"), "utf8"));
  assert.equal(model.hash, RANK_PREREG_HASH); assert.equal(model.w.length, RANK.features.length + 1);
  assert.equal(spawnSync(process.execPath, [SCRIPT, "oos", dir, out], { encoding: "utf8", env: env(false) }).status, 5);
  const oos = spawnSync(process.execPath, [SCRIPT, "oos", dir, out], { encoding: "utf8", env: env(true) });
  assert.equal(oos.status, 0, oos.stderr);
  const o = JSON.parse(fs.readFileSync(path.join(out, "rank-r1-oos-report.json"), "utf8"));
  assert.equal(o.selected.lambda, rep.selected.lambda); assert.ok(o.firstDecision >= "2025-01-02");
  assert.equal(spawnSync(process.execPath, [SCRIPT, "oos", dir, out], { encoding: "utf8", env: env(true) }).status, 2);
});
