// RISK-r1 G1: mô hình, độ đo và walk-forward trên dữ liệu giả lập (không mạng). docs/quant-models/01_PREREG_RISK-r1.md §4–7.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bssBootstrap, conformalQ, dmTest, downProb, fitDown, fitHar, fitRidge, linPredict, neweyWest, normCdf, qlike, varFromLog } from "../src/market/quant/riskModels.js";
import { fitAll, phaseSamples, scoreDown, scoreVol, selectOnDev, trainingSet, walkForward } from "../src/market/quant/riskWalk.js";
import { buildPanel } from "../src/market/quant/riskFeatures.js";
import { WALK } from "../src/market/quant/riskDefs.js";
import { gauss, lcg, synthUniverse } from "./helpers/quantSynth.js";

test("HAR (OLS) khớp hệ số tính tay trên dữ liệu tuyến tính không nhiễu", () => {
  const u = lcg(3), X = [], y = [];
  for (let i = 0; i < 400; i++) { const x = [u() * 2 - 5, u() * 2 - 5, u() * 2 - 5, 0, 0, 0, 0, 0, 0]; X.push(x); y.push(0.5 + 0.2 * x[0] + 0.3 * x[1] + 0.4 * x[2]); }
  const m = fitHar(X, y);
  // hệ số trên thang gốc = w_j / sd_j
  const raw = m.w.slice(1).map((w, j) => w / m.sd[j]);
  raw.forEach((b, j) => assert.ok(Math.abs(b - [0.2, 0.3, 0.4][j]) < 1e-9, `${j}: ${b}`));
  assert.ok(Math.abs(linPredict(m, [-4, -4, -4]) - (0.5 - 0.8 - 1.2 - 1.6)) < 1e-9);
  assert.ok(m.s2 < 1e-18);
});

test("ridge: λ lớn co hệ số, không phạt chặn", () => {
  const u = lcg(5), z = gauss(u), X = [], y = [];
  for (let i = 0; i < 300; i++) { const x = Array.from({ length: 9 }, () => z()); X.push(x); y.push(2 + x[0] - x[4] + 0.3 * z()); }
  const cols = [...Array(9).keys()];
  const norm = (m) => Math.hypot(...m.w.slice(1));
  const a = fitRidge(X, y, { cols, lambda: 0.1 }), b = fitRidge(X, y, { cols, lambda: 100 });
  assert.ok(norm(b) < norm(a));
  assert.ok(Math.abs(a.w[0] - b.w[0]) < 1e-9, "chặn = trung bình y, không bị co");
  assert.ok(Math.abs(varFromLog(-4, 0.1) - Math.exp(-8 + 0.2)) < 1e-15);
});

test("QLIKE = 0 khi dự báo đúng, dương khi lệch; Φ chuẩn", () => {
  assert.equal(qlike(0.01, 0.01), 0);
  assert.ok(qlike(0.01, 0.02) > 0 && qlike(0.01, 0.005) > 0);
  assert.ok(Math.abs(normCdf(0) - 0.5) < 1e-7);
  assert.ok(Math.abs(normCdf(1.6448536) - 0.95) < 1e-6);
  assert.ok(Math.abs(normCdf(-1.959964) - 0.025) < 1e-6);
});

test("Diebold–Mariano: p ≈ đều khi hai dự báo tốt như nhau, p nhỏ khi ứng viên tốt hơn", () => {
  const u = lcg(17), z = gauss(u), ps = [], psB = [];
  for (let k = 0; k < 400; k++) {
    // chênh lệch có tự tương quan (MA(19), như nhãn 20 phiên chồng nhau), kỳ vọng 0
    const e = Array.from({ length: 520 }, () => z()), d = [];
    for (let t = 19; t < e.length; t++) { let s = 0; for (let j = 0; j < 20; j++) s += e[t - j]; d.push(s / 20); }
    ps.push(dmTest(d).p); psB.push(dmTest(d, { kernel: "bartlett", lag: 20, hln: false }).p);
  }
  const rej = ps.filter((p) => p < 0.05).length / ps.length, mean = ps.reduce((a, b) => a + b, 0) / ps.length;
  assert.ok(rej > 0.02 && rej < 0.09, `tỷ lệ bác bỏ ${rej}`);
  // lý do prereg không dùng Bartlett 20: cùng chuỗi, bác bỏ quá nhiều
  const rejB = psB.filter((p) => p < 0.05).length / psB.length;
  assert.ok(rejB > rej, `Bartlett ${rejB} vs chữ nhật + HLN ${rej}`);
  assert.ok(mean > 0.4 && mean < 0.6, `p trung bình ${mean}`);
  const better = Array.from({ length: 300 }, () => z() - 0.5);
  assert.ok(dmTest(better).p < 0.001);
  assert.ok(neweyWest([1, 1, 1, 1], 2) === 0);
});

