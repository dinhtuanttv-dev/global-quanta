// Job của bộ lọc kỹ thuật TA VN-Index (Screener Engine v2 / S1):
//   scanStrategies          15:45 ngày giao dịch — quét mọi bộ lọc (CAMSLIM, Base Breakout, Hợp lưu, SEPA, Mô hình giá) một lần sau ATC (chỉ đọc kho), lưu KV strategies:<id>
//   backfillScreenerHistory 03:00 hằng đêm       — nạp đủ ~3 năm nến ngày cho mã universe còn thiếu (ngoài giờ, có giới hạn)

import { STRATEGY_RANGE, runTechnicalFilters, strategyIdsFor, strategyKvKey } from "./technicalFilters.js";
import { createScreenerSeries } from "./screenerSeries.js";
import { recordSignals } from "./signalTracking.js";
import { buildConvergenceEvidenceInWorker, CONVERGENCE_EVIDENCE_KV, CONVERGENCE_VERSION, convergenceEvidenceFresh } from "./convergenceV2.js";
import { screenerCriteria } from "./technicalFilters.js";
import { lastCompletedSessionDate, vnDate } from "../calendar.js";
import { addDays, sleep } from "../util.js";
import { BREADTH_KV, marketBreadth } from "./pring/breadth.js";
import { buildLedgerDay } from "./pring/events.js";
import { datesToScore, EV_INDEX_KV, EV_PREFIX, loadRecent, loadSeen, OUT_INDEX_KV, OUT_PREFIX, outcomesFor, writeLedgerDay, writeOutcomes } from "./pring/ledger2.js";
import { marketContextM } from "./marketGate.js";
import { loadLedgerIndex } from "../ledgerIndex.js";

export const SCREENER_BACKFILL_KV = "screener:backfill";
const HISTORY_DAYS = 1096; // 3 năm lịch
const COVER_SLACK_DAYS = 10; // nghỉ lễ đầu khoảng
const YOUNG_RECHECK_MS = 30 * 86_400_000; // mã niêm yết chưa đủ 3 năm: 30 ngày mới thử lại

