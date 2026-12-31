import "dotenv/config";
import { createBuyTimingService } from "./market/elite/buyTiming.js";
import { createCotucStore } from "./market/cotuc/cotucStore.js";
import { createGatewayEliteZones, createGatewayTimeline } from "./market/cotuc/gatewayTimeline.js";
import { createCotucStoreRouter } from "./routes/cotucStore.js";
import { createCatalystRouter, readCatalystSnapshot } from "./routes/catalysts.js";
import { createCatalystChat, openGeminiChatModel } from "./market/catalystChat/chatService.js";
import { domesticEventsWithCountdown } from "./market/catalystChat/domesticEvents.js";
import { createLedgerEvaluator, EVAL_META_KEY } from "./market/catalystLedger/ledgerEvaluator.js";
import { createPriceReaction } from "./market/impact/priceReaction.js";
import { featureGate } from "./market/featureFlags.js";
import express from "express";
import v8 from "node:v8";
import cors from "cors";
import scanRouter from "./routes/scan.js";
import ssiRouter from "./routes/ssi.js";
import marketRouter from "./routes/market.js";
import { clientIp, createMacroRouter, isAdmin } from "./routes/macro.js";
import { createMacroService } from "./market/macro/macroService.js";
import { probeSources } from "./market/macro/sourceProbe.js";
import { createWorldRouter, defaultPulse } from "./routes/world.js";
import { createBrokerViews } from "./market/brokerViews/brokerViewsService.js";
import { createBrokerViewsRouter } from "./routes/brokerViews.js";
import { createWorldStrategyService } from "./market/worldSectors/worldStrategyService.js";
import { createWsChatTools } from "./market/worldSectors/chatTools.js";
import { ICB_KV } from "./market/sectors/icbTaxonomy.js";
import { createWorldService } from "./market/world/worldService.js";
import { createWorldNews } from "./market/world/worldNews.js";
import { createWorldBrief } from "./market/world/worldBrief.js";
import { callGeminiJSON } from "./services/geminiClient.js";
import { createWorldMonitor } from "./market/world/worldMonitor.js";
import { createCommodityService } from "./market/commodities/commodityService.js";
import { createCommoditiesRouter } from "./routes/commodities.js";
import { createWorldSectorService } from "./market/worldSectors/worldSectorService.js";
import { createWorldSectorsRouter } from "./routes/worldSectors.js";
import { SECTOR_RRG_HISTORY_KV, SECTOR_RRG_KV } from "./market/sectors/sectorRotation.js";
import { startMarketIngestor, getMarketRuntime } from "./market/runtime.js";
import { isOriginAllowed, parseAllowedOrigins } from "./utils/corsOrigins.js";
import { catchUpDue, createElitePanelService, panelDue, waitForFlow } from "./market/elite/elitePanel.js";
import { createProfileFa } from "./market/elite/profileFa.js";
import { createDilution } from "./market/elite/dilutionService.js";
import { createImpactProfile } from "./market/elite/impactProfile.js";
import { runCatalystTool } from "./market/catalystChat/catalystTools.js";
import { createEvidenceEngine } from "./market/elite/evidenceEngine.js";
import { createEvidenceEvolution } from "./market/elite/evidenceEvolution.js";
import { createProfileSnapshot } from "./market/elite/profileSnapshot.js";
import { evidenceRegistry } from "./market/elite/evidenceRegistry.js";
import { createLeadershipService } from "./market/elite/leadershipService.js";
import { createScreenerSeries } from "./market/strategies/screenerSeries.js";
import { createEliteAdjustedBars, createEliteAdjustedCloses } from "./market/elite/adjustedCloses.js";
import { createHlWatch } from "./market/elite/hlWatch.js";
import { currentExchangeMap } from "./market/exchangeOf.js";
import { consensusDisplay } from "./market/scanner/scanEngine.js";
import { createDecisionService } from "./market/elite/decisionService.js";
import { createEliteChatTools } from "./market/elite/chatTools.js";
import { createRiskService } from "./market/elite/riskService.js";
import { createRetroService } from "./market/elite/retroService.js";
import { createCashGateService } from "./market/cashGate/cashGateService.js";
import { createEarningsQualityService } from "./market/fundamentals/earningsQualityService.js";
import { createKqkdRouter } from "./routes/kqkd.js";
import { createCorpEventsRouter } from "./routes/corpEvents.js";
import { createSeasonOracle, SEASON_FIELDS, setSeasonReader } from "./market/fundamentals/seasonStore.js";
import { createEliteRouter } from "./routes/elite.js";
import { createResearchRoomRouter } from "./routes/researchRoom.js";
import { createResearchRoom } from "./market/elite/researchRoom.js";
import { loadVolumeAnalysis, getVolumeAnalysis } from "./market/scanner/volumeService.js";
import { coreTickers, createResearchAutonomy, historicalPrices, selectSessionProjection } from "./market/elite/researchAutonomy.js";
import { createAiRoomLedger } from "./market/elite/aiRoomLedger.js";
import { createGenieRouter } from "./routes/genie.js";
import { createDiskWatch } from "./market/diskSpace.js";
import { createWorldHousingRouter } from "./routes/worldHousing.js";
import { createQmsCrons } from "./market/cotuc/qmsCrons.js";
import { createQmsRoutes, loadQmsBundle, loadQmsDbBundle, qmsDbReady } from "./routes/qmsRoutes.js";
import { DB_ROUTES as QMS_DB_ROUTES } from "./routes/qmsRoutesList.js";
import { createGenieTts } from "./market/genie/tts.js";
import { createGenieService } from "./market/genie/genieService.js";
import { createWishLedger } from "./market/genie/wishLedger.js";
import { createBrainRouter } from "./routes/brain.js";
import { createBrainDocsRouter, ownersFromEnv } from "./routes/brainDocs.js";
import { createDocStore, docsDirFromEnv } from "./market/brain/docs/docStore.js";
import { createDocService } from "./market/brain/docs/docService.js";
import { createVault, brainDirFromEnv } from "./market/brain/vault.js";
import { createScribe } from "./market/brain/scribe.js";
import { createLibrarian } from "./market/brain/librarian.js";
import { createSyncer } from "./market/brain/syncer.js";
import { createAnalyst, analystModels } from "./market/brain/analyst.js";
import { createScholar, createScholarExtractor } from "./market/brain/scholar.js";
import { createBrainKnowledgeRouter } from "./routes/brainKnowledge.js";
import { ASSIST, assistFromEnv } from "./market/brain/assistant.js";
import { CHAT_MODEL } from "./market/catalystChat/chatEngine.js";
import { createBudget } from "./market/brain/budget.js";
import { createAuditor } from "./market/brain/auditor.js";
import { createDeepTier } from "./market/brain/deep.js";
import { createQaRecorder } from "./market/brain/qaNotes.js";
import { createHealthWatch } from "./market/brain/health.js";
import { createBrainTool } from "./market/brain/brainTool.js";
import { createAssistantTier } from "./market/brain/assistant.js";
import { createAssistantTools } from "./market/brain/assistantTools.js";
import { createTabTools } from "./market/brain/assistantTabTools.js";
import { createJournalTools } from "./market/brain/assistantJournalTools.js";
import { createRouteTools } from "./market/brain/assistantRouteTools.js";
import { createConversationMemory } from "./market/brain/assistantMemory.js";
import { createBriefService } from "./market/brain/briefs.js";
import { createBrainBriefsRouter } from "./routes/brainBriefs.js";
import { createWatchService } from "./market/brain/watch.js";
import { createBrainWatchRouter } from "./routes/brainWatch.js";
import { createNotifier, notifyFromEnv, telegramSender } from "./market/brain/notify.js";
import { createBrainInboxRouter } from "./routes/brainInbox.js";
import { createExplainer } from "./market/brain/explain.js";
import { createBriefLedger } from "./market/brain/briefLedger.js";
import { createPrefs, createSuggester } from "./market/brain/suggest.js";
import { createBrainSuggestRouter } from "./routes/brainSuggest.js";
import { createLibrary, createLibraryOcr } from "./market/brain/library.js";
import { createBrainLibraryRouter } from "./routes/brainLibrary.js";
import { createConceptMap, conceptToolProvider } from "./market/brain/concepts.js";
import { createBrainConceptsRouter } from "./routes/brainConcepts.js";
import { createCaseLedger, caseToolProvider } from "./market/brain/cases.js";
import { createCouncilService, councilToolProvider } from "./market/brain/council/council.js";
import { createPassageIndex } from "./market/brain/council/passages.js";
import { createDialectic } from "./market/brain/council/dialectic.js";
import { createCouncilLedger } from "./market/brain/council/ledger.js";
import { ichimokuReader } from "./market/brain/council/ichimoku.js";
import { createBrainCouncilRouter } from "./routes/brainCouncil.js";
import { createExchangeResolver } from "./market/flowExchange.js";
import { KV as COUNCIL_SCANNER_KV } from "./market/scanner/scannerJobs.js";
import { quantToolProvider } from "./market/quant/quantTools.js";
import { createBrainCasesRouter } from "./routes/brainCases.js";
import { createRulebook, rulesToolProvider } from "./market/brain/rulebook.js";
import { createBrainRulebookRouter } from "./routes/brainRulebook.js";
import { createSelfImprove } from "./market/brain/selfImprove.js";
import { createBrainImproveRouter } from "./routes/brainImprove.js";
import { createStudy } from "./market/brain/study.js";
import { createBrainStudyRouter } from "./routes/brainStudy.js";
import { getUserWatchlists } from "./market/watchlists/userWatchlists.js";
import { listUserAlerts } from "./market/watchlists/userElliottAlerts.js";
import { createHarvest } from "./market/brain/harvest.js";
import { createBrainHarvestRouter } from "./routes/brainHarvest.js";
import { createFeedback, FEEDBACK_FILE } from "./market/brain/feedback.js";
import { createSemanticIndex, createLocalEmbedder, createGeminiEmbedder, semanticFromEnv } from "./market/brain/semantic.js";
import { createBrainFeedbackRouter } from "./routes/brainFeedback.js";
import { isTradingDay, lastCompletedSessionDate, vnDate, vnParts } from "./market/calendar.js";
import { sharedEgressMeter, withDbTag } from "./market/store/egressMeter.js";
import { createDbBudgetRouter, startDbBudgetPersistence } from "./routes/dbBudget.js";
import { createAuthRouter } from "./routes/auth.js";
import { createJournalRouter } from "./routes/journal.js";
import { createJournalService } from "./journal/journalService.js";
import { createPositionRisk, createSignalLedgerReader } from "./journal/journalDeps.js";
import { parseKek } from "./journal/journalCrypto.js";
import { burnPasswordCheck as journalBurn, hashPassword as journalHash, verifyPassword as journalVerify } from "./auth/crypto.js";
import { createHeapProfileRouter } from "./routes/heapProfile.js";
import { createUserFilters } from "./market/elite/userFilters.js";
import { SPEC_BY_ID } from "./market/elite/signalRegistry.js";
import { beginJob, loopLagSnapshot, safePath, startLoopLag, trackJob } from "./market/loopLag.js";
import { cpuPoolStatus } from "./market/cpuPool.js";

// Lưới an toàn (18/12/2026): một promise bị từ chối không ai bắt (vd stream Gemini hỏng) không được làm chết cả Gateway —
// ghi log rồi chạy tiếp. Lỗi thật vẫn phải được bắt tại chỗ.
process.on("unhandledRejection", (e) => { console.error(`[gateway] unhandledRejection: ${e?.stack?.split("\n").slice(0, 3).join(" | ") ?? e}`); });

const app = express();

// Chỉ số ngành ICB (KV `sectors:rrg:history`, ~2,3 MB) dùng chung cho Kết nối thế giới / hàng hoá / ngành thế giới / chiến lược.
// KV chỉ dựng lại 1 lần/ngày (job 15:50 giờ VN) -> đệm tới 09:15Z kế tiếp (tối đa 12 giờ): ~2 lần đọc/ngày thay vì mỗi request
// (egress Supabase gói miễn phí).
const kvMemoValid = (memo) => {
  if (!memo) return false;
  const age = Date.now() - memo.at;
  if (age > 12 * 3600_000) return false;
  const next = new Date(memo.at);
  next.setUTCHours(9, 15, 0, 0);
  if (next.getTime() <= memo.at) next.setUTCDate(next.getUTCDate() + 1);
  return Date.now() < next.getTime();
};
let sectorDocMemo = null;
const sectorIndices = async () => {
  if (kvMemoValid(sectorDocMemo)) return sectorDocMemo.value;
  const value = (await getMarketRuntime().store.getKv(SECTOR_RRG_HISTORY_KV))?.value?.sectors ?? null;
  if (value) sectorDocMemo = { at: Date.now(), value };
  return value;
};
const PORT = process.env.PORT || 4000;

// FRONTEND_ORIGIN: danh sách phân tách bằng dấu phẩy, hỗ trợ "*" cho URL preview
// Vercel (xem utils/corsOrigins.js) khi Gateway chạy ở domain riêng.
const allowedOrigins = parseAllowedOrigins(process.env.FRONTEND_ORIGIN || "http://localhost:5173");
app.use(cors({ origin: (origin, callback) => callback(null, isOriginAllowed(origin, allowedOrigins)) }));
app.use(express.json({ limit: "15mb" })); // ảnh base64 cần payload lớn hơn mặc định
// D0: nhãn đo egress Supabase theo route (3 đoạn đầu đường dẫn, bỏ mã cổ phiếu / id ở cuối).
app.use((req, res, next) => withDbTag(`http:${req.path.split("/").slice(0, 4).join("/")}`, next));
// T-042 L1b: nhãn request đang xử lý cho /health.eventLoop (biết route nào chặn luồng chính). Bỏ luồng SSE dài hạn.
app.use((req, res, next) => {
  if (/\/stream(\/|$)/.test(req.path)) return next();
  const end = beginJob(`http:${req.method} ${safePath(req.path.split("/").slice(0, 5).join("/"))}`);
  res.once("finish", end); res.once("close", end);
  next();
});

