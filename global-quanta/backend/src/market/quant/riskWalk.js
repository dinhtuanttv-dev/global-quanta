// RISK-r1 G1 — walk-forward và chấm cổng (docs/quant-models/01_PREREG_RISK-r1.md §5–7). Hàm thuần trên bảng mẫu của riskFeatures.buildPanel.
import { CONFIGS, PREREG, RISK, WALK } from "./riskDefs.js";
import { auc, baseRateAt, bssBootstrap, conformalQ, dmTest, downProb, ece, fitBaseRate, fitDown, fitHar, fitHarX, linPredict, qlike, round, varFromLog } from "./riskModels.js";

const V_CONFIGS = CONFIGS.filter((c) => c.target === "V"), D_CONFIGS = CONFIGS.filter((c) => c.target === "D");
const LOG_MODELS = new Set(["har", "harx"]);

/** Mẫu huấn luyện được phép ở mốc c: đủ nhãn, c_mẫu + purge + embargo < c; quá trần thì lấy đều theo thứ tự (ngày, mã). */
export function trainingSet(samples, c) {
  const lim = c - WALK.purge - WALK.embargo;
  const out = [];
  for (const s of samples) { if (s.c >= lim) break; if (s.y) out.push(s); }
  if (out.length <= WALK.maxTrainSamples) return out;
  const k = out.length / WALK.maxTrainSamples, thin = [];
  for (let i = 0; i < WALK.maxTrainSamples; i++) thin.push(out[Math.floor(i * k)]);
  return thin;
}

/** Huấn luyện mọi cấu hình trên một tập. null khi chưa đủ ngày / mẫu. */
export function fitAll(train, configs = CONFIGS) {
  const days = new Set(train.map((s) => s.c)).size;
  if (days < WALK.minTrainDates || train.length < WALK.minTrainSamples) return null;
  const X = train.map((s) => s.x), ly = train.map((s) => s.y.lnRv20f);
  const models = {};
  for (const cfg of configs) {
    if (cfg.model === "har") models[cfg.id] = fitHar(X, ly);
    else if (cfg.model === "harx") models[cfg.id] = fitHarX(X, ly, cfg.lambda);
    else if (cfg.model === "base") models[cfg.id] = fitBaseRate(train);
    else if (cfg.model === "logit") models[cfg.id] = fitDown(train, cfg.lambda);
  }
  return { days, n: train.length, models };
}

/** Dự báo của một cấu hình cho một mẫu. V: { h, yhat? }, D: { p }. */
export function predictOne(cfg, model, s) {
  if (cfg.model === "rv22") return { h: s.rv22 * s.rv22 };
  if (cfg.model === "ewma") return { h: s.ewma };
  if (!model) return null;
  if (LOG_MODELS.has(cfg.model)) { const yhat = linPredict(model, s.x); return { h: varFromLog(yhat, model.s2), yhat }; }
  if (cfg.model === "base") return { p: baseRateAt(model, s.regime) };
  if (cfg.model === "logit") return { p: downProb(model, s.x) };
  return null;
}

/**
 * Chạy walk-forward trên lưới chung (WALK.anchor, mỗi WALK.refit phiên), dự báo cho mẫu có ngày ≤ lastDate.
 * @returns {{ grid: number[], refits: object[], fc: Map<object, Record<string, object>> }}  fc: mẫu -> dự báo theo id cấu hình (có lo/hi khi đủ phần dư)
 */
