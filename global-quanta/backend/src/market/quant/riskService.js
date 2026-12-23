// RISK-r1 G3 — dịch vụ Gateway (sau công tắc FEATURE_QUANT_RISK, mặc định TẮT). Chạy NGAY SAU job Top 20 (16:10) trên chuỗi giá
// alphaService đã nạp (loadAdjustedUniverse) — không nạp thêm dữ liệu, không gọi mạng, không gọi mô hình ngôn ngữ.
//   - Huấn luyện lại tối đa mỗi 7 ngày (lần dựng đầu tiên sau 7 ngày, thường là phiên đầu tuần), trên cửa sổ alpha đã nạp.
//   - Mỗi phiên: dự báo biến động 20 phiên + xác suất sụt ≥ 10% cho mọi mã trong universe theo thời điểm, ghi sổ tiến.
//   - Sổ tiến: chấm khi đủ nhãn 20 phiên, cổng V1 / V2 / D1 như prereg khi có ≥ 60 phiên đã chấm.
// KV khoá "local:" = chỉ trên volume Railway, không sao chép sang Supabase (không tốn egress).
import { buildPanel } from "./riskFeatures.js";
import { CONFIGS, PREREG, RISK, RISK_ENGINE, RISK_LABEL, RISK_LABEL_PASS, RISK_PREREG_HASH, WALK } from "./riskDefs.js";
import { FALLBACK, RISK_STATUS } from "./riskStatus.js";
import { auc, bssBootstrap, conformalQ, dmTest, ece, qlike, round } from "./riskModels.js";
import { extendCal, withSessions } from "./sessions.js";
import { fitAll, predictOne, trainingSet } from "./riskWalk.js";

export const RISK_KV = Object.freeze({ model: "local:quant:risk:model", latest: "local:quant:risk:latest", ledger: "local:quant:risk:ledger" });
export const RETRAIN_MS = 7 * 86_400_000;
export const LEDGER_LIMITS = Object.freeze({ pairDates: 120, days: 500 });
export const SURVIVOR_NOTE = "Universe chỉ gồm mã đang niêm yết (không có danh sách mã đã huỷ niêm yết), nên còn thiên lệch sống sót: rủi ro sụt mạnh thật có thể cao hơn số mô hình.";

const byId = Object.fromEntries(CONFIGS.map((c) => [c.id, c]));
const fin = Number.isFinite;

/** Cấu hình dùng trên Gateway: đã chọn trên DEV (riskStatus) hoặc mặc định. */
export function activeConfigs(status = RISK_STATUS) {
  return { V: status.selected.V ?? FALLBACK.V, D: status.selected.D ?? FALLBACK.D, chosen: Boolean(status.selected.V && status.selected.D) };
}

/** Nhãn bằng chứng hiện tại. */
export function evidenceLabel(status = RISK_STATUS, forward = null) {
  const pass = status.approvedLabel && status.oos.vol === "ĐẠT" && status.oos.down === "ĐẠT" && forward?.verdict === "ĐẠT";
  return pass ? RISK_LABEL_PASS : RISK_LABEL;
}

/**
 * Huấn luyện mô hình vận hành trên toàn bộ bảng mẫu (cùng luật purge / embargo / trần mẫu của prereg).
 * Khoảng 80%: q conformal từ phần dư trên 20% ngày cuối của tập huấn luyện, với mô hình huấn luyện trên phần trước đó.
 */