// Dung lượng ổ bền vững (Railway volume): đo mỗi phút, đưa vào /health.disk và log khi vượt 85%/95% (sự cố đầy ổ 23/12/2026).
const diskWatch = createDiskWatch({ dir: process.env.RAILWAY_VOLUME_MOUNT_PATH || null });
diskWatch.start();

function healthHandler(req, res) {
  res.json({
    status: "ok",
    time: new Date().toISOString(),
    // Theo dõi heap (Gateway từng OOM 23/10/2026): MB đang dùng / trần heap V8 / RSS.
    memory: (() => { const m = process.memoryUsage(), mb = (b) => Math.round(b / 1048576); return { heapUsedMb: mb(m.heapUsed), heapLimitMb: mb(v8.getHeapStatistics().heap_size_limit), rssMb: mb(m.rss) }; })(),
    // T-042 L0: độ trễ event loop + các lần chặn > 200 ms kèm việc nền đang chạy (tìm nguyên nhân tick trễ đều mỗi 30 s).
    eventLoop: loopLagSnapshot(),
    cpuWorker: cpuPoolStatus(),
    disk: diskWatch.snapshot(),
    uptimeSec: Math.round(process.uptime()),
  });
}

app.get("/health", healthHandler);
// ĐÃ THÊM: alias /api/health — khớp với route trên bản Vercel
// (api/health.js) để frontend (checkHealth() trong api.ts) gọi đúng cùng
// 1 đường dẫn dù đang chạy local hay đã deploy, không cần code rẽ nhánh
// theo môi trường cho riêng health check.
app.get("/api/health", healthHandler);
// D0/D1: băng thông Supabase hôm nay + dự báo tháng, trạng thái kho đệm.
app.use("/api/health/db-budget", createDbBudgetRouter({ getStore: () => getMarketRuntime().store, meter: sharedEgressMeter() }));
app.use("/api/health/heap-profile", createHeapProfileRouter());
// V3 (19/11/2026): chẩn đoán header chuyển tiếp mà Gateway thực nhận sau proxy Railway — CHỈ quản trị viên. Dùng để chọn header IP
// mà client không giả được cho giới hạn tần suất / chống dò mật khẩu. Không trả gì khác ngoài các header này.
app.get("/api/health/client-ip", (req, res) => {
  if (!isAdmin(req, process.env.MARKET_ADMIN_TOKEN || "")) return res.status(401).json({ error: "Cần MARKET_ADMIN_TOKEN hợp lệ." });
  const pickH = (k) => req.headers[k] ?? null;
  res.set("Cache-Control", "no-store").json({
    xForwardedFor: pickH("x-forwarded-for"), xRealIp: pickH("x-real-ip"), xEnvoyExternalAddress: pickH("x-envoy-external-address"),
    forwarded: pickH("forwarded"), cfConnectingIp: pickH("cf-connecting-ip"), trueClientIp: pickH("true-client-ip"),
    socket: req.socket?.remoteAddress ?? null, reqIp: req.ip ?? null, clientIpUsed: clientIp(req),
  });
});

app.use("/api", scanRouter);
app.use("/api/ssi", ssiRouter);
app.use("/api/market", marketRouter);
app.use("/api/auth", createAuthRouter({ getAuth: () => getMarketRuntime().auth }));
// Trung tâm vĩ mô (tab Chất xúc tác): engine MacroCenter chạy trong worker thread, số liệu thật chỉ-thêm trong KV.
let macroService = null;
// MV-C0 (27/11/2026): kiểm truy cập TCTK / NHNN từ Gateway (1 lần / 24 giờ, danh sách URL cố định) — kết quả ở /api/macro/source.externalProbe
const getMacroService = () => (macroService ??= createMacroService({ store: getMarketRuntime().store, history: getMarketRuntime().nominalHistory, sourceProbe: probeSources }));
app.use("/api/macro", createMacroRouter({ getService: getMacroService }));
// V3 (19/11/2026): nạp nguồn vĩ mô CHỦ ĐỘNG — 3 phút sau khởi động rồi mỗi 30 phút kiểm; chỉ gọi nguồn ngoài khi lần nạp gần nhất
// đã cũ quá 12 giờ (refreshAutoFeeds tự bỏ qua khi còn mới). Trước đây chỉ nạp khi có người mở tab.
const macroTick = () => getMacroService().refreshAutoFeeds().catch((e) => console.warn(`[macro] nạp theo lịch lỗi: ${e?.message}`));
setTimeout(() => { void macroTick(); setInterval(() => void macroTick(), 30 * 60_000).unref?.(); }, 3 * 60_000).unref?.();
// Kết nối thế giới (engine world của gói macro-center 1.2): dữ liệu thật dựng 2 lần/ngày, engine trong worker thread.
let worldService = null;
const getWorldService = () => (worldService ??= createWorldService({
  store: getMarketRuntime().store, history: getMarketRuntime().nominalHistory, corporateActions: getMarketRuntime().corporateActions,
  macroObservations: () => getMacroService().observations(),
  sectorIndices,
}));
let worldNews = null;
const getWorldNews = () => {
  if (!worldNews) { worldNews = createWorldNews({ store: getMarketRuntime().store }); worldNews.startTimer(); }
  return worldNews;
};
const worldMonitor = createWorldMonitor();
let brokerViews = null;
const getBrokerViews = () => {
  if (!brokerViews) {
    brokerViews = createBrokerViews({
      store: getMarketRuntime().store, callModel: callGeminiJSON,
      getIndexBars: () => getMarketRuntime().service.getOhlcv({ symbol: "VNINDEX", limit: 300 }).then((r) => (r.bars ?? []).filter((b) => !b.partial && b.close > 0)),
      getQuant: () => getWorldStrategy().strategy().then((s) => (s?.short?.rows ?? []).map((r) => ({ icb: r.icb, nameVi: r.nameVi, z: r.zx }))),
    });
    if (process.env.GEMINI_API_KEY) brokerViews.startTimer();
  }
  return brokerViews;
};
const VN_MACRO_CATEGORIES = "MONETARY_POLICY,FISCAL_POLICY,MACRO_DATA,MARKET_STRUCTURE";
/** Bằng chứng Việt Nam cho bản tin AI. Từng nguồn lỗi thì bản tin vẫn chạy với phần còn lại. */
async function vnBriefEvidence() {
  const [macro, radar, broker, preopen] = await Promise.all([
    getMacroService().handle({ method: "GET", path: "/api/macro/series", query: { tail: "3" } }).then((r) => (r.status === 200 ? r.body : null)).catch(() => null),
    getMarketRuntime().eventRadar.list({ category: VN_MACRO_CATEGORIES, limit: 20 }).then((d) => d.events ?? []).catch(() => []),
    getBrokerViews().forBrief().catch(() => null),
    getMarketRuntime().preopen.get().catch(() => null),
  ]);
  return { macro, radar, broker, preopen };
}
let worldBrief = null;
const getWorldBrief = () => {
  if (!worldBrief) {
    worldBrief = createWorldBrief({
      store: getMarketRuntime().store, getMonitor: () => worldMonitor.get(), getNews: (o) => getWorldNews().get(o), getStrategy: () => getWorldStrategy().strategy(), getVn: vnBriefEvidence,
      callModel: callGeminiJSON,
    });
    if (process.env.GEMINI_API_KEY) worldBrief.startTimer();
  }
  return worldBrief;
};
// Lịch tự động không phụ thuộc việc có người mở tab.
if (process.env.GEMINI_API_KEY) setTimeout(() => { getWorldBrief(); getBrokerViews(); }, 120_000).unref?.();
app.use("/api/broker-views", createBrokerViewsRouter({ getService: getBrokerViews }));
app.use("/api/world", createWorldRouter({ getService: getWorldService, getMonitor: () => worldMonitor, getNews: getWorldNews, getBrief: getWorldBrief }));
// Nhịp đập hàng hoá (C1): Yahoo (ngày) + World Bank Pink Sheet (tháng), mỗi số kèm kỳ + nguồn.
let commodityService = null;
const getCommodityService = () => (commodityService ??= createCommodityService({
  store: getMarketRuntime().store, taSeries: getMarketRuntime().taSeries,
  sectorIndices,
}));
app.use("/api/commodities", createCommoditiesRouter({ getService: getCommodityService }));
// Nhịp đập thị trường (M1): ngành thế giới (STOXX 600 / SPDR / TOPIX-17 / KODEX …) ↔ ngành ICB Việt Nam.
let worldSectorService = null;
const getWorldSectorService = () => (worldSectorService ??= createWorldSectorService({
  sectorIndices, taSeries: getMarketRuntime().taSeries, commoditySeries: (id) => getCommodityService().seriesOf(id),
}));
// Chiến lược ngắn/trung hạn (S1): ghép ngành thế giới, hàng hoá, engine Truyền dẫn, RRG Lọc ngành.
let rrgMemo = null;
const rrgDoc = async () => {
  if (kvMemoValid(rrgMemo)) return rrgMemo.value;
  const value = (await getMarketRuntime().store.getKv(SECTOR_RRG_KV))?.value ?? null;
  if (value) rrgMemo = { at: Date.now(), value };
  return value;
};
let worldStrategy = null;
const getWorldStrategy = () => (worldStrategy ??= createWorldStrategyService({
  worldSectors: getWorldSectorService(), worldService: getWorldService(), pulse: defaultPulse(), rrgDoc, store: getMarketRuntime().store,
  vnIndex: async () => (await getMarketRuntime().service.getOhlcv({ symbol: "VNINDEX", range: "2y" })).bars.filter((b) => !b.partial && b.close > 0).map((b) => [b.date, b.close]),
}));
let taxonomyMemo = null;
const taxonomy = async () => {
  if (kvMemoValid(taxonomyMemo)) return taxonomyMemo.value;
  const value = (await getMarketRuntime().store.getKv(ICB_KV))?.value ?? null;
  if (value) taxonomyMemo = { at: Date.now(), value };
  return value;
};
let wsChatTools = null;
const getWsChatTools = () => (wsChatTools ??= createWsChatTools({
  strategy: () => getWorldStrategy().strategy(), worldSectors: getWorldSectorService(), commodities: getCommodityService(), taxonomy,
}));
app.use("/api/world-sectors", createWorldSectorsRouter({ getService: getWorldSectorService, getStrategy: getWorldStrategy, getChatTools: getWsChatTools }));
// Elite 10 (E1): sổ đăng ký tín hiệu — gom kết quả mọi tab sau phiên thành bảng mã × tín hiệu (point-in-time, KV theo ngày).
let elitePanel = null;
const getElitePanel = () => (elitePanel ??= createElitePanelService({
  catalystSnapshot: () => readCatalystSnapshot(getCotucStore()),
  store: getMarketRuntime().store, wsStrategy: () => getWorldStrategy().strategy(), rrgDoc, taxonomy,
  structureSummary: () => getMarketRuntime().structure.summary(),
  // E2-v1 sửa đổi 27/11/2026: KQKD (ước tính LNST cả năm) cho tín hiệu kq_nowcast; kho chưa nạp -> null (cột trống, ghi thiếu nguồn).
  kqkdSummary: async () => (await getMarketRuntime().kqkd?.summary?.()) ?? null,
  leadership: (date) => getEliteLeadership().live(date),
}));
// LS-r1: dòng Siêu quét của một mã cho khối "Sức mạnh dẫn dắt" (nhãn Đồng thuận hiển thị tách "Đang tăng, chưa dẫn dắt").
const eliteScannerItem = async (t) => {
  const v = (await getMarketRuntime().store.getKv("scanner:latest"))?.value;
  const it = (v?.items ?? []).find((x) => String(x.ticker).toUpperCase() === t);
  if (!it) return null;
  const disp = consensusDisplay({ statusCode: it.confluenceStatusCode, statusLabel: it.confluenceStatusLabel }, it.trendTag);
  return { dataAsOf: v.dataAsOf ?? null, consensusCode: disp.confluenceStatusCode, consensus: disp.confluenceStatusLabel, trendTag: it.trendTag ?? null, rsRating: it.rsRating ?? null,
    breakout: Boolean(it.breakoutBoostBadge), smartScore: it.smartScore ?? null, fScore: it.piotroskiFScore ?? null, fScoreMax: it.fScoreMax ?? null, fScoreApplicable: it.fScoreApplicable ?? null, foreignNetBuy: it.foreignNetBuyFlag ?? null };
};
// LS-r1: điểm dẫn dắt LS-v1 (Hồ sơ 360° + E3-v5 khi cổng H4 ĐẠT).
// 13/11/2026: chuỗi giá ĐIỀU CHỈNH ĐẦY ĐỦ cho LS-v1 và engine quyết định — kho Gateway (ADJUSTED_CUMULATIVE), thiếu thì kho VNDirect
// (xem elite/adjustedCloses.js). Trả Map(mã -> [[ngày, giá đóng cửa điều chỉnh, GTGD]]).
let eliteAdjusted = null;
const eliteAdjustedCloses = (tickers, to) => {
  const rt = getMarketRuntime();
  eliteAdjusted ??= createEliteAdjustedCloses({ seriesSource: createScreenerSeries({ store: rt.store, corporateActions: rt.corporateActions }), pricesOf: (t) => rt.eventStudy.pricesOf(t), store: rt.store });
  return eliteAdjusted(tickers, to);
};
// PX0 + PX-L (18/11/2026): vòng đời đợt pha loãng ≥ 10% (chỉ hiển thị; PX-r1 KHÔNG ĐẠT) + sổ theo dõi tiến.
let eliteDilution = null;
const getEliteDilution = () => (eliteDilution ??= createDilution({ v2: getMarketRuntime().features?.dilutionV2 === true, store: getMarketRuntime().store, corpEvents: getMarketRuntime().corpEvents, panel: getElitePanel(),
  adjustedCloses: eliteAdjustedCloses, pricesOf: (t) => getMarketRuntime().eventStudy?.pricesOf?.(t) ?? null,
  isTradingDay: (d) => ![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay()) && !(getMarketRuntime().tradingCalendar?.isHoliday?.(d) ?? false) }));
