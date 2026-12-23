// ANOM-r1 G2: z-score bền không nhìn tương lai, kết cục chỉ dùng t+1..t+5, cổng A1, dịch vụ Gateway, script có khoá OOS (docs/quant-models/11_PREREG_ANOM-r1.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { anomPhase, buildAnomPanel, evaluateAnom, measureSeries, outcomeAt, robustZ, scoreAt, wilson } from "../src/market/quant/anomaly.js";
import { ANOM_PREREG_HASH } from "../src/market/quant/anomDefs.js";
import { ANOM_KV, anomForward, createAnomService, emptyAnomLedger } from "../src/market/quant/anomService.js";
import { businessDays, garchBars, lcg, writeSynthData } from "./helpers/quantSynth.js";

test("khoá băm prereg ANOM-r1", () => { assert.equal(ANOM_PREREG_HASH, "c0c10699f14b6740"); });

test("z bền khớp tính tay; MAD = 0 hoặc thiếu dữ liệu -> null; Wilson khớp số tra bảng", () => {
  const ref = Array.from({ length: 60 }, (_, i) => (i % 5) + 1); // trung vị 3, MAD 1
  assert.ok(Math.abs(robustZ(9, ref) - 6 / 1.4826) < 1e-12);
  assert.equal(robustZ(9, new Array(60).fill(2)), null);
  assert.equal(robustZ(9, ref.slice(0, 30)), null);
  const w = wilson(5, 10);
  assert.ok(Math.abs(w[0] - 0.2366) < 1e-3 && Math.abs(w[1] - 0.7634) < 1e-3);
});

/** Universe giả có "bất thường thật": ngày sốc biên độ + khoảng trống mở cửa (khối lượng chỉ tăng nhẹ), 5 phiên sau biến động gấp 3 lần. */
function plantedUniverse({ n = 700, k = 40, seed = 3, shockP = 0.012 } = {}) {
  const dates = businessDays(n), u = lcg(seed);
  const benchBars = garchBars(dates, { seed, omega: 1e-6, p0: 1000, value: 1e13 }).bars;
  const seriesOf = new Map(), shocks = new Map();
  for (let j = 0; j < k; j++) {
    const base = garchBars(dates, { seed: seed * 1000 + j, omega: 1.5e-6, alpha: 0.03, beta: 0.95 }).bars;
    const bars = [], sh = new Set(); let close = base[0].close, boost = 0;
    for (let i = 0; i < n; i++) {
      const b = base[i], r = i ? Math.log(b.close / base[i - 1].close) : 0;
      const isShock = i > 80 && u() < shockP;
      const m = boost > 0 ? 3 : 1; if (boost > 0) boost--;
      const open = close * (isShock ? Math.exp(u() < 0.5 ? -0.04 : 0.04) : 1); close = close * Math.exp(r * m);
      const hl = Math.log(b.high / b.low) * (isShock ? 4 : 1);
      bars.push({ date: b.date, open, close, high: Math.max(open, close) * Math.exp(hl / 2), low: Math.min(open, close) * Math.exp(-hl / 2), value: b.value * (isShock ? 1.5 : 1), volume: b.volume * (isShock ? 1.5 : 1) });
      if (isShock) { sh.add(b.date); boost = 5; }
    }
    seriesOf.set(`P${String(j).padStart(2, "0")}`, bars); shocks.set(`P${String(j).padStart(2, "0")}`, sh);
  }
  return { dates, benchBars, seriesOf, shocks };
}
const U = plantedUniverse();
const P = buildAnomPanel(U);

test("đổi mọi nến sau t không đổi điểm tại t; kết cục chỉ dùng t+1..t+5", () => {
  const cut = U.dates[400];
  const shake = (bars) => bars.map((b) => (b.date > cut ? { ...b, close: b.close * 3, open: b.open * 0.2, volume: b.volume * 50, high: b.high * 4 } : b));
  const alt = buildAnomPanel({ benchBars: shake(U.benchBars), seriesOf: new Map([...U.seriesOf].map(([t, b]) => [t, shake(b)])) }, { toDate: cut });
  const A = new Map(alt.samples.map((s) => [`${s.date}|${s.ticker}`, s]));
  const before = P.samples.filter((s) => s.date <= cut);
  assert.ok(before.length > 5000);
  for (const s of before) { const o = A.get(`${s.date}|${s.ticker}`); assert.ok(o); assert.equal(o.score, s.score); assert.deepEqual(o.z, s.z); assert.equal(o.flag, s.flag); }
  const bars = U.seriesOf.get("P03"), bench = new Map(U.benchBars.map((b) => [b.date, b.close])), calOf = new Map(U.dates.map((d, i) => [d, i]));
  const m = measureSeries(bars, bench), e = 300, y0 = outcomeAt(m, e, calOf, e);
  const m6 = measureSeries(bars.map((b, i) => (i === e + 6 ? { ...b, close: b.close * 2 } : b)), bench);
  assert.deepEqual(outcomeAt(m6, e, calOf, e), y0);
  const m5 = measureSeries(bars.map((b, i) => (i >= e + 5 ? { ...b, close: b.close * 1.5 } : b)), bench);
  assert.equal(outcomeAt(m5, e, calOf, e).hit, 1);
  assert.deepEqual(scoreAt(m6, e), scoreAt(m, e));
});

