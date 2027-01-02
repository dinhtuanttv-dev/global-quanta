// API dữ liệu thị trường chuẩn hoá: SSI là nguồn chính, nguồn cũ là dự phòng.
// Mọi response đều có `provenance` { source, asOf, isStale, fallbackReason }.

import { onceSeries } from "../market/strategies/onceSeries.js";
import { createTimer } from "../market/serverTiming.js";
import { toMapItems, toNoteMapItems } from "../market/strategies/pring/mapItem.js";
import { getUserWatchlists, saveUserWatchlists } from "../market/watchlists/userWatchlists.js";
import { handleBaselineRequest } from "../market/watchlists/watchlistBaseline.js";
import { attachFlowToStream } from "../market/watchlists/watchlistFlow.js";
import { getUserChartState, normalizeChartSymbol, saveUserChartState } from "../market/watchlists/userChartState.js";
import { getUserWorkspace, saveUserWorkspace } from "../market/watchlists/userWorkspace.js";
import { getUserScreenerPrefs, saveUserScreenerPrefs } from "../market/watchlists/userScreenerPrefs.js";
import { getUserNotePins, saveUserNotePins } from "../market/watchlists/userNotePins.js";
import { deleteUserElliottCounts, getUserElliottCounts, normalizeCountKey, saveUserElliottCounts } from "../market/watchlists/userElliottCounts.js";
import { createRateLimiter } from "../journal/journalHandlers.js";
import { getUserElliottMap, normalizeMapSymbol, saveUserElliottMap } from "../market/watchlists/userElliottMap.js";
import { BANDS_V1, BANDS_V1_HASH } from "../market/vendor/quantCore.mjs";
import { listUserAlerts, markEventsRead, saveUserAlerts } from "../market/watchlists/userElliottAlerts.js";
import { mergeTaAlerts, taView } from "../market/watchlists/taAlerts.js";
import { Router } from "express";
import { mountFinder } from "../market/patternFinder/routes.js";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { getMarketRuntime } from "../market/runtime.js";
import { KV } from "../market/scanner/scannerJobs.js";
import { expectsLiveTicks, lastCompletedSessionDate, vnDate } from "../market/calendar.js";
import { buildSepaIntraday, sepaIntradayCandidates } from "../market/strategies/sepaIntraday.js";
import { loadVolumeAnalysis } from "../market/scanner/volumeService.js";
import { getEsaSessions, getIntradayCycle, getIntradaySessions, isSessionLive } from "../market/scanner/intradayService.js";
import { buildIntentFootprint } from "../market/scanner/ife.js";
import { loadTickFlows } from "../market/scanner/tickFlowService.js";
import { scoreCustomTickers, parseTickers } from "../market/scanner/customScan.js";
import { attachStructureRr } from "../market/scanner/scanEngine.js";
import { SCANNER_VALIDATION } from "../market/scanner/scannerValidation.js";
import { getNewsForTickers, parseTickers as parseNewsTickers } from "../market/news/newsService.js";
import { getResearchOverview, getResearchSymbol } from "../market/research/researchService.js";
import { createForensicSource, createPortfolioRisk } from "../market/research/deepAnalysis.js";
import { getHistory, saveSnapshot } from "../market/radar/radarHistory.js";
import { getRadarSignals, parseSignalTickers } from "../market/radar/radarSignals.js";
import { createTaIntraday } from "../market/adjusted/taIntraday.js";
import { createTaHours } from "../market/adjusted/taHours.js";
import { createTaFlow } from "../market/adjusted/taFlow.js";
import { loadExchangeByDate, withExchange } from "../market/flowExchange.js";
import { createFlowPressureService } from "../market/flowPressureService.js";
import { MsGarchBusyError } from "../market/volatility/msGarchService.js";
import { IHS_STRATEGY_ID, runTechnicalFilters, STRATEGY_ENGINE, STRATEGY_IDS, strategyIdsFor, strategyKvKey } from "../market/strategies/technicalFilters.js";
import { createScreenerSeries } from "../market/strategies/screenerSeries.js";
import { OBP_R1_KV } from "../market/strategies/obpR1.js";
import { buildPatternNotes, narratePrompt, noteDocIds, noteFacts, sanitizeClientFacts } from "../market/strategies/patternNotes.js";
import { filterConsensus } from "../market/strategies/pring/consensus.js";
import { BREADTH_KV } from "../market/strategies/pring/breadth.js";
import { evaluateRegistry, PRING_REG_HASH, registryHash } from "../market/strategies/pring/registry.js";
import { EV_INDEX_KV, EV_PREFIX, OUT_INDEX_KV, OUT_PREFIX, verifyChain } from "../market/strategies/pring/ledger2.js";
import { SEQ } from "../market/strategies/pring/eprocess.js";
import { loadLedgerIndex } from "../market/ledgerIndex.js";
import { callGeminiJSON } from "../services/geminiClient.js";
import { createExplainState, createNarrateState, explainModels, narrateNotes } from "../market/strategies/patternExplain.js";
import { chartVision, screenerIndex } from "../market/chartVision/chartVision.js";
import { isIndexSymbol, canonicalSymbol, isValidSymbol } from "../market/normalizer.js";
import { SECTOR_RRG_ENGINE, SECTOR_RRG_HISTORY_KV, SECTOR_RRG_KV } from "../market/sectors/sectorRotation.js";
import { ICB_KV } from "../market/sectors/icbTaxonomy.js";
import { tickerSector } from "../market/sectors/tickerSector.js";
import { SECTOR_LADDER_KV } from "../market/sectors/ladder.js";
import { SECTOR_ZONES_KV, ZONE_RESEARCH } from "../market/sectors/zones.js";
import { liveTracking, PERFORMANCE_KV } from "../market/strategies/signalTracking.js";
import { cong0SummaryHandler, cong0SymbolHandler } from "../market/cong0/cong0Service.js";
import { featureGate, readFeatureFlags } from "../market/featureFlags.js";
import { buildVolumeDays, readVolumePace } from "../market/volumeContext.js";
import { CONVERGENCE_EVIDENCE_KV, convergenceEvidenceFresh } from "../market/strategies/convergenceV2.js";
import { opsReport } from "../market/tradingMatrix/matrixOps.js";
import { buildEventReactionStudy, buildLeadershipStudy } from "../market/research/quantEdgeStudies.js";
import { buildEsaEarlySignal, buildEsaSince } from "../market/research/esaEarlySignal.js";
import { ValidationError } from "../market/errors.js";
import { runCpu } from "../market/cpuPool.js";
import { createBatchedSender } from "../market/stream/batchSender.js";


const router = Router();

const splitList = (value) => (typeof value === "string" ? value.split(",").map((s) => s.trim()).filter(Boolean) : []);

function sendError(res, error) {
  const status = Number.isInteger(error?.statusCode) ? error.statusCode : 502;
  const body = { error: error?.message || "Market data request failed." };
  if (Array.isArray(error?.attempts)) body.attempts = error.attempts;
  if (error?.statusCode === 409 && error.current) body.current = error.current; // A2: bản đang lưu để máy khách gộp
  res.status(status).json(body);
}

const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (error) {
    sendError(res, error);
  }
};

const service = () => getMarketRuntime().service;

const ESA_WAIT_MS = Math.max(2_000, Number(process.env.ESA_WAIT_MS) || 20_000);
// ESA R0: anomaly research from Gateway minute bars. This endpoint does not
// emit a return forecast, calibrated probability, or trading recommendation.
router.get("/research/esa/:symbol", handle(async (req, res) => {
  const symbol = canonicalSymbol(req.params.symbol);
  if (!isValidSymbol(symbol) || isIndexSymbol(symbol)) throw new ValidationError("ESA cần mã cổ phiếu hợp lệ.");
  const rt = getMarketRuntime();
  const radarEvents = () => rt.eventRadar.list({ ticker: symbol, limit: 10 }).then((r) => r.events ?? []).catch(() => []);
  // Ngoài phiên ESA chỉ trả "market_closed" -> không dựng 120 phiên nến phút SSI (trước đây treo nhiều phút với mã chưa có đệm).
  if (!isSessionLive()) {
    res.set("Cache-Control", "private, max-age=60");
    return res.json(buildEsaEarlySignal({ symbol, sessions: { sessionLive: false }, events: await radarEvents() }));
  }
  // Trong phiên: chờ tối đa 20 giây; lịch sử nến phút lần đầu tiếp tục dựng nền (đệm 12 giờ) cho lần gọi sau.
  const sessions = await service().cache.wrap(`esa:sessions:${symbol}`, 30_000, () => Promise.race([
    getEsaSessions(rt.service, symbol).catch((error) => ({ error })), // lịch sử GỌN (~0,35 MB/mã) — không giữ nguyên nến phút
    new Promise((resolve) => setTimeout(() => resolve({ building: true }), ESA_WAIT_MS)),
  ]));
  const data = await service().cache.wrap(`esa:early:${symbol}`, 30_000, async () => {
    const events = await radarEvents();
    if (sessions.building || sessions.error) {
      const base = buildEsaEarlySignal({ symbol, sessions: { sessionLive: true, trainSessions: [] }, events });
      return { ...base, reason: sessions.building ? "Đang dựng lịch sử nến phút cho mã này (lần đầu có thể mất vài phút); thử lại sau." : `Nguồn nến phút lỗi: ${sessions.error.message}` };
    }
    return buildEsaEarlySignal({ symbol, sessions, events });
  });
  // N0: ?since=<ISO thời điểm ra tin> -> khối lượng từ lúc ra tin so cùng khung phút các phiên trước (vòng sáng Elite 10).
  const since = typeof req.query.since === "string" ? req.query.since.slice(0, 40) : null;
  const sinceNews = since && !sessions.building && !sessions.error ? buildEsaSince({ sessions, sinceIso: since }) : null;
  res.set("Cache-Control", "private, max-age=15");
  res.json(since ? { ...data, sinceNews } : data);
}));

function shiftDate(date, days) {
  const d = new Date(`${date}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function resolveDailyEventSession(timestamp, sourceDate, bars) {
  const sessions = bars.filter((bar) => !bar.partial).map((bar) => bar.date).sort();
  if (!timestamp) {
    return sessions.includes(sourceDate)
      ? { date: sourceDate, reason: "date_only_legacy_mapping" }
      : { date: null, reason: "date_only_not_a_trading_session" };
  }
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(timestamp));
  const part = (name) => Number(parts.find((item) => item.type === name)?.value ?? NaN);
  const minuteOfDay = part("hour") * 60 + part("minute");
  const beforeOpenSameDay = minuteOfDay < 9 * 60 && sessions.includes(sourceDate);
  // Daily bars cannot isolate an announcement published after the market opens.
  // Use the next full trading session to avoid attributing pre-publication moves.
  const eligible = sessions.find((date) => date > sourceDate || (date === sourceDate && beforeOpenSameDay));
  return {
    date: eligible ?? null,
    reason: eligible === sourceDate ? "before_open_same_session" : "next_full_session_daily_data",
  };
}

// Quant Edge H1: event reaction study. Consensus history is not available here, so this route
// deliberately reports observed reaction and drift, never a surprise score or probability.
router.get("/research/event-reaction", handle(async (req, res) => {
  const symbol = canonicalSymbol(req.query.symbol);
  const eventTimestamp = typeof req.query.eventTimestamp === "string" ? req.query.eventTimestamp : null;
  const timestampMs = eventTimestamp ? Date.parse(eventTimestamp) : null;
  if (eventTimestamp && (!Number.isFinite(timestampMs) || timestampMs > Date.now())) {
    throw new ValidationError("eventTimestamp phải là thời điểm hợp lệ, không ở tương lai.");
  }
  const eventDate = eventTimestamp ? vnDate(new Date(timestampMs)) : String(req.query.eventDate ?? "");
  const eventTimeSource = req.query.eventTimeSource === "gateway_first_seen" ? "gateway_first_seen" : eventTimestamp ? "publisher_timestamp" : "date_only_legacy";
  const eventLabel = String(req.query.eventLabel ?? "").trim().slice(0, 100);
  if (!isValidSymbol(symbol)) throw new ValidationError("Mã chứng khoán không hợp lệ.");
  const eventTime = Date.parse(`${eventDate}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate) || !Number.isFinite(eventTime) || new Date(eventTime).toISOString().slice(0, 10) !== eventDate) {
    throw new ValidationError("eventDate phải là ngày hợp lệ dạng YYYY-MM-DD.");
  }
  if (eventDate > vnDate(new Date())) throw new ValidationError("Ngày sự kiện không được ở tương lai.");
  if (!eventLabel) throw new ValidationError("Nhập tên/loại sự kiện để lưu ngữ cảnh nghiên cứu.");

  const key = `qe:event-reaction:${symbol}:${eventTimestamp ?? eventDate}:${eventTimeSource}:${eventLabel}`;
  const result = await service().cache.wrap(key, 5 * 60_000, async () => {
    const rt = getMarketRuntime();
    const from = shiftDate(eventDate, -90), to = [shiftDate(eventDate, 60), vnDate(new Date())].sort()[0];
    const [stock, index] = await Promise.all([
      service().getOhlcv({ symbol, from, to, adjusted: true }),
      service().getOhlcv({ symbol: "VNINDEX", from, to }),
    ]);
    const mappedSession = resolveDailyEventSession(timestampMs, eventDate, stock.bars);
    if (!mappedSession.date) throw new ValidationError("Không tìm thấy phiên giao dịch đầy đủ sau thời điểm tin trong dữ liệu giá.");
    const [tick] = await Promise.all([
      loadTickFlows({ store: rt.store, hub: null, symbol, from: mappedSession.date, to: mappedSession.date }),
    ]);
    return buildEventReactionStudy({
      symbol, eventDate: mappedSession.date, eventLabel, stockBars: stock.bars, benchmarkBars: index.bars,
      eventTimestamp: eventTimestamp ? new Date(timestampMs).toISOString() : null,
      eventTimeSource, sourceEventDate: eventDate, timeMappingReason: mappedSession.reason,
      tickFlow: tick.history.get(mappedSession.date) ?? null,
      source: stock.provenance?.source ?? null, priceBasis: stock.priceBasis ?? null,
      fallbackReason: stock.provenance?.fallbackReason ?? null,
    });
  });
  res.set("Cache-Control", "private, max-age=60");
  res.json(result);
}));