// PFA-v1 (17/11/2026): Hồ sơ 360° · Doanh nghiệp & Sự kiện — read-model ghép KQKD, cổ tức, sự kiện, TO-v1 theo phiên E1 (chỉ đọc engine có sẵn).
let eliteProfileFa = null;
const getEliteProfileFa = () => (eliteProfileFa ??= createProfileFa({ store: getMarketRuntime().store, panel: getElitePanel(), kqkd: getMarketRuntime().kqkd,
  dividendScreener: getMarketRuntime().dividendScreener, corpEvents: getMarketRuntime().corpEvents, divRunup: getMarketRuntime().divRunup }));
let eliteLeadership = null;
const getEliteLeadership = () => (eliteLeadership ??= createLeadershipService({
  store: getMarketRuntime().store, pricesOf: (t) => getMarketRuntime().eventStudy.pricesOf(t), adjustedCloses: eliteAdjustedCloses, adjustedStats: () => eliteAdjusted?.stats() ?? null,
  universe: async () => ((await getMarketRuntime().store.getKv("scanner:universe"))?.value?.tickers ?? []).map((x) => x.ticker),
  vnIndexBars: async () => (await getMarketRuntime().service.getOhlcv({ symbol: "VNINDEX", limit: 500 })).bars.filter((b) => !b.partial && b.close > 0),
  retroInputs: () => getEliteRetro().inputs(), commit: () => process.env.RAILWAY_GIT_COMMIT_SHA ?? null,
}));
// E2: engine bằng chứng — IC hạng từng tín hiệu theo E2-prereg.md, cập nhật tăng dần sau mỗi bảng mới.
let eliteEvidence = null;
const getEliteEvidence = () => (eliteEvidence ??= createEvidenceEngine({ store: getMarketRuntime().store, panel: getElitePanel(), leadership: getEliteLeadership(), adjustedCloses: eliteAdjustedCloses }));
// E3: Điểm Elite + danh mục Elite 10 + sổ theo dõi tiến (E3-prereg.md).
let eliteDecision = null;
const vnIndexCloses = async () => (await getMarketRuntime().service.getOhlcv({ symbol: "VNINDEX", range: "1y" })).bars.filter((b) => !b.partial && b.close > 0).map((b) => [b.date, b.close]);
// Bộ lọc Elite theo tài khoản + sổ theo dõi tiến (30/10/2026). Điều kiện "_buyzone" = vùng mua ĐẠT KIỂM ĐỊNH đang mở / ≤ 10 phiên (Timeline Gateway).
let userFilters = null;
const getUserFilters = () => (userFilters ??= createUserFilters({ store: getMarketRuntime().store }));
const validatedBuyZone = async () => {
  const t = await getGatewayTimeline()();
  return new Set((t?.rows ?? []).filter((r) => r.tier === "VALIDATED" && (r.status === "IN_WINDOW" || (r.status === "UPCOMING" && r.sessionsToEntry <= 10))).map((r) => r.ticker));
};
// Lịch phiên đã đóng cho cảnh báo độ mới: tính cả phiên mà nến chỉ số bị lỗi giá (đóng cửa = 0) nhưng có khối lượng.
const vnIndexSessionDates = async () => (await getMarketRuntime().service.getOhlcv({ symbol: "VNINDEX", range: "1y" })).bars.filter((b) => !b.partial && (b.close > 0 || b.volume > 0)).map((b) => b.date);
// PZ-v2: lớp Vị trí giá + bảng Theo dõi chờ nền của Elite HL (chỉ hiển thị — PZ_GATE = false).
let eliteHlWatch = null;
const getEliteHlWatch = () => (eliteHlWatch ??= createHlWatch({
  store: getMarketRuntime().store,
  ohlcBars: createEliteAdjustedBars({ seriesSource: createScreenerSeries({ store: getMarketRuntime().store, corporateActions: getMarketRuntime().corporateActions }) }),
  strategyDocs: async () => {
    const st = getMarketRuntime().store;
    const [sepa, baseBreakout] = await Promise.all(["sepa", "base-breakout"].map((k) => st.getKv(`strategies:${k}`).then((x) => x?.value ?? null).catch(() => null)));
    return { sepa, baseBreakout };
  },
  vnIndex: vnIndexCloses,
  exchanges: () => currentExchangeMap(getMarketRuntime().store, []),
}));
const getEliteDecision = () => (eliteDecision ??= createDecisionService({ sessionDates: vnIndexSessionDates, priceWatch: getEliteHlWatch(), store: getMarketRuntime().store, panel: getElitePanel(), evidence: getEliteEvidence(), leadership: getEliteLeadership(), adjustedCloses: eliteAdjustedCloses, vnIndex: vnIndexCloses, userFilters: getUserFilters(), buyZone: validatedBuyZone,
  dilution: (date, tickers) => getEliteDilution().phases(date, tickers),
  // E4-HL v1.1: RRG tuần đã đóng (U1), phân ngành ICB, sự kiện chính thức VNDirect (U3) — đều đọc từ kho đã có, không gọi ra ngoài.
  hlContext: async () => ({ rrg: await rrgDoc(), taxonomy: await taxonomy(), events: getMarketRuntime().corpEvents?.doc?.()?.events ?? [], legalV2: getMarketRuntime()?.features?.hlLegalV2 === true }),
  // E4-HL v1.2 FEATURE_HL_V12 (22/12/2026): danh mục chuẩn — chấm điểm H1–H3, cắt lỗ 8% + mua bù ngay, cảnh báo thị trường yếu. Tắt = v1.1.
  hlV12: () => getMarketRuntime()?.features?.hlV12 === true }));
// E5: công cụ chat elite_* (Claude / Gemini ở Project A).
let eliteChatTools = null;
const getEliteChatTools = () => (eliteChatTools ??= createEliteChatTools({
  decision: () => getEliteDecision().decision(), panel: () => getElitePanel().panel(), evidence: () => getEliteEvidence().evidence(),
}));
// E7: kiểm định hồi cứu walk-forward (chạy theo yêu cầu admin).
let eliteRetro = null;
// B1: Timeline điểm mua (Project A) qua Gateway — bản tốt gần nhất trên Railway Volume, làm mới nền, lùi khi lỗi.
// B2/B3: kho Cổ tức (thay Neon của Project A) + Timeline tính trên Gateway làm nguồn chính cho Radar / Elite 10.
let cotucStore = null, gatewayTimeline = null;
const getCotucStore = () => (cotucStore ??= createCotucStore({ store: getMarketRuntime().store }));
const getGatewayTimeline = () => (gatewayTimeline ??= createGatewayTimeline({ cotucStore: getCotucStore() }));
// SD-v1: Mùa vụ KQKD đọc thẳng bảng "season" (chỉ đọc) của cùng kho mà job Mùa vụ ghi — không vòng qua Project A.
setSeasonReader(async (t) => (await getCotucStore().list("season", { tickers: [t], fields: SEASON_FIELDS }))[0] ?? null,
  async () => (await getCotucStore().list("season", { fields: ["ticker", "sector"] })).map((r) => ({ ticker: r.ticker, sector: r.sector ?? null })));
const seasonOracle = createSeasonOracle();
let eliteZones = null;
const getEliteZones = () => (eliteZones ??= createGatewayEliteZones({ cotucStore: getCotucStore() }));
let eliteBuyTiming = null;
const getEliteBuyTiming = () => (eliteBuyTiming ??= createBuyTimingService({ store: getMarketRuntime().store, localTimeline: () => getGatewayTimeline()() }));
const getEliteRetro = () => (eliteRetro ??= createRetroService({ store: getMarketRuntime().store, taxonomy, vnIndex: vnIndexCloses, adjustedCloses: eliteAdjustedCloses }));
// CG-r1: Cổng tiền mặt (đăng ký trước, KHÔNG ĐẠT -> chỉ mô tả) + sổ tiến bóng.
let cashGate = null;
const getCashGate = () => (cashGate ??= createCashGateService({
  store: getMarketRuntime().store,
  vnIndexBars: async () => (await getMarketRuntime().service.getOhlcv({ symbol: "VNINDEX", limit: 800 })).bars.filter((b) => !b.partial && b.close > 0),
}));
// E6: rủi ro danh mục Elite 10.
let eliteRisk = null;
const getEliteRisk = () => (eliteRisk ??= createRiskService({ store: getMarketRuntime().store, decision: () => getEliteDecision().decision(), vnIndex: vnIndexCloses, adjustedCloses: eliteAdjustedCloses }));
function getResearchSession() {
  const rt = getMarketRuntime();
  return rt.service.cache.wrap("ai-room:published-session", 15_000, async () => {
    const [dates, scan, panel, decision] = await Promise.all([
      rt.store.getMarketDailyDates(), rt.store.getKv("scanner:latest"), getElitePanel().panel(), getEliteDecision().decision(),
    ]);
    const observedAt = new Date();
    const expectedClosedSession = lastCompletedSessionDate(observedAt);
    const marketDailySession = dates.at(-1) ?? null;
    const scannerSession = scan?.value?.dataAsOf ?? null;
    const decisionSession = decision?.date ?? null;
    const coverage = (await rt.store.getKv("local:eod:coverage:" + expectedClosedSession))?.value;
    const stage = !coverage || coverage.awaitingData ? "EOD" : marketDailySession !== expectedClosedSession ? "MARKET_DAILY" : scannerSession !== expectedClosedSession ? "SCANNER" :
      panel?.date !== expectedClosedSession || decisionSession !== expectedClosedSession ? "DECISION" : "PUBLISHED";
    const relevantJobs = rt.scheduler.status().filter((job) => ["syncEod", "syncMarketDaily", "sessionCatchUp", "sessionCatchUpLate", "scanUniverse"].includes(job.name));
    const eod = relevantJobs.find((job) => job.name === "syncEod")?.last?.result;
    const retryAt = relevantJobs.map((job) => job.retry?.at).filter((time) => Number.isFinite(time) && time > observedAt.getTime()).sort((a, b) => a - b)[0];
    return { expectedClosedSession, marketDailySession, scannerSession, decisionSession, stage,
      worker: await getResearchAutonomy().health(decision).catch(() => undefined),
      observedAt: observedAt.toISOString(), retryAt: retryAt ? new Date(retryAt).toISOString() : null,
      eod: coverage ? { confirmed: coverage.confirmed, expected: coverage.expected } : eod?.date === expectedClosedSession ? { confirmed: eod.confirmedCore, expected: eod.expectedCore } : null,
      publication: [expectedClosedSession, stage, marketDailySession, scannerSession, scan?.value?.generatedAt, panel?.date, panel?.builtAt, panel?.version, decisionSession, decision?.builtAt, decision?.version].join("|"),
    };
  });
}
const researchUser = async (authorization) => (await getMarketRuntime().auth.verifyAccess(authorization))?.userId ?? null;
let researchRoom = null;
let researchAutonomy;
// ARL-v1 (26/11/2026): sổ phán quyết Phòng họp AI — ghi từ vòng nền, chấm theo giá điều chỉnh so với VN-Index (kho đã có, không gọi ra ngoài).
let aiRoomLedger;
const getAiRoomLedger = () => (aiRoomLedger ??= createAiRoomLedger({ store: getMarketRuntime().store, adjustedCloses: eliteAdjustedCloses, vnIndex: vnIndexCloses }));
// EV-4 (27/11/2026): tiến hoá bằng chứng tab 4 — dựng theo yêu cầu (nhớ 10 phút), chỉ đọc các sổ / engine sẵn có.
let eliteEvolution = null;
// HS360-v3 H3: ảnh chụp Hồ sơ 360° (ghép dịch vụ sẵn có, bộ đệm 5 phút theo mã × phiên).
let eliteProfileSnapshot = null;
const getEliteProfileSnapshot = () => (eliteProfileSnapshot ??= createProfileSnapshot({
  getPanel: getElitePanel, getDecision: getEliteDecision, getEvidence: getEliteEvidence, getEvolution: () => getEliteEvolution(), registry: evidenceRegistry,
  getProfileFa: () => getEliteProfileFa(), getAiLedger: getAiRoomLedger, adjustedCloses: eliteAdjustedCloses,
}));
const getEliteEvolution = () => (eliteEvolution ??= createEvidenceEvolution({
  store: getMarketRuntime().store, getEvidence: getEliteEvidence, getDecision: getEliteDecision, getToShadow: () => getMarketRuntime().eliteToShadow ?? null,
  getAiLedger: getAiRoomLedger, registry: evidenceRegistry,
  vnBars: async () => ((await getMarketRuntime().service.getOhlcv({ symbol: "VNINDEX", limit: 1500 })).bars ?? []).filter((b) => !b.partial && b.close > 0),
}));
const getResearchAutonomy = () => (researchAutonomy ??= createResearchAutonomy({
  ledger: getAiRoomLedger(),
  store: getMarketRuntime().store, decision: () => getEliteDecision().decision(), session: getResearchSession,
  capture: (ticker, date) => getResearchRoom().capture(ticker, date),
  configured: () => getCatalystChat().config().providers,
  infer: (side, message, snapshot, lane) => getCatalystChat().analyzeSealed(side, message, snapshot, lane),
}));