export function createStrategyJobs({ service, corporateActions, features = null, now = Date.now, pauseMs = 1_500 }) {
  const store = service.store;
  // FEATURE_IHS bật -> quét thêm "ihs" (KV strategies:ihs, không vào sổ tín hiệu). Tắt -> đúng 5 bộ lọc như main.
  const STRATEGY_IDS = strategyIdsFor(features);
  const seriesSource = createScreenerSeries({ store, corporateActions });
  let convergenceRun = null; // { startedAt, task } — lượt tính bằng chứng Hợp lưu đang chạy

  // Bộ đệm chuỗi cỡ universe vừa được runTechnicalFilters nạp -> prepare lần hai chỉ cắt từ bộ đệm.
  async function buildPringBreadth() {
    const universe = (await store.getKv("scanner:universe"))?.value?.tickers ?? [];
    const loadSeries = await seriesSource.prepare(universe.map((x) => x.ticker));
    const list = [];
    for (const { ticker } of universe) {
      try {
        const bars = (await loadSeries(ticker))?.bars ?? [];
        list.push(bars.some((b) => b.partial) ? bars.filter((b) => !b.partial) : bars);
      } catch { /* bỏ mã lỗi */ }
    }
    const doc = { ...marketBreadth(list), computedAt: new Date(now()).toISOString(), symbols: list.length };
    await store.setKv(BREADTH_KV, doc);
    return { dataAsOf: doc.dataAsOf, br: doc.br, chg10: doc.chg10, n: doc.n };
  }

  // T-051 PRL-v1 (FEATURE_PRING_LEDGER2): chuỗi cỡ universe từ bộ đệm + VN-Index -> tài liệu ngày (events.js) -> KV ghi một lần.
  async function universeSeries() {
    const universe = (await store.getKv("scanner:universe"))?.value?.tickers ?? [];
    const loadSeries = await seriesSource.prepare(universe.map((x) => x.ticker));
    const series = new Map();
    for (const { ticker } of universe) {
      try {
        const bars = ((await loadSeries(ticker))?.bars ?? []).filter((b) => !b.partial && b.open > 0 && b.high > 0 && b.low > 0 && b.close > 0);
        if (bars.length) series.set(ticker, bars);
      } catch { /* bỏ mã lỗi */ }
    }
    let indexBars = [];
    try { if (typeof loadSeries.index === "function") indexBars = await loadSeries.index(); } catch { indexBars = []; }
    return { universe, series, indexBars: indexBars.filter((b) => b.close > 0) };
  }
  async function buildPringLedger() {
    const { universe, series, indexBars } = await universeSeries();
    const calendar = indexBars.map((b) => b.date);
    const date = calendar.at(-1);
    if (!date) throw new Error("pring ledger: chưa có VN-Index để xác định ngày dữ liệu.");
    const sameDay = new Map([...series].map(([s, b]) => [s, b.filter((x) => x.date <= date)]));
    const seen = await loadSeen(store);
    const doc = buildLedgerDay({
      date, universe, series: sameDay, seen: new Set(seen.keys()), recent: await loadRecent(store, date), calendar,
      marketUp: marketContextM(indexBars).marketUp, breadth: marketBreadth([...sameDay.values()]),
    });
    return writeLedgerDay(store, doc, { now });
  }
  async function scorePringOutcomes({ maxDays = 10 } = {}) {
    const ev = await loadLedgerIndex(store, EV_INDEX_KV, EV_PREFIX), out = await loadLedgerIndex(store, OUT_INDEX_KV, OUT_PREFIX);
    const { series, indexBars } = await universeSeries();
    const todo = datesToScore(ev.dates, out.dates, indexBars.map((b) => b.date)).slice(0, maxDays);
    const done = [];
    for (const d of todo) {
      const doc = (await store.getKv(EV_PREFIX + d))?.value;
      if (doc) done.push(await writeOutcomes(store, outcomesFor(doc, series)));
    }
    return { pending: todo.length, done };
  }

  return {
    // T-051: job kết quả T+20 của sổ PRL-v1 (16:50). Cờ tắt -> không có job.
    ...(features?.pringLedger2 ? { pringOutcomes: () => scorePringOutcomes(), pringLedger: () => buildPringLedger() } : {}),
    // T-049 PI-2: job riêng (gọi lười từ route Pring Insight khi KV thiếu/cũ). Cờ tắt -> không có job này.
    ...(features?.pringInsight ? { pringBreadth: () => buildPringBreadth() } : {}),
    async scanStrategies() {
      const docs = await runTechnicalFilters(service, { seriesSource, now, strategies: STRATEGY_IDS });
      for (const id of STRATEGY_IDS) await store.setKv(strategyKvKey(id), docs[id]);
      // S6: ghi tín hiệu vào sổ cái để theo dõi thực tế (lỗi ghi không làm hỏng kết quả quét).
      let ledger = 0;
      try { ledger = await recordSignals(store, docs); } catch (error) { ledger = `lỗi: ${error.message.slice(0, 120)}`; }
      // T-049 PI-2: độ rộng thị trường cho Pring Insight — chỉ khi FEATURE_PRING_INSIGHT bật (tắt -> job y như main).
      let breadth;
      if (features?.pringInsight) {
        try { breadth = await buildPringBreadth(); } catch (error) { breadth = `lỗi: ${error.message.slice(0, 120)}`; }
      }
      // T-051 PRL-v1: sổ sự kiện Pring — chỉ khi FEATURE_PRING_LEDGER2 bật; lỗi không làm hỏng kết quả quét.
      let pringLedger;
      if (features?.pringLedger2) {
        try { pringLedger = await buildPringLedger(); } catch (error) { pringLedger = `lỗi: ${error.message.slice(0, 160)}`; }
      }
      const any = docs[STRATEGY_IDS[0]];
      return {
        ...(breadth !== undefined ? { breadth } : {}),
        ...(pringLedger !== undefined ? { pringLedger } : {}),
        priceBasis: any.priceBasis,
        ledger,
        dataAsOf: any.dataAsOf,
        scanned: any.scannedCount,
        skipped: any.skipped.length,
        results: Object.fromEntries(STRATEGY_IDS.map((id) => [id, docs[id].resultCount])),
      };
    },

    /**
     * Bằng chứng lịch sử Hợp lưu v2 (point-in-time mọi nến): tính trong WORKER THREAD, chỉ khi bản lưu khác engine hoặc cũ hơn
     * 7 ngày (`force` = tính lại). Mặc định KHÔNG chờ: khởi động rồi trả về ngay (job / request admin không bị treo), worker xong thì
     * ghi KV strategies:convergence:evidence. Chỉ một lượt chạy tại một thời điểm. `wait: true` (test) = chờ tới khi xong.
     */
    async buildConvergenceEvidence({ force = false, wait = false } = {}) {
      if (convergenceRun) return { skipped: "RUNNING", startedAt: convergenceRun.startedAt };
      const stored = (await store.getKv(CONVERGENCE_EVIDENCE_KV))?.value ?? null;
      if (!force && convergenceEvidenceFresh(stored, now())) return { skipped: "FRESH", engine: stored.engine, computedAt: stored.computedAt };
      const startedAt = new Date(now()).toISOString();
      const task = (async () => {
        const universe = (await store.getKv("scanner:universe"))?.value?.tickers ?? [];
        const loadSeries = await seriesSource.prepare(universe.map((x) => x.ticker));
        const seriesList = [];
        for (const { ticker } of universe) {
          try {
            const s = await loadSeries(ticker);
            const bars = (s?.bars ?? []).filter((b) => !b.partial && b.open > 0 && b.close > 0)
              .map((b) => ({ date: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume, value: b.value }));
            if (bars.length >= 300) seriesList.push(bars);
          } catch { /* bỏ mã lỗi */ }
        }
        let indexBars = [];
        try { if (typeof loadSeries.index === "function") indexBars = (await loadSeries.index()).map((b) => ({ date: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume })); } catch { /* thiếu VN-Index -> R = 0 */ }
        const t0 = now();
        const evidence = await buildConvergenceEvidenceInWorker(seriesList, { indexBars, minAvgValue20: screenerCriteria().minAvgValue20 });
        const doc = { engine: CONVERGENCE_VERSION, computedAt: new Date(now()).toISOString(), symbols: seriesList.length, ms: now() - t0, evidence };
        await store.setKv(CONVERGENCE_EVIDENCE_KV, doc);
        return { engine: doc.engine, symbols: doc.symbols, ms: doc.ms, label: evidence.label, oos: evidence.outOfSample };
      })();
      convergenceRun = { startedAt, task };
      const done = task.then(
        (r) => { convergenceRun = null; return r; },
        (error) => { convergenceRun = null; console.error("[convergence] bằng chứng lỗi:", error instanceof Error ? error.message : error); throw error; },
      );
      if (wait) return done;
      done.catch(() => {});
      return { started: true, startedAt };
    },

    /**
     * Mã universe có nến kho bắt đầu muộn hơn (hôm nay − 3 năm) -> gọi getOhlcv 3y để kho tự nạp phần thiếu từ SSI.
     * Mã niêm yết chưa đủ 3 năm ghi nhận ngày đầu thật, 30 ngày mới kiểm tra lại. Tối đa `maxSymbols` mã / lần.
     */
    async backfillScreenerHistory({ maxSymbols = Number(process.env.SCREENER_BACKFILL_MAX) || 60 } = {}) {
      const universe = (await store.getKv("scanner:universe"))?.value?.tickers ?? [];
      const state = (await store.getKv(SCREENER_BACKFILL_KV))?.value ?? { young: {} };
      const t = now();
      const end = lastCompletedSessionDate(new Date(t));
      const wantedFrom = addDays(vnDate(new Date(t)), -HISTORY_DAYS);
      const todo = [];
      let covered = 0;
      for (const { ticker } of universe) {
        const cov = await store.coverage(ticker);
        if (cov?.first && String(cov.first).slice(0, 10) <= addDays(wantedFrom, COVER_SLACK_DAYS) && String(cov.last).slice(0, 10) >= addDays(end, -7)) { covered++; continue; }
        const young = state.young?.[ticker];
        if (young && t - Date.parse(young.checkedAt) < YOUNG_RECHECK_MS) { covered++; continue; }
        todo.push(ticker);
      }
      const loaded = [];
      const failed = [];
      for (const ticker of todo.slice(0, maxSymbols)) {
        try {
          const r = await service.getOhlcv({ symbol: ticker, range: STRATEGY_RANGE });
          const first = r.bars.find((b) => !b.partial)?.date ?? null;
          loaded.push({ ticker, first, bars: r.bars.length });
          if (!first || first > addDays(wantedFrom, COVER_SLACK_DAYS)) state.young = { ...state.young, [ticker]: { first, checkedAt: new Date(t).toISOString() } };
        } catch (error) {
          failed.push({ ticker, message: error instanceof Error ? error.message : String(error) });
        }
        if (pauseMs) await sleep(pauseMs);
      }
      await store.setKv(SCREENER_BACKFILL_KV, { ...state, lastRunAt: new Date(t).toISOString() });
      return { universe: universe.length, covered, todo: todo.length, loaded: loaded.length, failed, pending: Math.max(0, todo.length - maxSymbols) };
    },
  };
}

export const STRATEGY_SCHEDULE = [
  { name: "scanStrategies", at: "15:45", tradingDayOnly: true },
  { name: "backfillScreenerHistory", at: "03:00", tradingDayOnly: false },
  { name: "buildConvergenceEvidence", at: "03:30", tradingDayOnly: false },
];