test("conformal: phần tử ⌈(n+1)(1−α)⌉; bootstrap Brier skill > 0 khi ứng viên tốt hơn hẳn", () => {
  assert.equal(conformalQ([1, 2, 3, 4, 5, 6, 7, 8, 9], 0.2), 8);
  const days = Array.from({ length: 200 }, (_, i) => ({ cand: 1 + (i % 3) * 0.1, base: 2 }));
  const ci = bssBootstrap(days, { block: 20, reps: 300, seed: 1 });
  assert.ok(ci[0] > 0.4 && ci[1] < 0.6, `${ci}`);
});

test("logistic L2 + isotonic: tách được lớp, xác suất hiệu chỉnh nằm trong [0, 1]", () => {
  const u = lcg(9), z = gauss(u), S = [];
  for (let c = 0; c < 200; c++) for (let k = 0; k < 30; k++) {
    const x = Array.from({ length: 9 }, () => z());
    S.push({ c, x, regime: "SIDEWAY", y: { d: u() < 1 / (1 + Math.exp(-(1.5 * x[2] - 2))) ? 1 : 0 } });
  }
  const m = fitDown(S, 10);
  assert.ok(m && m.nFit > 0 && m.nCal > 0);
  const hi = downProb(m, [0, 0, 3, 0, 0, 0, 0, 0, 0]), lo = downProb(m, [0, 0, -3, 0, 0, 0, 0, 0, 0]);
  assert.ok(hi > 0.6 && lo < 0.05 && hi <= 1 && lo >= 0, `${hi} ${lo}`);
  assert.equal(JSON.parse(JSON.stringify(m)).iso.xs.length, m.iso.xs.length, "mô hình lưu được dạng JSON (KV của Gateway)");
});

// --------------------------------------------------------------- walk-forward trên GARCH
const U = synthUniverse({ n: 900, k: 30, seed: 21 });
const P = buildPanel(U);

test("tập huấn luyện tôn trọng purge 20 + embargo 5 và trần mẫu", () => {
  const c = 500, tr = trainingSet(P.samples, c);
  assert.ok(tr.length > 0);
  assert.ok(tr.every((s) => s.c + WALK.purge + WALK.embargo < c && s.y));
  assert.ok(tr.every((s) => s.y.endC < c));
  assert.equal(fitAll(tr.slice(0, 10)), null, "ít mẫu -> không huấn luyện");
});

test("walk-forward: HAR thắng RV22 khi biến động có tính bền; chọn λ trên DEV; chấm cổng chạy được", () => {
  const W = walkForward(P);
  assert.ok(W.refits.filter((r) => r.trained).length >= 20);
  const dev = phaseSamples(P, W.fc, "dev");
  assert.ok(dev.length > 3000);
  const sel = selectOnDev(dev, W.fc);
  assert.match(sel.V, /^V-HARX-/); assert.match(sel.D, /^D-LOGIT-/);
  const vol = scoreVol(dev, W.fc, sel.V);
  assert.ok(vol.qlike["V-HAR"] < vol.qlike["V-RV22"], JSON.stringify(vol.qlike));
  assert.ok(vol.qlike["V-HAR"] < vol.qlike["V-EWMA"] * 1.05, JSON.stringify(vol.qlike));
  assert.ok(vol.coverage.n > 0 && vol.coverage.rate > 0.65 && vol.coverage.rate < 0.92, `bao phủ ${vol.coverage.rate}`);
  const down = scoreDown(dev, W.fc, sel.D);
  assert.ok(down.n > 0 && down.auc > 0.5 && down.ece < 0.1, JSON.stringify(down));
  // mọi dự báo của mẫu ở ngày c chỉ đến từ mô hình huấn luyện trên mẫu có c_mẫu + 25 < mốc (kiểm gián tiếp: mốc đầu tiên không có HAR)
  const first = W.refits[0];
  assert.equal(first.trained, false, "mốc đầu (07/2022) chưa đủ 60 ngày huấn luyện");
});

test("dự báo DEV không đổi khi bảng có thêm dữ liệu sau DEV (OOS không rò ngược vào DEV)", () => {
  const short = buildPanel({ benchBars: U.benchBars.filter((b) => b.date <= "2025-01-31"), seriesOf: new Map([...U.seriesOf].map(([t, b]) => [t, b.filter((x) => x.date <= "2025-01-31")])) });
  const Ws = walkForward(short, { lastDate: "2024-12-31" }), Wf = walkForward(P, { lastDate: "2024-12-31" });
  const key = (s) => `${s.date}|${s.ticker}`;
  const mapF = new Map([...Wf.fc].map(([s, f]) => [key(s), f]));
  let n = 0;
  for (const [s, f] of Ws.fc) { const g = mapF.get(key(s)); if (!s.y || !g) continue; assert.deepEqual(g, f); n++; }
  assert.ok(n > 1000);
});