async function selectResearchProjection(ticker, capture) {
  return selectSessionProjection(ticker, capture, await getResearchSession(), getResearchAutonomy().read);
}
const getResearchRoom = () => (researchRoom ??= createResearchRoom({
  store: getMarketRuntime().store,
  expectedClosedSession: lastCompletedSessionDate,
  selectProjection: selectResearchProjection,
  load: (ticker, date) => {
    const rt = getMarketRuntime();
    if (date) {
      // Cold start: reconstruct only dated records and anchor adjusted prices to the selected close.
      // Current news revisions, ledger and intraday quotes must not leak into a historical decision.
      const end = Date.parse(date + "T23:59:00+07:00");
      const rows = rt.store.getMarketDailyRange({ from: new Date(end - 540 * 86400_000).toISOString().slice(0, 10), to: date, symbols: [ticker] });
      return {
        decision: () => getEliteDecision().decision(date),
        panel: async () => { const doc = await getElitePanel().panel(date), row = doc?.rows.find((r) => r.ticker === ticker);
          return row ? { ...row, date: doc.date, version: doc.version, signals: doc.signals ?? [], missingSources: doc.missingSources ?? [] } : null; },
        instrument: async () => { const row = (await rows).at(-1); return row && { ticker, exchange: row.exchange }; },
        price: async () => historicalPrices(await rows, date),
        volume: () => getVolumeAnalysis(rt.service, ticker, { detail: "summary", closedDate: date, now: () => end }),
        events: async () => { const news = await rt.eventRadar.list({ ticker, limit: 12 });
          return { generatedAt: new Date(end).toISOString(), events: (news?.events ?? []).filter((e) =>
            Date.parse(e.firstSeenAt) <= end && Date.parse(e.updatedAt ?? e.firstSeenAt) <= end) }; },
      };
    }
    return {
      decision: async () => {
        const engine = getEliteDecision(), doc = await engine.decision();
        return doc ? engine.present(doc, { withFreshness: true }) : null;
      },
      evidence: () => getEliteEvidence().evidence(), ledger: () => getEliteDecision().ledger(null), risk: () => getEliteRisk().risk(),
      ...(ticker ? {
        instrument: async () => (await rt.service.getUniverse()).tickers.find((row) => row.ticker === ticker),
        price: () => rt.service.cache.wrap(`ta-series:${ticker}:5y:1300`, 60_000, () => rt.taSeries.get({ symbol: ticker, range: "5y", limit: 1300 })),
        panel: async () => {
          const doc = await getElitePanel().panel(), row = doc?.rows.find((item) => item.ticker === ticker);
          return row ? { ...row, date: doc.date, version: doc.version, missingSources: doc.missingSources ?? [], signals: doc.signals ?? [] } : null;
        },
        liquidity: () => getEliteDecision().liquidity(ticker),
        events: () => rt.eventRadar.list({ ticker, limit: 12 }),
        volume: () => loadVolumeAnalysis(rt.service, ticker, "research"),
        timeline: async () => {
          const doc = await getEliteBuyTiming().get({ tickers: [ticker] });
          return doc?.available && Array.isArray(doc.rows) && doc.asOf ? doc : null;
        },
      } : {}),
    };
  },
}));
// V4 (19/11/2026): "Hỏi đáp xúc tác" + "Sự kiện trong nước" chuyển từ Project A về Gateway; công cụ gọi thẳng dịch vụ trong tiến trình.
let catalystChat = null;
const getCatalystChat = () => (catalystChat ??= createCatalystChat({
  verifyUser: async (authorization) => (await getMarketRuntime().auth.verifyAccess(authorization))?.userId ?? null,
  store: getMarketRuntime().store,
  resolveSnapshotReview: (owner, id, role) => getResearchRoom().reviewPrompt(owner, id, role),
  finishSnapshotReview: (owner, review, role, text) => getResearchRoom().finishReview(owner, review, role, text),
  sources: {
    macro: () => getMacroService().toolSpecs(), world: () => getWorldService().toolSpecs(),
    ws: () => getWsChatTools().specs(), elite: () => getEliteChatTools().specs(),
    brain: () => getBrainTool().specs(), // T-079 FEATURE_BRAIN_TOOL: null khi tắt
  },
  run: {
    macro: (n, a) => getMacroService().runTool(n, a), world: (n, a) => getWorldService().runTool(n, a),
    ws: (n, a) => getWsChatTools().run(n, a), elite: (n, a) => getEliteChatTools().run(n, a),
    brain: (n, a) => getBrainTool().run(n, a),
  },
  getSnapshot: () => readCatalystSnapshot(getCotucStore()),
  calendar: (horizonDays) => getMacroService().catalystEvents({ horizonDays }),
}));
// I0-G1 (19/11/2026): chấm sổ tín hiệu xúc tác theo giao thức X6 (khoá riêng ledger-eval / ledger-context), mỗi ngày sau 15:30 giờ VN.
let catalystLedger = null;
const catKv = {
  get: async (key) => (await getCotucStore().list("catkv", { keys: [key], fields: ["value"] }))[0]?.value ?? null,
  set: (key, value) => getCotucStore().upsert("catkv", [{ key, value: JSON.parse(JSON.stringify(value)) }]),
};
// cổ phiếu: giá điều chỉnh theo sự kiện quyền (tránh tụt giá do GDKHQ); VN-Index: điểm chỉ số
const catalystBars = async (symbol, from) => (await getMarketRuntime().service.getOhlcv({ symbol, from, to: new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10), ...(symbol === "VNINDEX" ? {} : { adjusted: "true" }) })).bars;
// ngữ cảnh: sự kiện còn trong danh sách; nếu đã rời danh sách thì lấy bản sửa SỚM NHẤT còn trong sổ (gần thời điểm tín hiệu nhất)
const catalystRadarEvent = async (id) => {
  if (!id) return null;
  const rt = getMarketRuntime();
  const ev = (await rt.eventRadar.getEvent(id).catch(() => null))?.event;
  if (ev) return ev;
  const revs = await rt.eventRadarRepository.listRevisions(id, { limit: 500 }).catch(() => null);
  return revs?.rows?.[0]?.payload ?? null;
};
const getCatalystLedger = () => (catalystLedger ??= createLedgerEvaluator({ kvGet: catKv.get, kvSet: catKv.set, getBars: catalystBars, getRadarEvent: catalystRadarEvent }));
let priceReaction = null;
const getPriceReaction = () => (priceReaction ??= createPriceReaction({ readSnapshot: () => readCatalystSnapshot(getCotucStore()), getBars: catalystBars, getRadarEvent: catalystRadarEvent }));
const ledgerTick = async () => {
  const vn = new Date(Date.now() + 7 * 3600_000);
  if (vn.getUTCHours() * 60 + vn.getUTCMinutes() < 15 * 60 + 30) return;
  const last = (await catKv.get(EVAL_META_KEY).catch(() => null))?.ranAt;
  if (last && new Date(Date.parse(last) + 7 * 3600_000).toISOString().slice(0, 10) === vn.toISOString().slice(0, 10)) return;
  await getCatalystLedger().run().catch((e) => console.warn(`[catalyst-ledger] chấm lỗi: ${e?.message}`));
};
setTimeout(() => { void ledgerTick(); setInterval(() => void ledgerTick(), 30 * 60_000).unref?.(); }, 4 * 60_000).unref?.();
app.use("/api/catalysts", createCatalystRouter({ getStore: getCotucStore, getChat: getCatalystChat, getDomesticEvents: domesticEventsWithCountdown,
  getLedger: getCatalystLedger, isAdmin: (req) => isAdmin(req, process.env.MARKET_ADMIN_TOKEN || ""),
  getReaction: getPriceReaction, reactionGate: () => featureGate(getMarketRuntime().features, "impactV2") }));
// F5 (06/11/2026): Chất lượng KQKD (SUE/SUR, tăng trưởng có kiểm soát) cho tab PHÂN TÍCH CƠ BẢN › Kết quả kinh doanh.
let earningsQuality = null;
app.get("/api/fundamentals/earnings-quality", async (req, res) => {
  try {
    earningsQuality ??= createEarningsQualityService({ store: getMarketRuntime().store });
    const doc = await earningsQuality.quality();
    if (!doc) return res.status(503).json({ error: "Chưa có BCTC quý (job alpha chưa chạy)." });
    res.set("Cache-Control", "public, max-age=900");
    res.json(doc);
  } catch (e) {
    res.status(503).json({ error: `Kho dữ liệu tạm không đọc được: ${e.message}` });
  }
});
// K0–K6 (06/11/2026): KQKD theo quý — BCTC đầy đủ VNDirect trên Railway Volume.
app.use("/api/corp-events", createCorpEventsRouter({ getService: () => getMarketRuntime().corpEvents, getExStudy: () => getMarketRuntime().eventStudy?.exDoc?.() ?? null, getCafefNews: (t) => getMarketRuntime().cafefAnnounce?.news?.(t) ?? null, getScreener: () => getMarketRuntime().dividendScreener, getFmLedger: () => getMarketRuntime().fmLedger, getRunup: () => getMarketRuntime().divRunup }));
app.use("/api/fundamentals/kqkd", createKqkdRouter({ getService: () => getMarketRuntime().kqkd, getWarehouse: () => getMarketRuntime().fundWarehouse, getVciFa: async (t) => (await getMarketRuntime().store.getFundamentals?.([t]))?.get?.(t) ?? null, getAgm: () => getMarketRuntime().agmPlans, getEventStudy: () => getMarketRuntime().eventStudy, getSeasonMap: () => getMarketRuntime().seasonMap, getSeasonOracle: () => seasonOracle, getSeasonX: () => getMarketRuntime().seasonX, getCafef: () => getMarketRuntime().cafefAnnounce }));
app.use("/api/cotuc-store", createCotucStoreRouter({
  getStore: getCotucStore, getTimeline: async () => (await getGatewayTimeline()()) ?? { available: false },
  getHealth: async () => {
    const scan = getMarketRuntime().cotucScanner?.status?.() ?? null;
    const lane = (l) => (l ? { lastPassAt: l.lastPassAt, lastBatchAt: l.lastBatchAt, pausedUntil: l.pausedUntil, breakerTrips: l.breakerTrips, lastError: l.lastError?.message ?? null } : null);
    return { store: await getCotucStore().status(), buyTiming: getEliteBuyTiming().status(), scanner: scan ? { enabled: scan.enabled, timing: lane(scan.timing), seasonality: lane(scan.seasonality) } : null };
  },
}));
// D4 (19/11/2026): khối "Tác động lên cổ phiếu" — gom lớp tác động từ dịch vụ sẵn có, dấu từ sổ bằng chứng (impactProfile.js).
let eliteImpact = null;
const getEliteImpact = () => (eliteImpact ??= createImpactProfile({ sources: {
  fa: (t) => getEliteProfileFa().ticker(t),
  commodities: () => getCommodityService().snapshot(),
  ws: (t) => getWsChatTools().run("ws_stock", { ticker: t }),
  catalyst: async (t) => runCatalystTool("catalyst_ticker", { ticker: t }, await readCatalystSnapshot(getCotucStore())),
  x6: () => getCatalystLedger().progress(),
  radar: (t) => getMarketRuntime().eventRadar.list({ ticker: t, limit: 250 }),
  dilution: (t) => getEliteDilution().ticker(t),
} }));
app.use("/api/elite/ai-room", createResearchRoomRouter({ getRoom: getResearchRoom, verifyUser: researchUser, getSession: getResearchSession,
  precomputed: (ticker) => getResearchAutonomy().read(ticker),
  ledger: getAiRoomLedger,
  observation: async (ticker) => {
    if (typeof ticker !== "string" || !/^[A-Z][A-Z0-9]{2}$/.test(ticker)) throw Object.assign(new Error("Mã không hợp lệ."), { statusCode: 400 });
    const status = await getResearchSession();
    return getMarketRuntime().service.cache.wrap("ai-room:observation:" + ticker + ":" + status.publication, 30_000,
      () => selectResearchProjection(ticker, getResearchRoom().capture));
  } }));