export function trainOperational(panel, cfg = activeConfigs(), { now = Date.now } = {}) {
  const ids = ["V-RV22", "V-EWMA", "V-HAR", cfg.V, "D-BASE", cfg.D];
  const configs = [...new Set(ids)].map((id) => byId[id]);
  const end = panel.calendar.length;
  const train = trainingSet(panel.samples, end);
  const fit = fitAll(train, configs);
  if (!fit) return null;
  const days = [...new Set(train.map((s) => s.c))];
  const cSplit = days[Math.floor(days.length * (1 - WALK.calibFrac))];
  const head = fitAll(trainingSet(panel.samples, cSplit), configs);
  const q = {};
  for (const id of ["V-HAR", cfg.V]) {
    const res = head ? train.filter((s) => s.c >= cSplit).map((s) => { const f = predictOne(byId[id], head.models[id], s); return f?.yhat != null ? Math.abs(s.y.lnRv20f - f.yhat) : null; }).filter(fin) : [];
    q[id] = res.length >= WALK.conformal.minResiduals ? conformalQ(res) : null;
  }
  return {
    engine: RISK_ENGINE, hash: RISK_PREREG_HASH, trainedAt: new Date(now()).toISOString(), dataTo: panel.calendar.at(-1),
    window: { from: panel.calendar[train[0]?.c] ?? null, to: panel.calendar[train.at(-1)?.c] ?? null, days: fit.days, samples: fit.n },
    active: { V: cfg.V, D: cfg.D, chosen: cfg.chosen }, models: Object.fromEntries(configs.filter((c) => fit.models[c.id]).map((c) => [c.id, fit.models[c.id]])), q,
  };
}

/** Dự báo cho mọi mẫu của phiên cuối trong bảng. */
export function scoreLatest(panel, model) {
  const last = panel.calendar.length - 1, { V, D } = model.active;
  const out = [];
  for (const s of panel.samples) {
    if (s.c !== last) continue;
    const f = (id) => predictOne(byId[id], model.models[id], s);
    const v = f(V), har = f("V-HAR"), p = f(D), base = f("D-BASE");
    if (!(v?.h > 0) || p?.p == null) continue;
    const q = model.q[V];
    out.push({ ticker: s.ticker, regime: s.regime, h: v.h, yhat: v.yhat, lo: q != null ? v.yhat - q : null, hi: q != null ? v.yhat + q : null,
      hHar: har?.h ?? null, hEwma: s.ewma, hRv22: s.rv22 ** 2, p: p.p, pBase: base?.p ?? null });
  }
  return { date: panel.calendar[last], rows: out };
}

const annual = (h) => (h > 0 ? round(Math.sqrt(h * RISK.annualize) * 100, 1) : null);
const annualLn = (y) => (fin(y) ? round(Math.exp(y) * Math.sqrt(RISK.annualize) * 100, 1) : null);

/** Bản ghi gọn để trả cho công cụ / route. */
export function publicRow(r) {
  return {
    ticker: r.ticker, regime: r.regime,
    volForecastPct: annual(r.h), // biến động năm hoá của 20 phiên tới (%)
    volRange80Pct: r.lo != null ? [annualLn(r.lo), annualLn(r.hi)] : null,
    volHarPct: annual(r.hHar), volEwmaPct: annual(r.hEwma), volRv22Pct: annual(r.hRv22),
    drawdown10Pct: round(r.p * 100, 1), // xác suất giá thấp nhất 20 phiên tới ≤ −10% so với đóng cửa hôm nay
    baseRatePct: r.pBase != null ? round(r.pBase * 100, 1) : null,
  };
}

// ------------------------------------------------------------------ sổ tiến

// `cal` = lịch phiên VN-Index (chỉ nối thêm) để đánh số phiên THẬT cho khối bootstrap và độ trễ DM, kể cả khi dịch vụ bỏ lỡ ngày (T-181).
export const emptyLedger = () => ({ prereg: PREREG.id, engine: RISK_ENGINE, hash: RISK_PREREG_HASH, startedAt: null, cal: [], pending: {}, days: [], pairs: {} });