// Quant Edge H2: mô tả độ bền leadership theo regime trên dữ liệu daily đã lưu.
// Tập mã và ngành hiện tại được dùng xuyên lịch sử; payload luôn công bố giới hạn này.
router.get("/research/leadership", handle(async (req, res) => {
  const lookback = Math.min(126, Math.max(20, Number(req.query.lookback) || 63));
  const horizon = Math.min(60, Math.max(5, Number(req.query.horizon) || 20));
  const key = `qe:leadership:${lookback}:${horizon}`;
  const result = await service().cache.wrap(key, 10 * 60_000, async () => {
    const rt = getMarketRuntime();
    const index = await service().getOhlcv({ symbol: "VNINDEX", range: "2y", limit: 600 });
    const bars = index.bars.filter((b) => !b.partial);
    if (bars.length <= horizon) return { status: "insufficient_data", reason: "Chưa đủ lịch sử VN-Index cho horizon yêu cầu." };
    const from = bars[Math.max(0, bars.length - lookback - horizon - 5)].date;
    const to = bars.at(-1).date;
    const universeResult = await service().getUniverse();
    const symbols = universeResult.tickers.map((x) => String(x.ticker).toUpperCase());
    const [marketRows, regimeRows] = await Promise.all([
      rt.store.getMarketDailyRange({ from, to, symbols }),
      rt.store.selectRows("market_regime_daily", { gte: { trading_date: from }, lte: { trading_date: to }, order: "trading_date.asc" }),
    ]);
    const universe = universeResult.tickers ?? [];
    const allowed = new Set(universe.map((x) => String(x.ticker).toUpperCase()));
    const filtered = marketRows.filter((x) => allowed.has(String(x.symbol).toUpperCase()));
    const analysis = buildLeadershipStudy({ marketRows: filtered, universe, indexBars: bars, regimeRows, lookback, horizon });
    return { ...analysis, meta: { ...analysis.meta, universeSource: universeResult.provenance?.source ?? null, priceSource: index.provenance?.source ?? null } };
  });
  res.set("Cache-Control", "private, max-age=300");
  res.json(result);
}));

router.get("/status", handle(async (req, res) => {
  const rt = getMarketRuntime();
  res.set("Cache-Control", "no-store");
  res.json({ ...(await rt.service.status()), ingestor: { enabled: rt.started, jobs: rt.scheduler.status() }, tickRecorder: rt.tickRecorder.status(), eventRadar: rt.eventRadar.status() });
}));

router.get("/quotes", handle(async (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json(await service().getQuotes(splitList(req.query.symbols)));
}));

// Tương thích tham số của Project A /api/ohlcv (ticker, range, limit).
router.get("/ohlcv", handle(async (req, res) => {
  const q = req.query;
  res.set("Cache-Control", "private, max-age=30");
  res.json(await service().getOhlcv({
    symbol: q.symbol ?? q.ticker,
    resolution: q.resolution,
    from: q.from,
    to: q.to,
    range: q.range,
    limit: q.limit,
    adjusted: q.adjusted,
  }));
}));

router.get("/securities", handle(async (req, res) => {
  res.set("Cache-Control", "private, max-age=300");
  res.json(await service().getSecurities({ exchange: req.query.exchange, index: req.query.index, q: req.query.q }));
}));

// Tương thích Project A /api/universe.
router.get("/universe", handle(async (req, res) => {
  res.set("Cache-Control", "private, max-age=600");
  res.json(await service().getUniverse());
}));

router.get("/indices/:code", handle(async (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json(await service().getIndexSnapshot(req.params.code));
}));

router.get("/indices/:code/components", handle(async (req, res) => {
  res.set("Cache-Control", "private, max-age=600");
  res.json(await service().getIndexComponents(req.params.code));
}));

// Tương thích Project A /api/market-data/breadth ({ advancers, decliners }).
// TOPBAR T1 — một snapshot cho thanh ngang; mỗi khối có DataMeta (nguồn, trạng thái, asOf, tuổi, lý do).
router.get("/topbar", handle(async (req, res) => {
  const rt = getMarketRuntime();
  const data = await rt.service.cache.wrap("topbar:snapshot", 15_000, () => rt.topbar.snapshot());
  res.set("Cache-Control", "public, max-age=10");
  res.json(data);
}));

router.get("/breadth", handle(async (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json(await service().getBreadth(typeof req.query.index === "string" ? req.query.index : "VNINDEX"));
}));

// Siêu Quét AI (engine trên Gateway, nguồn SSI). Cùng định dạng với Project A
// /api/sieu-quet-ai/scanner: { generatedAt, indexState, items, totalCount } + dataAsOf/meta.
// v2: R/R gắn lúc đọc từ bản tóm tắt cấu trúc (job 15:47, Volume) + nhãn bằng chứng của kiểm định đặt trước (SQ-prereg.md).
async function structureSummaryOrNull(rt) {
  try { return (await rt.structure?.summary?.()) ?? null; } catch { return null; }
}
router.get("/scanner", handle(async (req, res) => {
  const rt = getMarketRuntime();
  const doc = (await rt.store.getKv(KV.latest))?.value;
  if (!doc) {
    res.status(503).json({ error: "Siêu Quét trên Gateway chưa có kết quả (chưa chạy scanUniverse)." });
    return;
  }
  res.set("Cache-Control", "public, max-age=60");
  // Bậc Mở rộng chỉ trả khi cờ đang bật (tắt cờ sau khi từng bật: y như trước ngay, không chờ lần quét mới).
  const { extended, ...rest } = doc;
  res.json({ ...rest, ...(extended && rt.features?.universeTiers ? { extended } : {}), items: attachStructureRr(doc.items ?? [], await structureSummaryOrNull(rt)), validation: SCANNER_VALIDATION });
}));
// Bộ lọc kỹ thuật độc lập của tab TA VN-Index (CAMSLIM Cup & Handle, Base Breakout) — xem strategies/technicalFilters.js.
// SEPA SP6: cảnh báo phá vỡ trong phiên cho mã SEPA đang chờ pivot (KV strategies:sepa + quotes trong phiên).
// IA0: mốc "phá vỡ từ mấy giờ" lưu bền trong KV (sống qua khởi động lại Gateway); giá lấy theo lô ≤ 200 mã, lô lỗi không làm hỏng cả lượt;
// sự kiện quyền (corporateActions) để quy đổi pivot / TB50 vào ngày GDKHQ.
const SEPA_FIRST_SEEN_KV = "sepa-intraday:first-seen";
let sepaFirstSeen = null;
async function quotesInBatches(service, symbols, size = 200) {
  const quotes = {}, missing = [];
  for (let i = 0; i < symbols.length; i += size) {
    const part = symbols.slice(i, i + size);
    try { const q = await service.getQuotes(part); Object.assign(quotes, q?.quotes ?? q); }
    catch { missing.push(...part); }
  }
  return { quotes, missing };
}
// IA2: cảnh báo trong phiên gộp các bộ lọc (engine chạy nền trên Gateway). ?source=sepa|camslim|base-breakout, ?since=ISO, ?date=YYYY-MM-DD.
// Bản chụp cũ hơn 60 giây (ngoài phiên vòng nền không chạy) -> đánh giá một lượt, chung khoá cache 30 giây.
router.get("/strategies/intraday", handle(async (req, res) => {
  const rt = getMarketRuntime();
  const q = req.query ?? {};
  const source = ["sepa", "camslim", "base-breakout"].includes(String(q.source)) ? String(q.source) : null;
  const since = typeof q.since === "string" && !Number.isNaN(Date.parse(q.since)) ? new Date(q.since).toISOString() : null;
  const date = typeof q.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(q.date) ? q.date : null;
  if (rt.intradayAlerts.snapshotAge() > 60_000) await rt.service.cache.wrap("intraday-alerts:tick", 30_000, () => rt.intradayAlerts.tick({ force: true }));
  res.set("Cache-Control", "private, max-age=20");
  res.json(rt.intradayAlerts.read({ source, since, date }));
}));
// SM2 · OBP-r1: kết quả kiểm định đặt trước (chỉ đọc; job chạy một lần trên Gateway, xem strategies/obpR1.js).
router.get("/research/obp-r1", handle(async (_req, res) => {
  const result = (await getMarketRuntime().store.getKv(OBP_R1_KV))?.value ?? null;
  res.json(result ?? { rule: "OBP-r1", status: "PENDING" });
}));

router.get("/strategies/sepa/intraday", handle(async (req, res) => {
  const rt = getMarketRuntime();
  const data = await rt.service.cache.wrap("sepa-intraday", 30_000, async () => {
    const doc = (await rt.store.getKv(strategyKvKey("sepa")))?.value ?? null;
    if (!doc) return { error: "Chưa có kết quả quét SEPA." };
    const now = new Date(), today = vnDate(now);
    if (!sepaFirstSeen) {
      const saved = (await rt.store.getKv(SEPA_FIRST_SEEN_KV).catch(() => null))?.value;
      sepaFirstSeen = new Map(saved?.date === today ? Object.entries(saved.seen ?? {}) : []);
    }
    for (const k of sepaFirstSeen.keys()) if (!k.startsWith(today)) sepaFirstSeen.delete(k);
    // IA2: quote REST và bản quét không có sàn -> lấy từ danh sách Siêu Quét (HNX / UPCoM khớp tới 15:00, phiên 270 phút).
    const exch = new Map(((await rt.store.getKv("scanner:universe").catch(() => null))?.value?.tickers ?? []).map((x) => [x.ticker, x.exchange]));
    const docEx = { ...doc, results: (doc.results ?? []).map((r) => (r.exchange || !exch.get(r.ticker) ? r : { ...r, exchange: exch.get(r.ticker) })) };
    const symbols = sepaIntradayCandidates(docEx).map((r) => r.ticker);
    const { quotes, missing } = await quotesInBatches(rt.service, symbols);
    const corpEvents = new Map();
    await Promise.all(symbols.map(async (s) => { try { corpEvents.set(s, (await rt.corporateActions.get(s)).events); } catch { /* không có sự kiện -> phát hiện qua giá tham chiếu */ } }));
    const before = sepaFirstSeen.size;
    const out = buildSepaIntraday({ doc: docEx, quotes, now, firstSeen: sepaFirstSeen, corpEvents, missing });
    if (sepaFirstSeen.size !== before) await rt.store.setKv(SEPA_FIRST_SEEN_KV, { date: today, seen: Object.fromEntries(sepaFirstSeen) }).catch(() => {});
    return out;
  });
  if (data.error) { res.status(503).json(data); return; }
  res.set("Cache-Control", "private, max-age=20");
  res.json(data);
}));

// Pattern Scanner v2 (Pring) — bảng phụ: mô hình đầy đủ (hình học, vòng đời, checklist) khung ngày + tuần và nến để vẽ.
// Cùng chuỗi giá điều chỉnh với job quét (chỉ đọc kho, không gọi SSI); bộ nhớ đệm 10 phút / mã.
router.get("/strategies/patterns/:symbol", handle(async (req, res) => {
  const symbol = String(req.params.symbol || "").toUpperCase();
  if (!/^[A-Z0-9]{2,10}$/.test(symbol)) { res.status(400).json({ error: "Mã không hợp lệ." }); return; }
  const rt = getMarketRuntime();
  const data = await rt.service.cache.wrap(`patterns-detail:${symbol}`, 10 * 60_000, async () => {
    const loadSeries = await createScreenerSeries({ store: rt.store, corporateActions: rt.corporateActions }).prepare([symbol]);
    return runCpu("patternDetail", [symbol, await loadSeries(symbol)]);
  });
  if (!data) { res.status(404).json({ error: `Chưa có chuỗi giá cho ${symbol}.` }); return; }
  res.set("Cache-Control", "private, max-age=120");
  res.json(data);
}));