// J3 + JK (13/12/2026): Nhật ký giao dịch — sau công tắc FEATURE_JOURNAL (mặc định tắt -> mọi đường 404). Khoá chủ JOURNAL_KEK
// đọc một lần; thiếu / sai độ dài thì Nhật ký báo "chưa cấu hình" (503), không ảnh hưởng phần còn lại. Gắn TRƯỚC /api/elite.
let journalService = null;
const getJournalService = () => (journalService ??= createJournalService({
  store: getMarketRuntime().store, kek: parseKek(process.env.JOURNAL_KEK),
  hashPassword: journalHash, verifyPassword: journalVerify, burnPasswordCheck: journalBurn,
  signalLedger: createSignalLedgerReader({ store: getMarketRuntime().store }),
  positionRisk: createPositionRisk({ store: getMarketRuntime().store, adjustedCloses: eliteAdjustedCloses, vnIndex: vnIndexCloses }),
}));
app.use("/api/elite/journal", createJournalRouter({
  getService: getJournalService, getFeatures: () => { try { return getMarketRuntime()?.features; } catch { return undefined; } },
  verifyUser: async (authorization) => (await getMarketRuntime().auth.verifyAccess(authorization)).userId,
  findUserIdByEmail: async (email) => (await getMarketRuntime().auth.listUsers()).find((u) => String(u.email).toLowerCase() === email)?.id ?? null,
}));
app.use("/api/elite", createEliteRouter({ getImpact: getEliteImpact, getProfileFa: getEliteProfileFa, getDilution: getEliteDilution, getHlWatch: getEliteHlWatch, getFeatures: () => getMarketRuntime().features, getPanel: getElitePanel, getLeadership: getEliteLeadership, getScannerItem: eliteScannerItem, getEvolution: () => getEliteEvolution(), getProfile: () => getEliteProfileSnapshot(), getCashGate, getEvidence: getEliteEvidence, getDecision: getEliteDecision, getChatTools: getEliteChatTools, getRisk: getEliteRisk, getRetro: getEliteRetro, getBuyTiming: getEliteBuyTiming, getEliteZones, getToShadow: () => getMarketRuntime().eliteToShadow ?? null, getHlLedger: () => getMarketRuntime().hlLedger ?? null, getUserFilters,
  verifyUser: async (authorization) => (await getMarketRuntime().auth.verifyAccess(authorization)).userId, knownSignals: new Set(SPEC_BY_ID.keys()) }));
// Bộ não AI Thần đèn: kho + Giám sát + Ghi chép hỏi đáp dùng chung cho AI Thần đèn (B3/B4) và Ghi chép / Đồng bộ (B1/B2) bên dưới.
let brainVault = null, brainAuditor = null, brainQa = null;
// T-076..T-081: công tắc FEATURE_BRAIN_* (featureFlags.js), mặc định tắt = y như main.
const brainFeatures = () => { try { return getMarketRuntime()?.features; } catch { return undefined; } };
function getBrainVault() { return (brainVault ??= createVault({ dir: brainDirFromEnv(), largeState: () => brainFeatures()?.brainStateV2 === true })); }
function getBrainAuditor() { return (brainAuditor ??= createAuditor({ getVault: getBrainVault })); }
function getBrainQa() { return (brainQa ??= createQaRecorder({ getVault: getBrainVault })); }
// T-078 FEATURE_BRAIN_INDEX: một Thủ thư dùng chung (AI Thần đèn + dựng sẵn sau lượt Ghi chép); tắt = dựng lại toàn bộ như main.
let brainLibrarian = null;
const getBrainLibrarian = () => (brainLibrarian ??= createLibrarian({ getVault: () => getBrainVault(), incremental: () => brainFeatures()?.brainIndex === true }));
// T-079 FEATURE_BRAIN_TOOL: brain_search chỉ đọc cho agent Phòng họp (đọc cả 50-Phong-hop, loại 70-Hoi-dap).
let brainTool = null;
const getBrainTool = () => (brainTool ??= createBrainTool({ getVault: () => getBrainVault(), enabled: () => brainFeatures()?.brainTool === true, incremental: () => brainFeatures()?.brainIndex === true }));
// T-103 FEATURE_BRAIN_ASSIST: bậc D của AI Thần đèn cho chủ dự án (BRAIN_DOCS_OWNERS) — Gemini trước, Claude sau, công cụ chỉ đọc của mọi tab
// + brain_search / note_read riêng (gồm tài liệu tải lên, thẻ kiến thức đã duyệt). Tắt = genie y như main.
let brainAssist = null, assistAnthropic = null, brainHarvest = null;
const getBrainAssist = () => (brainAssist ??= createAssistantTier({
  enabled: () => brainFeatures()?.brainAssist === true,
  owners: () => ownersFromEnv(),
  hasGemini: () => Boolean(process.env.GEMINI_API_KEY),
  hasClaude: () => Boolean(process.env.ANTHROPIC_API_KEY),
  tools: createAssistantTools({
    sources: { macro: () => getMacroService().toolSpecs(), world: () => getWorldService().toolSpecs(), ws: () => getWsChatTools().specs(), elite: () => getEliteChatTools().specs() },
    run: { macro: (n, a) => getMacroService().runTool(n, a), world: (n, a) => getWorldService().runTool(n, a), ws: (n, a) => getWsChatTools().run(n, a), elite: (n, a) => getEliteChatTools().run(n, a) },
    getSnapshot: () => readCatalystSnapshot(getCotucStore()),
    calendar: (horizonDays) => getMacroService().catalystEvents({ horizonDays }),
    getVault: () => getBrainVault(),
    incremental: () => brainFeatures()?.brainIndex === true,
    // T-107 FEATURE_BRAIN_ASSIST_TABS: đọc tab Tổng quan / Kỹ thuật / Cơ bản (cùng khoá đệm với các route sẵn có). Tắt = không thêm công cụ.
    tabs: { enabled: () => brainFeatures()?.brainAssistTabs === true, ...createTabTools({
      overview: () => { const rt = getMarketRuntime(); return rt.service.cache.wrap("topbar:snapshot", 15_000, () => rt.topbar.snapshot()); },
      taSeries: ({ symbol, range, limit }) => { const rt = getMarketRuntime(); return rt.service.cache.wrap(`ta-series:${symbol}:${range}:${limit}`, 60_000, () => rt.taSeries.get({ symbol, range, limit })); },
      fundDetail: async (t) => (await getMarketRuntime().kqkd?.detail?.(t)) ?? null,
      fundSeason: async (t) => (await getMarketRuntime().kqkd?.seasonality?.(t)) ?? null,
    }) },
    // T-108 FEATURE_BRAIN_ASSIST_JOURNAL: Nhật ký của chính người hỏi, chỉ khi trình duyệt gửi kèm mã mở khoá (bậc D không tự mở khoá được).
    // T-113 FEATURE_BRAIN_SEMANTIC: tìm theo nghĩa cho brain_search của bậc D. Không có nhà cung cấp → semantic.search trả [].
    semantic: getBrainSemantic(),
    journal: createJournalTools({ getService: () => getJournalService(), enabled: () => brainFeatures()?.brainAssistJournal === true && brainFeatures()?.journal === true }),
    // T-118 FEATURE_BRAIN_ASSIST_ROUTES: sổ 44 đường dữ liệu chỉ đọc của chính Gateway (gọi nội bộ 127.0.0.1, cùng bộ nhớ đệm và cổng công tắc với tab).
    routes: createRouteTools({ baseUrl: () => `http://127.0.0.1:${PORT}`, enabled: () => brainFeatures()?.brainAssistRoutes === true }),
    // T-131+: công cụ phương án C (bản đồ khái niệm, …). Tắt = không thêm công cụ.
    extra: [conceptToolProvider({ lookup: (q) => getBrainConcepts().lookup(q) }, { enabled: () => brainFeatures()?.brainConcepts === true }),
      caseToolProvider({ summary: (q) => getBrainCases().summary(q), examples: (q) => getBrainCases().examples(q) }, { enabled: () => brainFeatures()?.brainCases === true && brainFeatures()?.cycle3d === true }),
      // T-202 FEATURE_BRAIN_COUNCIL: method_council — Hội đồng phương pháp (mã tính + câu trích nguyên văn trang sách). Tắt = không thêm công cụ.
      councilToolProvider({ lookup: (t) => getBrainCouncil().lookup(t) }, { enabled: () => brainFeatures()?.brainCouncil === true }),
      rulesToolProvider({ rules: (uid) => getBrainRulebook().rules(uid) }, { enabled: () => brainFeatures()?.brainRulebook === true }),
      // Kế hoạch 0 đồng G3 (FEATURE_QUANT_RISK): risk_forecast / model_card đọc số mô hình rủi ro đã tính sau 16:10. Tắt = không thêm công cụ.
      // G2: anomaly_today (FEATURE_QUANT_ANOMALY).
      // ANOM-r2 / RISK-r2: anomaly2_today (FEATURE_QUANT_ANOM2), risk_rank_today (FEATURE_QUANT_RISK2).
      quantToolProvider({ risk: () => getMarketRuntime()?.quantRisk ?? null, anomaly: () => getMarketRuntime()?.quantAnomaly ?? null, anomaly2: () => getMarketRuntime()?.quantAnom2 ?? null, risk2: () => getMarketRuntime()?.quantRisk2 ?? null },
        { enabled: () => brainFeatures()?.quantRisk === true, anomalyEnabled: () => brainFeatures()?.quantAnomaly === true, anomaly2Enabled: () => brainFeatures()?.quantAnom2 === true, risk2Enabled: () => brainFeatures()?.quantRisk2 === true })],
  }),
  // T-114: yêu cầu Gemini huỷ được khi hết hạn, mỗi lượt tối đa ASSIST.geminiRequestMs, suy nghĩ BRAIN_ASSIST_GEMINI_THINKING (mặc định "low").
  geminiModel: async () => (process.env.GEMINI_API_KEY ? openGeminiChatModel({ apiKey: process.env.GEMINI_API_KEY, temperature: 0.2, abortable: true, thinkingLevel: assistFromEnv().thinking, requestTimeoutMs: ASSIST.geminiRequestMs }) : null),
  claudeApi: async () => {
    if (!process.env.ANTHROPIC_API_KEY) return null;
    if (!assistAnthropic) { const { default: Anthropic } = await import("@anthropic-ai/sdk"); assistAnthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY }); }
    return assistAnthropic.beta.messages;
  },
  auditor: getBrainAuditor(),
  harvest: getBrainHarvest(),
  // T-119 FEATURE_BRAIN_ASSIST_SELECT: mỗi câu chỉ gửi 10–15 công cụ liên quan cho mô hình.
  select: () => brainFeatures()?.brainAssistSelect === true,
  // T-120 FEATURE_BRAIN_ASSIST_MEMORY: nhớ 10 lượt gần nhất của một cuộc hỏi (chỉ trong bộ nhớ, hết hạn 2 giờ).
  memory: createConversationMemory({ enabled: () => brainFeatures()?.brainAssistMemory === true }),
  // T-121 FEATURE_BRAIN_ASSIST_FIRST: AI trả lời trước, bộ lọc từ khoá là dự phòng; 8 vòng công cụ, tới 3.000 ký tự.
  first: () => brainFeatures()?.brainAssistFirst === true,
  // T-187 FEATURE_BRAIN_ASSIST_EVIDENCE_V2: ràng buộc từng số với trường/dấu/thang/mã của nguồn tab.
  evidence: () => brainFeatures()?.brainAssistEvidenceV2 === true,
}));
// T-109 FEATURE_BRAIN_HARVEST: Thu hoạch — giữ bản câu trả lời bậc D đã kiểm theo answerId để chủ dự án lưu vào 80-Thu-hoach.
function getBrainHarvest() {
  return (brainHarvest ??= createHarvest({ getVault: () => getBrainVault(), enabled: () => (brainFeatures()?.brainHarvest === true || brainFeatures()?.brainFeedback === true) && brainFeatures()?.brainAssist === true, // T-110: Phản hồi cũng cần bản đã giữ
    onChange: (reason) => { void getBrainSyncer().run(reason).catch(() => {}); } }));
}
// T-113: chỉ mục vector (Railway Volume _state/semantic). BRAIN_EMBED_PROVIDER chọn local / gemini; gemini chỉ khi BRAIN_GEMINI_PAID=1.
let brainSemantic = null;
function getBrainSemantic() {
  if (brainSemantic) return brainSemantic;
  const cfg = semanticFromEnv();
  const embedder = cfg.provider === "local" ? createLocalEmbedder({ dims: cfg.dims })
    : cfg.provider === "gemini" ? createGeminiEmbedder({ apiKey: process.env.GEMINI_API_KEY, model: cfg.model, dims: cfg.dims }) : null;
  return (brainSemantic = createSemanticIndex({ getVault: () => getBrainVault(), embedder, dailyLimit: cfg.daily,
    enabled: () => brainFeatures()?.brainSemantic === true && brainFeatures()?.brainAssist === true }));
}
// T-110 FEATURE_BRAIN_FEEDBACK: Đúng / Sai cho câu bậc D, đọc bản đã giữ của Thu hoạch.
let brainFeedback = null;
const getBrainFeedback = () => (brainFeedback ??= createFeedback({ getVault: () => getBrainVault(), getAnswer: (id) => getBrainHarvest().get(id),
  enabled: () => brainFeatures()?.brainFeedback === true && brainFeatures()?.brainAssist === true }));