/** Thêm dự báo hôm nay (một lần mỗi ngày). Mỗi dòng: [mã, h ứng viên, h HAR, h EWMA, h RV22, lo, hi, p ứng viên, p nền]. */
export function appendForecasts(ledger, { date, rows }, active) {
  if (ledger.pending[date] || ledger.days.some((d) => d.date === date)) return ledger;
  const r6 = (x) => (fin(x) ? Number(x.toPrecision(6)) : null);
  return { ...ledger, startedAt: ledger.startedAt ?? date, active: ledger.active ?? active,
    pending: { ...ledger.pending, [date]: rows.map((x) => [x.ticker, r6(x.h), r6(x.hHar), r6(x.hEwma), r6(x.hRv22), r6(x.lo), r6(x.hi), r6(x.p), r6(x.pBase)]) } };
}

/** Chấm các ngày chờ đã qua đủ 25 phiên lịch: dùng nhãn của bảng mẫu (cùng luật riskFeatures). */
export function matureLedger(ledger, panel) {
  const idx = new Map(panel.samples.map((s) => [`${s.date}|${s.ticker}`, s]));
  const last = panel.calendar.length - 1, pending = { ...ledger.pending }, days = [...ledger.days], pairs = { ...ledger.pairs };
  for (const date of Object.keys(pending).sort()) {
    const c = panel.calOf.get(date);
    if (c == null || last - c < RISK.maxLabelSpan) continue;
    const day = { date, n: 0, q: [0, 0, 0, 0], cov: [0, 0], nD: 0, b: [0, 0] }, pr = [];
    for (const [t, h, hHar, hEw, hRv, lo, hi, p, pB] of pending[date]) {
      const y = idx.get(`${date}|${t}`)?.y;
      if (!y) continue;
      const s2 = y.rv20f ** 2;
      if (s2 >= RISK.varFloor && h > 0 && hHar > 0 && hEw > 0 && hRv > 0) {
        day.n++; day.q[0] += qlike(s2, h); day.q[1] += qlike(s2, hHar); day.q[2] += qlike(s2, hEw); day.q[3] += qlike(s2, hRv);
        if (lo != null && hi != null) { day.cov[1]++; if (y.lnRv20f >= lo && y.lnRv20f <= hi) day.cov[0]++; }
      }
      if (fin(p) && fin(pB)) { day.nD++; day.b[0] += (p - y.d) ** 2; day.b[1] += (pB - y.d) ** 2; pr.push([Number(p.toFixed(4)), y.d]); }
    }
    delete pending[date];
    days.push(day); pairs[date] = pr;
  }
  days.sort((a, b) => (a.date < b.date ? -1 : 1));
  const keepPairs = new Set(days.slice(-LEDGER_LIMITS.pairDates).map((d) => d.date));
  for (const d of Object.keys(pairs)) if (!keepPairs.has(d)) delete pairs[d];
  return { ...ledger, pending, days: days.slice(-LEDGER_LIMITS.days), pairs };
}