// AI Chart Vision v2 — phân tích đa khung D/W/M từ chuỗi giá điều chỉnh (chỉ đọc kho, không gọi SSI, không gọi AI) + các bộ lọc
// đang chứa mã (đọc KV strategies:<id>, chỉ mục dùng chung 5 phút). Bộ nhớ đệm 10 phút / mã.
router.get("/chart-vision/:symbol", handle(async (req, res) => {
  const symbol = String(req.params.symbol || "").toUpperCase();
  if (!/^[A-Z0-9]{2,10}$/.test(symbol)) { res.status(400).json({ error: "Mã không hợp lệ." }); return; }
  const rt = getMarketRuntime();
  const index = await rt.service.cache.wrap("chart-vision:screeners", 5 * 60_000, async () => {
    const docs = {};
    for (const id of STRATEGY_IDS) docs[id] = (await rt.store.getKv(strategyKvKey(id)))?.value ?? null;
    return screenerIndex(docs);
  });
  const data = await rt.service.cache.wrap(`chart-vision:${symbol}`, 10 * 60_000, async () => {
    const isIndex = isIndexSymbol(symbol);
    const loadSeries = await createScreenerSeries({ store: rt.store, corporateActions: rt.corporateActions }).prepare(isIndex ? [] : [symbol]);
    const raw = isIndex ? { bars: await loadSeries.index(symbol), priceBasis: "INDEX_POINTS" } : await loadSeries(symbol);
    const bars = (raw?.bars ?? []).filter((b) => !b.partial && b.open > 0 && b.high > 0 && b.low > 0 && b.close > 0)
      .map((b) => ({ date: b.date, open: b.open, high: Math.max(b.high, b.open, b.close), low: Math.min(b.low, b.open, b.close), close: b.close, volume: b.volume ?? 0 }));
    if (bars.length < 60) return null;
    return { ...chartVision(symbol, bars, { screeners: index.get(symbol) ?? [], isIndex }), priceBasis: raw.priceBasis ?? "UNKNOWN", warnings: raw.warnings ?? [] };
  });
  if (!data) { res.status(404).json({ error: `Chưa đủ chuỗi giá cho ${symbol} (cần ≥ 60 phiên).` }); return; }
  res.set("Cache-Control", "private, max-age=120");
  res.json(data);
}));

// Smart Note v2 (N1, 28/11): mô hình mà các bộ lọc tab Kỹ thuật đang phát hiện cho một mã — Pring (chi tiết, chung bộ đệm với
// /strategies/patterns/:symbol) + CAN SLIM / Base Breakout / SEPA / Hợp lưu (đọc KV, chỉ mục 5 phút). Chỉ đọc, không quét lại.
/** T-066 PR0b: dùng chung một lần nạp chuỗi trong một yêu cầu (xem strategies/onceSeries.js). */
const seriesOnce = (rt, symbol, tm = null) => onceSeries(() => createScreenerSeries({ store: rt.store, corporateActions: rt.corporateActions }).prepare([symbol]), symbol, tm);
async function patternNotesFor(rt, symbol, getSeries = seriesOnce(rt, symbol)) {
  const ids = noteDocIds(rt.features);
  // T-237 F2 (X6): đủ nguồn -> đệm 5 phút; có nguồn đọc ra rỗng -> chỉ đệm 30 giây để lần sau đọc lại sớm (trước: giữ rỗng 5 phút).
  const docsKey = `pattern-notes:docs:${ids.length}`;
  let fresh = false;
  const docs = await rt.service.cache.wrap(docsKey, 5 * 60_000, async () => {
    fresh = true;
    const out = {};
    for (const id of ids) out[id] = (await rt.store.getKv(strategyKvKey(id)))?.value ?? null;
    return out;
  });
  if (fresh && Object.values(docs).some((d) => d == null)) rt.service.cache.set(docsKey, docs, 30_000);
  const detail = await rt.service.cache.wrap(`patterns-detail:${symbol}`, 10 * 60_000, async () => runCpu("patternDetail", [symbol, await getSeries()]));
  return buildPatternNotes(symbol, { detail, docs });
}
router.get("/pattern-notes/:symbol", handle(async (req, res) => {
  const symbol = String(req.params.symbol || "").toUpperCase();
  if (!/^[A-Z0-9]{2,10}$/.test(symbol)) { res.status(400).json({ error: "Mã không hợp lệ." }); return; }
  const data = await patternNotesFor(getMarketRuntime(), symbol);
  res.set("Cache-Control", "private, max-age=120");
  res.json(data);
}));

// Pring Insight PI-1 (T-049, docs/pring/t049): chuỗi bối cảnh + dự báo mô hình kế tiếp + đồng thuận bộ lọc + OB gần giá cho một mã.
// Sau cờ FEATURE_PRING_INSIGHT (tắt -> 404, không tính gì). Tính ngoài luồng chính (runCpu), đệm 10 phút theo mã. Nhãn: mô tả, chưa kiểm định.
router.get("/pring/insight/:symbol", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "pringInsight")) return;
  const symbol = String(req.params.symbol || "").toUpperCase();
  if (!/^[A-Z0-9]{2,10}$/.test(symbol)) { res.status(400).json({ error: "Mã không hợp lệ." }); return; }
  // Chỉ đệm phần rút gọn; chưa có tài liệu OBP-r1 thì đệm ngắn (5 phút) để nhận bản mới sớm.
  const obpKey = "pring-insight:obp";
  let slim = rt.service.cache.get(obpKey);
  if (slim === undefined) {
    const doc = (await rt.store.getKv(OBP_R1_KV))?.value ?? null;
    slim = doc ? { verdict: doc.verdict ?? null, descriptive: { baseSet: doc.descriptive?.baseSet ?? null } } : null;
    rt.service.cache.set(obpKey, slim, slim ? 60 * 60_000 : 5 * 60_000);
  }
  // T-060 PI-3a: FEATURE_PRING_INSIGHT_V2 -> thêm hình mô hình (geometry). Khoá đệm riêng để bật/tắt không lẫn bản cũ.
  const v2 = Boolean(rt.features?.pringInsightV2);
  // T-066 PR0: Server-Timing (chỉ tiêu đề). Lần trúng đệm không có mục series/cpu — đúng ý nghĩa: không tốn gì.
  const tm = createTimer();
  const getSeries = seriesOnce(rt, symbol, tm);
  const insight = await rt.service.cache.wrap(`pring-insight:${v2 ? "v2:" : ""}${symbol}`, 10 * 60_000, async () => {
    const series = await getSeries();
    return tm.time("cpu", () => runCpu("pringInsight", [symbol, series, { obpDoc: slim, ...(v2 ? { v2: true } : {}) }]));
  });
  if (!insight) { res.status(404).json({ error: `Chưa đủ chuỗi giá cho ${symbol} (cần ≥ 61 phiên).` }); return; }
  let consensus = null, notes = null;
  try { notes = await tm.time("notes", () => patternNotesFor(rt, symbol, getSeries)); consensus = filterConsensus(notes.models); } catch { consensus = null; }
  // PI-2: độ rộng thị trường (KV do vòng 15:45 ghi). Thiếu -> null (giao diện ẩn mục); cũ hơn dữ liệu insight -> cờ stale.
  const breadth = await rt.service.cache.wrap("pring-insight:breadth", 5 * 60_000, async () => (await rt.store.getKv(BREADTH_KV))?.value ?? null);
  // 19/12 sửa nóng: route KHÔNG kích job pringBreadth nữa (nạp bộ đệm cả universe ngoài 15:45 — nghi gây khởi động lại Gateway 00:11 19/12).
  // Độ rộng chỉ tính trong vòng 15:45 (scanStrategies, dùng lại bộ đệm của bộ lọc); job pringBreadth còn để chạy tay (admin).
  const breadthOut = breadth ? { ...breadth, days: (breadth.days ?? []).slice(-20), stale: Boolean(insight.dataAsOf && breadth.dataAsOf < insight.dataAsOf) } : null;
  res.set("Cache-Control", "private, max-age=120");
  const st = tm.header(); if (st) res.set("Server-Timing", st);
  // T-066 PR2: bản đồ mức giá (MapItemV1) sau cờ FEATURE_INSIGHT_MAP (cần v2). Cờ tắt -> không có trường `map`, phản hồi y như trước.
  const map = rt.features?.insightMap && v2 && insight.geometry
    ? { v: 1, items: [...toMapItems(insight.geometry, { tf: "D" }), ...toMapItems(insight.weekly?.geometry, { tf: "W" }), ...toNoteMapItems(notes?.models, { asOf: insight.dataAsOf })] } : null; // GĐ2: CAN SLIM, IHS, Base
  res.json({ ...insight, consensus, breadth: breadthOut, ...(map ? { map } : {}) });
}));

// T-051 L4: registry challenger Pring (chỉ admin; FEATURE_PRING_REGISTRY). Đọc sổ PRL-v1 + kết quả, kiểm chuỗi băm, trạng thái e-process.
router.get("/pring/registry", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "pringRegistry")) return;
  if (!isAdmin(req)) { res.status(401).json({ error: "Cần MARKET_ADMIN_TOKEN hợp lệ." }); return; }
  const ev = await loadLedgerIndex(rt.store, EV_INDEX_KV, EV_PREFIX), out = await loadLedgerIndex(rt.store, OUT_INDEX_KV, OUT_PREFIX);
  const evDocs = [];
  for (const d of ev.dates) { const doc = (await rt.store.getKv(EV_PREFIX + d))?.value; if (doc) evDocs.push(doc); }
  const pairs = [];
  for (const d of out.dates) { const o = (await rt.store.getKv(OUT_PREFIX + d))?.value; const e = evDocs.find((x) => x.date === d); if (o && e) pairs.push({ ev: e, out: o }); }
  res.set("Cache-Control", "no-store");
  res.json({
    hash: { locked: PRING_REG_HASH, actual: registryHash(), ok: PRING_REG_HASH === registryHash() },
    ledger: { days: ev.dates.length, first: ev.dates[0] ?? null, last: ev.dates.at(-1) ?? null, scoredDays: out.dates.length, chain: verifyChain(evDocs), events: evDocs.reduce((s, d) => s + (d.events?.length ?? 0), 0) },
    seq: SEQ, challengers: evaluateRegistry(pairs), label: "Mô tả, chưa kiểm định",
  });
}));

// Smart Note v2 (Q4): tóm tắt 3 câu bằng Gemini trên Gateway — chỉ từ số liệu đã tính; cần đăng nhập; bộ đệm 6 giờ theo
// mã + ngày dữ liệu + dữ kiện; mỗi tài khoản tối đa 1 lần gọi mới / 20 giây (giữ hạn mức miễn phí).
// T-235 PR 4: câu AI qua kiểm số + cụm cấm như /explain (narrateNotes trong patternExplain.js).
const narrateState = createNarrateState();
router.post("/pattern-notes/:symbol/narrate", handle(async (req, res) => {
  const userId = await verifyUser(req.headers.authorization);
  const symbol = String(req.params.symbol || "").toUpperCase();
  if (!/^[A-Z0-9]{2,10}$/.test(symbol)) { res.status(400).json({ error: "Mã không hợp lệ." }); return; }
  if (!process.env.GEMINI_API_KEY) { res.status(503).json({ error: "Chưa cấu hình AI trên Gateway." }); return; }
  const notes = await patternNotesFor(getMarketRuntime(), symbol);
  const clientFacts = sanitizeClientFacts(req.body?.facts);
  const call = () => callGeminiJSON({
    systemPrompt: "Bạn là chuyên gia phân tích kỹ thuật chứng khoán Việt Nam. Chỉ dùng số liệu được cung cấp, không bịa số, không nói xác suất, không khuyến nghị mua / bán.",
    parts: [{ text: narratePrompt(symbol, noteFacts(notes), clientFacts) }], timeoutMs: 45_000,
  });
  const { status, body } = await narrateNotes({ state: narrateState, symbol, notes, clientFacts, userId, call });
  res.status(status).json(body);
}));

// T-233 R4 (FEATURE_SN_V3): AI diễn giải ≤ 3 mô hình đứng đầu Smart Note. Trình duyệt chỉ gửi id; Gateway dựng dữ kiện,
// kiểm số + cụm cấm, LRU theo mã:ngày dữ liệu:băm, trần lượt / ngày. Cờ tắt -> 404 như chưa có route.
const explainState = createExplainState();
router.post("/pattern-notes/:symbol/explain", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "snV3")) return;
  const userId = await verifyUser(req.headers.authorization);
  const symbol = String(req.params.symbol || "").toUpperCase();
  if (!/^[A-Z0-9]{2,10}$/.test(symbol)) { res.status(400).json({ error: "Mã không hợp lệ." }); return; }
  if (!process.env.GEMINI_API_KEY) { res.status(503).json({ error: "Chưa cấu hình AI trên Gateway." }); return; }
  const notes = await patternNotesFor(rt, symbol);
  const call = (prompt) => callGeminiJSON({
    systemPrompt: "Bạn là chuyên gia phân tích kỹ thuật chứng khoán Việt Nam. Chỉ thuật lại số liệu được cung cấp, không bịa số, không nói xác suất, không khuyến nghị mua / bán.",
    parts: [{ text: prompt }], timeoutMs: 45_000,
  });
  const { status, body } = await explainModels({ state: explainState, symbol, notes, ids: req.body?.ids, userId, call });
  res.set("Cache-Control", "no-store");
  res.status(status).json(body);
}));