// AI Thần đèn (10/12/2026, docs/than-den): điều ước 0–3 từ Elite HL, khói dữ liệu, hỏi đáp không LLM, sổ WISH-r1. Chỉ gom từ tài liệu sẵn có.
let genieService = null;
const getGenieService = () => (genieService ??= createGenieService({
  getDecision: getEliteDecision,
  getTopbar: () => { const rt = getMarketRuntime(); return rt.service.cache.wrap("topbar:snapshot", 15_000, () => rt.topbar.snapshot()); },
  getVnCloses: async () => (await getMarketRuntime().service.getOhlcv({ symbol: "VNINDEX", range: "2y" })).bars.filter((b) => !b.partial && b.close > 0).map((b) => b.close),
  features: () => getMarketRuntime().features, // A2: FEATURE_GENIE_CHAT_V2 → thẻ dữ liệu trong /ask
  ledger: createWishLedger({ store: getMarketRuntime().store, adjustedCloses: eliteAdjustedCloses, vnIndex: vnIndexCloses }),
  librarian: getBrainLibrarian(), // B3: Thủ thư đọc kho Bộ não (kho khai báo phía trên, gọi lười)
  // B4: bậc C (Gemini miễn phí, 1 lượt/câu, chỉ người đã đăng nhập) + Giám sát QA-r1 + lưu hỏi đáp ẩn danh vào 70-Hoi-dap.
  deep: createDeepTier({ analyst: createAnalyst(), budget: createBudget(), auditor: getBrainAuditor() }),
  assist: getBrainAssist(), // T-103: bậc D, available() = false khi công tắc tắt / không phải chủ dự án
  auditor: getBrainAuditor(),
  qa: getBrainQa(),
}));
// T-198: giọng đọc Chirp 3: HD sau FEATURE_GENIE_TTS; đệm âm thanh + sổ ký tự trên volume (không có volume thì chỉ RAM).
const genieTts = createGenieTts({ env: process.env, dir: process.env.RAILWAY_VOLUME_MOUNT_PATH ? `${process.env.RAILWAY_VOLUME_MOUNT_PATH.replace(/\/+$/, "")}/genie-tts` : null });
app.use("/api/genie", createGenieRouter({ getService: getGenieService, verifyUser: async (authorization) => (await getMarketRuntime().auth.verifyAccess(authorization)).userId,
  tts: genieTts, ttsGate: () => featureGate(getMarketRuntime().features, "genieTts") }));
if (process.env.NODE_ENV !== "test") setTimeout(() => { void getGenieService().tick(); setInterval(() => void getGenieService().tick(), 30 * 60_000).unref?.(); }, 8 * 60_000).unref?.();
// Bộ não AI Thần đèn B1 (11/12/2026, docs/than-den/04): kho ghi chú chuẩn Obsidian trên volume, tác nhân Ghi chép (không LLM, chỉ gom dữ liệu sẵn có).
let brainScribe = null;
const getBrainScribe = () => (brainScribe ??= createScribe({
  vault: getBrainVault(),
  getDecision: getEliteDecision,
  getTopbar: () => { const rt = getMarketRuntime(); return rt.service.cache.wrap("topbar:snapshot", 15_000, () => rt.topbar.snapshot()); },
  getCatalysts: () => readCatalystSnapshot(getCotucStore(), Date.now()),
  getWishLedger: () => getGenieService().ledger(),
  // T-077 FEATURE_BRAIN_ROOM: bản vòng nền của các mã lõi phiên mới nhất + sổ ARL-v1 → 50-Phong-hop, 40-So/ARL-v1.
  getRoom: async () => {
    const tickers = coreTickers(await getEliteDecision().decision());
    const records = await Promise.all(tickers.map(async (ticker) => ({ ticker, record: await getResearchAutonomy().read(ticker).catch(() => null) })));
    return { records, ledger: await getAiRoomLedger().read({ limit: 200 }).catch(() => null) };
  },
  flags: () => ({ room: brainFeatures()?.brainRoom === true, private: brainFeatures()?.brainPrivate === true }),
}));
// B2: tác nhân Đồng bộ đẩy kho lên repo GitHub riêng (BRAIN_GIT_TOKEN; không có token thì tự tắt). R35: sau lượt ghi chép có ghi chú đổi + mỗi giờ.
let brainSyncer = null;
const getBrainSyncer = () => (brainSyncer ??= createSyncer({ getVault: getBrainVault }));
const brainHealthWatch = createHealthWatch();
const brainCycle = async () => {
  const r = await getBrainScribe().run();
  if (r?.written > 0) await getBrainSyncer().run("ghi chép");
  // T-078: dựng sẵn chỉ mục sau lượt Ghi chép có ghi chú đổi, để câu hỏi đầu không phải chờ.
  if (r?.written > 0 && brainFeatures()?.brainIndex === true) await getBrainLibrarian().stats().catch((e) => console.warn(`[brain] dựng chỉ mục: ${e.message}`));
  // T-076 FEATURE_BRAIN_ALERTS: ghi log khi mức sức khoẻ đổi (ok → fail …); uptime.yml đọc /api/brain/health để báo qua issue.
  if (brainFeatures()?.brainAlerts === true) await brainHealthWatch.check({ scribe: getBrainScribe(), syncer: getBrainSyncer(), vault: getBrainVault() });
};
// T-082 FEATURE_BRAIN_DOCS: tải tài liệu dự án lên bộ não; bản gốc trên volume (docsDirFromEnv), thẻ vào 60-Tai-lieu rồi đồng bộ.
let brainDocs = null;
const getBrainDocs = () => (brainDocs ??= createDocService({ store: createDocStore({ dir: docsDirFromEnv() }), getVault: getBrainVault,
  onChange: (reason) => { void getBrainSyncer().run(reason).catch(() => {}); },
  // T-105 FEATURE_BRAIN_SCHOLAR: Người học xếp hàng học tài liệu mới tải lên (tắt = không làm gì, như main).
  onUpload: (doc) => { if (brainFeatures()?.brainScholar === true) void getBrainScholar().enqueue(doc.id).catch(() => {}); } }));
app.use("/api/brain/docs", createBrainDocsRouter({ getService: getBrainDocs, verifyUser: researchUser, getFeatures: brainFeatures }));
// T-130 FEATURE_BRAIN_LIBRARY: nạp hàng loạt thư viện sách bằng chữ từng trang (scripts/brain-library.mjs), bỏ trùng / ngoài chủ đề;
// đọc chữ từ ảnh cho bản scan bằng Gemini chỉ khi BRAIN_GEMINI_PAID=1, tối đa BRAIN_LIBRARY_OCR_DAILY cuốn / ngày (mặc định 2).
let brainLibrary = null;
function getBrainLibrary() {
  const n = Number(process.env.BRAIN_LIBRARY_OCR_DAILY);
  return (brainLibrary ??= createLibrary({ getDocs: getBrainDocs, enabled: () => brainFeatures()?.brainLibrary === true && brainFeatures()?.brainDocs === true,
    ocr: createLibraryOcr({ callGemini: callGeminiJSON, models: analystModels() }), ocrEnabled: () => assistFromEnv().paid && Boolean(process.env.GEMINI_API_KEY),
    daily: Number.isSafeInteger(n) && n >= 0 ? n : undefined }));
}
app.use("/api/brain/library", createBrainLibraryRouter({ getLibrary: getBrainLibrary, verifyUser: researchUser, getFeatures: brainFeatures }));
// T-105: Người học — thẻ kiến thức có trang từ tài liệu tải lên, chờ chủ dự án duyệt (85-Kien-thuc/_cho-duyet). Gemini chỉ khi BRAIN_GEMINI_PAID=1.
// T-105 / T-134: chuỗi model của Người học (Gemini khi trả phí, rồi Claude); dùng chung cho rút thẻ và đề xuất sửa thẻ.
function makeScholarExtractor() {
  return createScholarExtractor({
    paid: assistFromEnv().paid, callGemini: callGeminiJSON, geminiModels: analystModels(), hasGemini: () => Boolean(process.env.GEMINI_API_KEY),
    claudeModel: process.env.BRAIN_SCHOLAR_CLAUDE_MODEL || CHAT_MODEL,
    claudeApi: async () => {
      if (!process.env.ANTHROPIC_API_KEY) return null;
      if (!scholarAnthropic) { const { default: Anthropic } = await import("@anthropic-ai/sdk"); scholarAnthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY }); }
      return scholarAnthropic.messages;
    },
  });
}
let brainScholar = null, scholarAnthropic = null;
function getBrainScholar() {
  return (brainScholar ??= createScholar({
    getVault: getBrainVault, getDocs: getBrainDocs, enabled: () => brainFeatures()?.brainScholar === true,
    onChange: (reason) => { void getBrainSyncer().run(reason).catch(() => {}); if (brainFeatures()?.brainConcepts === true && /duyệt|sửa|bỏ/i.test(String(reason))) scheduleConcepts(); },
    extract: makeScholarExtractor(),
  }));
}
// T-131 FEATURE_BRAIN_CONCEPTS: bản đồ khái niệm từ thẻ đã duyệt (86-Ban-do-khai-niem), dựng lại 30 giây sau mỗi lần duyệt / sửa / bỏ thẻ.
let brainConcepts = null, conceptTimer = null;
function getBrainConcepts() {
  return (brainConcepts ??= createConceptMap({ getVault: () => getBrainVault(), enabled: () => brainFeatures()?.brainConcepts === true, onChange: (reason) => { void getBrainSyncer().run(reason).catch(() => {}); } }));
}
function scheduleConcepts() { clearTimeout(conceptTimer); conceptTimer = setTimeout(() => void getBrainConcepts().rebuild(), 30_000); conceptTimer.unref?.(); }
app.use("/api/brain/concepts", createBrainConceptsRouter({ getConcepts: getBrainConcepts, verifyUser: researchUser, getFeatures: brainFeatures }));
// T-132 FEATURE_BRAIN_CASES (cần FEATURE_CYCLE3D): sổ tình huống — máy đo Cycle3D tuần đổi nhãn → giá sau 5 / 20 phiên, cả ca sai hướng.
let brainCases = null;
async function caseTickers() {
  const out = [], add = (t) => { const s = String(t ?? "").toUpperCase(); if (/^[A-Z][A-Z0-9]{2}$/.test(s) && !out.includes(s)) out.push(s); };
  for (const uid of ownersFromEnv()) for (const l of (await getUserWatchlists(getMarketRuntime().store, uid).catch(() => null))?.state?.lists ?? []) for (const t of l.tickers ?? []) add(t);
  for (const p of (await getEliteDecision().decision().catch(() => null))?.portfolio ?? []) add(p?.ticker);
  for (const u of (await getMarketRuntime().store.getKv("scanner:universe").catch(() => null))?.value?.tickers ?? []) add(u.ticker);
  return out;
}
function getBrainCases() {
  return (brainCases ??= createCaseLedger({ enabled: () => brainFeatures()?.brainCases === true && brainFeatures()?.cycle3d === true, getVault: () => getBrainVault(),
    isTradingDay: (d) => isTradingDay(d), tickers: caseTickers, cycle3d: (t) => getMarketRuntime().cycle3d?.detail?.(t) ?? null,
    series: (t) => { const rt = getMarketRuntime(); return rt.service.cache.wrap(`ta-series:${t}:2y:520`, 60_000, () => rt.taSeries.get({ symbol: t, range: "2y", limit: 520 })); },
    concepts: (term) => (brainFeatures()?.brainConcepts === true ? getBrainConcepts().lookup(term, { max: 1 }) : []) }));
}
app.use("/api/brain/cases", createBrainCasesRouter({ getCases: getBrainCases, verifyUser: researchUser, getFeatures: brainFeatures }));
if (process.env.NODE_ENV !== "test") setInterval(() => { if (brainFeatures()?.brainCases === true) void getBrainCases().tick().catch(() => {}); }, 60_000).unref?.();
// T-133 FEATURE_BRAIN_RULEBOOK: sổ tay quy tắc cá nhân từ Nhật ký (khi mở khoá), câu chấm Sai có ghi chú và sổ điều ước; chờ chủ dự án duyệt.
let brainRulebook = null;
function getBrainRulebook() {
  return (brainRulebook ??= createRulebook({ enabled: () => brainFeatures()?.brainRulebook === true, getVault: () => getBrainVault(), getJournal: () => getJournalService(),
    feedback: async () => (await getBrainVault().readJson(FEEDBACK_FILE, null))?.items ?? [],
    wishes: async () => (await getGenieService().ledger()?.read?.({ limit: 1 }))?.summary ?? null }));
}
app.use("/api/brain/rulebook", createBrainRulebookRouter({ getRulebook: getBrainRulebook, verifyUser: researchUser, getFeatures: brainFeatures }));
// T-134 FEATURE_BRAIN_SELF_IMPROVE (cần FEATURE_BRAIN_ASSIST + FEATURE_BRAIN_FEEDBACK): thứ Bảy 10:00, câu chấm Sai thành câu kiểm, hỏi lại
// tối đa BRAIN_SELF_IMPROVE_MAX câu (mặc định 10, tốn phí), đề xuất sửa thẻ kiến thức chờ chủ dự án duyệt.
let brainImprove = null;
function getBrainImprove() {
  return (brainImprove ??= createSelfImprove({ enabled: () => brainFeatures()?.brainSelfImprove === true && brainFeatures()?.brainAssist === true && brainFeatures()?.brainFeedback === true,
    getVault: () => getBrainVault(), assist: getBrainAssist(), owner: () => ownersFromEnv()[0] ?? null, getDocs: getBrainDocs, extract: makeScholarExtractor(),
    onChange: (reason) => { void getBrainSyncer().run(reason).catch(() => {}); if (brainFeatures()?.brainConcepts === true) scheduleConcepts(); } }));
}
app.use("/api/brain/improve", createBrainImproveRouter({ getImprove: getBrainImprove, verifyUser: researchUser, getFeatures: brainFeatures }));
if (process.env.NODE_ENV !== "test") setInterval(() => { if (brainFeatures()?.brainSelfImprove === true) void getBrainImprove().tick().catch(() => {}); }, 60_000).unref?.();
// T-135 FEATURE_BRAIN_STUDY: chế độ học — trắc nghiệm và thẻ ôn theo lịch từ thẻ kiến thức đã duyệt (không gọi mô hình).
let brainStudy = null;
const getBrainStudy = () => (brainStudy ??= createStudy({ enabled: () => brainFeatures()?.brainStudy === true, getVault: () => getBrainVault() }));
app.use("/api/brain/study", createBrainStudyRouter({ getStudy: getBrainStudy, verifyUser: researchUser, getFeatures: brainFeatures }));
app.use("/api/brain/knowledge", createBrainKnowledgeRouter({ getScholar: getBrainScholar, verifyUser: researchUser, getFeatures: brainFeatures }));
app.use("/api/brain/harvest", createBrainHarvestRouter({ getHarvest: getBrainHarvest, verifyUser: researchUser, getFeatures: brainFeatures }));
// T-124 FEATURE_BRAIN_BRIEFS: nhà phân tích theo lịch (08:30 / 11:35 / 15:30 ngày giao dịch, thứ Bảy 09:00) — bản tin bậc D vào 90-Ban-tin.
let brainBriefs = null;
const getBrainBriefs = () => (brainBriefs ??= createBriefService({ enabled: () => brainFeatures()?.brainBriefs === true && brainFeatures()?.brainAssist === true,
  getVault: () => getBrainVault(), assist: getBrainAssist(), owner: () => ownersFromEnv()[0] ?? null,
  isTradingDay: (d) => isTradingDay(d), freshDate: (kind, date) => (kind === "today" ? date : lastCompletedSessionDate(new Date())),
  deliver: (brief) => getBrainNotifier().brief(brief), // T-126: hộp thư + Telegram
  ledger: getBriefLedger() })); // T-128: sổ chấm bản tin