/** Cổng của sổ tiến (cùng ngưỡng prereg). Dưới 60 phiên đã chấm: "ĐANG GHI". */
export function forwardGates(ledger) {
  const withC = (arr) => withSessions(arr, ledger.cal).days; // c = chỉ số phiên thật (sổ cũ chưa có lịch: vị trí mảng)
  const D = withC(ledger.days.filter((d) => d.n > 0)), sessions = D.length, need = PREREG.phases.forward.minSessions;
  const N = D.reduce((a, d) => a + d.n, 0);
  const mean = (k) => (N ? D.reduce((a, d) => a + d.q[k], 0) / N : null);
  const ql = { cand: mean(0), har: mean(1), ewma: mean(2), rv22: mean(3) };
  const dm = Object.fromEntries([["V-HAR", 1], ["V-EWMA", 2], ["V-RV22", 3]].map(([id, k]) => { const t = dmTest(D.map((d) => (d.q[0] - d.q[k]) / d.n), { cs: D.map((d) => d.c) }); return [id, { p: round(t.p, 5), stat: round(t.stat, 3) }]; }));
  const covN = D.reduce((a, d) => a + d.cov[1], 0), cov = covN ? D.reduce((a, d) => a + d.cov[0], 0) / covN : null;
  const DD = withC(ledger.days.filter((d) => d.nD > 0)), nD = DD.reduce((a, d) => a + d.nD, 0);
  const bC = DD.reduce((a, d) => a + d.b[0], 0), bB = DD.reduce((a, d) => a + d.b[1], 0);
  const bss = bB > 0 ? 1 - bC / bB : null, ci = bssBootstrap(DD.map((d) => ({ c: d.c, cand: d.b[0], base: d.b[1] })));
  const pr = Object.values(ledger.pairs).flat(), p = pr.map((x) => x[0]), y = pr.map((x) => x[1]);
  const e = pr.length ? ece(p, y, PREREG.gates.D1.eceBins) : null, a = pr.length ? auc(p, y) : null;
  const g = PREREG.gates;
  const V1 = N > 0 && ["har", "ewma", "rv22"].every((k) => ql.cand < ql[k]) && Object.values(dm).every((x) => x.p != null && x.p < g.V1.dmAlpha);
  const V2 = cov != null && cov >= g.V2.lo && cov <= g.V2.hi;
  const D1 = nD >= g.D1.minSamples && bss > 0 && ci != null && ci[0] > g.D1.bssLowerCi && e <= g.D1.maxEce && a > g.D1.minAuc;
  const verdict = sessions < need ? "ĐANG GHI" : V1 && V2 && D1 ? "ĐẠT" : "KHÔNG ĐẠT";
  return { sessions, need, startedAt: ledger.startedAt, pendingDates: Object.keys(ledger.pending).length,
    qlike: Object.fromEntries(Object.entries(ql).map(([k, v]) => [k, round(v, 5)])), dm, coverage: round(cov), bss: round(bss), bssCi: ci?.map((v) => round(v)) ?? null, ece: round(e), auc: round(a), samplesD: nD,
    gates: { V1, V2, D1 }, verdict };
}

// ------------------------------------------------------------------ dịch vụ