export function walkForward(panel, { lastDate = null, configs = CONFIGS, onRefit = () => {} } = {}) {
  const { calendar: cal, samples } = panel;
  let c0 = cal.findIndex((d) => d >= WALK.anchor);
  if (c0 < 0) return { grid: [], refits: [], fc: new Map() };
  const grid = []; for (let c = c0; c < cal.length && (!lastDate || cal[c] <= lastDate); c += WALK.refit) grid.push(c);
  const fc = new Map(), refits = [];
  const byC = new Map(); for (const s of samples) { if (!byC.has(s.c)) byC.set(s.c, []); byC.get(s.c).push(s); }
  const logIds = configs.filter((c) => LOG_MODELS.has(c.model)).map((c) => c.id);
  const done = []; // mẫu đã dự báo, theo thứ tự c, để lấy phần dư conformal
  for (const c of grid) {
    const train = trainingSet(samples, c);
    const fit = fitAll(train, configs);
    // conformal: phần dư thật của dự báo trước đó có c_mẫu + purge + embargo < c, trong lookbackDates phiên lịch gần nhất
    const lim = c - WALK.purge - WALK.embargo, from = lim - WALK.conformal.lookbackDates;
    const q = {};
    for (const id of logIds) {
      const res = [];
      for (const s of done) { if (s.c < from) continue; if (s.c >= lim) break; const f = fc.get(s)[id]; if (f?.yhat != null && s.y) res.push(Math.abs(s.y.lnRv20f - f.yhat)); }
      q[id] = res.length >= WALK.conformal.minResiduals ? conformalQ(res) : null;
    }
    refits.push({ c, date: cal[c], trained: Boolean(fit), days: fit?.days ?? new Set(train.map((s) => s.c)).size, n: train.length, q: Object.fromEntries(Object.entries(q).map(([k, v]) => [k, round(v)])) });
    onRefit(refits.at(-1));
    for (let k = c; k < Math.min(cal.length, c + WALK.refit); k++) {
      if (lastDate && cal[k] > lastDate) break;
      for (const s of byC.get(k) ?? []) {
        const row = {};
        for (const cfg of configs) {
          const f = predictOne(cfg, fit?.models?.[cfg.id], s);
          if (!f) continue;
          if (f.yhat != null && q[cfg.id] != null) { f.lo = f.yhat - q[cfg.id]; f.hi = f.yhat + q[cfg.id]; }
          row[cfg.id] = f;
        }
        fc.set(s, row);
        done.push(s);
      }
    }
  }
  return { grid, refits, fc };
}

/** Mẫu của một giai đoạn (đủ nhãn). */
export function phaseSamples(panel, fc, phase) {
  const P = PREREG.phases;
  const inDev = (s) => s.date >= P.dev.from && s.y.endDate <= P.dev.lastOutcome;
  const inOos = (s) => s.date >= P.oos.from && s.date <= P.oos.lastForecast;
  return panel.samples.filter((s) => s.y && fc.has(s) && (phase === "dev" ? inDev(s) : inOos(s)));
}

/** Gom theo ngày: trung bình theo mã của giá trị f(s), giữ thứ tự ngày. */
function byDate(samples, f) {
  const m = new Map();
  for (const s of samples) { const v = f(s); if (v == null) continue; const a = m.get(s.c) ?? [0, 0]; a[0] += v; a[1]++; m.set(s.c, a); }
  const rows = [...m].sort((a, b) => a[0] - b[0]);
  return { vals: rows.map(([, [sum, n]]) => sum / n), cs: rows.map(([c]) => c) }; // cs = chỉ số phiên (T-181)
}

/** Chấm mục tiêu V: QLIKE từng cấu hình trên tập giao, DM của ứng viên so với từng mốc, bao phủ khoảng 80%. */
export function scoreVol(samples, fc, candidateId) {
  const ids = V_CONFIGS.map((c) => c.id);
  const S = samples.filter((s) => s.y.rv20f ** 2 >= RISK.varFloor && ids.every((id) => fc.get(s)[id]?.h > 0));
  const loss = (s, id) => qlike(s.y.rv20f ** 2, fc.get(s)[id].h);
  const qlikeMean = Object.fromEntries(ids.map((id) => [id, S.length ? S.reduce((a, s) => a + loss(s, id), 0) / S.length : null]));
  const dm = {};
  for (const b of PREREG.gates.V1.beat) { const x = byDate(S, (s) => loss(s, candidateId) - loss(s, b)); dm[b] = dmTest(x.vals, { cs: x.cs }); }
  const C = S.filter((s) => fc.get(s)[candidateId]?.lo != null);
  const cover = C.length ? C.filter((s) => { const f = fc.get(s)[candidateId]; return s.y.lnRv20f >= f.lo && s.y.lnRv20f <= f.hi; }).length / C.length : null;
  const g1 = PREREG.gates.V1, g2 = PREREG.gates.V2;
  const v1 = S.length > 0 && g1.beat.every((b) => qlikeMean[candidateId] < qlikeMean[b] && dm[b].p != null && dm[b].p < g1.dmAlpha);
  const v2 = cover != null && cover >= g2.lo && cover <= g2.hi;
  return {
    n: S.length, dates: new Set(S.map((s) => s.c)).size, candidate: candidateId,
    qlike: Object.fromEntries(Object.entries(qlikeMean).map(([k, v]) => [k, round(v, 5)])),
    dm: Object.fromEntries(Object.entries(dm).map(([k, v]) => [k, { n: v.n, mean: round(v.mean, 6), stat: round(v.stat, 3), p: round(v.p, 5), kernel: v.kernel }])),
    coverage: { n: C.length, rate: round(cover), lo: g2.lo, hi: g2.hi },
    gates: { V1: v1, V2: v2 },
  };
}