// Lọc ngành (L1): xoay vòng ngành ICB (VNDirect cấp 2/3) — RRG tuần JdK so VN-Index, chỉ số ngành tổng hợp. Job buildSectorRotation
// 15:50 ghi KV; chưa có -> chạy một lần (cache 10 phút). Không gọi SSI.
async function sectorDoc(rt, key) {
  let doc = (await rt.store.getKv(key))?.value ?? null;
  // Migrate only the summary snapshot; the historical detail KV has a different schema.
  const needs4d = key === SECTOR_RRG_KV && doc?.engine === SECTOR_RRG_ENGINE
    && (doc.sectors ?? []).some((sector) => !sector.rrg4d?.version || !sector.rrg4dTrail?.version);
  if (!doc || needs4d) {
    await rt.service.cache.wrap("sectors:build", 10 * 60_000, () => rt.jobs.buildSectorRotation());
    doc = (await rt.store.getKv(key))?.value ?? null;
  }
  return doc;
}
router.get("/sectors/rrg", handle(async (req, res) => {
  const doc = await sectorDoc(getMarketRuntime(), SECTOR_RRG_KV);
  if (!doc) { res.status(503).json({ error: "Chưa dựng được xoay vòng ngành." }); return; }
  const level = Number(req.query.level) || null;
  res.set("Cache-Control", "public, max-age=120");
  res.json(level ? { ...doc, sectors: doc.sectors.filter((s) => s.level === level) } : doc);
}));
// Thang kỳ hạn ngành (LD1): 1, 5, 20 phiên và 8, 13, 26 tuần, kèm bảng đối chiếu với bộ phân ngành Siêu Quét.
router.get("/sectors/ladder", handle(async (req, res) => {
  const doc = await sectorDoc(getMarketRuntime(), SECTOR_LADDER_KV);
  if (!doc) { res.status(503).json({ error: "Chưa dựng được thang kỳ hạn ngành." }); return; }
  res.set("Cache-Control", "public, max-age=120");
  res.json(doc);
}));
router.get("/sectors/taxonomy", handle(async (req, res) => {
  const doc = (await getMarketRuntime().store.getKv(ICB_KV))?.value ?? null;
  if (!doc) { res.status(503).json({ error: "Chưa có phân ngành ICB." }); return; }
  res.set("Cache-Control", "public, max-age=3600");
  res.json(doc);
}));
// Top 20 v2 (T2/T5) — mô hình M1 đa yếu tố (18 yếu tố, phân rã đóng góp), nhãn T3 và sổ theo dõi thực tế.
router.get("/alpha/top20", handle(async (req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.json(await getMarketRuntime().alpha.top20());
}));

// Radar Top 20 (T0) — thành phần đầu vào (RS 3 tháng căn ngày với VN-Index, GTGD 20/250, PVT, A/D, thanh khoản) cho cả universe.
router.get("/top20/inputs", handle(async (req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.json(await getMarketRuntime().top20.inputs());
}));

// Trading Matrix (M1) — trạng thái thị trường đa nguồn: regime, độ rộng (cuối phiên + trong phiên, có mẫu số), dòng tiền
// (tách nguồn), biến động, pha phiên, sức khoẻ từng nguồn. ?scope=VNINDEX|VN30|UNIVERSE
router.get("/trading-matrix/overview", handle(async (req, res) => {
  const rt = getMarketRuntime();
  const scope = String(req.query.scope ?? "VNINDEX").toUpperCase();
  const live = expectsLiveTicks();
  const data = await rt.service.cache.wrap(`matrix:overview:${scope}`, live ? 20_000 : 5 * 60_000, () => rt.matrix.overview({ scope }));
  res.set("Cache-Control", live ? "private, max-age=15" : "private, max-age=120");
  res.json(data);
}));
// Trading Matrix (M2) — heatmap ngành (RS so VN-Index × độ rộng ngành × GTGD) + mã biến động đáng chú ý (không có trọng số chỉ số).
router.get("/trading-matrix/sectors", handle(async (req, res) => {
  const rt = getMarketRuntime();
  const scope = String(req.query.scope ?? "VNINDEX").toUpperCase();
  const data = await rt.service.cache.wrap(`matrix:sectors:${scope}`, 5 * 60_000, () => rt.matrix.sectors({ scope }));
  res.set("Cache-Control", "private, max-age=120");
  res.json(data);
}));
// Trading Matrix — Index Impact (spec §6.8): điểm đóng góp từng mã vào VN-Index một phiên đã chốt, kèm kiểm tra Σ đóng góp vs thật.
router.get("/trading-matrix/index-impact", handle(async (req, res) => {
  if (String(req.query.live ?? "") === "1") {
    res.set("Cache-Control", "no-store");
    res.json(await getMarketRuntime().matrix.impactLive());
    return;
  }
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date ?? "")) ? String(req.query.date) : null;
  res.set("Cache-Control", "public, max-age=300");
  res.json(await getMarketRuntime().matrix.impact(date));
}));
router.get("/trading-matrix/movers", handle(async (req, res) => {
  const rt = getMarketRuntime();
  const scope = String(req.query.scope ?? "VN30").toUpperCase();
  const data = await rt.service.cache.wrap(`matrix:movers:${scope}`, 5 * 60_000, () => rt.matrix.movers({ scope }));
  res.set("Cache-Control", "private, max-age=120");
  res.json(data);
}));
// Trading Matrix (M3) — sổ tín hiệu kịch bản (ghi đúng thời điểm), kết quả thực tế T+1/3/5/10 trên VN-Index, kiểm định đặt trước.
router.get("/trading-matrix/signals", handle(async (req, res) => {
  const scope = String(req.query.scope ?? "VNINDEX").toUpperCase();
  res.set("Cache-Control", "public, max-age=300");
  res.json(await getMarketRuntime().matrix.signals({ scope }));
}));
// Trading Matrix (M6) — báo cáo vận hành: dữ liệu thiếu, sức khoẻ nguồn, khối lượng cảnh báo, độ trôi mô hình, kho cục bộ, nhật ký quy tắc.
router.get("/trading-matrix/ops", handle(async (req, res) => {
  if (!isAdmin(req)) { res.status(401).json({ error: "Cần MARKET_ADMIN_TOKEN hợp lệ." }); return; }
  const rt = getMarketRuntime();
  res.set("Cache-Control", "no-store");
  res.json(await opsReport({ store: rt.store, matrix: rt.matrix }));
}));
// M5 rollback mô hình / M6 phát lại (admin, Bearer MARKET_ADMIN_TOKEN).
router.post("/trading-matrix/admin/model", handle(async (req, res) => {
  if (!isAdmin(req)) { res.status(401).json({ error: "Cần MARKET_ADMIN_TOKEN hợp lệ." }); return; }
  res.json(await getMarketRuntime().matrix.setActiveModel(String(req.body?.id ?? "")));
}));
router.post("/trading-matrix/admin/replay", handle(async (req, res) => {
  if (!isAdmin(req)) { res.status(401).json({ error: "Cần MARKET_ADMIN_TOKEN hợp lệ." }); return; }
  const { scope = "VNINDEX", from, to } = req.body ?? {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(from)) || !/^\d{4}-\d{2}-\d{2}$/.test(String(to))) { res.status(400).json({ error: "from / to dạng YYYY-MM-DD." }); return; }
  res.json(await getMarketRuntime().matrix.replay({ scope: String(scope).toUpperCase(), from, to }));
}));
router.get("/trading-matrix/history", handle(async (req, res) => {
  const scope = String(req.query.scope ?? "VNINDEX").toUpperCase();
  res.set("Cache-Control", "public, max-age=300");
  res.json({ scope, rows: await getMarketRuntime().matrix.history({ scope, limit: Math.min(Number(req.query.limit) || 60, 250) }) });
}));

// Cấu trúc thị trường đa khung (T4) — bản tóm tắt toàn universe (job 15:47) để làm giàu bảng bộ lọc.
router.get("/structure-summary", handle(async (req, res) => {
  const doc = await getMarketRuntime().structure.summary();
  if (!doc) { res.status(404).json({ error: "Chưa có bản tóm tắt cấu trúc (job scanStructure chạy 15:47 ngày giao dịch)." }); return; }
  res.set("Cache-Control", "public, max-age=300");
  res.json(doc);
}));

// Cổng 0 v0.4 — Bộ Lọc phần 1: pha, chu kỳ, vùng điều chỉnh, đa khung (job scanCong0 15:50). Chỉ mô tả trước Cổng 1.
// Công tắc tính năng hiện hành (giao diện đọc để ẩn / hiện Phần 1, cột "Pha v0.4", tab Chu kỳ 3D). Chỉ đúng / sai, không lộ giá trị biến môi trường.
router.get("/features", handle(async (req, res) => {
  res.set("Cache-Control", "public, max-age=60");
  res.json(getMarketRuntime().features ?? { cong0: true, cycle3d: false, journal: false });
}));
const gated = (res, rt, key) => { const g = featureGate(rt.features, key); if (g) res.status(g.status).json(g.body); return Boolean(g); };
// C3 Số nền ngôi sao Danh mục (FEATURE_WATCHLIST_PULSE): KL TB20, ATR14%, F(m) theo sàn từ phiên đã đóng. Tắt -> 404; quá 60 mã -> 400.
router.get("/watchlist/baseline", handle(async (req, res) => {
  const rt = getMarketRuntime();
  const r = await handleBaselineRequest({ features: rt.features, baselineService: rt.watchlistBaseline, query: req.query });
  if (r.cacheControl) res.set("Cache-Control", r.cacheControl);
  res.status(r.status).json(r.body);
}));
// Nhóm cổ phiếu NG-v1 (FEATURE_STOCK_GROUPS): job buildStockGroups 16:05 ghi KV; chưa có bản -> dựng một lần (khoá 10 phút). Chỉ đọc kho.
router.get("/groups", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "stockGroups")) return;
  let doc = await rt.stockGroups?.latest();
  if (!doc && rt.jobs?.buildStockGroups) {
    await rt.service.cache.wrap("groups:build", 10 * 60_000, () => rt.jobs.buildStockGroups()).catch(() => null);
    doc = await rt.stockGroups?.latest();
  }
  if (!doc) { res.status(503).json({ error: "Chưa dựng được Nhóm cổ phiếu (job chạy 16:05 ngày giao dịch)." }); return; }
  res.set("Cache-Control", "public, max-age=120");
  res.json(doc);
}));
// Radar dẫn dắt ngành A-r1 (FEATURE_SECTOR_RADAR): dựng sau job Top 20 lúc 16:10; chưa có bản -> chạy Top 20 một lần (khoá 10 phút).
router.get("/sector-radar", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "sectorRadar")) return;
  let doc = await rt.sectorRadar?.latest();
  if (!doc && rt.jobs?.buildAlphaTop20) {
    await rt.service.cache.wrap("radar:build", 10 * 60_000, () => rt.jobs.buildAlphaTop20()).catch(() => null);
    doc = await rt.sectorRadar?.latest();
  }
  if (!doc) { res.status(503).json({ error: "Chưa dựng được Radar dẫn dắt ngành (chạy sau Top 20 lúc 16:10 ngày giao dịch)." }); return; }
  res.set("Cache-Control", "public, max-age=120");
  res.json(doc);
}));
// Mô hình rủi ro RISK-r1 (FEATURE_QUANT_RISK, docs/quant-models): dự báo dựng sau Top 20 lúc 16:10; nhãn "Mô tả, chưa kiểm định" tới khi qua cổng.
router.get("/quant/risk/:ticker", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "quantRisk")) return;
  const t = String(req.params.ticker ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9]{3,10}$/.test(t)) { res.status(400).json({ error: "Mã không hợp lệ." }); return; }
  const f = await rt.quantRisk?.forecast(t);
  if (!f) { res.status(503).json({ error: "Chưa có dự báo rủi ro (dựng sau Top 20 lúc 16:10 ngày giao dịch)." }); return; }
  if (!f.row) { res.status(404).json({ error: `${t} không có trong universe theo thời điểm của ngày ${f.dataAsOf} (thiếu lịch sử, thanh khoản thấp hoặc tạm ngừng).`, dataAsOf: f.dataAsOf }); return; }
  res.set("Cache-Control", "public, max-age=300");
  res.json(f);
}));
// Phát hiện bất thường ANOM-r1 (FEATURE_QUANT_ANOMALY): mã có cờ của phiên gần nhất + sổ tiến.
router.get("/quant/anomaly", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "quantAnomaly")) return;
  const doc = await rt.quantAnomaly?.latest();
  if (!doc) { res.status(503).json({ error: "Chưa có điểm bất thường (dựng sau Top 20 lúc 16:10 ngày giao dịch)." }); return; }
  res.set("Cache-Control", "public, max-age=300");
  res.json(doc);
}));
// Xếp hạng mã RANK-r1 (FEATURE_QUANT_RANK): top 30, danh mục sổ tiến, cổng G1–G6 khi đủ 24 kỳ. Nhãn MÔ TẢ, không phải khuyến nghị.
router.get("/quant/rank", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "quantRank")) return;
  const doc = await rt.quantRank?.latest();
  if (!doc) { res.status(503).json({ error: "Chưa có xếp hạng (dựng sau Top 20 lúc 16:10 ngày giao dịch)." }); return; }
  res.set("Cache-Control", "public, max-age=300");
  res.json(doc);
}));
// ANOM-r2 (FEATURE_QUANT_ANOM2): tối đa 4 cảnh báo của phiên gần nhất + sổ tiến bất biến. Nhãn MÔ TẢ.
router.get("/quant/anomaly2", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "quantAnom2")) return;
  const doc = await rt.quantAnom2?.latest();
  if (!doc) { res.status(503).json({ error: "Chưa có cảnh báo ANOM-r2 (dựng sau Top 20 lúc 16:10 ngày giao dịch)." }); return; }
  res.set("Cache-Control", "public, max-age=300");
  res.json(doc);
}));
// RISK-r2 (FEATURE_QUANT_RISK2): nhóm 5% biên độ cao nhất + lift đã quan sát. Không có xác suất tuyệt đối. Nhãn MÔ TẢ.
router.get("/quant/risk-rank", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "quantRisk2")) return;
  const doc = await rt.quantRisk2?.latest();
  if (!doc) { res.status(503).json({ error: "Chưa có xếp hạng RISK-r2 (dựng sau Top 20 lúc 16:10 ngày giao dịch)." }); return; }
  res.set("Cache-Control", "public, max-age=300");
  res.json(doc);
}));
router.get("/quant/model-card", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "quantRisk")) return;
  res.set("Cache-Control", "public, max-age=300");
  res.json(await rt.quantRisk.modelCard());
}));
router.get("/cong0-summary", handle((req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "cong0")) return;
  return cong0SummaryHandler(() => rt.cong0.summary())(req, res);
}));
// Cổng 0 v0.4 — một mã, khuôn JSON mục 13 (thẻ chi tiết "Đa khung" của phần 1). Đặc tả mục 3.1.
router.get("/cong0/:symbol", handle((req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "cong0")) return;
  return cong0SymbolHandler({ analyze: (s) => rt.cong0.analyze(s), cacheWrap: (k, ttl, fn) => rt.service.cache.wrap(k, ttl, fn), live: expectsLiveTicks })(req, res);
}));