export function createRiskService({ service, now = Date.now, log = console, status = RISK_STATUS }) {
  const store = service.store;
  const get = async (k) => (await store.getKv(k).catch(() => null))?.value ?? null;

  /** Gọi bởi alphaService sau khi dựng Top 20. Lỗi ở đây không được làm hỏng Top 20 (bên gọi bắt lỗi). */
  async function onAlphaBuilt({ seriesOf, benchBars }) {
    const started = now();
    const input = { benchBars: benchBars ?? [], seriesOf };
    if (!seriesOf?.size || !input.benchBars.length) { log.warn?.("[quant-risk] thiếu chuỗi giá, bỏ qua"); return null; }
    let model = await get(RISK_KV.model);
    const cfg = activeConfigs(status);
    const stale = !model || model.hash !== RISK_PREREG_HASH || model.active?.V !== cfg.V || model.active?.D !== cfg.D || now() - Date.parse(model.trainedAt) >= RETRAIN_MS;
    let panel = null;
    if (stale) {
      panel = buildPanel(input);
      const m = trainOperational(panel, cfg, { now });
      if (m) { model = m; await store.setKv(RISK_KV.model, model); log.info?.(`[quant-risk] huấn luyện lại: ${m.window.samples} mẫu, ${m.window.days} ngày`); }
      else if (!model) { log.warn?.("[quant-risk] chưa đủ dữ liệu để huấn luyện"); return null; }
    }
    let ledger = (await get(RISK_KV.ledger)) ?? emptyLedger();
    if (ledger.hash !== RISK_PREREG_HASH) ledger = { ...emptyLedger(), archived: { hash: ledger.hash, days: ledger.days?.length ?? 0 } };
    // bảng mẫu nhỏ: chỉ từ ngày chờ chấm sớm nhất (đặc trưng tại t không phụ thuộc ngày bắt đầu bảng)
    if (!panel) {
      const firstPending = Object.keys(ledger.pending).sort()[0] ?? null;
      const lastDate = input.benchBars.at(-1).date;
      panel = buildPanel(input, { fromDate: firstPending && firstPending < lastDate ? firstPending : lastDate });
    }
    const today = scoreLatest(panel, model);
    ledger = matureLedger(appendForecasts({ ...ledger, cal: extendCal(ledger.cal, input.benchBars.map((b) => b.date)) }, today, model.active), panel);
    await store.setKv(RISK_KV.ledger, ledger);
    const forward = forwardGates(ledger);
    const doc = {
      engine: RISK_ENGINE, prereg: PREREG.id, hash: RISK_PREREG_HASH, label: evidenceLabel(status, forward),
      dataAsOf: today.date, builtAt: new Date(now()).toISOString(), trainedAt: model.trainedAt, window: model.window, active: model.active,
      rows: today.rows.map(publicRow), forward, ms: now() - started,
    };
    await store.setKv(RISK_KV.latest, doc);
    log.info?.(`[quant-risk] ${today.date}: ${doc.rows.length} mã, sổ tiến ${forward.sessions} phiên, ${doc.ms} ms`);
    return doc;
  }

  async function latest() { return get(RISK_KV.latest); }

  /** Thẻ mô hình: luật, cấu hình đang dùng, trạng thái kiểm định, giới hạn. */
  async function modelCard() {
    const doc = await latest(), model = await get(RISK_KV.model);
    const cfg = activeConfigs(status);
    return {
      prereg: PREREG.id, engine: RISK_ENGINE, hash: RISK_PREREG_HASH, label: evidenceLabel(status, doc?.forward ?? null),
      targets: { vol: "Biến động thực 20 phiên tới (năm hoá, %)", drawdown: "Xác suất giá thấp nhất 20 phiên tới ≤ −10% so với đóng cửa hôm nay" },
      active: { vol: cfg.V, drawdown: cfg.D, chosenOnDev: cfg.chosen }, configsTried: PREREG.nTrials,
      validation: {
        dev: cfg.chosen ? "đã chạy, λ đã chọn" : "chưa chạy trên PC",
        oos: status.oos.ranAt ? { ranAt: status.oos.ranAt, vol: status.oos.vol, drawdown: status.oos.down } : "chưa chạy (khoá, chờ chủ dự án duyệt)",
        forward: doc?.forward ? { sessions: doc.forward.sessions, need: doc.forward.need, verdict: doc.forward.verdict } : null,
      },
      trainedAt: model?.trainedAt ?? null, trainWindow: model?.window ?? null, dataAsOf: doc?.dataAsOf ?? null,
      limits: [SURVIVOR_NOTE, "Mô hình chỉ dùng giá và GTGD ngày, không dùng tin tức, BCTC hay dữ liệu trong phiên.", "Số là ước lượng xác suất, không phải khuyến nghị mua bán."],
    };
  }

  async function forecast(ticker) {
    const doc = await latest();
    if (!doc) return null;
    const row = doc.rows.find((r) => r.ticker === ticker) ?? null;
    return { ticker, dataAsOf: doc.dataAsOf, label: doc.label, hash: doc.hash, active: doc.active, row };
  }

  return { onAlphaBuilt, latest, modelCard, forecast };
}

/**
 * Nối các hook sau Top 20. Không hook nào -> null (y như main). Một hook -> trả đúng hook đó (Radar chạy y như trước).
 * Nhiều hook -> chạy lần lượt, lỗi hook nào chỉ ghi log hook đó.
 */
export function chainAfterBuild(hooks, log = console) {
  const hs = hooks.filter(([, f]) => typeof f === "function");
  if (!hs.length) return null;
  if (hs.length === 1) return hs[0][1];
  return async (args) => { for (const [name, f] of hs) await Promise.resolve().then(() => f(args)).catch((e) => log.warn?.(`[${name}] lỗi: ${e?.message ?? e}`)); };
}