/** Chấm mục tiêu D: Brier, Brier skill so với D-BASE + KTC bootstrap khối ngày, ECE, AUC. */
export function scoreDown(samples, fc, candidateId, baseId = "D-BASE") {
  const ids = D_CONFIGS.map((c) => c.id);
  const S = samples.filter((s) => ids.every((id) => fc.get(s)[id]?.p != null));
  const brierOf = (id) => (S.length ? S.reduce((a, s) => a + (fc.get(s)[id].p - s.y.d) ** 2, 0) / S.length : null);
  const brier = Object.fromEntries(ids.map((id) => [id, brierOf(id)]));
  const bss = brier[baseId] > 0 ? 1 - brier[candidateId] / brier[baseId] : null;
  const days = new Map();
  for (const s of S) { const a = days.get(s.c) ?? { cand: 0, base: 0 }; a.cand += (fc.get(s)[candidateId].p - s.y.d) ** 2; a.base += (fc.get(s)[baseId].p - s.y.d) ** 2; days.set(s.c, a); }
  const ci = bssBootstrap([...days].sort((a, b) => a[0] - b[0]).map(([c, v]) => ({ c, ...v })));
  const p = S.map((s) => fc.get(s)[candidateId].p), y = S.map((s) => s.y.d);
  const e = S.length ? ece(p, y, PREREG.gates.D1.eceBins) : null, a = S.length ? auc(p, y) : null;
  const g = PREREG.gates.D1;
  const d1 = S.length >= g.minSamples && bss != null && bss > 0 && ci != null && ci[0] > g.bssLowerCi && e <= g.maxEce && a != null && a > g.minAuc;
  return {
    n: S.length, dates: days.size, candidate: candidateId, rate: S.length ? round(y.reduce((u, v) => u + v, 0) / S.length) : null,
    brier: Object.fromEntries(Object.entries(brier).map(([k, v]) => [k, round(v, 5)])),
    bss: round(bss), bssCi: ci ? ci.map((v) => round(v)) : null, ece: round(e), auc: round(a),
    gates: { D1: d1 },
  };
}

/** Chọn λ trên DEV: HAR-X theo QLIKE thấp nhất, logistic theo Brier thấp nhất (hoà -> cấu hình đứng trước trong CONFIGS). */
export function selectOnDev(devSamples, fc) {
  const vIds = V_CONFIGS.map((c) => c.id), dIds = D_CONFIGS.map((c) => c.id);
  const S = devSamples.filter((s) => s.y.rv20f ** 2 >= RISK.varFloor && vIds.every((id) => fc.get(s)[id]?.h > 0));
  const D = devSamples.filter((s) => dIds.every((id) => fc.get(s)[id]?.p != null));
  const pick = (cands, score) => cands.reduce((best, c) => { const v = score(c.id); return best == null || v < best.v ? { id: c.id, v } : best; }, null);
  const vol = pick(V_CONFIGS.filter((c) => c.role === "candidate"), (id) => S.reduce((a, s) => a + qlike(s.y.rv20f ** 2, fc.get(s)[id].h), 0) / Math.max(1, S.length));
  const down = pick(D_CONFIGS.filter((c) => c.role === "candidate"), (id) => D.reduce((a, s) => a + (fc.get(s)[id].p - s.y.d) ** 2, 0) / Math.max(1, D.length));
  return { V: vol?.id ?? null, D: down?.id ?? null, score: { V: round(vol?.v, 5), D: round(down?.v, 5) }, by: { ...PREREG.select } };
}

/** Kết luận cổng (OOS / sổ tiến). DEV chỉ mô tả. */
export function verdictOf(vol, down, phase) {
  if (phase === "dev") return "DEV — chỉ mô tả, không phải phán quyết";
  const v = vol.gates.V1 && vol.gates.V2, d = down.gates.D1;
  return `${phase.toUpperCase()}: biến động ${v ? "ĐẠT" : "KHÔNG ĐẠT"} (V1 ${vol.gates.V1 ? "đạt" : "không"}, V2 ${vol.gates.V2 ? "đạt" : "không"}); sụt mạnh ${d ? "ĐẠT" : "KHÔNG ĐẠT"} (D1)`;
}