router.get("/cycle3d-summary", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "cycle3d")) return;
  const doc = await rt.cycle3d.summary();
  if (!doc) { res.status(404).json({ error: "Chưa có bản tóm tắt Cycle3D (job scanPhaseStack chạy 15:50 ngày giao dịch)." }); return; }
  const { lechHistory, ...pub } = doc; // lịch sử cờ chỉ để job dùng, không gửi xuống trình duyệt
  res.set("Cache-Control", "public, max-age=300");
  res.json(pub);
}));

// Chi tiết một mã cho bảng 3D: tính theo yêu cầu (nhớ 10 phút). Cửa sổ thời gian chỉ có khi C3D/H-ENS-3 đã ĐẠT trên tập khóa.
router.get("/cycle3d/:symbol", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "cycle3d")) return;
  const doc = await rt.cycle3d.detail(req.params.symbol);
  if (!doc) { res.status(404).json({ error: "Mã không hợp lệ hoặc chưa đủ dữ liệu." }); return; }
  res.set("Cache-Control", "public, max-age=300");
  res.json(doc);
}));

// Cấu trúc đa khung (T6) — sổ dự báo thực tế: độ phủ nón 5/10/20 phiên, α của ACI, lợi suất 10 phiên theo kết luận.
router.get("/structure-ledger", handle(async (req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.json(await getMarketRuntime().structure.ledgerStats());
}));

// MTF v3 (30/10/2026) — Ngày · Tuần · Tháng, không khung 1 giờ (MTF-v3-prereg.md).
// Trung tâm thị trường: 3 kịch bản VN-Index, chỉ trả số đã đạt kiểm định (PO-prereg.md).
router.get("/preopen", handle(async (req, res) => {
  const doc = await getMarketRuntime().preopen.get();
  // preopen/3: trong phiên phần theo dõi tính lại mỗi lượt đọc từ giá trực tiếp -> cache ngắn hơn.
  res.set("Cache-Control", doc.phase === "session" ? "public, max-age=15" : "public, max-age=60");
  res.json(doc);
}));
// Sổ tiến từng phiên đã chấm + PO-r2-F + đường cơ sở "luôn đoán Trung tính". Không trả vùng mở cửa / xác suất bị ẩn.
router.get("/preopen/ledger", handle(async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 60, 1), 250);
  res.set("Cache-Control", "public, max-age=300");
  res.json(await getMarketRuntime().preopen.ledger({ limit }));
}));

// MS-GARCH: dải rủi ro 20 phiên, chỉ tính khi có người bật lớp trên chart.
router.get("/ms-garch/:symbol", async (req, res) => {
  const symbol = canonicalSymbol(req.params.symbol);
  if (!isValidSymbol(symbol)) { res.status(400).json({ error: "Mã không hợp lệ." }); return; }
  try {
    const doc = await getMarketRuntime().msGarch.get(symbol);
    res.set("Cache-Control", "public, max-age=300");
    res.json(doc);
  } catch (e) {
    if (e instanceof MsGarchBusyError) { res.set("Retry-After", "60"); res.status(429).json({ error: e.message }); return; }
    sendError(res, e);
  }
});

router.get("/structure3/:symbol", handle(async (req, res) => {
  const rt = getMarketRuntime();
  const symbol = String(req.params.symbol || "").toUpperCase();
  if (!/^[A-Z0-9]{3,10}$/.test(symbol)) { res.status(400).json({ error: "Mã không hợp lệ." }); return; }
  const live = expectsLiveTicks();
  const data = await rt.service.cache.wrap(`structure3:${symbol}`, live ? 60_000 : 10 * 60_000, () => rt.structure.analyze3(symbol));
  res.set("Cache-Control", live ? "private, max-age=30" : "private, max-age=300");
  res.json(data);
}));

// Cycle Fingerprint v2 (CF4) — sổ theo dõi thực tế (bản chụp dự báo 20 phiên hằng ngày, chấm khi đủ 21 phiên).
router.get("/cycles-ledger", handle(async (req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.json(await getMarketRuntime().cycles.ledger());
}));

// Sức khoẻ các sổ theo dõi thực tế: phiên đã ghi, phiên thiếu, trễ, lỗi job, ngày chấm đầu tiên, sao lưu; kèm trạng thái thư viện Cycle.
router.get("/ledger-health", handle(async (req, res) => {
  const rt = getMarketRuntime();
  const doc = await rt.service.cache.wrap("ledger-health", 2 * 60_000, async () => ({ ...(await rt.ledgerHealth.report()), cycleLibrary: await rt.cycles.status().catch((e) => ({ error: e.message })) }));
  res.set("Cache-Control", "no-store");
  res.json(doc);
}));

// Tóm tắt Cycle Fingerprint cho nhiều mã (bảng Top 20): ?symbols=A,B,... tối đa 40 mã.
router.get("/cycles-summary", handle(async (req, res) => {
  const symbols = [...new Set(String(req.query.symbols || "").toUpperCase().split(",").map((s) => s.trim()).filter((s) => /^[A-Z0-9]{3,10}$/.test(s)))];
  if (!symbols.length || symbols.length > 40) { res.status(400).json({ error: "Cần 1–40 mã hợp lệ." }); return; }
  res.set("Cache-Control", "public, max-age=300");
  res.json(await getMarketRuntime().cycles.summary(symbols));
}));

// Cycle Fingerprint v2 (CF2) — 30 giai đoạn tương tự toàn universe cho cửa sổ 30 phiên gần nhất + dự báo vượt VN-Index (EXPERIMENTAL theo CF3).
router.get("/cycles/:symbol", handle(async (req, res) => {
  const symbol = String(req.params.symbol || "").toUpperCase();
  if (!/^[A-Z0-9]{3,10}$/.test(symbol)) { res.status(400).json({ error: "Mã không hợp lệ." }); return; }
  const doc = await getMarketRuntime().cycles.query(symbol);
  if (!doc) { res.status(404).json({ error: `${symbol} chưa có trong thư viện chu kỳ (ngoài universe, thiếu lịch sử điều chỉnh cộng dồn hoặc < 1 năm dữ liệu).` }); return; }
  res.set("Cache-Control", "public, max-age=300");
  res.json(doc);
}));

router.get("/sectors/:code/history", handle(async (req, res) => {
  const code = String(req.params.code || "").padStart(4, "0");
  if (!/^\d{4}$/.test(code)) { res.status(400).json({ error: "Mã ngành không hợp lệ." }); return; }
  const doc = await sectorDoc(getMarketRuntime(), SECTOR_RRG_HISTORY_KV);
  const s = doc?.sectors?.[code];
  if (!s) { res.status(404).json({ error: `Không có ngành ${code}.` }); return; }
  res.set("Cache-Control", "public, max-age=300");
  res.json({ engine: doc.engine, dataAsOf: doc.dataAsOf, closedThrough: doc.closedThrough, ...s });
}));

// Vùng giá ngành SZ-v1 (FEATURE_SECTOR_ZONES): đường giá + vùng của một ngành cấp 2, kèm số đo trên rổ nghiên cứu và trên rổ của dự án.
router.get("/sectors/:code/zones", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "sectorZones")) return;
  const code = String(req.params.code || "").padStart(4, "0");
  if (!/^\d{4}$/.test(code)) { res.status(400).json({ error: "Mã ngành không hợp lệ." }); return; }
  const doc = await sectorDoc(rt, SECTOR_ZONES_KV), s = doc?.sectors?.[code];
  if (!s) { res.status(404).json({ error: `Ngành ${code} chưa có vùng giá (chỉ tính cho ngành cấp 2 có ít nhất 3 mã đủ thanh khoản).` }); return; }
  res.set("Cache-Control", "public, max-age=300");
  res.json({ engine: doc.engine, dataAsOf: doc.dataAsOf, params: doc.params, research: ZONE_RESEARCH, own: doc.own, ...s });
}));

// T-293 (FEATURE_TA_TIME_CONTEXT): bối cảnh ngành của một mã. Chỉ đọc bản đã có trong kho, không kích hoạt lượt dựng ngành.
router.get("/ticker-sector/:ticker", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "taTimeContext")) return;
  const ticker = String(req.params.ticker || "").toUpperCase();
  if (!/^[A-Z0-9]{3,10}$/.test(ticker)) { res.status(400).json({ error: "Mã không hợp lệ." }); return; }
  const kv = async (k) => (await rt.store.getKv(k))?.value ?? null;
  const [icb, zonesDoc, history] = await Promise.all([kv(ICB_KV), kv(SECTOR_ZONES_KV), kv(SECTOR_RRG_HISTORY_KV)]);
  if (!icb || !zonesDoc) { res.status(503).json({ error: "Chưa có dữ liệu đà ngành." }); return; }
  res.set("Cache-Control", "public, max-age=600");
  res.json(tickerSector({ ticker, icb, zonesDoc, history }));
}));

router.get("/strategies/:strategy", handle(async (req, res) => {
  const { strategy } = req.params;
  const rt = getMarketRuntime();
  // Vai đầu vai ngược: sau công tắc FEATURE_IHS (tắt -> 404 { disabled: true }).
  if (strategy === IHS_STRATEGY_ID && gated(res, rt, "ihs")) return;
  const ids = strategyIdsFor(rt.features);
  if (!ids.includes(strategy)) {
    res.status(404).json({ error: `Unknown technical strategy: ${strategy}.` });
    return;
  }
  // Kết quả quét sau ATC (job scanStrategies, KV strategies:<id>). Chưa có -> quét ngay một lần và lưu lại.
  const stored = (await rt.store.getKv(strategyKvKey(strategy)))?.value;
  // Bản lưu cũ hơn phiên đã đóng gần nhất (job lỗi/chưa chạy) và đã quá 30 phút -> quét lại.
  const outdated = stored && (stored.engine !== STRATEGY_ENGINE[strategy] ||
    (stored.dataAsOf < lastCompletedSessionDate(new Date()) && Date.now() - Date.parse(stored.generatedAt) > 30 * 60_000));
  let data = stored;
  if (!stored || outdated) {
    const docs = await rt.service.cache.wrap("technical-filters:all", 10 * 60_000, async () => {
      const all = await runTechnicalFilters(rt.service, { seriesSource: createScreenerSeries({ store: rt.store, corporateActions: rt.corporateActions }), strategies: ids });
      for (const id of ids) await rt.store.setKv(strategyKvKey(id), all[id]);
      return all;
    });
    data = docs[strategy];
  }
  // Hợp lưu v2: bằng chứng do job (worker) ghi KV riêng, có thể xong SAU lần quét -> luôn lấy bản mới nhất còn hiệu lực.
  if (strategy === "convergence") {
    const ev = (await rt.store.getKv(CONVERGENCE_EVIDENCE_KV))?.value;
    if (convergenceEvidenceFresh(ev)) data = { ...data, evidence: { ...ev.evidence, computedAt: ev.computedAt } };
  }
  // S6: hiệu suất THỰC TẾ (ngoài mẫu, từ ngày triển khai) do researchEvaluate chấm hằng ngày.
  const perf = (await rt.store.getKv(PERFORMANCE_KV))?.value;
  if (strategy !== IHS_STRATEGY_ID) data = { ...data, liveTracking: liveTracking(perf, strategy) }; // IHS chưa có sổ tín hiệu
  res.set("Cache-Control", "private, max-age=60");
  res.json(data);
}));