test("cú sốc cài sẵn bị gắn cờ; cổng A1 đạt trên dữ liệu có bất thường thật, không đạt trên GARCH thuần", () => {
  const flagged = P.samples.filter((s) => s.flag);
  const caught = flagged.filter((s) => U.shocks.get(s.ticker).has(s.date)).length;
  const planted = [...U.shocks.values()].reduce((a, x) => a + x.size, 0);
  assert.ok(caught / planted > 0.7, `bắt ${caught}/${planted}`);
  const ev = evaluateAnom(P.samples);
  assert.ok(ev.candidate.flags >= 300, `${ev.candidate.flags} cờ`);
  assert.ok(ev.candidate.ratio > 1.3, JSON.stringify(ev.candidate));
  assert.equal(ev.gates.A1, true, JSON.stringify(ev));
  // không có bất thường thật: cờ không báo trước biến động hơn ngày thường
  const pure = buildAnomPanel(plantedUniverse({ shockP: 0, seed: 5 }));
  const ep = evaluateAnom(pure.samples);
  assert.equal(ep.gates.A1, false, JSON.stringify(ep.candidate));
  assert.ok(anomPhase(P.samples, "dev").every((s) => s.y.endDate <= "2024-12-31" && s.date >= "2022-07-01"));
});

test("dịch vụ Gateway: cờ hôm nay, sổ tiến chỉ thêm ngày đã chốt kết cục (mỗi ngày một lần), KV local:, đổi băm thì lưu trữ sổ cũ", async () => {
  const m = new Map(), store = { getKv: async (k) => (m.has(k) ? { value: structuredClone(m.get(k)) } : null), setKv: async (k, v) => { m.set(k, structuredClone(v)); } };
  await store.setKv(ANOM_KV.ledger, { ...emptyAnomLedger(), hash: "cu", days: [{ date: "x", v: [] }] });
  const svc = createAnomService({ service: { store }, log: { info() {} } });
  const cut = (i) => { const d = U.dates[i]; return { benchBars: U.benchBars.filter((b) => b.date <= d), seriesOf: new Map([...U.seriesOf].map(([t, b]) => [t, b.filter((x) => x.date <= d)])) }; };
  let doc = null;
  for (let i = 500; i < 540; i++) doc = await svc.onAlphaBuilt(cut(i));
  await svc.onAlphaBuilt(cut(539));
  const led = m.get(ANOM_KV.ledger);
  assert.deepEqual(led.archived, { hash: "cu", days: 1 });
  assert.equal(led.startedAt, U.dates[500]);
  assert.equal(led.days.length, 539 - 8 - 500 + 1, "ngày từ khi bắt đầu tới phiên đã qua đủ 8 phiên lịch");
  assert.equal(new Set(led.days.map((d) => d.date)).size, led.days.length);
  assert.ok([...m.keys()].every((k) => k.startsWith("local:")));
  assert.equal(doc.dataAsOf, U.dates[539]);
  assert.ok(doc.flags.every((f) => f.score >= 4));
  // T-177: bản ghi lưu danh sách mã ĐÃ CHẤM (để công cụ AI phân biệt "không có cờ" với "không được chấm"), có thứ tự, không trùng, chứa mọi mã có cờ.
  assert.equal(doc.scoredTickers.length, doc.scored); assert.deepEqual(doc.scoredTickers, [...new Set(doc.scoredTickers)].sort());
  assert.ok(doc.flags.every((f) => doc.scoredTickers.includes(f.ticker)));
  assert.equal(anomForward(led).verdict, "ĐANG GHI");
});

const SCRIPT = fileURLToPath(new URL("../scripts/anom-r1-validate.mjs", import.meta.url));
test("script: dev ghi báo cáo; pha oos riêng lẻ bị từ chối (chỉ chạy qua lệnh gộp cùng ANOM-r2)", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "anom-r1-")), out = fs.mkdtempSync(path.join(os.tmpdir(), "anom-r1-out-"));
  writeSynthData(dir, { n: 1300, k: 8, seed: 2 });
  const env = (ok) => ({ ...process.env, ANOM_R1_OOS_APPROVED: ok ? "1" : "" });
  const dev = spawnSync(process.execPath, [SCRIPT, "dev", dir, out], { encoding: "utf8", env: env(false) });
  assert.equal(dev.status, 0, dev.stderr);
  const rep = JSON.parse(fs.readFileSync(path.join(out, "anom-r1-dev-report.json"), "utf8"));
  assert.equal(rep.prereg, "ANOM-r1"); assert.ok(rep.window.to <= "2024-12-31"); assert.match(rep.verdict, /chỉ mô tả/);
  // T-180: không có dấu uỷ quyền của lệnh gộp -> từ chối, không ghi gì. Không đặt biến duyệt trong test này.
  const locked = spawnSync(process.execPath, [SCRIPT, "oos", dir, out], { encoding: "utf8", env: env(false) });
  assert.equal(locked.status, 10); assert.match(locked.stderr, /quant-oos-joint/);
  assert.ok(!fs.existsSync(path.join(out, "anom-r1-oos-report.json")));
});
