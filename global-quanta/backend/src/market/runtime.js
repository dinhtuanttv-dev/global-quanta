// Lắp ráp toàn bộ tầng dữ liệu thị trường (singleton cho tiến trình Express).

import { legacyMarketApiBase } from "./legacyBase.js";
import { featureFlags } from "./config.js";
import { createStore } from "./store/index.js";
import { createSsiV3Provider } from "./providers/ssiV3Provider.js";
import { createSsiFcV2Provider } from "./providers/ssiFcV2Provider.js";
import { createLegacyProvider } from "./providers/legacyProvider.js";
import { createVndirectIndexProvider } from "./providers/vndirectIndexProvider.js";
import { createMarketDataService } from "./marketDataService.js";
import { StreamHub } from "./stream/streamHub.js";
import { SignalRConnection } from "./stream/signalrConnection.js";
import { createJobs } from "./jobs.js";
import { createScheduler } from "./scheduler.js";
import { createScannerJobs, SCANNER_SCHEDULE } from "./scanner/scannerJobs.js";
import { createTickRecorder } from "./scanner/tickFlowService.js";
import { createResearchJobs, RESEARCH_SCHEDULE } from "./research/researchJobs.js";
import { expectsLiveTicks, lastCompletedSessionDate, vnDate as vnDateOf } from "./calendar.js";
import { notifyOps } from "./alerts.js";
import { createCotucScanner } from "./cotuc/cotucScanner.js";
import { createKqkdService, kqkdDirFromEnv } from "./fundamentals/kqkdService.js";
import { createFundamentalsWarehouse } from "./fundamentals/warehouse.js";
import { createAgmPlansService } from "./fundamentals/agmPlansService.js";
import { createEventStudyService } from "./fundamentals/eventStudyService.js";
import { createSeasonMap } from "./fundamentals/seasonMap.js";
import { CA_RULES, createCafefAnnounce } from "./fundamentals/cafefAnnounceService.js";
import { createSeasonX } from "./fundamentals/seasonX.js";
import { createCorpEvents } from "./events/corpEventsService.js";
import { createDividendScreener } from "./events/dividendScreener.js";
import { createDivRunup } from "./events/divRunupService.js";
import { createSharesEps } from "./fundamentals/sharesEps.js";
import { createEliteToShadow } from "./elite/eliteToShadow.js";
import { createScreenerSeries, setNominalFallback, vndNominalMap } from "./strategies/screenerSeries.js";
import { strategyKvKey } from "./strategies/technicalFilters.js";
import { createHlLedger } from "./elite/confluence.js";
import { ELITE_KV } from "./elite/elitePanel.js";
import { DECISION_KV } from "./elite/decisionService.js";
import { createDividendQualityBase } from "./events/dividendQuality.js";
import { createFmLedger } from "./events/factorModel.js";
import pathCe from "node:path";
import { listSeasonMeta } from "./fundamentals/seasonStore.js";
import { qmsJobsConfig, runInWorker } from "./cotuc/qmsJobs.js";
import { callGeminiJSON } from "../services/geminiClient.js";
import zlibAgm from "node:zlib";
import fsAgm from "node:fs";
import { createQmsJobs } from "./cotuc/qmsJobs.js";
import { createTradingCalendarService } from "./tradingCalendar/tradingCalendarService.js";
import { PUBLISHED_HOLIDAYS } from "./tradingCalendar/vnHolidays.js";
import { createAdjustedHistory } from "./adjusted/adjustedHistory.js";
import { createCorporateActions } from "./adjusted/corporateActions.js";
import { fetchVndEvents } from "./adjusted/vndirectEvents.js";
import { createTaSeries } from "./adjusted/taSeries.js";
import { createMsGarchService } from "./volatility/msGarchService.js";
import { createPreopenService } from "./preopen/preopenService.js";
import { createStrategyJobs, STRATEGY_SCHEDULE } from "./strategies/strategyJobs.js";
import { PRING_LEDGER_SCHEDULE } from "./strategies/pring/ledger2.js";
import { createSectorJobs, SECTOR_SCHEDULE } from "./sectors/sectorJobs.js";
import { createGroupService, GROUPS_SCHEDULE } from "./groups/groupService.js";
import { createWatchlistBaselineService, WATCHLIST_CURVES_SCHEDULE } from "./watchlists/watchlistBaseline.js";
import { createWatchlistFlowService } from "./watchlists/watchlistFlow.js";
import { createExchangeResolver } from "./flowExchange.js";
import { createSessionLedgerJobs, FLOW_LEDGER_SCHEDULE } from "./research/sessionLedger.js";
import { createFlowBandJobs, FLOW_BAND_SCHEDULE } from "./research/flowBand.js";
import { createBookAggregator, createBookRecorder, pruneBookMinutes } from "./stream/bookRecorder.js";
import { createLedgerBackup, LEDGER_BACKUP_SCHEDULE } from "./ledgerBackup.js";
import { createLedgerHealth } from "./ledgerHealth.js";
import { createFinder, finderSchedule } from "./patternFinder/service.js";
import { createNextLedger } from "./patternFinder/nextLedger.js";
import { createCycleService, CYCLE_SCHEDULE } from "./cycles/cycleService.js";
import { createTop20Service, TOP20_SCHEDULE } from "./top20/top20Jobs.js";
import { createAlphaService, ALPHA_SCHEDULE } from "./alpha/alphaService.js";
import { createRadarService } from "./radar/radarService.js";
import { chainAfterBuild, createRiskService } from "./quant/riskService.js";
import { createAnomService } from "./quant/anomService.js";
import { createAnom2Service } from "./quant/anom2Service.js";
import { createRisk2Service } from "./quant/risk2Service.js";
import { createRankService } from "./quant/rankService.js";
import { createStructureService, STRUCTURE_SCHEDULE } from "./structure/structureService.js";
import { createCong0Service, CONG0_SCHEDULE, loadMovedSymbols } from "./cong0/cong0Service.js";
import { createCycle3dService, CYCLE3D_SCHEDULE } from "./cycle3d/cycle3dService.js";
import { phaseFollowUp, phaseJobs, readCycle3dOps, readFeatureFlags } from "./featureFlags.js";
import { setHolidayProvider } from "./calendar.js";
import { createLocalBootstrap } from "./store/localBootstrap.js";
import { createMatrixService, MATRIX_SCHEDULE } from "./tradingMatrix/matrixService.js";
import { createTopbarService, TOPBAR_SCHEDULE } from "./topbar/topbarService.js";
import { createAuthService } from "../auth/authService.js";
import { importSupabaseUserData, listSupabaseUsers } from "../auth/importSupabaseUserData.js";
import { createElliottAlertEvaluator } from "./watchlists/userElliottAlerts.js";
import { createIntradayEngine, vol50From } from "./strategies/intraday/engine.js";
import { createIntradayEventLog, intradayEventsDirFromEnv } from "./strategies/intraday/eventLog.js";
import { createElliottLedger } from "./elliott/scenarioLedger.js";
import { createElliottHistory } from "./elliott/history.js";
import { createElliottV4Ledger } from "./elliott/v4Ledger.js";
import { createElliottV5Ledger } from "./elliott/v5Ledger.js";
import { createElliottStudy } from "./elliott/studyStore.js";
import { tradingDatesBack, KV as SCANNER_KV } from "./scanner/scannerJobs.js";
import { marketConfig } from "./config.js";
import { createEventRadar } from "./news/eventRadar.js";
import { createEventRadarRepository } from "./news/eventRadarRepository.js";
import { createEventArchive } from "./news/eventArchive.js";
import { getEsaSessions } from "./scanner/intradayService.js";
import { eliteWarmTickers } from "./elite/decisionService.js";
import { createSessionCatchUp } from "./sessionCatchUp.js";
import { runObpR1Once, OBP_R1_HISTORY_DAYS } from "./strategies/obpR1.js";
import { runCpu } from "./cpuPool.js";