// Dòng phụ Bảng Siêu Quét: phân tích chuyên sâu khối lượng của một mã.
router.get("/scanner/:symbol/volume", handle(async (req, res) => {
  const rt = getMarketRuntime();
  const detail = req.query.detail === "summary" || req.query.detail === "research" ? req.query.detail : "full";
  const data = await loadVolumeAnalysis(rt.service, req.params.symbol, detail);
  res.set("Cache-Control", detail === "research" ? "no-store" : "private, max-age=30");
  res.json(data);
}));

// Dòng phụ: chu kỳ & xác suất khối lượng trong phiên (17 khung, 120 phiên lịch sử).
router.get("/scanner/:symbol/intraday-cycle", handle(async (req, res) => {
  const rt = getMarketRuntime();
  const data = await rt.service.cache.wrap(`intraday-cycle:${req.params.symbol.toUpperCase()}`, 30_000,
    () => getIntradayCycle(rt.service, req.params.symbol));
  res.set("Cache-Control", "private, max-age=30");
  res.json(data);
}));

// Dòng phụ: IFE — bản đồ ý đồ dòng tiền (dòng lệnh có dấu, hấp thụ, chữ ký thực thi, stealth, HMM).
router.get("/scanner/:symbol/intent", handle(async (req, res) => {
  const rt = getMarketRuntime();
  const symbol = req.params.symbol.toUpperCase();
  const data = await rt.service.cache.wrap(`ife:${symbol}`, 30_000, async () => {
    const s = await getIntradaySessions(rt.service, symbol);
    const usable = s.trainSessions.filter((x) => x.bars?.length);
    const ticks = await loadTickFlows({
      store: rt.store, hub: rt.hub, symbol,
      from: usable[0]?.date ?? s.viewDate, to: s.viewDate, today: s.viewDate,
    });
    // T-065 FEATURE_FLOW_LEDGER: gắn sàn của từng phiên (giờ phiên theo sàn và ngày); tắt: y như main.
    let history = s.trainSessions, today = s.todaySession;
    if (rt.features?.flowLedger) {
      const byDate = await loadExchangeByDate(rt.store, symbol, [...usable.map((x) => x.date), s.todaySession?.date].filter(Boolean));
      history = withExchange(history, byDate);
      today = today ? withExchange([today], byDate)[0] : today;
    }
    const footprint = buildIntentFootprint({ history, today, tickFlow: ticks.today, tickHistory: ticks.history });
    const validation = (await rt.store.getKv(KV.ifeValidation))?.value ?? null;
    return { symbol, live: s.sessionLive, viewDate: s.viewDate, ...footprint, validation,
      disclaimer: "IFE là suy luận xác suất từ dấu vết giao dịch (không có danh tính tài khoản); không phải khuyến nghị đầu tư." };
  });
  res.set("Cache-Control", "private, max-age=30");
  res.json(data);
}));

// Tầng nghiên cứu: hiệu suất tín hiệu (vòng phản hồi T+3/5/10) + mô hình trọng số thích ứng.
// Tin tức thông minh cho danh mục: công bố thông tin + tin doanh nghiệp + báo chí, gắn mã, khử trùng,
// phân loại sự kiện, chấm cảm xúc, phản ứng giá so VN-Index. GET /news?tickers=FPT,HPG&days=14 (≤ 60 mã).
router.get("/news", handle(async (req, res) => {
  const rt = getMarketRuntime();
  const tickers = parseNewsTickers(req.query.tickers);
  const days = Math.min(30, Math.max(1, Number(req.query.days) || 14));
  const key = `news:${days}:${[...tickers].sort().join(",")}`;
  const data = await rt.service.cache.wrap(key, 3 * 60_000, () => getNewsForTickers(rt.service, tickers, { days }));
  res.set("Cache-Control", "private, max-age=120");
  res.json(data);
}));

// Event Radar: event-ledger snapshot, source health and explicit coverage limits.
router.get("/event-radar", handle(async (req, res) => {
  const ticker = req.query.ticker ? canonicalSymbol(req.query.ticker) : null;
  if (ticker && !isValidSymbol(ticker)) throw new ValidationError("Mã lọc sự kiện không hợp lệ.");
  const limit = Math.min(250, Math.max(1, Number(req.query.limit) || 100));
  const status = typeof req.query.status === "string" ? req.query.status.slice(0, 60) : null;
  const category = typeof req.query.category === "string" ? req.query.category.slice(0, 200) : null;
  const data = await getMarketRuntime().eventRadar.list({ ticker, status, category, limit });
  res.set("Cache-Control", "private, max-age=30");
  res.json(data);
}));

router.post("/event-radar/refresh", handle(async (req, res) => {
  await verifyUser(req.headers.authorization);
  const result = await getMarketRuntime().eventRadar.refreshNow();
  res.set("Cache-Control", "no-store");
  res.json(result);
}));

router.get("/event-radar/:eventId", handle(async (req, res) => {
  if (!/^evt_[a-f0-9]{24}$/.test(req.params.eventId)) throw new ValidationError("Mã sự kiện không hợp lệ.");
  const limit = Math.min(500, Math.max(1, Number(req.query.revisionLimit) || 200));
  const before = typeof req.query.before === "string" ? req.query.before.slice(0, 180) : null;
  const data = await getMarketRuntime().eventRadar.getEvent(req.params.eventId, { limit, before });
  if (!data) { res.status(404).json({ error: "Không tìm thấy sự kiện." }); return; }
  res.set("Cache-Control", "private, max-age=30");
  res.json(data);
}));

router.get("/research/overview", handle(async (req, res) => {
  const rt = getMarketRuntime();
  const data = await rt.service.cache.wrap("research:overview", 60_000, () => getResearchOverview(rt.store));
  res.set("Cache-Control", "private, max-age=60");
  res.json(data);
}));

router.get("/research/:symbol", handle(async (req, res) => {
  const rt = getMarketRuntime();
  const symbol = req.params.symbol.toUpperCase();
  // T-058: FEATURE_TA_FLOW_STATE -> thêm flowSeries (khoá đệm riêng); tắt: y như main.
  // T-065: FEATURE_FLOW_LEDGER -> flowSeries mang method từng phiên (khoá đệm riêng); tắt: y như main.
  const flags = readFeatureFlags();
  const series = flags.taFlowState;
  const withMethod = series && flags.flowLedger;
  const key = series ? (withMethod ? `research:${symbol}:fs:fl` : `research:${symbol}:fs`) : `research:${symbol}`;
  const data = await rt.service.cache.wrap(key, 60_000, () => getResearchSymbol(rt.store, symbol, { series, withMethod }));
  res.set("Cache-Control", "private, max-age=60");
  res.json(data);
}));

// X5 — ngăn kéo Phân tích sâu (tab Chất xúc tác): BCTC năm thật cho forensics + lợi suất thật của danh mục ★.
let forensicSource = null;
let portfolioRisk = null;
router.get("/fundamentals/:symbol/forensic", handle(async (req, res) => {
  forensicSource ??= createForensicSource();
  res.set("Cache-Control", "public, max-age=3600");
  res.json(await forensicSource(req.params.symbol));
}));

router.get("/portfolio-risk", handle(async (req, res) => {
  portfolioRisk ??= createPortfolioRisk({ taSeries: getMarketRuntime().taSeries });
  res.set("Cache-Control", "private, max-age=600");
  res.json(await portfolioRisk(req.query.symbols));
}));

// Lịch sử ELITE COMMAND RADAR theo người dùng đăng nhập × ★ danh mục.
// GET /radar/history?list=<tên danh mục>&days=30 · PUT /radar/snapshot { list, items } (ghi đè ảnh của ngày giao dịch hiện tại).
// Đăng nhập trên Railway (23/10/2026): token JWT Ed25519 của Gateway, kiểm tại chỗ (không gọi Supabase Auth).
const verifyUser = async (authorization) => (await getMarketRuntime().auth.verifyAccess(authorization)).userId;
mountFinder(router, getMarketRuntime, handle, verifyUser);

router.get("/radar/history", handle(async (req, res) => {
  const userId = await verifyUser(req.headers.authorization);
  res.set("Cache-Control", "no-store");
  res.json(await getHistory(getMarketRuntime().store, userId, { list: req.query.list, days: req.query.days }));
}));

// ★ Danh mục theo tài khoản (đồng bộ mọi máy): GET /watchlists · PUT /watchlists { state }. Cần đăng nhập (JWT Supabase).
router.get("/watchlists", handle(async (req, res) => {
  const userId = await verifyUser(req.headers.authorization);
  res.set("Cache-Control", "no-store");
  res.json(await getUserWatchlists(getMarketRuntime().store, userId));
}));

router.put("/watchlists", handle(async (req, res) => {
  const userId = await verifyUser(req.headers.authorization);
  res.set("Cache-Control", "no-store");
  res.json(await saveUserWatchlists(getMarketRuntime().store, userId, req.body ?? {}));
}));

// Hình vẽ tay TA VN-Index theo tài khoản + mã: GET /chart-state?symbol=FPT · PUT /chart-state?symbol=FPT { primitives }.
router.get("/chart-state", handle(async (req, res) => {
  const userId = await verifyUser(req.headers.authorization);
  res.set("Cache-Control", "no-store");
  res.json(await getUserChartState(getMarketRuntime().store, userId, normalizeChartSymbol(req.query.symbol)));
}));

router.put("/chart-state", handle(async (req, res) => {
  const userId = await verifyUser(req.headers.authorization);
  res.set("Cache-Control", "no-store");
  res.json(await saveUserChartState(getMarketRuntime().store, userId, normalizeChartSymbol(req.query.symbol), req.body ?? {}));
}));

// Super Chart SC1: bố cục tab TA VN-Index theo tài khoản (preset, lớp, bảng chi tiết, dock) — GET / PUT /workspace { workspace }.
router.get("/workspace", handle(async (req, res) => {
  const userId = await verifyUser(req.headers.authorization);
  res.set("Cache-Control", "no-store");
  res.json(await getUserWorkspace(getMarketRuntime().store, userId));
}));

router.put("/workspace", handle(async (req, res) => {
  const userId = await verifyUser(req.headers.authorization);
  res.set("Cache-Control", "no-store");
  res.json(await saveUserWorkspace(getMarketRuntime().store, userId, req.body ?? {}));
}));

// BL4: Bộ lọc cổ phiếu cổ tức — bộ lọc đã lưu + cột hiển thị theo tài khoản: GET / PUT /screener-prefs { prefs, baseUpdatedAt }.
router.get("/screener-prefs", handle(async (req, res) => {
  const userId = await verifyUser(req.headers.authorization);
  res.set("Cache-Control", "no-store");
  res.json(await getUserScreenerPrefs(getMarketRuntime().store, userId));
}));

router.put("/screener-prefs", handle(async (req, res) => {
  const userId = await verifyUser(req.headers.authorization);
  res.set("Cache-Control", "no-store");
  res.json(await saveUserScreenerPrefs(getMarketRuntime().store, userId, req.body ?? {}));
}));

// SN-PIN (FEATURE_SN_PIN): mô hình Smart Note đã ghim lên chart theo tài khoản — GET / PUT /note-pins { pins, baseUpdatedAt }. Cờ tắt -> 404.
router.get("/note-pins", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "snPin")) return;
  const userId = await verifyUser(req.headers.authorization);
  res.set("Cache-Control", "no-store");
  res.json(await getUserNotePins(rt.store, userId));
}));

router.put("/note-pins", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "snPin")) return;
  const userId = await verifyUser(req.headers.authorization);
  res.set("Cache-Control", "no-store");
  res.json(await saveUserNotePins(rt.store, userId, req.body ?? {}));
}));

// DW8: cách đếm Elliott chỉnh tay theo tài khoản + mã + khung (lịch sử phiên bản):
//   GET /elliott/counts?symbol=FPT&tf=D · PUT (body { activeId, versions }) · DELETE (xoá mọi phiên bản của mã + khung).
router.get("/elliott/counts", handle(async (req, res) => {
  const userId = await verifyUser(req.headers.authorization);
  res.set("Cache-Control", "no-store");
  res.json(await getUserElliottCounts(getMarketRuntime().store, userId, normalizeCountKey(req.query.symbol, req.query.tf)));
}));
router.put("/elliott/counts", handle(async (req, res) => {
  const userId = await verifyUser(req.headers.authorization);
  res.set("Cache-Control", "no-store");
  res.json(await saveUserElliottCounts(getMarketRuntime().store, userId, normalizeCountKey(req.query.symbol, req.query.tf), req.body ?? {}));
}));
router.delete("/elliott/counts", handle(async (req, res) => {
  const userId = await verifyUser(req.headers.authorization);
  res.set("Cache-Control", "no-store");
  res.json(await deleteUserElliottCounts(getMarketRuntime().store, userId, normalizeCountKey(req.query.symbol, req.query.tf)));
}));