let briefLedger = null;
function getBriefLedger() {
  return (briefLedger ??= createBriefLedger({ enabled: () => brainFeatures()?.brainBriefLedger === true && brainFeatures()?.brainBriefs === true, getVault: () => getBrainVault(),
    series: (t) => { const rt = getMarketRuntime(); return rt.service.cache.wrap(`ta-series:${t}:2y:520`, 60_000, () => rt.taSeries.get({ symbol: t, range: "2y", limit: 520 })); },
    known: async () => new Set(((await getMarketRuntime().store.getKv("scanner:universe"))?.value?.tickers ?? []).map((u) => u.ticker)) }));
}
// T-126: hộp thư + Telegram (FEATURE_BRAIN_NOTIFY, bot sẵn có TELEGRAM_BOT_TOKEN; sự kiện riêng chỉ tóm tắt trừ khi BRAIN_TELEGRAM_TICKERS=1).
let brainNotifier = null;
const getBrainNotifier = () => (brainNotifier ??= createNotifier({ getVault: () => getBrainVault(), owners: () => ownersFromEnv(), config: () => notifyFromEnv(),
  telegramOn: () => brainFeatures()?.brainNotify === true, sendTelegram: telegramSender(),
  muted: async (uid, key) => brainFeatures()?.brainSuggest === true && (await getBrainPrefs().off(uid)).has(key) })); // T-129: công tắc từng loại tin
// T-129 FEATURE_BRAIN_SUGGEST: đề xuất chờ duyệt (AI chỉ hỏi) + công tắc từng loại tin theo người.
let brainPrefs = null, brainSuggester = null;
function getBrainPrefs() { return (brainPrefs ??= createPrefs({ getVault: () => getBrainVault() })); }
function getBrainSuggester() {
  return (brainSuggester ??= createSuggester({ enabled: () => brainFeatures()?.brainSuggest === true && brainFeatures()?.brainBriefs === true, getVault: () => getBrainVault(),
    owners: () => ownersFromEnv(), isTradingDay: (d) => isTradingDay(d), prefs: getBrainPrefs(),
    sources: { briefs: () => getBrainBriefs().list({ limit: 5 }), watchlists: (uid) => getUserWatchlists(getMarketRuntime().store, uid),
      known: async () => new Set(((await getMarketRuntime().store.getKv("scanner:universe"))?.value?.tickers ?? []).map((u) => u.ticker)) } }));
}
app.use("/api/brain/suggest", createBrainSuggestRouter({ getSuggester: getBrainSuggester, getPrefs: getBrainPrefs, verifyUser: researchUser, getFeatures: brainFeatures }));
if (process.env.NODE_ENV !== "test") setInterval(() => { if (brainFeatures()?.brainSuggest === true) void getBrainSuggester().tick().catch(() => {}); }, 60_000).unref?.();
app.use("/api/brain/inbox", createBrainInboxRouter({ getNotifier: getBrainNotifier, verifyUser: researchUser, getFeatures: brainFeatures }));
// T-125 FEATURE_BRAIN_WATCH: luật theo dõi theo tài khoản (★ danh sách + Elite HL) lúc 11:40 / 15:40 ngày giao dịch → hộp sự kiện.
let brainWatch = null;
const lastClose = async (t) => {
  const rt = getMarketRuntime();
  const s = await rt.service.cache.wrap(`ta-series:${t}:2y:520`, 60_000, () => rt.taSeries.get({ symbol: t, range: "2y", limit: 520 })); // cùng khoá đệm với ta_summary
  const b = (s?.bars ?? []).filter((x) => !x.partial && Number.isFinite(x.close) && x.close > 0).at(-1);
  return b ? { close: b.close, date: b.date } : null;
};
const getBrainWatch = () => (brainWatch ??= createWatchService({ enabled: () => brainFeatures()?.brainWatch === true && brainFeatures()?.brainAssist === true,
  getVault: () => getBrainVault(), owners: () => ownersFromEnv(), isTradingDay: (d) => isTradingDay(d),
  sources: {
    watchlists: (uid) => getUserWatchlists(getMarketRuntime().store, uid),
    decision: () => getEliteDecision().decision(),
    price: lastClose,
    cycle3d: (t) => (getMarketRuntime().features?.cycle3d ? getMarketRuntime().cycle3d?.detail?.(t) ?? null : null),
    corp: (t) => getMarketRuntime().corpEvents?.ticker?.(t) ?? null,
    season: (t) => getMarketRuntime().kqkd?.seasonality?.(t) ?? null,
    alerts: (uid) => listUserAlerts(getMarketRuntime().store, uid),
  }, deliver: (uid, events) => getBrainNotifier().watch(uid, events),
  // T-127 FEATURE_BRAIN_WATCH_EXPLAIN: 1–3 câu "Lý do có thể" do bậc D viết, qua bộ kiểm số; tối đa 10 / chủ dự án / ngày.
  explain: (uid, e) => getBrainExplainer().explain(uid, e),
  disabled: async (uid) => (brainFeatures()?.brainSuggest === true ? getBrainPrefs().off(uid) : new Set()) })); // T-129: luật người dùng tắt
let brainExplainer = null;
function getBrainExplainer() {
  return (brainExplainer ??= createExplainer({ enabled: () => brainFeatures()?.brainWatchExplain === true && brainFeatures()?.brainAssist === true, assist: getBrainAssist(), getVault: () => getBrainVault() }));
}
app.use("/api/brain/watch", createBrainWatchRouter({ getWatch: getBrainWatch, verifyUser: researchUser, getFeatures: brainFeatures }));
if (process.env.NODE_ENV !== "test") setInterval(() => { if (brainFeatures()?.brainWatch === true) void getBrainWatch().tick().catch(() => {}); }, 60_000).unref?.();
// T-202 FEATURE_BRAIN_COUNCIL: Hội đồng phương pháp. Mỗi phương pháp (Cycle3D: Wyckoff, Elliott, Weinstein, chu kỳ; engine Price Action) nhận định một mã
// bằng mã, kèm câu trích nguyên văn từ trang sách gốc (60-Tai-lieu) và kết quả kiểm định; luật hộp thư "Hội đồng đổi nhận định" 16:20 ngày giao dịch.
// Price Action chạy từ vendor/priceAction.mjs (sinh bằng npm run bundle:price-action); thiếu tệp thì thành viên này vắng mặt, phần còn lại vẫn chạy.
let brainCouncil = null, councilPassages = null, councilExchange = null, councilPaVendor = null;
const loadCouncilPa = () => (councilPaVendor ??= import("./market/vendor/priceAction.mjs").catch(() => null));
async function councilPriceAction(t) {
  const pa = await loadCouncilPa();
  if (!pa?.analyzeMarketPriceAction) return null;
  const rt = getMarketRuntime();
  const s = await rt.service.cache.wrap(`ta-series:${t}:2y:520`, 60_000, () => rt.taSeries.get({ symbol: t, range: "2y", limit: 520 })); // cùng khoá đệm với ta_summary
  const bars = (s?.bars ?? []).filter((b) => typeof b?.date === "string" && [b.open, b.high, b.low, b.close].every((x) => Number.isFinite(x) && x > 0))
    .map((b) => ({ date: b.date.slice(0, 10), open: b.open, high: b.high, low: b.low, close: b.close, volume: Number.isFinite(b.volume) ? b.volume : 0, partial: b.partial === true }));
  if (bars.length < 60) return null;
  councilExchange ??= createExchangeResolver({ store: rt.store, universeTickers: async () => (await rt.store.getKv(COUNCIL_SCANNER_KV.universe).catch(() => null))?.value?.tickers ?? [] });
  const last = bars.at(-1);
  return pa.analyzeMarketPriceAction({ bars: bars.map(({ partial, ...b }) => b), ticker: t, timeframe: "D", priceBasis: s?.priceBasis ?? null,
    venue: pa.normalizeVenue(await councilExchange(t)), closed: !last.partial && pa.isDailyBarClosed(last.date, new Date()) });
}
// T-203 FEATURE_BRAIN_COUNCIL_AI: đoạn "Có lợi / Có hại" — một lượt Gemini / bảng, không vòng công cụ, mọi ý qua bước kiểm; chỉ khi BRAIN_GEMINI_PAID=1
// (nội dung sách là nguồn riêng). Trần BRAIN_COUNCIL_AI_DAILY lượt / ngày (mặc định 8), token thật ghi ở _state/council-ai.json.
let councilDialectic = null;
const getCouncilDialectic = () => (councilDialectic ??= createDialectic({
  enabled: () => brainFeatures()?.brainCouncil === true && brainFeatures()?.brainCouncilAi === true,
  paid: () => assistFromEnv().paid && Boolean(process.env.GEMINI_API_KEY), getVault: () => getBrainVault(),
  generate: async ({ systemPrompt, user, timeoutMs }) => {
    const r = await callGeminiJSON({ systemPrompt, parts: [{ text: user }], models: analystModels(), generationConfig: { temperature: 0.2 }, timeoutMs });
    return { json: r.json, model: r.modelUsed, usage: r.usage };
  } }));