let runtime;

export function getMarketRuntime() {
  if (runtime) return runtime;

  const providers = {
    ssiV3: createSsiV3Provider(),
    ssiFcV2: createSsiFcV2Provider(),
    legacy: createLegacyProvider(),
    vndirectIndex: createVndirectIndexProvider(),
  };
  const store = createStore();
  const service = createMarketDataService({ providers, store });
  // I0-G2 (19/11/2026): giữ tham chiếu repository để chuyển bản sửa cũ sang kho lưu trữ nén theo tháng (03:55 hằng ngày).
  const eventRadarRepository = createEventRadarRepository();
  const eventRadar = createEventRadar({ service, repository: eventRadarRepository });
  const eventArchive = createEventArchive({ repository: eventRadarRepository });

  let downSince = null;
  const hub = new StreamHub({
    createConnection: (opts) => new SignalRConnection(opts),
    fetchFallbackQuotes: (symbols) => service.fetchQuotesFromProviders(symbols),
    fetchFallbackIndex: (code) => service.fetchIndexFromProviders(code),
    upstreamEnabled: () => providers.ssiFcV2.isConfigured() && (process.env.MARKET_STREAM_UPSTREAM || "ssiFcV2") !== "none",
    sessionMode: readFeatureFlags().streamSession, // T-042 L2
    onTransportChange: (state) => {
      console.log(`[market] SSI stream: ${state}`);
      if (state === "down" || state === "degraded") {
        downSince ??= Date.now();
        // Chỉ cảnh báo khi mất kết nối trong giờ giao dịch.
        if (expectsLiveTicks()) void notifyOps(`stream:${state}`, `SSI stream ${state === "down" ? "mất kết nối" : "mất một phần kết nối"}; đang phát giá từ nguồn dự phòng.`);
      } else if (state === "connected" && downSince) {
        const minutes = Math.round((Date.now() - downSince) / 60_000);
        downSince = null;
        if (minutes >= 1) void notifyOps("stream:recovered", `SSI stream đã kết nối lại sau ~${minutes} phút.`);
      }
    },
  });
  service.hub = hub;

  // Chuỗi giá điều chỉnh cộng dồn dùng chung cho /ta-series, /ta-intraday và bộ lọc kỹ thuật.
  const nominalHistory = createAdjustedHistory({ service, store });
  // Mã Project A không có (Neon khoá -> chỉ 17 mã) hoặc Project A lỗi -> sự kiện quyền trực tiếp từ VNDirect finfo.
  const corporateActions = createCorporateActions({ base: legacyMarketApiBase(process.env), fallback: (symbols) => fetchVndEvents(symbols) });
  const taSeries = createTaSeries({ service, nominalHistory, corporateActions });
  const msGarch = createMsGarchService({ getBars: (symbol) => taSeries.get({ symbol, range: "5y", limit: 800 }).then((r) => r.bars ?? []) });
  // preopen/3: giá trong phiên lấy CÙNG snapshot với TopBar (chung khoá cache 15 giây với route /topbar, không gọi thêm SSI);
  // giá mở cửa = nến 1 phút đầu tiên hôm nay (cache 5 phút). Lỗi thì trả null -> preopen tự dùng nến ngày.
  const preopen = createPreopenService({
    store, getVnBars: () => service.getOhlcv({ symbol: "VNINDEX", limit: 800 }).then((r) => r.bars ?? []), getMsGarch: () => msGarch.get("VNINDEX"),
    getVnLive: async () => {
      const snap = await service.cache.wrap("topbar:snapshot", 15_000, () => topbar.snapshot());
      const ix = snap?.index?.data, at = snap?.index?.meta?.asOf ?? null;
      if (!(ix?.value > 0) || !at) return null;
      const today = vnDateOf(new Date());
      const open = await service.cache.wrap(`preopen:vnopen:${today}`, 5 * 60_000, async () => {
        const bars = ((await service.getOhlcv({ symbol: "VNINDEX", resolution: "1m", to: today })).bars ?? []).filter((b) => b.open > 0 && String(b.date ?? b.time ?? "").startsWith(today));
        return bars[0]?.open ?? null;
      }).catch(() => null);
      return { last: ix.value, open, at };
    },
  });

  // Cycle Fingerprint v2 (CF2): thư viện giai đoạn tương tự toàn universe, dựng trong bộ nhớ từ kho (16:05) hoặc khi được hỏi lần đầu.
  const cycles = createCycleService({ service, corporateActions, taSeries });
  // Radar Top 20 (T0): thành phần đầu vào trên chuỗi điều chỉnh cộng dồn của cả universe (Project A chấm điểm).
  const top20 = createTop20Service({ service, corporateActions, taSeries });
  // Top 20 v2 (M1 đa yếu tố, T3 EXPERIMENTAL): 18 yếu tố giá / dòng tiền / BCTC VNDirect / ngành + sổ theo dõi thực tế.
  // Công tắc tính năng: đọc biến môi trường (thuần), đặt trước Top 20 v2 để gắn Radar A sau job buildAlphaTop20.
  const features = readFeatureFlags();
  const finder = features.patternFinder ? createFinder({ store, corporateActions, taSeries, features,
    // PF-02: corpEvents tạo phía dưới nên đọc trễ qua biến tham chiếu.
    nextSources: { rights: (t) => corpEventsRef?.ticker(t) ?? null, version: () => corpEventsRef?.status().fetchedAt } }) : null;
  // Radar dẫn dắt ngành A-r1 (FEATURE_SECTOR_RADAR, mặc định tắt): tắt -> alphaService y như main (afterBuild = null).
  const sectorRadar = features.sectorRadar ? createRadarService({ service }) : null;
  // Mô hình rủi ro RISK-r1 (FEATURE_QUANT_RISK, mặc định tắt): chạy sau Radar trên cùng chuỗi giá đã nạp. Cả hai tắt -> afterBuild = null như main.
  const quantRisk = features.quantRisk ? createRiskService({ service }) : null;
  // Phát hiện bất thường ANOM-r1 (FEATURE_QUANT_ANOMALY, mặc định tắt): cùng chuỗi giá, sau RISK-r1.
  const quantAnomaly = features.quantAnomaly ? createAnomService({ service }) : null;
  // ANOM-r2 / RISK-r2 (FEATURE_QUANT_ANOM2 / FEATURE_QUANT_RISK2, mặc định tắt): chỉ đăng ký, sổ tiến bất biến (docs/quant-models/14_PREREG_ANOM-r2.md, 04_PREREG_RISK-r2.md).
  const quantAnom2 = features.quantAnom2 ? createAnom2Service({ service }) : null;
  const quantRisk2 = features.quantRisk2 ? createRisk2Service({ service }) : null;
  // Xếp hạng mã RANK-r1 (FEATURE_QUANT_RANK, mặc định tắt): sổ tiến với hệ số đóng băng huấn luyện trên PC.
  const quantRank = features.quantRank ? createRankService({ service }) : null;
  const alpha = createAlphaService({ service, corporateActions, taSeries, afterBuild: chainAfterBuild([["radar", sectorRadar?.onAlphaBuilt], ["quant-risk", quantRisk?.onAlphaBuilt], ["quant-anom", quantAnomaly?.onAlphaBuilt], ["quant-rank", quantRank?.onAlphaBuilt], ["quant-anom2", quantAnom2?.onAlphaBuilt], ["quant-risk2", quantRisk2?.onAlphaBuilt]]) });
  // Cấu trúc thị trường đa khung (T4): SSI /ta-series + nến phút SSI; kho nến 1 giờ trên Railway Volume.
  const structure = createStructureService({ service, taSeries, corporateActions, baseSteps: features.mtfBaseSteps, elliottAlive: features.mtfEwAlive });
  // Cổng 0 v0.4 — Bộ Lọc phần 1 (job 15:50). Mặc định BẬT như main (#537); FEATURE_CONG0=0 là công tắc tắt khẩn (featureFlags.js).
  const cong0 = createCong0Service({ service, corporateActions });
  // Cycle3D bật thì job gộp scanPhaseStack thay scanCong0 (Cổng 0 chỉ tính một lần mỗi mã); tắt thì giữ nguyên như trước.
  const c3dOps = readCycle3dOps();
  if (features.cycle3d && c3dOps.ignored.length) console.warn(`[cycle3d] FEATURE_CYCLE3D_SCHOOLS: bỏ tên không hợp lệ ${c3dOps.ignored.join(", ")}`);
  if (features.cycle3dPha && c3dOps.phaIgnored.length) console.warn(`[cycle3d] FEATURE_CYCLE3D_PHA_SYMBOLS: bỏ mã không hợp lệ ${c3dOps.phaIgnored.join(", ")}`);
  if (features.cycle3dPha && c3dOps.phaSymbols) console.info(`[cycle3d] lớp cấu trúc bật dần cho ${c3dOps.phaSymbols.size} mã: ${[...c3dOps.phaSymbols].join(", ")}`);
  const cycle3d = createCycle3dService({ service, corporateActions, cong0, features, schools: c3dOps.schools, warnMs: c3dOps.warnMs, warnHeapMb: c3dOps.warnHeapMb,
    phaSymbols: features.cycle3dPha ? c3dOps.phaSymbols : undefined });
  const { jobs: cong0Jobs, schedule: phaseSchedule } = phaseJobs({ features, cong0, cycle3d, cong0Schedule: CONG0_SCHEDULE, cycle3dSchedule: CYCLE3D_SCHEDULE });
  // Nhóm cổ phiếu NG-v1 (FEATURE_STOCK_GROUPS, mặc định TẮT): tắt thì không job, không lịch — y như main.
  const stockGroups = features.stockGroups ? createGroupService({ service }) : null;
  const watchlistBaseline = features.watchlistPulse ? createWatchlistBaselineService({ service }) : null; // C3: tắt -> không job, route 404
  // T-065 FEATURE_FLOW_LEDGER: dòng lệnh Danh mục dùng giờ phiên theo sàn; tắt -> không truyền exchangeOf, y như main.
  const flowExchangeOf = features.flowLedger
    ? createExchangeResolver({ store, universeTickers: async () => (await store.getKv(SCANNER_KV.universe).catch(() => null))?.value?.tickers ?? [] })
    : null;
  const watchlistFlow = features.watchlistPulse ? createWatchlistFlowService({ service, hub, ...(flowExchangeOf ? { exchangeOf: flowExchangeOf } : {}) }) : null; // C4: tắt -> /stream bỏ qua flow=1
  const jobs = { ...(finder && features.finderWatch ? { refreshFinder: () => finder.refresh(), retryFinder: () => finder.refresh({ final: true }) } : {}), ...(stockGroups?.jobs ?? {}), ...(watchlistBaseline?.jobs ?? {}), ...createJobs(service), ...createScannerJobs(service, { corporateActions }), ...createResearchJobs(service), ...(features.flowLedger ? createSessionLedgerJobs(service) : {}), ...(features.flowBand ? createFlowBandJobs({ store: service.store }) : {}), ...createStrategyJobs({ service, corporateActions, features }), ...createSectorJobs({ service, corporateActions, taSeries, zones: features.sectorZones }), ...cycles.jobs, ...top20.jobs, ...alpha.jobs, ...structure.jobs, ...cong0Jobs };
  // M0: kho cục bộ (Railway Volume) — tự dựng lại từ SSI/VCI khi thiếu; dọn dòng lệnh theo phút cũ mỗi đêm.
  const localBootstrap = createLocalBootstrap({ jobs, store });
  // Trading Matrix (M1): snapshot trạng thái thị trường từ các nguồn sẵn có; lưu bảng cục bộ 16:50.
  const matrix = createMatrixService({ service, store, getStructure: () => structure, corporateActions });
  jobs.matrixSnapshot = () => matrix.snapshot();
  // PF-02 (FEATURE_PATTERN_NEXT): chấm sổ phiên đã đóng rồi chốt dự báo cho phiên kế. Tắt: không có việc này.
  if (finder && features.finderNext) {
    const nextLedger = createNextLedger({ store });
    jobs.patternNextClose = async () => {
      const result = await finder.tomorrow({ fresh: true });
      // Dữ liệu ngày thiếu độ phủ thì chờ, không chốt vĩnh viễn một danh sách thiếu mã.
      const total = result.scanned + Object.values(result.skipped).reduce((a, b) => a + b, 0);
      if (result.asOf !== lastCompletedSessionDate() || (result.skipped.BASIS ?? 0) * 10 > total) return { awaitingData: true, asOf: result.asOf };
      const graded = [];
      for (const session of await nextLedger.pending(result.asOf)) {
        const daily = new Map((await store.getMarketDailyByDate(session)).map((r) => [r.symbol, r]));
        if (daily.size) graded.push(await nextLedger.grade(session, { daily, detectOn: (items) => finder.detectSession(session, items) }));
      }
      return { graded, ...(await nextLedger.record(result)) };
    };
  }
  // TOPBAR T1: một snapshot cho thanh ngang (VN-Index, độ rộng, phiên, vĩ mô, thanh khoản 10:30, Risk-On mô tả).
  const topbar = createTopbarService({ service, store, tradingDatesBack });
  jobs.recordLiquidity1030 = () => topbar.recordLiquidity1030();
  // Đăng nhập trên Railway (thay Supabase Auth): tài khoản / phiên / khoá ký trên Volume (bảng auth_* local-only).
  const auth = createAuthService({ store });
  jobs.authBackup = () => auth.backup();
  // DW10: cảnh báo Elliott theo mốc giá (người dùng tự bật) — kiểm mỗi 60 giây trong phiên; Telegram qua bot vận hành.
  // Blueprint v2 Bước 4: nguồn mô hình cho cảnh báo đổi trạng thái / đúng mẫu nhất (đọc KV quét + chi tiết Pring, chung bộ đệm với route).
  const alertPatterns = {
    doc: () => service.cache.wrap("alerts:patterns-doc", 5 * 60_000, async () => (await store.getKv(strategyKvKey("patterns")))?.value ?? null),
    detail: (symbol) => service.cache.wrap(`patterns-detail:${symbol}`, 10 * 60_000, async () => {
      const load = await createScreenerSeries({ store, corporateActions }).prepare([symbol]);
      return runCpu("patternDetail", [symbol, await load(symbol)]); // T-042 L1b: ngoài luồng chính khi FEATURE_CPU_WORKER=1
    }),
  };
  const elliottAlerts = createElliottAlertEvaluator({ store, service, patterns: alertPatterns, send: (text, id) => notifyOps(`elliott-alert:${id}`, text) });
  jobs.elliottAlertsTick = () => elliottAlerts.tick({ force: true });
  // IA2 (docs/intraday-alerts/00 §3): engine trigger trong phiên cho SEPA / Golden SEPA / CAN SLIM / Base Breakout — chạy trên Gateway,
  // sổ sự kiện là tệp trên volume Railway (không KV). TB50 của CAN SLIM tính từ chuỗi giá điều chỉnh (bản quét không lưu).
  const intradayAlerts = createIntradayEngine({
    store, service, corporateActions, eventLog: createIntradayEventLog({ dir: intradayEventsDirFromEnv() }),
    loadVol50: async (symbols, scanDate) => {
      const load = await createScreenerSeries({ store, corporateActions, historyDays: 150 }).prepare(symbols);
      const out = new Map();
      for (const s of symbols) { try { const v = vol50From((await load(s))?.bars, scanDate); if (v) out.set(s, v); } catch { /* thiếu chuỗi -> KL không xác định */ } }
      return out;
    },
  });
  // EP2: sổ theo dõi kịch bản Elliott — ghi kịch bản mới + cập nhật vòng đời sau giờ đóng cửa.
  const elliottLedger = createElliottLedger({ store, taSeries });
  // Elliott Pro v4 · EW1: lịch sử dài (tệp nén trên ổ Railway, nạp khi có yêu cầu — không có job, không gọi nguồn khi không ai mở).
  const elliottHistory = createElliottHistory();
  // EW6: ảnh chụp cách đếm v4 hằng ngày + sổ kịch bản ew-v4 (lịch sử dài; tuần tự, tối đa 30 mã).
  const elliottV4 = createElliottV4Ledger({ store, history: elliottHistory });
  jobs.elliottV4Ledger = () => elliottV4.run();
  // Elliott Pro v5 (FEATURE_ELLIOTT_MAP): thư viện cách đếm + sổ ew-scn-v5 / ew-proj-1. Tắt: không tạo, không job, không bảng.
  const elliottV5 = features.elliottMap ? createElliottV5Ledger({ store, history: elliottHistory }) : null;
  if (elliottV5) jobs.elliottV5Ledger = () => elliottV5.run();
  // Elliott v5.1 (FEATURE_ELLIOTT_STUDY): kho snapshot có phiên bản + sổ giả thuyết. Tắt: không tạo, không job, không tệp.
  const elliottStudy = features.elliottMap && features.elliottStudy ? createElliottStudy({ store, history: elliottHistory }) : null;
  if (elliottStudy) jobs.elliottStudy = () => elliottStudy.run();
  jobs.elliottLedger = () => elliottLedger.run();
  // Khi Supabase mở lại: nhập một lần danh mục / hình vẽ / radar cũ, ghép người dùng theo email (chạy tay qua admin).
  jobs.importSupabaseUserData = async () => {
    if (!store.readInner) return { skipped: "Không có kho Supabase phía sau." };
    return importSupabaseUserData({ store, readInner: (t, q) => store.readInner(t, q), supabaseUsers: await listSupabaseUsers() });
  };
  // N5 (29/10/2026): nạp sẵn nến phút 120 phiên cho các mã danh mục Elite 10 trước giờ mở cửa -> ESA (vòng sáng "từ lúc ra tin" ở
  // Hồ sơ 360°) trả lời ngay trong phiên thay vì chờ vài phút dựng lần đầu. Tuần tự (withSlot giới hạn 2 luồng SSI).
  jobs.warmEliteIntraday = async () => {
    const tickers = await eliteWarmTickers(store);
    const out = { tickers: tickers.length, warmed: [], failed: [] };
    for (const t of tickers) {
      try { await getEsaSessions(service, t); out.warmed.push(t); } catch (error) { out.failed.push(`${t}: ${error.message}`); } // chỉ bản gọn
    }
    return out;
  };
  jobs.bootstrapLocal = () => localBootstrap.run({ reason: "manual" });
  jobs.pruneLocal = async () => (store.pruneLocal ? store.pruneLocal({ tickKeepDays: 90 }) : { skipped: "không có kho cục bộ" });
  // Vercel CPU giai đoạn 2 (30/10/2026): job nặng của Project A chạy trên Gateway (qmsJobs.js). Lọc ngành L5 — sổ theo dõi tín hiệu
  // ngành (trước: cron Vercel 09:20 UTC), sau job ngành 15:50 của Gateway.
  const qmsJobs = createQmsJobs();
  jobs.qmsSectorTiming = () => qmsJobs.call("/api/cron/sector-timing-scan");
  // Chất xúc tác (31/10/2026): quét trên Gateway, nguồn tin Event Radar, lưu Railway Volume — hết phụ thuộc Neon. 8 lượt/ngày (Hobby, 31/10/2026), gồm cuối tuần (tin vẫn ra).
  const CATALYST_SCANS = ["08:35", "09:35", "10:35", "11:35", "13:35", "14:35", "15:15", "20:30"].map((at, i) => ({ name: `catalystScan${i + 1}`, at, tradingDayOnly: false }));
  for (const c of CATALYST_SCANS) jobs[c.name] = () => qmsJobs.call("/api/catalysts/scan");
  // K0 (06/11/2026): kho BCTC quý đầy đủ (VNDirect, Railway Volume) cho KQKD theo quý — 2 lượt/ngày, cả cuối tuần.
  // AGM-v1 (06/11/2026): kế hoạch ĐHĐCĐ (nghị quyết scan) — 2 mô hình Gemini chép độc lập + code kiểm; 30 mã/lượt, trần token/ngày.
  const kqkdDir = kqkdDirFromEnv();
  const readStatementsAgm = (t) => { try { return JSON.parse(zlibAgm.gunzipSync(fsAgm.readFileSync(`${kqkdDir}/${t}.json.gz`)).toString("utf8")); } catch { return null; } };
  const agmPlans = createAgmPlansService({ dir: kqkdDir, callModel: (o) => callGeminiJSON(o), readStatements: readStatementsAgm,
    universe: async () => fsAgm.readdirSync(kqkdDir).filter((f) => /^[A-Z0-9]{3,10}\.json\.gz$/.test(f)).map((f) => f.slice(0, -8)).sort() });
  // LC3 (06/11/2026): phản ứng giá quanh ngày công bố KQKD — job 19:45 hằng ngày (sau lượt làm mới KQKD 19:15).
  let corpEventsRef = null; // LSK5: kho sự kiện (tạo phía dưới) cấp đợt GDKHQ tiền mặt cho XD-v1
  const eventStudy = createEventStudyService({ dir: kqkdDir, exEvents: (t) => corpEventsRef?.ticker(t)?.events ?? [] });
  // 13/11/2026: giá danh nghĩa dự phòng cho kho chuỗi giá của các bộ lọc (mã thiếu lịch sử ở market_adjusted_series) — kho VNDirect.
  setNominalFallback((t) => vndNominalMap(eventStudy.pricesOf(t)));
  // EPS-v1 (P0 kiểm toán BCTC 07/11/2026): EPS 12 tháng + số cổ phiếu lưu hành theo kỳ (VNDirect ratios) — làm mới 10 phút trước mỗi lượt KQKD.
  const sharesEps = createSharesEps({ dir: kqkdDir, universe: async () => ((await store.getKv("scanner:universe"))?.value?.tickers ?? []).map((x) => x.ticker) });
  jobs.sharesEps = () => sharesEps.refresh();
  jobs.sharesEps2 = () => sharesEps.refresh();
  // EPS-v2 (P1): sự kiện hồi tố + giá CHƯA điều chỉnh phiên trước GDKHQ (px: [ngày, adClose, nmValue, close nghìn đ]) cho quyền mua.
  const epsActions = (t) => ({ events: corpEventsRef?.ticker(t)?.events ?? [], pcumOf: (ex) => { const rows = eventStudy.pricesOf(t) ?? []; let p = null; for (const r of rows) { if (r[0] >= ex) break; p = r[3] ?? null; } return p > 0 ? p * 1000 : null; } });
  const kqkd = createKqkdService({ seasonTurn: features.kqSeasonTurn, store, getEventStudy: () => eventStudy.doc(), getSharesEps: () => sharesEps.of, getActions: epsActions, isHoliday: (d) => tradingCalendar.isHoliday(d), getPlan: (t, y) => agmPlans.planOf(t, y), getCloses: (t) => taSeries.get({ symbol: t, range: "1y", limit: 400 }).then((r) => (r.bars ?? []).filter((b) => b.close > 0).map((b) => ({ date: b.date, close: b.close }))) });
  const KQKD_SCHEDULE = [{ name: "sharesEps", at: "12:05", tradingDayOnly: false }, { name: "sharesEps2", at: "19:05", tradingDayOnly: false }, { name: "kqkdRefresh", at: "12:15", tradingDayOnly: false }, { name: "kqkdRefreshEvening", at: "19:15", tradingDayOnly: false },
    { name: "agmPlans", at: "21:10", tradingDayOnly: false }, { name: "agmPlansNight", at: "02:10", tradingDayOnly: false },
    { name: "kqkdEventStudy", at: "19:45", tradingDayOnly: false },
    { name: "seasonMapBuild", at: "03:20", tradingDayOnly: false }, { name: "seasonLedgerTick", at: "20:20", tradingDayOnly: false },
    { name: "cafefHead", at: "20:40", tradingDayOnly: false }, { name: "dividendQuality", at: "20:05", tradingDayOnly: false }, { name: "fmLedger", at: "20:15", tradingDayOnly: false }, { name: "toBuild", at: "20:25", tradingDayOnly: false }, { name: "eliteToShadow", at: "20:35", tradingDayOnly: false }, { name: "hlLedger", at: "20:45", tradingDayOnly: false },
    ...(readFeatureFlags().taTimeSources ? ["09:20", "10:40", "14:05", "15:25", "19:15"].map((at, i) => ({ name: `corpEventsLight${i + 1}`, at, tradingDayOnly: true })) : []),
    { name: "corpEvents1", at: "07:40", tradingDayOnly: false }, { name: "corpEvents2", at: "12:10", tradingDayOnly: false }, { name: "corpEvents3", at: "17:40", tradingDayOnly: false }, { name: "corpEvents4", at: "21:05", tradingDayOnly: false }, { name: "cafefNight", at: "22:30", tradingDayOnly: false, timeoutMs: 8 * 3_600_000 }, { name: "seasonXBuild", at: "04:10", tradingDayOnly: false }];
  jobs.kqkdRefresh = () => kqkd.refresh({ reason: "job" });
  jobs.kqkdRefreshEvening = () => kqkd.refresh({ reason: "job" });
  jobs.agmPlans = async () => { if (!process.env.GEMINI_API_KEY) return { skipped: "thiếu GEMINI_API_KEY" }; const r = await agmPlans.run({ limit: 30 }); if (r.processed) await kqkd.rebuildSummary("agm"); return r; };
  jobs.agmPlansNight = () => jobs.agmPlans();
  jobs.kqkdEventStudy = () => eventStudy.run();
  // S2/S6 (06/11/2026): bản đồ mùa vụ toàn thị trường (gom Project A mỗi tuần) + sổ theo dõi cửa sổ THEO DÕI / ĐẠT (mỗi ngày, không gọi Project A).
  const seasonMap = createSeasonMap({ dir: kqkdDir, getCalendar: () => kqkd.calendar() });
  jobs.seasonMapBuild = async () => { const m = seasonMap.map(); if (m && Date.now() - Date.parse(m.builtAt) < 6.5 * 86_400_000) return { skipped: "bản đồ chưa quá 6,5 ngày" }; return seasonMap.build(); };
  jobs.seasonLedgerTick = () => seasonMap.ledgerTick();
  // S8 (06/11/2026): ngày công bố thật từ CafeF (pha A tới 2020 ngay sau khởi động, pha B về 2013 ban đêm) + Mùa vụ bản THĂM DÒ
  // tính bằng đúng hàm Project A (vendor/seasonCore.mjs, worker riêng), lưu thư mục seasonx/ — bảng "season" và Timeline không đổi.
  const cafefAnnounce = createCafefAnnounce({ dir: kqkdDir });
  // P3 (FW-v1): kho BCTC quý hợp nhất (VNDirect > VCI) + ngày công bố thật cho SEPA / CAN SLIM (thay hết quý + 45 ngày).
  const fundWarehouse = createFundamentalsWarehouse({ vndRecOf: (t) => kqkd.raw(t), cafefDatesOf: (t) => cafefAnnounce.dates(t) });
  service.fundWarehouse = fundWarehouse;
  const sxConfig = qmsJobsConfig();
  const seasonX = createSeasonX({ dir: kqkdDir, cafef: cafefAnnounce, listMeta: listSeasonMeta, runJob: ({ fn, params, modulePath }) => runInWorker({ fn, params, modulePath, config: { ...sxConfig, timeoutMs: 600_000 } }) });
  jobs.cafefHead = async () => { const r = await cafefAnnounce.refreshHead(); cafefAnnounce.clearNews(); return r; };
  // LSK1 (07/11/2026): kho sự kiện doanh nghiệp (VNDirect, toàn bộ từ 2015, 4 lần/ngày) + kiểm chéo CafeF — nguồn của Lịch sự kiện.
  const tFlags = readFeatureFlags();
  const corpEvents = createCorpEvents({ dir: process.env.CORP_EVENTS_DIR || pathCe.join(kqkdDir, "corp-events"),
    universe: async () => ((await store.getKv("scanner:universe"))?.value?.tickers ?? []).map((x) => x.ticker),
    isTradingDay: (d) => ![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay()) && !tradingCalendar.isHoliday(d),
    cafefNews: (t) => cafefAnnounce.news(t), checkTicker: tFlags.timeCoreFix || tFlags.taTimeEvents, sources: tFlags.taTimeSources });
  corpEventsRef = corpEvents;
  // BL1: nguồn dữ liệu Bộ lọc cổ phiếu (ghép bản quét + KQKD + sự kiện + XD-v1 trên Gateway).
  // BL2: phần tính sẵn của độ bền cổ tức / Lintner / rủi ro giá (BCTC năm + giá điều chỉnh), mỗi tối 20:05.
  const dqBase = createDividendQualityBase({ dir: kqkdDir, getSharesEps: () => sharesEps.of, getEventsOf: (t) => corpEventsRef?.ticker(t)?.events ?? [] });
  jobs.dividendQuality = () => dqBase.run();
  const dividendScreener = createDividendScreener({ yieldV3: features.divYieldV3, qualityV2: features.divQualityV2, normalize: features.divNormalize, fundFix: features.fundFix, getDq: () => dqBase.doc(), getKv: async (k) => (await store.getKv(k))?.value ?? null, getKqSummary: () => kqkd.summary(), getEvents: () => corpEvents.doc(), getEx: () => eventStudy.exDoc() });
  // BL-L1: sổ theo dõi tiến FM-v1 (ghi 1 lần/tháng, chấm sau 12 tháng).
  const fmLedger = createFmLedger({ dir: kqkdDir, getRows: async () => (await dividendScreener.get()).rows });
  jobs.fmLedger = () => fmLedger.tick();
  // TO-v1: Săn cổ tức trước GDKHQ (radar, sổ TO-L1, mô phỏng, W1–W5 trên Gateway) — dựng 20:25 sau khi giá cập nhật 19:45.
  const divRunup = createDivRunup({ dir: pathCe.join(kqkdDir, "to"), pricesOf: (t) => eventStudy.pricesOf(t),
    getUniverse: async () => (await store.getKv("scanner:universe"))?.value ?? null, eventsOf: (t) => corpEvents.ticker(t)?.events ?? [],
    eventsVersion: () => corpEvents.status().fetchedAt, isTradingDay: (d) => ![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay()) && !tradingCalendar.isHoliday(d),
    getMoved: () => loadMovedSymbols(store), checkOf: (t, ex) => corpEvents.checkOf(t, ex), dedupeCash: features.divNormalize });
  jobs.toBuild = async () => { const b = await divRunup.build(); const t = await divRunup.tick(); return { build: b, ledger: t }; };
  // Elite × TO Giai đoạn II (ELITE-TO-prereg.md): sổ ảo COMP-r1 / DIV-IC — đọc danh mục Elite chính thức, KHÔNG đổi danh mục.
  const eliteToShadow = createEliteToShadow({ dir: pathCe.join(kqkdDir, "to"), getKv: async (k) => (await store.getKv(k))?.value ?? null,
    decisionKey: DECISION_KV.decision, decisionIndexKey: DECISION_KV.index, pricesOf: (t) => eventStudy.pricesOf(t), allFacts: () => divRunup.allFacts(),
    ledgerEntries: () => divRunup.ledgerEntries(), getUniverse: async () => (await store.getKv("scanner:universe"))?.value ?? null, exSummary: async () => divRunup.exSummary() });
  jobs.eliteToShadow = () => eliteToShadow.tick();
  // HL-v1 (12/11/2026): sổ theo dõi tiến của quy tắc hợp lưu đa yếu tố — đọc bảng tín hiệu E1 đã lưu, KHÔNG đổi Điểm Elite / danh mục.
  const hlLedger = createHlLedger({ dir: pathCe.join(kqkdDir, "hl"), getKv: async (k) => (await store.getKv(k))?.value ?? null,
    panelIndexKey: ELITE_KV.index, panelKey: ELITE_KV.panel, pricesOf: (t) => eventStudy.pricesOf(t) });
  jobs.hlLedger = () => hlLedger.tick();
  for (const k of [1, 2, 3, 4]) jobs[`corpEvents${k}`] = () => corpEvents.refresh();
  for (const k of [1, 2, 3, 4, 5]) jobs[`corpEventsLight${k}`] = () => corpEvents.refreshLight();
  jobs.cafefNight = async () => { const r = await cafefAnnounce.crawl({ until: CA_RULES.phaseB, maxMs: 7 * 3_600_000 }); return r; };
  jobs.seasonXBuild = async () => { const i = seasonX.status().index; if (i && Date.now() - Date.parse(i.builtAt) < 6.5 * 86_400_000) return { skipped: "bản THĂM DÒ chưa quá 6,5 ngày" }; return seasonX.run(); };
  const ledgerBackup = createLedgerBackup({ store });
  jobs.backupLedgers = () => ledgerBackup.backup();
  jobs.archiveEventRadar = () => eventArchive.rotate();
  jobs.restoreLedgers = () => ledgerBackup.restoreMissing();
  // Bù phiên lỡ (sự cố 13/11/2026): khi khởi động, 06:30 và 18:30 mỗi ngày (cả ngày nghỉ).
  jobs.sessionCatchUp = createSessionCatchUp({ jobs, store,
    // Cổng 0: bản tóm tắt thiếu/cũ hơn Siêu Quét (deploy mới, lỡ lượt 15:50) -> dựng ngay, không chờ ngày giao dịch kế tiếp.
    // Cycle3D bật: job gộp scanPhaseStack ghi cả hai bản (Cổng 0 khi FEATURE_CONG0 bật) -> bù khi bản nào cũ hơn Siêu Quét. Tắt: như main.
    followUps: [phaseFollowUp({ features, cong0, cycle3d }), ...(stockGroups ? [{ name: "buildStockGroups", asOf: async () => (await stockGroups.latest())?.asOf ?? null }] : [])],
    // Nến VN-Index của phiên đã hợp lệ (giá > 0) — điều kiện để quét lại trạng thái chỉ số.
    indexReady: async (date) => ((await service.getOhlcv({ symbol: "VNINDEX", limit: 10 })).bars ?? []).some((b) => b.date === date && b.close > 0) });
  jobs.sessionCatchUpLate = jobs.sessionCatchUp;
  const closeJobs = ["syncEod", "syncMarketDaily", "publishEliteDecision"];
  // T-065 ĐĐ PR 6 (FEATURE_BOOK_RECORDER): sổ lệnh tóm tắt theo phút cho mã đang có tick. Tắt: không gom, không ghi, không job.
  const bookAggregator = features.bookRecorder ? createBookAggregator() : null;
  if (bookAggregator) {
    hub.bookObserver = bookAggregator.observe;
    jobs.pruneBookMinutes = () => pruneBookMinutes(store, { today: new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10) });
  }
  const scheduler = createScheduler(jobs, { closeJobs, extraSchedule: [{ name: "sessionCatchUp", at: "06:30", tradingDayOnly: false }, { name: "sessionCatchUpLate", at: "18:30", tradingDayOnly: false }, ...LEDGER_BACKUP_SCHEDULE, { name: "qmsSectorTiming", at: "16:20", tradingDayOnly: true }, ...CATALYST_SCANS, ...KQKD_SCHEDULE, { name: "pruneLocal", at: "03:45", tradingDayOnly: false }, ...SCANNER_SCHEDULE, ...RESEARCH_SCHEDULE, ...(features.flowLedger ? FLOW_LEDGER_SCHEDULE : []), ...(features.flowBand ? FLOW_BAND_SCHEDULE : []), ...(bookAggregator ? [{ name: "pruneBookMinutes", at: "03:40", tradingDayOnly: false }] : []), ...STRATEGY_SCHEDULE, ...(features.pringLedger2 ? PRING_LEDGER_SCHEDULE : []), ...SECTOR_SCHEDULE, ...(stockGroups ? GROUPS_SCHEDULE : []), ...(watchlistBaseline ? WATCHLIST_CURVES_SCHEDULE : []), ...CYCLE_SCHEDULE, ...(finder && features.finderWatch ? finderSchedule : []), ...(finder && features.finderNext ? [{ name: "patternNextClose", at: "17:30", tradingDayOnly: true }] : []), ...TOP20_SCHEDULE, ...ALPHA_SCHEDULE, ...STRUCTURE_SCHEDULE, ...phaseSchedule, ...MATRIX_SCHEDULE, ...TOPBAR_SCHEDULE, { name: "authBackup", at: "03:50", tradingDayOnly: false }, { name: "archiveEventRadar", at: "03:55", tradingDayOnly: false }, { name: "elliottLedger", at: "16:10", tradingDayOnly: true }, { name: "elliottV4Ledger", at: "16:15", tradingDayOnly: true }, ...(elliottV5 ? [{ name: "elliottV5Ledger", at: "16:25", tradingDayOnly: true }] : []), ...(elliottStudy ? [{ name: "elliottStudy", at: "16:45", tradingDayOnly: true }] : []), { name: "warmEliteIntraday", at: "08:40", tradingDayOnly: true }] }); // bật lại với lịch sử ESA gọn (trước: nến phút đầy đủ đẩy heap ~400/489 MB)

  // Ghi dòng lệnh Lee–Ready theo phút vào store mỗi phút (bền vững qua khởi động lại khi MARKET_STORE=supabase).
  const tickRecorder = createTickRecorder({ hub, store });
  const bookRecorder = bookAggregator ? createBookRecorder({ aggregator: bookAggregator, store }) : null;

  // Quét liên tục tab Cổ tức (~300 mã): chạy xoay vòng job theo lô của Project A (cần PROJECT_A_CRON_SECRET).
  // Vercel CPU giai đoạn 2 (30/10/2026): job chạy NGAY TRÊN Gateway (worker_thread, gói vendor/qmsJobs.mjs) thay vì gọi Vercel.
  const cotucScanner = createCotucScanner({ store, callJob: qmsJobs.call });

  // Lịch giao dịch tự vận hành: quan sát phiên VN-Index thật (10 năm) > MARKET_HOLIDAYS > quy tắc âm lịch/BLLĐ.
  const officialDays = new Set([...PUBLISHED_HOLIDAYS, ...marketConfig().holidays]);
  const tradingCalendar = createTradingCalendarService({
    loadSessionDates: async () => (await createAdjustedHistory({ service, store }).get("VNINDEX", { years: 10 })).bars.map((b) => b.date),
    official: () => officialDays,
  });
  setHolidayProvider(tradingCalendar.isHoliday);
  tradingCalendar.start();

  const ledgerHealth = createLedgerHealth({ store, structure, scheduler,
    getCalendar: () => service.getOhlcv({ symbol: "VNINDEX", limit: 400 }).then((r) => (r.bars ?? []).filter((b) => !b.partial && b.close > 0).map((b) => b.date)) });
  runtime = { finder, elliottHistory, elliottV4, elliottV5, elliottStudy, kqkd, fundWarehouse, agmPlans, eventStudy, seasonMap, cafefAnnounce, seasonX, corpEvents, dividendScreener, dqBase, fmLedger, divRunup, eliteToShadow, hlLedger, sharesEps, ledgerHealth, msGarch, preopen, providers, store, service, hub, jobs, scheduler, tickRecorder, bookAggregator, bookRecorder, cotucScanner, qmsJobs, tradingCalendar, nominalHistory, taSeries, corporateActions, cycles, top20, alpha, localBootstrap, structure, cong0, cycle3d, features, stockGroups, watchlistBaseline, watchlistFlow, sectorRadar, quantRisk, quantAnomaly, quantRank, quantAnom2, quantRisk2, matrix, topbar, auth, elliottAlerts, intradayAlerts, elliottLedger, eventRadar, eventRadarRepository, eventArchive, started: false };
  return runtime;
}