// Elliott Pro v4 · EW1: lịch sử dài cho đếm sóng (VNINDEX từ 2000: DNSE + VNDirect; cổ phiếu giá điều chỉnh từ 2013).
//   GET /elliott/history?symbol=VNINDEX&tf=D|W|M&limit=N — công khai, chỉ đọc.
router.get("/elliott/history", handle(async (req, res) => {
  const symbol = normalizeChartSymbol(req.query.symbol ?? "VNINDEX");
  const tf = String(req.query.tf ?? "W").toUpperCase();
  res.set("Cache-Control", "public, max-age=3600");
  res.json(await getMarketRuntime().elliottHistory.get({ symbol, tf, limit: req.query.limit }));
}));

// EP2: sổ theo dõi kịch bản Elliott (công khai, chỉ đọc): GET /elliott/ledger/summary · GET /elliott/ledger?symbol=FPT
router.get("/elliott/ledger/summary", handle(async (req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.json(await getMarketRuntime().elliottLedger.summary());
}));
router.get("/elliott/ledger/latest", handle(async (req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.json({ bySymbol: await getMarketRuntime().elliottLedger.latest() });
}));
router.get("/elliott/ledger", handle(async (req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  const symbol = normalizeChartSymbol(req.query.symbol);
  res.json({ symbol, rows: await getMarketRuntime().elliottLedger.forSymbol(symbol) });
}));

// EW6: Elliott Pro v4 — sổ kịch bản ew-v4 + ảnh chụp cách đếm hằng ngày (công khai, chỉ đọc):
//   GET /elliott/v4/summary · GET /elliott/v4/snapshots?symbol=VNINDEX&limit=60
router.get("/elliott/v4/summary", handle(async (req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.json(await getMarketRuntime().elliottV4.summary());
}));
router.get("/elliott/v4/snapshots", handle(async (req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  res.json(await getMarketRuntime().elliottV4.snapshots(normalizeChartSymbol(req.query.symbol ?? "VNINDEX"), req.query.limit));
}));

// Elliott Pro v5 (FEATURE_ELLIOTT_MAP, docs/elliott-pro-v5): bản đồ cấu trúc sóng — MÔ TẢ · chưa kiểm định. Tắt -> 404.
//   GET /elliott/map/bands (dải VN bands-v1) · GET /elliott/map/engine?symbol= (thư viện engine + kịch bản ew-scn-v5 của mã)
//   GET /elliott/map/summary (sổ ew-scn-v5 + ew-proj-1, hai chuẩn) · GET/PUT /elliott/map/library?symbol= (ghim + phương án chiếu theo tài khoản, 409).
router.get("/elliott/map/bands", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "elliottMap")) return;
  res.set("Cache-Control", "public, max-age=3600");
  res.json({ hash: BANDS_V1_HASH, bands: BANDS_V1 });
}));
router.get("/elliott/map/engine", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "elliottMap")) return;
  res.set("Cache-Control", "public, max-age=300");
  res.json(await rt.elliottV5.engine(normalizeChartSymbol(req.query.symbol ?? "VNINDEX")));
}));
router.get("/elliott/map/summary", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "elliottMap")) return;
  res.set("Cache-Control", "public, max-age=300");
  res.json(await rt.elliottV5.summary());
}));
router.get("/elliott/map/library", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "elliottMap")) return;
  const userId = await verifyUser(req.headers.authorization);
  res.set("Cache-Control", "no-store");
  res.json(await getUserElliottMap(rt.store, userId, normalizeMapSymbol(req.query.symbol)));
}));
router.put("/elliott/map/library", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "elliottMap")) return;
  const userId = await verifyUser(req.headers.authorization);
  res.set("Cache-Control", "no-store");
  res.json(await saveUserElliottMap(rt.store, userId, normalizeMapSymbol(req.query.symbol), req.body ?? {}));
}));

// Elliott v5.1 (FEATURE_ELLIOTT_STUDY, EW-51): kho snapshot + sổ giả thuyết theo tài khoản — MÔ TẢ · chưa kiểm định. Tắt -> 404.
//   GET /elliott/study/snapshots?symbol= (sàn + danh sách bản) · GET /elliott/study/snapshot?symbol=&at= (dữ liệu đã có lúc đó)
//   GET /elliott/study/journal?symbol= · POST /elliott/study/journal (chỉ thêm; 409 khi bản trước không còn là bản mới nhất).
const studyWrites = createRateLimiter({ max: 30, windowMs: 60_000 });
router.get("/elliott/study/snapshots", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "elliottStudy") || gated(res, rt, "elliottMap")) return;
  res.set("Cache-Control", "public, max-age=60");
  res.json(await rt.elliottStudy.versions(normalizeMapSymbol(req.query.symbol)));
}));
router.get("/elliott/study/snapshot", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "elliottStudy") || gated(res, rt, "elliottMap")) return;
  res.set("Cache-Control", "public, max-age=60");
  res.json(rt.elliottStudy.snapshotAt(normalizeMapSymbol(req.query.symbol), String(req.query.at ?? "")));
}));
router.get("/elliott/study/journal", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "elliottStudy") || gated(res, rt, "elliottMap")) return;
  const userId = await verifyUser(req.headers.authorization);
  res.set("Cache-Control", "no-store");
  res.json(await rt.elliottStudy.list(userId, normalizeMapSymbol(req.query.symbol)));
}));
router.post("/elliott/study/journal", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "elliottStudy") || gated(res, rt, "elliottMap")) return;
  const userId = await verifyUser(req.headers.authorization);
  res.set("Cache-Control", "no-store");
  if (!studyWrites.take(userId).ok) { res.status(429).json({ error: "Gửi quá nhanh, thử lại sau một phút." }); return; }
  const out = await rt.elliottStudy.add(userId, req.body ?? {});
  res.status(out.repeated ? 200 : 201).json(out);
}));

// DW10: cảnh báo Elliott khi giá chạm mốc (người dùng tự bật): GET /elliott/alerts (cảnh báo + 50 lần báo gần nhất) ·
//   PUT /elliott/alerts { alerts } (thay cả danh sách) · POST /elliott/alerts/read { ids? } (đánh dấu đã đọc).
//   Telegram chỉ cho tài khoản quản trị (bot gửi về chat vận hành của chủ hệ thống).
router.get("/elliott/alerts", handle(async (req, res) => {
  const userId = await verifyUser(req.headers.authorization);
  res.set("Cache-Control", "no-store");
  res.json(await listUserAlerts(getMarketRuntime().store, userId));
}));
// Blueprint v2 Bước 4: /ta/alerts — KHUNG NHÌN loại "pattern" (cảnh báo mô hình từ Smart Note) của CÙNG kho cảnh báo theo tài khoản
// (nút 🔔 Cảnh báo vẫn là một nơi; /elliott/alerts giữ nguyên). PUT chỉ thay cảnh báo loại "pattern", giữ mọi cảnh báo khác.
router.get("/ta/alerts", handle(async (req, res) => {
  const userId = await verifyUser(req.headers.authorization);
  res.set("Cache-Control", "no-store");
  res.json(taView(await listUserAlerts(getMarketRuntime().store, userId), req.query.symbol));
}));
router.put("/ta/alerts", handle(async (req, res) => {
  const who = await getMarketRuntime().auth.verifyAccess(req.headers.authorization);
  const rt = getMarketRuntime();
  const cur = await listUserAlerts(rt.store, who.userId);
  if (!Array.isArray(req.body?.alerts)) { res.status(400).json({ error: "alerts phải là mảng." }); return; }
  const merged = mergeTaAlerts(cur.alerts, req.body.alerts);
  res.set("Cache-Control", "no-store");
  res.json(taView(await saveUserAlerts(rt.store, who.userId, { alerts: merged }, { allowTelegram: !!who.admin }), req.query.symbol));
}));
router.post("/ta/alerts/read", handle(async (req, res) => {
  const userId = await verifyUser(req.headers.authorization);
  const rt = getMarketRuntime();
  const cur = taView(await listUserAlerts(rt.store, userId));
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : cur.events.map((e) => e.id);
  res.set("Cache-Control", "no-store");
  res.json(taView(await markEventsRead(rt.store, userId, ids.filter((id) => cur.events.some((e) => e.id === id)))));
}));
router.put("/elliott/alerts", handle(async (req, res) => {
  const who = await getMarketRuntime().auth.verifyAccess(req.headers.authorization);
  res.set("Cache-Control", "no-store");
  res.json(await saveUserAlerts(getMarketRuntime().store, who.userId, req.body ?? {}, { allowTelegram: !!who.admin }));
}));
router.post("/elliott/alerts/read", handle(async (req, res) => {
  const userId = await verifyUser(req.headers.authorization);
  res.set("Cache-Control", "no-store");
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map((x) => String(x).slice(0, 80)) : null;
  res.json(await markEventsRead(getMarketRuntime().store, userId, ids));
}));

router.put("/radar/snapshot", handle(async (req, res) => {
  const userId = await verifyUser(req.headers.authorization);
  res.set("Cache-Control", "no-store");
  res.json(await saveSnapshot(getMarketRuntime().store, userId, req.body ?? {}));
}));

// Lớp tín hiệu dòng tiền trên Radar: Stealth 20 / IFE / mô hình thích ứng (chỉ khi đạt kiểm định) + bằng chứng thống kê.
// GET /radar/signals?tickers=FPT,HPG (≤ 80 mã)
router.get("/radar/signals", handle(async (req, res) => {
  const rt = getMarketRuntime();
  const tickers = parseSignalTickers(req.query.tickers);
  const data = await rt.service.cache.wrap(`radar-signals:${[...tickers].sort().join(",")}`, 5 * 60_000, () => getRadarSignals(rt.store, tickers));
  res.set("Cache-Control", "private, max-age=120");
  res.json(data);
}));

// Lịch sử giá DANH NGHĨA dài hạn từ SSI (kho bền vững) + gợi ý sự kiện quyền từ giá tham chiếu — nguồn giá chính cho
// Timing Engine cổ tức ở Project A (Project A tự điều chỉnh bằng sự kiện quyền VCI). GET /ohlcv/nominal-history?ticker=VNM&years=5
// MV0b: ngân sách tải đầy đủ + nhật ký theo nơi gọi (chỉ đọc, không chứa dữ liệu người dùng).
router.get("/ohlcv/nominal-history/status", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json(getMarketRuntime().nominalHistory.status());
});

router.get("/ohlcv/nominal-history", handle(async (req, res) => {
  const rt = getMarketRuntime();
  const r = await rt.nominalHistory.get(req.query.ticker ?? req.query.symbol, { years: req.query.years, caller: `route:${String(req.get("user-agent") ?? "").slice(0, 24)}` });
  res.set("Cache-Control", "private, max-age=600");
  res.json({
    symbol: r.symbol, priceType: "NOMINAL", isIndex: Boolean(r.index), referenceBase: r.base,
    bars: r.bars, referenceAdjustments: r.events, referenceAnomalies: r.anomalies,
    provenance: { source: r.source, refresh: r.refresh, asOf: r.bars.at(-1)?.date ?? null, from: r.bars[0]?.date ?? null, count: r.bars.length,
      note: "Giá khớp danh nghĩa SSI. referenceAdjustments suy từ RefPrice — đáng tin tới ~2024 (từ 2025 SSI không còn điều chỉnh RefPrice vào ngày GDKHQ)." },
  });
}));

// Chuỗi giá cho TA VN-Index: điều chỉnh CỘNG DỒN theo sự kiện quyền (cổ tức tiền/cổ phiếu, thưởng) — xem adjusted/taSeries.js.
// GET /ta-series?ticker=FPT&range=5y&limit=750 · chỉ số trả điểm chỉ số. Luôn có priceBasis + warnings.
const getTaSeries = () => getMarketRuntime().taSeries;

router.get("/ta-series", handle(async (req, res) => {
  const rt = getMarketRuntime();
  const series = getTaSeries();
  const q = req.query;
  const key = `ta-series:${String(q.ticker ?? q.symbol ?? "").toUpperCase()}:${q.range ?? "5y"}:${q.limit ?? 750}`;
  const data = await rt.service.cache.wrap(key, 60_000, () => series.get({ symbol: q.ticker ?? q.symbol, range: q.range, limit: q.limit }));
  res.set("Cache-Control", "private, max-age=30");
  res.json(data);
}));

// T-330 (FEATURE_TA_VOLUME_SMART): bối cảnh cho chỉ báo Khối lượng thông minh. GET /volume-context?ticker=FPT -> { days, pace }. Tắt: 404.
router.get("/volume-context", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "taVolumeSmart")) return;
  const symbol = canonicalSymbol(req.query.ticker ?? req.query.symbol ?? "");
  if (!isValidSymbol(symbol)) throw new ValidationError("Mã chứng khoán không hợp lệ.");
  res.set("Cache-Control", "private, max-age=30");
  if (isIndexSymbol(symbol)) return res.json({ days: [], pace: null });
  const days = await rt.service.cache.wrap(`volume-context:${symbol}`, 5 * 60_000, () => buildVolumeDays(rt.store, symbol));
  const pace = await rt.service.cache.wrap(`volume-pace:${symbol}`, 30_000, () => readVolumePace(rt.service, symbol));
  res.json({ days, pace });
}));