// T-204: sổ chấm Hội đồng (MÔ TẢ, gồm cả ca sai): một dòng / (phiên, mã) theo lịch, chấm sau 5 và 20 phiên. Cùng cờ FEATURE_BRAIN_COUNCIL.
let councilLedger = null;
const councilSeries = (t) => { const rt = getMarketRuntime(); return rt.service.cache.wrap(`ta-series:${t}:2y:520`, 60_000, () => rt.taSeries.get({ symbol: t, range: "2y", limit: 520 })); };
const getCouncilLedger = () => (councilLedger ??= createCouncilLedger({ enabled: () => brainFeatures()?.brainCouncil === true, getVault: () => getBrainVault(), series: councilSeries }));
function getBrainCouncil() {
  return (brainCouncil ??= createCouncilService({ enabled: () => brainFeatures()?.brainCouncil === true,
    getVault: () => getBrainVault(), owners: () => ownersFromEnv(), isTradingDay: (d) => isTradingDay(d),
    passages: (councilPassages ??= createPassageIndex({ getVault: () => getBrainVault() })),
    sources: {
      watchlists: (uid) => getUserWatchlists(getMarketRuntime().store, uid),
      decision: () => getEliteDecision().decision(),
      cycle3d: (t) => (getMarketRuntime().features?.cycle3d ? getMarketRuntime().cycle3d?.detail?.(t) ?? null : null),
      priceAction: councilPriceAction,
    },
    // T-205: thành viên Ichimoku 9/26/52 (khung ngày, chỉ phiên đã đóng cửa).
    readers: [ichimokuReader(councilSeries)],
    dialectic: getCouncilDialectic(),
    ledger: getCouncilLedger(),
    deliver: (uid, events) => getBrainNotifier().watch(uid, events) }));
}
app.use("/api/brain/council", createBrainCouncilRouter({ getCouncil: getBrainCouncil, getLedger: getCouncilLedger, verifyUser: researchUser, getFeatures: brainFeatures }));
if (process.env.NODE_ENV !== "test") setInterval(() => { if (brainFeatures()?.brainCouncil === true) void getBrainCouncil().tick().catch(() => {}); }, 60_000).unref?.();
app.use("/api/brain/briefs", createBrainBriefsRouter({ getBriefs: getBrainBriefs, verifyUser: researchUser, getFeatures: brainFeatures, getLedger: getBriefLedger }));
if (process.env.NODE_ENV !== "test") setInterval(() => { if (brainFeatures()?.brainBriefs === true) void getBrainBriefs().tick().catch(() => {}); }, 60_000).unref?.();
app.use("/api/brain/feedback", createBrainFeedbackRouter({ getFeedback: getBrainFeedback, verifyUser: researchUser, getFeatures: brainFeatures }));
app.use("/api/brain", createBrainRouter({ getScribe: getBrainScribe, getVault: getBrainVault, getSyncer: getBrainSyncer, getFeatures: brainFeatures, verifyUser: researchUser, getLibrarian: getBrainLibrarian }));
if (process.env.NODE_ENV !== "test") setTimeout(() => {
  void getBrainAuditor().load();
  void brainCycle().then(() => getBrainSyncer().run("khởi động"));
  setInterval(() => void brainCycle(), 30 * 60_000).unref?.();
  // Mỗi giờ: lô hỏi đáp (70-Hoi-dap) + sổ QA-r1 → rồi đồng bộ một commit (R35).
  setInterval(async () => {
    try { await getBrainQa().flush(); await getBrainAuditor().flush(); } catch (e) { console.warn(`[brain] lô hỏi đáp: ${e.message}`); }
    void getBrainSyncer().run("mỗi giờ");
  }, 60 * 60_000).unref?.();
}, 9 * 60_000).unref?.();
if (process.env.NODE_ENV !== "test") {
  // Từ 17:00 giờ VN ngày giao dịch: dựng một lần cho phiên hôm nay (khởi động lại giữa chừng vẫn dựng bù); ngoài khung không đọc KV.
  // Mỗi phiên dựng một lần; lần dựng LỖI (VD kho dữ liệu tạm khoá) được thử lại sau 30 phút thay vì bỏ cả ngày.
  const ELITE_RETRY_MS = 30 * 60_000;
  const tried = { evidence: null, decision: null }; // { date, at, ok }
  let cashGateRecorded = null;
  const due = (k, date) => { const t = tried[k]; return !t || t.date !== date || (!t.ok && Date.now() - t.at >= ELITE_RETRY_MS); };
  let pzBackfillTried = null, frozenRetryAt = 0;
  // PFA-v1: dựng hồ sơ Doanh nghiệp & Sự kiện một lần cho phiên E1 mới nhất (vòng riêng, không đụng vòng dựng quyết định).
  let pfaTriedAt = 0;
  const pfaTick = async () => {
    try {
      const p = await getElitePanel().panel(); if (!p?.date) return;
      const st = getEliteProfileFa().status(); if (st.asOf === p.date) return;
      if (Date.now() - pfaTriedAt < 20 * 60_000) return; pfaTriedAt = Date.now();
      const d = await getEliteProfileFa().build();
      console.log(`[elite] hồ sơ PFA ${d.asOf}: ${d.coverage.tickers} mã · KQKD ${d.coverage.earnings} · cổ tức ${d.coverage.dividend} · ${d.ms} ms`);
    } catch (e) { console.warn(`[elite] hồ sơ PFA lỗi: ${e.message}`); }
  };
  setTimeout(() => { void pfaTick(); setInterval(() => void pfaTick(), 10 * 60_000).unref?.(); }, 6 * 60_000).unref?.();
  // PX-L: ghi đợt pha loãng mới + chấm kết quả, một lần cho mỗi phiên E1 (vòng riêng).
  let pxDate = null, pxTriedAt = 0;
  const pxTick = async () => {
    try {
      const p = await getElitePanel().panel(); if (!p?.date || p.date === pxDate) return;
      if (Date.now() - pxTriedAt < 20 * 60_000) return; pxTriedAt = Date.now();
      const r = await getEliteDilution().tick(); if (r) { pxDate = r.date; console.log(`[elite] sổ PX-L ${r.date}: ${r.entries} đợt · chấm ${r.due}`); }
    } catch (e) { console.warn(`[elite] sổ PX-L lỗi: ${e.message}`); }
  };
  setTimeout(() => { void pxTick(); setInterval(() => void pxTick(), 10 * 60_000).unref?.(); }, 7 * 60_000).unref?.();
  const eliteTick = async () => {
    try {
      const inWindow = panelDue(Date.now(), isTradingDay);
      const latest = await getElitePanel().panel();
      // Bù phiên (sự cố 13/11/2026): Siêu Quét đã có phiên mới hơn bảng tín hiệu (job bù phiên vừa quét lại phiên lỡ) -> dựng bảng và
      // quyết định cho phiên đó ngay, kể cả ngoài giờ / ngày nghỉ. Mọi nguồn của bảng lấy ngày từ dữ liệu nên không ghi sai phiên.
      const scanAsOf = (await getMarketRuntime().store.getKv("scanner:latest").catch(() => null))?.value?.dataAsOf ?? null;
      // P0 (27/11/2026): chỉ bù phiên ĐÃ QUA; phiên hôm nay chờ khung 17:00 (sau job dòng tiền 16:00) — xem catchUpDue.
      const catchUp = catchUpDue({ inWindow, scanAsOf, latestDate: latest?.date ?? null, today: vnDate(new Date()) });
      // Phiên bị CHỐT DỮ LIỆU (thiếu nguồn lúc dựng) -> thử dựng lại tối đa 1 lần / 60 phút khi nguồn có thể đã đủ (VD nến VN-Index lỗi
      // vừa được vá). Dịch vụ quyết định chỉ thay bản ghi sổ CHƯA chấm; bản ghi đã chấm giữ nguyên.
      const cur = await getEliteDecision().decision().catch(() => null);
      if (!catchUp && cur?.hl?.dataGuard?.frozen && cur.date === latest?.date && Date.now() - frozenRetryAt > 60 * 60_000) {
        frozenRetryAt = Date.now();
        const p2 = await getElitePanel().build({ force: true });
        const dec2 = await getEliteDecision().build({ force: true });
        console.log(`[elite] dựng lại phiên ${dec2.date} bị chốt dữ liệu: thiếu nguồn ${p2.missingSources.join(", ") || "không"} -> ${dec2.hl?.dataGuard?.frozen ? "vẫn chốt (" + dec2.hl.dataGuard.reasonsVi.join("; ") + ")" : "đủ dữ liệu, áp quy tắc"}`);
        return;
      }
      if (!inWindow && !catchUp) {
        // PZ-v2: tài liệu quyết định đã khoá trước khi có lớp Vị trí giá -> bổ sung trường hiển thị một lần (danh mục không đổi).
        const dec = await getEliteDecision().decision().catch(() => null);
        if (dec?.hl && !dec.hl.pz && pzBackfillTried !== dec.date) { pzBackfillTried = dec.date; await getEliteDecision().build(); console.log(`[elite] vị trí giá bổ sung cho phiên ${dec.date}`); }
        return;
      }
      if (catchUp) console.log(`[elite] bù phiên: bảng tín hiệu ${latest.date} -> Siêu Quét ${scanAsOf}`);
      if (catchUp || latest?.date !== vnDate(new Date())) {
        // P0: phiên hôm nay -> chờ đặc trưng dòng tiền (job 16:00) tối đa tới 18:30; vòng chạy lại mỗi 10 phút.
        if (!catchUp) {
          const flowDate = scanAsOf ?? vnDate(new Date());
          const ready = await getElitePanel().flowReady(flowDate).catch(() => false);
          if (waitForFlow({ flowReady: ready, nowMs: Date.now() })) { console.log(`[elite] chờ đặc trưng dòng tiền phiên ${flowDate} trước khi dựng bảng tín hiệu`); return; }
        }
        const doc = await getElitePanel().build();
        console.log(`[elite] bảng tín hiệu ${doc.date}: ${doc.universe} mã, thiếu nguồn: ${doc.missingSources.join(", ") || "không"}`);
        // P0: bảng thiếu đặc trưng dòng tiền -> Điểm Elite mất Stealth 20/5 và tầng 3 Elite HL mất 3 phiếu. Báo rõ trong nhật ký.
        if (doc.missingSources.includes("researchFeatures")) console.warn(`[elite] CẢNH BÁO bảng tín hiệu ${doc.date} thiếu đặc trưng dòng tiền (market_flow_daily) — kiểm job researchFlow 16:00.`);
      }
      const panelDate = (await getElitePanel().panel())?.date;
      const ev = await getEliteEvidence().evidence();
      if (panelDate && ev?.calendarLast !== panelDate && due("evidence", panelDate)) {
        tried.evidence = { date: panelDate, at: Date.now(), ok: false };
        const next = await getEliteEvidence().update();
        tried.evidence.ok = true;
        console.log(`[elite] bằng chứng ${next.calendarLast}: ${next.tests} phép thử, A ${next.counts.A} · B ${next.counts.B} · C ${next.counts.C}`);
      }
      if (panelDate && due("decision", panelDate)) {
        tried.decision = { date: panelDate, at: Date.now(), ok: false };
        const dec = await getEliteDecision().build();
        tried.decision.ok = true;
        console.log(`[elite] Elite 10 ${dec.date}: ${dec.portfolio.map((x) => x.ticker).join(", ")} · ${dec.ledgerSummary?.label}`);
      }
      // CG-r1: ghi sổ tiến bóng cho phiên đã đóng (một lần mỗi phiên; lỗi nguồn không chặn phần còn lại).
      if (panelDate && cashGateRecorded !== panelDate) {
        await getCashGate().status({ refresh: true, recordLedger: true }).then(() => { cashGateRecorded = panelDate; }).catch((e) => console.warn(`[elite] cash gate: ${e.message}`));
      }
    } catch (e) {
      console.warn(`[elite] ${e.message}`);
    }
  };
  const rt = getMarketRuntime();
  const refreshRoom = () => rt.started && trackJob("ai-room", () => getResearchAutonomy().tick()).catch((e) => console.warn("[ai-room] " + e.message));
  // 27/11/2026 (b7): vòng nền mỗi 30 s trong ngày giao dịch 08:30–17:30; ngoài khung chỉ chạy mỗi 2 phút (vai AI vốn chờ lùi theo phút).
  let roomLastAt = 0;
  const refreshRoomPaced = () => {
    const t = new Date(), { minutes } = vnParts(t);
    const busy = isTradingDay(t) && minutes >= 8 * 60 + 30 && minutes < 17 * 60 + 30;
    if (!busy && Date.now() - roomLastAt < 120_000) return;
    roomLastAt = Date.now();
    return refreshRoom();
  };
  rt.jobs.publishEliteDecision = async () => { await eliteTick(); void refreshRoom(); void getAiRoomLedger().score(); };
  const eliteTagged = () => rt.scheduler.run("publishEliteDecision").catch((e) => console.warn("[elite] " + e.message));
  setTimeout(refreshRoom, 5_000).unref?.();
  setInterval(refreshRoomPaced, 30_000).unref?.();
  setTimeout(eliteTagged, 120_000).unref?.();
  setInterval(eliteTagged, 10 * 60_000).unref?.();
}
// Sổ theo dõi tiến (S2): dựng chiến lược 30 phút/lần để ghi & khoá bản ghi trước giờ mở cửa VN (không phụ thuộc người xem).
if (process.env.NODE_ENV !== "test") {
  const tick = () => withDbTag("job:worldStrategy", () => getWorldStrategy().strategy()).catch((e) => console.warn(`[strategy] ${e.message}`));
  setTimeout(tick, 90_000).unref?.();
  setInterval(tick, 30 * 60_000).unref?.();
}

// T-216 gỡ Project A (đợt 2c): lịch chạy nền thay cron Vercel + workflow GitHub của repo A, sau FEATURE_QMS_CRONS (mặc định TẮT).
const qmsCrons = createQmsCrons({ gate: () => { try { return featureGate(getMarketRuntime().features, "qmsCrons"); } catch { return { status: 404 }; } } });
setInterval(() => { try { qmsCrons.tick(); } catch (e) { console.warn("[qms-crons] tick lỗi:", String(e?.message ?? e).slice(0, 120)); } }, 30_000).unref();
app.get("/api/health/qms-crons", (req, res) => res.json(qmsCrons.status()));
// T-217: giá nhà thực (BIS) phục vụ từ bản chụp trong mã nguồn, thay /api/global/housing của Project A (Supabase).
app.use("/api/global/housing", createWorldHousingRouter());

// T-210 gỡ Project A: route của Project A chạy trên Gateway, sau FEATURE_QMS_ROUTES (tắt = 404 như trước). Gắn SAU CÙNG để không đè route nào có sẵn.
app.use("/api", createQmsRoutes({ gate: () => featureGate(getMarketRuntime().features, "qmsRoutes"), load: () => loadQmsBundle({ importer: () => import("./market/vendor/qmsRoutes.mjs"), port: PORT }),
  extra: [{ paths: QMS_DB_ROUTES, ready: () => qmsDbReady(), load: () => loadQmsDbBundle({ importer: () => import("./market/vendor/qmsRoutesDb.mjs"), port: PORT }) }] }));

app.use((req, res) => {
  res.status(404).json({ error: "Không tìm thấy route." });
});

app.listen(PORT, () => {
  startLoopLag(); // T-042 L0
  console.log(`AI Chart Vision backend đang chạy tại http://localhost:${PORT}`);
  // Đồng bộ dữ liệu SSI vào kho theo lịch (chỉ khi MARKET_INGESTOR_ENABLED=true).
  startMarketIngestor();
  if (process.env.NODE_ENV !== "test") startDbBudgetPersistence({ getStore: () => getMarketRuntime().store, meter: sharedEgressMeter() });
});

// Railway gửi SIGTERM khi deploy/khởi động lại: ghi nốt dòng lệnh tick còn trong bộ nhớ rồi thoát.
for (const signal of ["SIGTERM", "SIGINT"]) {
  process.once(signal, async () => {
    try {
      await Promise.race([getMarketRuntime().tickRecorder.flush(), new Promise((r) => setTimeout(r, 8_000))]);
      // B4: ghi nốt lô hỏi đáp + sổ QA-r1 đang đệm (đĩa local, nhanh; đồng bộ GitHub để lượt sau).
      await Promise.race([Promise.all([brainQa?.flush(), brainAuditor?.flush()]).catch(() => null), new Promise((r) => setTimeout(r, 2_000))]);
      getMarketRuntime().store.flushWarehouse?.(); // D1: ghi nốt phân vùng đệm ra đĩa
    } finally {
      process.exit(0);
    }
  });
}