/** Bật Ingestor (lập lịch đồng bộ) khi MARKET_INGESTOR_ENABLED=true. */
export function startMarketIngestor() {
  const rt = getMarketRuntime();
  void rt.eventRadar.start();
  if (rt.started || !featureFlags().ingestorEnabled) return rt;
  rt.started = true;
  const runOnStart = String(process.env.MARKET_RUN_JOBS_ON_START ?? "true").toLowerCase() === "true" ? ["syncSecurities", "sessionCatchUp", "applyExchangeTransitions", ...(readFeatureFlags().universeTiers ? ["extendScan"] : [])] : [];
  rt.scheduler.start({ runOnStart });
  // Initial deployment before 15:05 or over a weekend still needs coverage for the most recent close.
  const expected = lastCompletedSessionDate(new Date());
  void rt.store.getKv("local:eod:coverage:" + expected).then((row) => {
    if (!row?.value || row.value.awaitingData) void rt.scheduler.recover("syncEod").catch(() => {});
  }).catch((e) => console.warn("[market] EOD recovery: " + e.message));
  rt.tickRecorder.start();
  rt.bookRecorder?.start();
  rt.cotucScanner.start();
  // Chất xúc tác: khởi động lại mà chưa có snapshot hoặc snapshot đã cũ (lỡ lượt quét) -> quét bù một lần sau 2 phút, không chờ tới giờ.
  setTimeout(() => {
    fetch(`http://127.0.0.1:${process.env.PORT || 4000}/api/catalysts/latest`, { signal: AbortSignal.timeout(30_000) })
      .then((r) => r.json())
      .then((d) => { if (!d?.scannedAt || d.isStale) return rt.scheduler.run("catalystScan1", "startup"); return null; })
      .catch((e) => console.warn(`[catalysts] quét bù lỗi: ${e.message}`));
  }, 120_000).unref?.();
  rt.elliottAlerts.start();
  rt.intradayAlerts.start();
  // SM2 · OBP-r1 (docs/smc-ob-probability/01): kiểm định đặt trước chạy MỘT lần sau 15 phút; đã có kết quả trong KV -> không chạy nữa.
  setTimeout(() => {
    runObpR1Once({
      store: rt.store,
      today: vnDateOf(new Date()),
      tickersOf: async () => ((await rt.store.getKv("scanner:universe"))?.value?.tickers ?? []).map((t) => t.ticker),
      prepareSeries: (tickers) => createScreenerSeries({ store: rt.store, corporateActions: rt.corporateActions, historyDays: OBP_R1_HISTORY_DAYS }).prepare(tickers),
    }).then((r) => { if (r.ran === false) console.log(`[obp-r1] bỏ qua: ${r.reason}`); })
      .catch((e) => console.warn(`[obp-r1] lỗi: ${e.message}`));
  }, 900_000).unref?.();
  // K0: kho KQKD chưa có (lần đầu triển khai / volume mới) -> nạp sau 3 phút (bỏ qua mã đã nạp trong 20 giờ).
  // S2: chưa có bản đồ mùa vụ -> dựng sau 20 phút (tuần tự, ~1.420 lần gọi Project A).
  if (!rt.seasonMap.hasData()) setTimeout(() => { rt.seasonMap.build().then(() => rt.seasonMap.ledgerTick()).catch((e) => console.warn(`[season-map] dựng lần đầu lỗi: ${e.message}`)); }, 1_200_000).unref?.();
  // BL2: chưa có phần tính sẵn độ bền -> dựng sau 15 phút (sau lượt nạp KQKD đầu).
  if (!rt.sharesEps.hasData()) setTimeout(() => { rt.sharesEps.refresh().catch((e) => console.warn(`[eps] nạp lần đầu lỗi: ${e.message}`)); }, 60_000).unref?.();
  if (!rt.divRunup.hasData()) setTimeout(() => { rt.jobs.toBuild().catch((e) => console.warn(`[to] dựng lần đầu lỗi: ${e.message}`)); }, 1_500_000).unref?.();
  if (!rt.dqBase.hasData()) setTimeout(() => { rt.dqBase.run().catch((e) => console.warn(`[dq] dựng lần đầu lỗi: ${e.message}`)); }, 900_000).unref?.();
  // LSK1: chưa có kho sự kiện -> nạp sau 90 giây.
  if (!rt.corpEvents.hasData()) setTimeout(() => { rt.corpEvents.refresh({ reason: "bootstrap" }).catch((e) => console.warn(`[corp-events] nạp lần đầu lỗi: ${e.message}`)); }, 90_000).unref?.();
  // S8: pha A (tới 2020) sau 4 phút nếu chưa đọc, rồi dựng bản THĂM DÒ (chỉ khi đạt tiêu chí đặt trước).
  if (!rt.seasonX.status().index) setTimeout(() => { rt.cafefAnnounce.crawl({ until: CA_RULES.phaseA }).then(() => rt.seasonX.run()).then((r) => console.log(`[season-x] lần đầu: ${JSON.stringify(r).slice(0, 300)}`)).catch((e) => console.warn(`[season-x] lần đầu lỗi: ${e.message}`)); }, 240_000).unref?.();
  // LC3: chưa có nghiên cứu sự kiện -> dựng sau 12 phút (sau lượt nạp KQKD đầu).
  if (!rt.eventStudy.hasData()) setTimeout(() => { rt.eventStudy.run().catch((e) => console.warn(`[event-study] dựng lần đầu lỗi: ${e.message}`)); }, 720_000).unref?.();
  if (!rt.kqkd.hasData()) setTimeout(() => { rt.kqkd.refresh({ force: false, reason: "bootstrap" }).catch((e) => console.warn(`[kqkd] nạp lần đầu lỗi: ${e.message}`)); }, 180_000).unref?.();
  rt.preopen.startTimer();
  // Cycle Fingerprint: nạp sẵn thư viện vào worker (đọc file trên Volume nếu có) để yêu cầu đầu tiên không phải chờ dựng lại.
  setTimeout(() => { rt.cycles.warm().then((r) => console.log(`[cycles] nạp sẵn: ${JSON.stringify(r)}`)).catch((e) => console.warn(`[cycles] nạp sẵn lỗi: ${e.message}`)); }, 5_000).unref?.();
  // M0: kho cục bộ thiếu dữ liệu (lần đầu triển khai / volume mới) -> tự dựng lại từ nguồn gốc sau 60 giây.
  if (rt.store.localFirst) setTimeout(() => { rt.localBootstrap.autoStart().then((r) => console.log(`[local-bootstrap] ${JSON.stringify(r)}`)).catch((e) => console.warn(`[local-bootstrap] ${e.message}`)); }, 60_000).unref?.();
  if (rt.store.localFirst) setTimeout(() => { rt.jobs.repairForeign().then((r) => { console.log(`[foreign-repair] ${JSON.stringify(r)}`); if (r.repaired.length) rt.matrix.clearMemo(); }).catch((e) => console.warn(`[foreign-repair] ${e.message}`)); }, 90_000).unref?.();
  console.log(`[market] Ingestor đã bật (store=${rt.store.kind}).`);
  return rt;
}

export function stopMarketRuntime() {
  if (!runtime) return;
  runtime.scheduler.stop();
  runtime.cycles?.close?.();
  runtime.finder?.close();
  runtime.cotucScanner.stop();
  runtime.eventRadar.stop();
  runtime.tradingCalendar.stop();
  setHolidayProvider(null);
  void runtime.tickRecorder.stop();
  void runtime.bookRecorder?.stop();
  runtime.watchlistFlow?.shutdown();
  runtime.hub.shutdown();
  runtime = undefined;
}