// Nến phút N phiên gần nhất cho khung 1m/5m/15m/1H + Session Volume Profile — cùng cơ sở giá với /ta-series.
// GET /ta-intraday?ticker=FPT&days=20 (tối đa 30). Nến khớp định kỳ (ATO/ATC) có cờ `auction`.
// Order Flow: dòng lệnh theo phút (Lee–Ready, ATO/ATC tách riêng, lệnh lớn ≥ p99) + khối ngoại theo ngày.
// GET /ta-flow?ticker=FPT&days=20
let taFlow = null;
router.get("/ta-flow", handle(async (req, res) => {
  const rt = getMarketRuntime();
  taFlow ??= createTaFlow({ store: rt.store, hub: rt.hub, ledger: Boolean(rt.features?.flowLedger) }); // T-065: tắt -> y như main
  const q = req.query;
  const key = `ta-flow:${String(q.ticker ?? q.symbol ?? "").toUpperCase()}:${q.days ?? 20}`;
  const data = await rt.service.cache.wrap(key, 30_000, () => taFlow.get({ symbol: q.ticker ?? q.symbol, days: q.days }));
  res.set("Cache-Control", "private, max-age=20");
  res.json(data);
}));

// T-065 ĐĐ PR 3: Áp lực dòng tiền + chu kỳ trong phiên (FEATURE_FLOW_PRESSURE). Tắt: 404.
// GET /flow-pressure/FPT?date=2026-12-18 -> làn 60 phiên + chi tiết khung của phiên chọn (mặc định phiên mới nhất).
let flowPressure = null;
router.get("/flow-pressure/:symbol", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "flowPressure")) return;
  flowPressure ??= createFlowPressureService({ store: rt.store, band: rt.features?.flowBand === true });
  const symbol = String(req.params.symbol ?? "").toUpperCase();
  const date = typeof req.query.date === "string" && req.query.date ? req.query.date.slice(0, 10) : null;
  // Dữ liệu chỉ đổi sau job 16:00: đệm 5 phút theo (mã, ngày chọn).
  const data = await rt.service.cache.wrap(`flow-pressure:${symbol}:${date ?? "latest"}${rt.features?.flowBand ? ":b" : ""}`, 5 * 60_000, () => flowPressure.get({ symbol, date }));
  res.set("Cache-Control", "private, max-age=120");
  res.json(data);
}));

// T-065 ĐĐ PR 6: sổ lệnh tóm tắt theo phút đã ghi (FEATURE_BOOK_RECORDER). Tắt: 404. Phiên đang chạy: ghép bản trong bộ nhớ (mới hơn).
// GET /book-minutes/FPT?date=2026-12-18 -> { symbol, date, source: STORE | MEMORY | NONE, minutes, summary }
router.get("/book-minutes/:symbol", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "bookRecorder")) return;
  const symbol = canonicalSymbol(req.params.symbol);
  if (!isValidSymbol(symbol)) throw new ValidationError("Mã chứng khoán không hợp lệ.");
  const date = typeof req.query.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date) ? req.query.date : null;
  const live = rt.bookAggregator?.snapshot(symbol) ?? null;
  let row = live && (!date || live.trading_date === date) ? live : null;
  let source = row ? "MEMORY" : "NONE";
  if (!row) {
    const rows = await rt.store.selectRows("market_book_minutes", { eq: { symbol, ...(date ? { trading_date: date } : {}) }, order: "trading_date.desc", limit: 1 });
    if (rows[0]) { row = rows[0]; source = "STORE"; }
  }
  res.set("Cache-Control", "private, max-age=30");
  res.json({ symbol, date: row?.trading_date ?? date, source, minutes: row?.minutes ?? null, summary: row?.summary ?? null,
    note: "Ảnh chụp sổ lệnh 3 bước giá, trung bình theo phút; lệnh có thể được đặt rồi huỷ." });
}));

let taIntraday = null;
router.get("/ta-intraday", handle(async (req, res) => {
  const rt = getMarketRuntime();
  taIntraday ??= createTaIntraday({ service: rt.service, taSeries: getTaSeries() });
  const q = req.query;
  const key = `ta-intraday:${String(q.ticker ?? q.symbol ?? "").toUpperCase()}:${q.days ?? 20}`;
  const data = await rt.service.cache.wrap(key, 30_000, () => taIntraday.get({ symbol: q.ticker ?? q.symbol, days: q.days }));
  res.set("Cache-Control", "private, max-age=20");
  res.json(data);
}));

// T-255 (FEATURE_TA_4H): nến giờ lịch sử dài cho khung 4 giờ. GET /ta-hours?ticker=FPT -> { cols, rows, backfill }. Tắt: 404.
let taHours = null;
router.get("/ta-hours", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (gated(res, rt, "ta4h")) return;
  taHours ??= createTaHours({ service: rt.service, taSeries: getTaSeries() });
  const symbol = canonicalSymbol(req.query.ticker ?? req.query.symbol ?? "");
  const data = await rt.service.cache.wrap(`ta-hours:${symbol}`, 10_000, () => taHours.get({ symbol }));
  res.set("Cache-Control", "private, max-age=10");
  res.json(data);
}));

// Danh mục tự chọn / rổ chỉ số: chấm điểm theo cùng công thức + bối cảnh của lần quét gần nhất.
// GET /scanner/custom?tickers=FPT,HPG,... (tối đa 60 mã)
router.get("/scanner/custom", handle(async (req, res) => {
  const rt = getMarketRuntime();
  const tickers = parseTickers(req.query.tickers);
  const latest = (await rt.store.getKv(KV.latest))?.value;
  const key = `scanner-custom:${latest?.generatedAt ?? "none"}:${[...tickers].sort().join(",")}`;
  const data = await rt.service.cache.wrap(key, 10 * 60_000, async () => {
    const r = await scoreCustomTickers(rt.service, tickers, { corporateActions: rt.corporateActions });
    return { ...r, items: attachStructureRr(r.items, await structureSummaryOrNull(rt)) };
  });
  res.set("Cache-Control", "private, max-age=60");
  res.json(data);
}));

router.get("/scanner/universe", handle(async (req, res) => {
  const doc = (await getMarketRuntime().store.getKv(KV.universe))?.value;
  if (!doc) {
    res.status(503).json({ error: "Chưa có universe (chưa chạy buildUniverse)." });
    return;
  }
  res.set("Cache-Control", "public, max-age=600");
  res.json(doc);
}));

// Lịch nghỉ giao dịch tự tính (không cần nạp tay): GET /trading-calendar?from=YYYY-MM-DD&to=YYYY-MM-DD (tối đa 6 năm).
// Mỗi ngày nghỉ ghi nguồn: OBSERVED (phiên thật), OFFICIAL (MARKET_HOLIDAYS), RULE (âm lịch + Bộ luật Lao động).
router.get("/trading-calendar", handle(async (req, res) => {
  const cal = getMarketRuntime().tradingCalendar;
  const y = new Date().getUTCFullYear();
  const re = /^\d{4}-\d{2}-\d{2}$/;
  const from = re.test(String(req.query.from ?? "")) ? String(req.query.from) : `${y - 1}-01-01`;
  const to = re.test(String(req.query.to ?? "")) ? String(req.query.to) : `${y + 2}-12-31`;
  if (to < from || Date.parse(to) - Date.parse(from) > 6 * 366 * 86_400_000) {
    res.status(400).json({ error: "Khoảng from..to không hợp lệ (tối đa 6 năm)." });
    return;
  }
  res.set("Cache-Control", "public, max-age=3600");
  res.json({ from, to, holidays: cal.list(from, to), status: cal.status() });
}));

// Trạng thái quét liên tục tab Cổ tức (không chứa secret) — giao diện hiển thị "đang quét · vòng · cập nhật lúc".
router.get("/cotuc-scan/status", handle(async (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json(getMarketRuntime().cotucScanner.status());
}));

router.get("/price-limits", handle(async (req, res) => {
  res.set("Cache-Control", "private, max-age=600");
  res.json(await service().getPriceLimits(typeof req.query.date === "string" ? req.query.date : undefined));
}));

/**
 * SSE: một kết nối cho mọi mã của trình duyệt (backend tự chia shard upstream).
 * Sự kiện: `quote` (Quote + provenance), `index` (IndexSnapshot + provenance),
 * `status` ({ transport, session, live[], stale[], fallback[], closed[], pending[] }).
 * Khi bật FEATURE_WATCHLIST_PULSE và xin `flow=1`: thêm `flow` (dòng lệnh mỗi phút đã đóng, C4).
 */
// T-042 L2 (FEATURE_STREAM_SESSION): `session=1` -> sự kiện `session` { id } đầu tiên; đổi mã bằng POST /stream/session/:id/symbols
// { add, remove } (không mở lại SSE). Mã phiên ngẫu nhiên 122 bit, chỉ đổi được danh sách mã của chính luồng đó; hết khi luồng đóng.
// Nhịp tim là sự kiện `ping` (EventSource thấy được) để trình duyệt tự phát hiện luồng chết.
const streamSessions = new Map(); // id -> { update }
router.post("/stream/session/:id/symbols", handle(async (req, res) => {
  const rt = getMarketRuntime();
  if (!rt.features?.streamSession) { res.status(404).json({ error: "Phiên stream chưa bật (FEATURE_STREAM_SESSION)." }); return; }
  const s = streamSessions.get(String(req.params.id));
  if (!s) { res.status(410).json({ error: "Phiên stream không còn (mở lại luồng)." }); return; }
  const list = (v) => (Array.isArray(v) ? v : splitList(typeof v === "string" ? v : ""));
  const add = list(req.body?.add), remove = list(req.body?.remove);
  // T-043: quá 500 mã / lượt hoặc phần tử không phải chuỗi ngắn -> 400 rõ ràng (trước đây cắt âm thầm, trình duyệt tưởng đã nhận đủ).
  if (add.length > 500 || remove.length > 500 || [...add, ...remove].some((x) => typeof x !== "string" || x.length > 12)) {
    res.status(400).json({ error: "Danh sách mã không hợp lệ (tối đa 500 mã / lượt)." });
    return;
  }
  const r = s.update({ add, remove });
  res.set("Cache-Control", "no-store");
  res.json(r);
}));

router.get("/stream", (req, res) => {
  const rt = getMarketRuntime();
  const hub = rt.hub;
  const session = rt.features?.streamSession === true && req.query.session === "1";
  let unsubscribe, unsubscribeFlow, sessionId = null, batcher = null;
  try {
    let send = (event, data) => {
      if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    // T-042 L4: luồng phiên + batch=1 + FEATURE_STREAM_BATCH -> gom quote 100 ms, chỉ trường đổi, chờ 'drain' khi mạng chậm.
    if (session && rt.features?.streamBatch === true && req.query.batch === "1") {
      batcher = createBatchedSender({ write: (chunk) => (res.writableEnded ? true : res.write(chunk)), onDrain: (fn) => res.once("drain", fn), onStuck: () => res.destroy() });
      send = batcher.send;
    }
    res.set({
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    unsubscribe = hub.subscribe({ symbols: splitList(req.query.symbols), indices: splitList(req.query.indices), send, allowEmpty: session });
    unsubscribeFlow = attachFlowToStream({ features: rt.features, flowService: rt.watchlistFlow, query: req.query, symbols: splitList(req.query.symbols), send });
    res.flushHeaders();
    if (session && unsubscribe.update) {
      sessionId = randomUUID();
      const update = unsubscribe.update;
      // T-043: bỏ / thêm mã -> batcher quên bản đã gửi, để mã thêm lại nhận bản đầy đủ (không chỉ trường đổi).
      streamSessions.set(sessionId, { update: (ch) => { batcher?.forget([...(ch.add ?? []), ...(ch.remove ?? [])].map((x) => String(x).toUpperCase())); return update(ch); } });
      send("session", { id: sessionId });
    }
  } catch (error) {
    unsubscribe?.();
    sendError(res, error);
    return;
  }
  const heartbeat = setInterval(() => res.write(session ? `event: ping\ndata: ${Date.now()}\n\n` : ": keep-alive\n\n"), 20_000);
  res.on("close", () => {
    clearInterval(heartbeat);
    if (sessionId) streamSessions.delete(sessionId);
    batcher?.close();
    unsubscribeFlow?.();
    unsubscribe?.();
  });
});

function isAdmin(req) {
  const expected = process.env.MARKET_ADMIN_TOKEN || "";
  const header = String(req.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!expected || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Chạy job thủ công: POST /api/market/admin/jobs/syncEod (Bearer MARKET_ADMIN_TOKEN). */
router.post("/admin/jobs/:name", handle(async (req, res) => {
  if (!isAdmin(req)) {
    res.status(401).json({ error: "Cần MARKET_ADMIN_TOKEN hợp lệ." });
    return;
  }
  const result = await getMarketRuntime().scheduler.run(req.params.name);
  res.json({ job: req.params.name, result });
}));

export default router;
