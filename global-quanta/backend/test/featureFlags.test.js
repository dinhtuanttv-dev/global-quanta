// Công tắc tính năng: biến không đặt -> đúng hành vi main (Cổng 0 bật vì đã chạy từ #537, Cycle3D tắt).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { readFeatureFlags, FEATURE_ENV, FEATURE_DEFAULTS, featureGate } from "../src/market/featureFlags.js";

test("FEATURE_GENIE_FLIGHT (T-222): mặc định tắt; chỉ 1/true/on/yes mới bật; không kéo theo cờ khác", () => {
  for (const v of ["1", "true", " on ", "YES"]) assert.equal(readFeatureFlags({ FEATURE_GENIE_FLIGHT: v }).genieFlight, true, v);
  for (const v of ["0", "", "off", "2", undefined]) assert.equal(readFeatureFlags({ FEATURE_GENIE_FLIGHT: v }).genieFlight, false, String(v));
  for (const v of ["1", "true", " on ", "YES"]) assert.equal(readFeatureFlags({ FEATURE_GENIE_FIGURE: v }).genieFigure, true, v);
  for (const v of ["0", "", "off", "2", undefined]) assert.equal(readFeatureFlags({ FEATURE_GENIE_FIGURE: v }).genieFigure, false, String(v));
  assert.equal(readFeatureFlags({ FEATURE_GENIE_FLIGHT: "1" }).genieFigure, false, "genieFigure độc lập genieFlight (Q5)");
  const on = readFeatureFlags({ FEATURE_GENIE_FLIGHT: "1" });
  assert.equal(Object.entries(on).filter(([k, v]) => v !== FEATURE_DEFAULTS[k]).length, 1);
});
test("không có biến môi trường -> giữ hành vi main: Cổng 0 bật, Cycle3D tắt", () => {
  assert.deepEqual(readFeatureFlags({}), { ta4h: false, taSeason: false, taMultiTf: false, timeSeasonCheck: false, timeCoreFix: false, taTimeEvents: false, taTimeContext: false, taTimeZone: false, taTimeSeason: false, dilutionV2: false, taTimePlan: false, taTimeOnchart: false, elliottStudy: false, elliottV52: false, elliottV53: false, elliottLevels: false, elliottOfficial: false, elliottStyle: false, elliottMine2: false, elliottNest: false, elliottClear: false, elliottRead: false, elliottLineBtn: false, taTimeSources: false, taTimeRefine: false, hlLegalV2: false, mtfEwAlive: false, taDrawV2: false, taVolumeSmart: false, patternTouch: false, cupDrawV2: false, filtersD1: false, snV4: false, snFix: false, taBriefLevels: false, taBriefAutoload: false, taBrief: false, snPin: false, snV3: false, psv2Ew: false, psv2: false, elliottMap: false, taSetupLibrary: false, cong0: true, cycle3d: false, journal: false, cycle3dPha: false, ihs: false, genieChatV2: false, genieVoice: false, genieAurora: false, genieFlight: false, genieFigure: false, genieTts: false, qmsRoutes: false, qmsCrons: false, stockGroups: false, sectorRadar: false, sectorZones: false, impactV2: false, watchlistPulse: false, streamSession: false, streamBatch: false, universeTiers: false, pringInsight: false, pringLedger2: false, pringRegistry: false, taFlowCenter: false, taFlowState: false, pringInsightV2: false, insightMap: false, flowLedger: false, flowPressure: false, bookRecorder: false, flowBand: false, timeCenter: false, timeCenterV2: false, mtf3Space3d: false, mtf3PanelV2: false, mtfBaseMap: false, mtfBaseSteps: false, mtfBaseBoard: false, mtfBaseLife: false, mtfBaseExit: false, kqSeasonTurn: false, elliottPanelV2: false, wyckoffPanelV2: false, flowCenterV3: false, brainStateV2: false, brainAlerts: false, brainPrivate: false, brainRoom: false, brainIndex: false, brainTool: false, brainSchema: false, brainDocs: false, brainAssist: false, brainScholar: false, brainAssistTabs: false, brainAssistJournal: false, brainHarvest: false, brainFeedback: false, brainSemantic: false, divNormalize: false, divYieldV3: false, divQualityV2: false, fundFix: false, brainAssistRoutes: false, brainAssistSelect: false, brainAssistMemory: false, brainAssistFirst: false, brainAssistEvidenceV2: false, brainAssistUi: false, brainBriefs: false, brainWatch: false, brainNotify: false, brainWatchExplain: false, brainBriefLedger: false, brainSuggest: false, brainLibrary: false, brainConcepts: false, brainCases: false, brainRulebook: false, brainSelfImprove: false, brainStudy: false, quantRisk: false, taIndicatorStyle: false, taPaneTools: false, taToolbarV2: false, taMultiStudy: false, taChartExtras: false, taStudiesV2: false, quantAnomaly: false, quantRank: false, hlV12: false, quantAnom2: false, quantRisk2: false, brainCouncil: false, brainCouncilAi: false });
  assert.deepEqual(FEATURE_DEFAULTS, { ta4h: false, taSeason: false, taMultiTf: false, timeSeasonCheck: false, timeCoreFix: false, taTimeEvents: false, taTimeContext: false, taTimeZone: false, taTimeSeason: false, dilutionV2: false, taTimePlan: false, taTimeOnchart: false, elliottStudy: false, elliottV52: false, elliottV53: false, elliottLevels: false, elliottOfficial: false, elliottStyle: false, elliottMine2: false, elliottNest: false, elliottClear: false, elliottRead: false, elliottLineBtn: false, taTimeSources: false, taTimeRefine: false, hlLegalV2: false, mtfEwAlive: false, taDrawV2: false, taVolumeSmart: false, patternTouch: false, cupDrawV2: false, filtersD1: false, snV4: false, snFix: false, taBriefLevels: false, taBriefAutoload: false, taBrief: false, snPin: false, snV3: false, psv2Ew: false, psv2: false, elliottMap: false, taSetupLibrary: false, cong0: true, cycle3d: false, journal: false, cycle3dPha: false, ihs: false, genieChatV2: false, genieVoice: false, genieAurora: false, genieFlight: false, genieFigure: false, genieTts: false, qmsRoutes: false, qmsCrons: false, stockGroups: false, sectorRadar: false, sectorZones: false, impactV2: false, watchlistPulse: false, streamSession: false, streamBatch: false, universeTiers: false, pringInsight: false, pringLedger2: false, pringRegistry: false, taFlowCenter: false, taFlowState: false, pringInsightV2: false, insightMap: false, flowLedger: false, flowPressure: false, bookRecorder: false, flowBand: false, timeCenter: false, timeCenterV2: false, mtf3Space3d: false, mtf3PanelV2: false, mtfBaseMap: false, mtfBaseSteps: false, mtfBaseBoard: false, mtfBaseLife: false, mtfBaseExit: false, kqSeasonTurn: false, elliottPanelV2: false, wyckoffPanelV2: false, flowCenterV3: false, brainStateV2: false, brainAlerts: false, brainPrivate: false, brainRoom: false, brainIndex: false, brainTool: false, brainSchema: false, brainDocs: false, brainAssist: false, brainScholar: false, brainAssistTabs: false, brainAssistJournal: false, brainHarvest: false, brainFeedback: false, brainSemantic: false, divNormalize: false, divYieldV3: false, divQualityV2: false, fundFix: false, brainAssistRoutes: false, brainAssistSelect: false, brainAssistMemory: false, brainAssistFirst: false, brainAssistEvidenceV2: false, brainAssistUi: false, brainBriefs: false, brainWatch: false, brainNotify: false, brainWatchExplain: false, brainBriefLedger: false, brainSuggest: false, brainLibrary: false, brainConcepts: false, brainCases: false, brainRulebook: false, brainSelfImprove: false, brainStudy: false, quantRisk: false, taIndicatorStyle: false, taPaneTools: false, taToolbarV2: false, taMultiStudy: false, taChartExtras: false, taStudiesV2: false, quantAnomaly: false, quantRank: false, hlV12: false, quantAnom2: false, quantRisk2: false, brainCouncil: false, brainCouncilAi: false });
});
test("FEATURE_CONG0: chỉ 0/false/off/no mới tắt; chữ lạ giữ mặc định", () => {
  for (const v of ["0", "false", "OFF", " no "]) assert.equal(readFeatureFlags({ FEATURE_CONG0: v }).cong0, false, v);
  for (const v of ["1", "true", "", "2", "abc", undefined]) assert.equal(readFeatureFlags({ FEATURE_CONG0: v }).cong0, true, String(v));
});
test("FEATURE_CYCLE3D: chỉ 1/true/on/yes mới bật; 0, rỗng, chữ lạ đều tắt", () => {
  for (const v of ["1", "true", "TRUE", " on ", "yes"]) assert.equal(readFeatureFlags({ FEATURE_CYCLE3D: v }).cycle3d, true, v);
  for (const v of ["0", "", "false", "off", "no", "2", undefined]) assert.equal(readFeatureFlags({ FEATURE_CYCLE3D: v }).cycle3d, false, String(v));
  assert.deepEqual(readFeatureFlags({ FEATURE_CYCLE3D: "1", FEATURE_CONG0: "0" }), { ta4h: false, taSeason: false, taMultiTf: false, timeSeasonCheck: false, timeCoreFix: false, taTimeEvents: false, taTimeContext: false, taTimeZone: false, taTimeSeason: false, dilutionV2: false, taTimePlan: false, taTimeOnchart: false, elliottStudy: false, elliottV52: false, elliottV53: false, elliottLevels: false, elliottOfficial: false, elliottStyle: false, elliottMine2: false, elliottNest: false, elliottClear: false, elliottRead: false, elliottLineBtn: false, taTimeSources: false, taTimeRefine: false, hlLegalV2: false, mtfEwAlive: false, taDrawV2: false, taVolumeSmart: false, patternTouch: false, cupDrawV2: false, filtersD1: false, snV4: false, snFix: false, taBriefLevels: false, taBriefAutoload: false, taBrief: false, snPin: false, snV3: false, psv2Ew: false, psv2: false, elliottMap: false, taSetupLibrary: false, cong0: false, cycle3d: true, journal: false, cycle3dPha: false, ihs: false, genieChatV2: false, genieVoice: false, genieAurora: false, genieFlight: false, genieFigure: false, genieTts: false, qmsRoutes: false, qmsCrons: false, stockGroups: false, sectorRadar: false, sectorZones: false, impactV2: false, watchlistPulse: false, streamSession: false, streamBatch: false, universeTiers: false, pringInsight: false, pringLedger2: false, pringRegistry: false, taFlowCenter: false, taFlowState: false, pringInsightV2: false, insightMap: false, flowLedger: false, flowPressure: false, bookRecorder: false, flowBand: false, timeCenter: false, timeCenterV2: false, mtf3Space3d: false, mtf3PanelV2: false, mtfBaseMap: false, mtfBaseSteps: false, mtfBaseBoard: false, mtfBaseLife: false, mtfBaseExit: false, kqSeasonTurn: false, elliottPanelV2: false, wyckoffPanelV2: false, flowCenterV3: false, brainStateV2: false, brainAlerts: false, brainPrivate: false, brainRoom: false, brainIndex: false, brainTool: false, brainSchema: false, brainDocs: false, brainAssist: false, brainScholar: false, brainAssistTabs: false, brainAssistJournal: false, brainHarvest: false, brainFeedback: false, brainSemantic: false, divNormalize: false, divYieldV3: false, divQualityV2: false, fundFix: false, brainAssistRoutes: false, brainAssistSelect: false, brainAssistMemory: false, brainAssistFirst: false, brainAssistEvidenceV2: false, brainAssistUi: false, brainBriefs: false, brainWatch: false, brainNotify: false, brainWatchExplain: false, brainBriefLedger: false, brainSuggest: false, brainLibrary: false, brainConcepts: false, brainCases: false, brainRulebook: false, brainSelfImprove: false, brainStudy: false, quantRisk: false, taIndicatorStyle: false, taPaneTools: false, taToolbarV2: false, taMultiStudy: false, taChartExtras: false, taStudiesV2: false, quantAnomaly: false, quantRank: false, hlV12: false, quantAnom2: false, quantRisk2: false, brainCouncil: false, brainCouncilAi: false });
});
test("FEATURE_CYCLE3D_PHA: mặc định tắt; chỉ 1/true/on/yes mới bật", () => {
  for (const v of ["1", "true", " on ", "YES"]) assert.equal(readFeatureFlags({ FEATURE_CYCLE3D_PHA: v }).cycle3dPha, true, v);
  for (const v of ["0", "", "abc", undefined]) assert.equal(readFeatureFlags({ FEATURE_CYCLE3D_PHA: v }).cycle3dPha, false, String(v));
});
test("FEATURE_ELLIOTT_PANEL_V2: mặc định tắt, độc lập với mtf3PanelV2 và các cờ khác", () => {
  assert.equal(readFeatureFlags({}).elliottPanelV2, false);
  for (const v of ["1", "true", " ON ", "yes"]) {
    const flags = readFeatureFlags({ FEATURE_ELLIOTT_PANEL_V2: v });
    assert.equal(flags.elliottPanelV2, true, v);
    assert.equal(flags.mtf3PanelV2, false);
    assert.equal(flags.timeCenter, false);
  }
  for (const v of ["0", "false", "off", "no", "", "2", "abc", undefined]) {
    assert.equal(readFeatureFlags({ FEATURE_ELLIOTT_PANEL_V2: v, FEATURE_MTF3_PANEL_V2: "1" }).elliottPanelV2, false, String(v));
  }
});
test("FEATURE_WYCKOFF_PANEL_V2: mặc định tắt, độc lập với elliottPanelV2 và các cờ khác", () => {
  assert.equal(readFeatureFlags({}).wyckoffPanelV2, false);
  for (const v of ["1", "true", " ON ", "yes"]) {
    const flags = readFeatureFlags({ FEATURE_WYCKOFF_PANEL_V2: v });
    assert.equal(flags.wyckoffPanelV2, true, v);
    assert.equal(flags.elliottPanelV2, false);
    assert.equal(flags.timeCenter, false);
  }
  for (const v of ["0", "false", "off", "no", "", "2", "abc", undefined]) {
    assert.equal(readFeatureFlags({ FEATURE_WYCKOFF_PANEL_V2: v, FEATURE_ELLIOTT_PANEL_V2: "1" }).wyckoffPanelV2, false, String(v));
  }
});
test("FEATURE_FLOW_CENTER_V3: mặc định tắt, độc lập với taFlowCenter ở Gateway và các cờ khác", () => {
  assert.equal(readFeatureFlags({}).flowCenterV3, false);
  for (const v of ["1", "true", " ON ", "yes"]) {
    const flags = readFeatureFlags({ FEATURE_FLOW_CENTER_V3: v });
    assert.equal(flags.flowCenterV3, true, v);
    assert.equal(flags.wyckoffPanelV2, false);
    assert.equal(flags.timeCenter, false);
  }
  for (const v of ["0", "false", "off", "no", "", "2", "abc", undefined]) {
    assert.equal(readFeatureFlags({ FEATURE_FLOW_CENTER_V3: v, FEATURE_WYCKOFF_PANEL_V2: "1" }).flowCenterV3, false, String(v));
  }
});
test("FEATURE_MTF3_PANEL_V2: mặc định tắt, độc lập với mtf3Space3d và Trung tâm Thời gian", () => {
  assert.equal(readFeatureFlags({}).mtf3PanelV2, false);
  for (const v of ["1", "true", " ON ", "yes"]) {
    const flags = readFeatureFlags({ FEATURE_MTF3_PANEL_V2: v });
    assert.equal(flags.mtf3PanelV2, true, v);
    assert.equal(flags.mtf3Space3d, false);
    assert.equal(flags.timeCenter, false);
  }
  for (const v of ["0", "false", "off", "no", "", "2", "abc", undefined]) {
    assert.equal(readFeatureFlags({ FEATURE_MTF3_PANEL_V2: v, FEATURE_MTF3_SPACE_3D: "1" }).mtf3PanelV2, false, String(v));
  }
});
test("FEATURE_MTF3_SPACE_3D: mặc định tắt, độc lập với Trung tâm Thời gian", () => {
  assert.equal(readFeatureFlags({}).mtf3Space3d, false);
  for (const v of ["1", "true", " ON ", "yes"]) {
    const flags = readFeatureFlags({ FEATURE_MTF3_SPACE_3D: v });
    assert.equal(flags.mtf3Space3d, true, v);
    assert.equal(flags.timeCenter, false);
    assert.equal(flags.timeCenterV2, false);
  }
  for (const v of ["0", "false", "off", "no", "", "2", "abc", undefined]) {
    const flags = readFeatureFlags({ FEATURE_MTF3_SPACE_3D: v, FEATURE_TIME_CENTER: "1", FEATURE_TIME_CENTER_V2: "1" });
    assert.equal(flags.mtf3Space3d, false, String(v));
  }
});
test("tên biến cố định", () => {
  assert.deepEqual(FEATURE_ENV, { ta4h: "FEATURE_TA_4H", taSeason: "FEATURE_TA_SEASON", taMultiTf: "FEATURE_TA_MULTI_TF", timeSeasonCheck: "FEATURE_TIME_SEASON_CHECK", timeCoreFix: "FEATURE_TIME_CORE_FIX", taTimeEvents: "FEATURE_TA_TIME_EVENTS", taTimeContext: "FEATURE_TA_TIME_CONTEXT", taTimeZone: "FEATURE_TA_TIME_ZONE", taTimeSeason: "FEATURE_TA_TIME_SEASON", dilutionV2: "FEATURE_DILUTION_V2", taTimePlan: "FEATURE_TA_TIME_PLAN", taTimeOnchart: "FEATURE_TA_TIME_ONCHART", elliottStudy: "FEATURE_ELLIOTT_STUDY", elliottV52: "FEATURE_ELLIOTT_V52", elliottV53: "FEATURE_ELLIOTT_V53", elliottLevels: "FEATURE_ELLIOTT_LEVELS", elliottOfficial: "FEATURE_ELLIOTT_OFFICIAL", elliottStyle: "FEATURE_ELLIOTT_STYLE", elliottMine2: "FEATURE_ELLIOTT_MINE2", elliottNest: "FEATURE_ELLIOTT_NEST", elliottClear: "FEATURE_ELLIOTT_CLEAR", elliottRead: "FEATURE_ELLIOTT_READ", elliottLineBtn: "FEATURE_ELLIOTT_LINE_BTN", taTimeSources: "FEATURE_TA_TIME_SOURCES", taTimeRefine: "FEATURE_TA_TIME_REFINE", hlLegalV2: "FEATURE_HL_LEGAL_V2", mtfEwAlive: "FEATURE_MTF_EW_ALIVE", taDrawV2: "FEATURE_TA_DRAW_V2", taVolumeSmart: "FEATURE_TA_VOLUME_SMART", patternTouch: "FEATURE_PATTERN_TOUCH", cupDrawV2: "FEATURE_CUP_DRAW_V2", filtersD1: "FEATURE_FILTERS_D1", snV4: "FEATURE_SN_V4", snFix: "FEATURE_SN_FIX", taBriefLevels: "FEATURE_TA_BRIEF_LEVELS", taBriefAutoload: "FEATURE_TA_BRIEF_AUTOLOAD", taBrief: "FEATURE_TA_BRIEF", snPin: "FEATURE_SN_PIN", snV3: "FEATURE_SN_V3", psv2Ew: "FEATURE_PSV2_EW", psv2: "FEATURE_PSV2", elliottMap: "FEATURE_ELLIOTT_MAP", taSetupLibrary: "FEATURE_TA_SETUP_LIBRARY", cong0: "FEATURE_CONG0", cycle3d: "FEATURE_CYCLE3D", journal: "FEATURE_JOURNAL", cycle3dPha: "FEATURE_CYCLE3D_PHA", ihs: "FEATURE_IHS", genieChatV2: "FEATURE_GENIE_CHAT_V2", genieVoice: "FEATURE_GENIE_VOICE", genieAurora: "FEATURE_GENIE_AURORA", genieFlight: "FEATURE_GENIE_FLIGHT", genieFigure: "FEATURE_GENIE_FIGURE", genieTts: "FEATURE_GENIE_TTS", qmsRoutes: "FEATURE_QMS_ROUTES", qmsCrons: "FEATURE_QMS_CRONS", stockGroups: "FEATURE_STOCK_GROUPS", sectorRadar: "FEATURE_SECTOR_RADAR", sectorZones: "FEATURE_SECTOR_ZONES", impactV2: "FEATURE_IMPACT_V2", watchlistPulse: "FEATURE_WATCHLIST_PULSE", streamSession: "FEATURE_STREAM_SESSION", streamBatch: "FEATURE_STREAM_BATCH", universeTiers: "FEATURE_UNIVERSE_TIERS", pringInsight: "FEATURE_PRING_INSIGHT", pringLedger2: "FEATURE_PRING_LEDGER2", pringRegistry: "FEATURE_PRING_REGISTRY", taFlowCenter: "FEATURE_TA_FLOW_CENTER", taFlowState: "FEATURE_TA_FLOW_STATE", pringInsightV2: "FEATURE_PRING_INSIGHT_V2", insightMap: "FEATURE_INSIGHT_MAP", flowLedger: "FEATURE_FLOW_LEDGER", flowPressure: "FEATURE_FLOW_PRESSURE", bookRecorder: "FEATURE_BOOK_RECORDER", flowBand: "FEATURE_FLOW_BAND", timeCenter: "FEATURE_TIME_CENTER", timeCenterV2: "FEATURE_TIME_CENTER_V2", mtf3Space3d: "FEATURE_MTF3_SPACE_3D", mtf3PanelV2: "FEATURE_MTF3_PANEL_V2", mtfBaseMap: "FEATURE_MTF_BASE_MAP", mtfBaseSteps: "FEATURE_MTF_BASE_STEPS", mtfBaseBoard: "FEATURE_MTF_BASE_BOARD", mtfBaseLife: "FEATURE_MTF_BASE_LIFE", mtfBaseExit: "FEATURE_MTF_BASE_EXIT", kqSeasonTurn: "FEATURE_KQ_SEASON_TURN", elliottPanelV2: "FEATURE_ELLIOTT_PANEL_V2", wyckoffPanelV2: "FEATURE_WYCKOFF_PANEL_V2", flowCenterV3: "FEATURE_FLOW_CENTER_V3", brainStateV2: "FEATURE_BRAIN_STATE_V2", brainAlerts: "FEATURE_BRAIN_ALERTS", brainPrivate: "FEATURE_BRAIN_PRIVATE", brainRoom: "FEATURE_BRAIN_ROOM", brainIndex: "FEATURE_BRAIN_INDEX", brainTool: "FEATURE_BRAIN_TOOL", brainSchema: "FEATURE_BRAIN_SCHEMA", brainDocs: "FEATURE_BRAIN_DOCS", brainAssist: "FEATURE_BRAIN_ASSIST", brainScholar: "FEATURE_BRAIN_SCHOLAR", brainAssistTabs: "FEATURE_BRAIN_ASSIST_TABS", brainAssistJournal: "FEATURE_BRAIN_ASSIST_JOURNAL", brainHarvest: "FEATURE_BRAIN_HARVEST", brainFeedback: "FEATURE_BRAIN_FEEDBACK", brainSemantic: "FEATURE_BRAIN_SEMANTIC", divNormalize: "FEATURE_DIV_NORMALIZE", divYieldV3: "FEATURE_DIV_YIELD_V3", divQualityV2: "FEATURE_DIV_QUALITY_V2", fundFix: "FEATURE_FUND_FIX", brainAssistRoutes: "FEATURE_BRAIN_ASSIST_ROUTES", brainAssistSelect: "FEATURE_BRAIN_ASSIST_SELECT", brainAssistMemory: "FEATURE_BRAIN_ASSIST_MEMORY", brainAssistFirst: "FEATURE_BRAIN_ASSIST_FIRST", brainAssistEvidenceV2: "FEATURE_BRAIN_ASSIST_EVIDENCE_V2", brainAssistUi: "FEATURE_BRAIN_ASSIST_UI", brainBriefs: "FEATURE_BRAIN_BRIEFS", brainWatch: "FEATURE_BRAIN_WATCH", brainNotify: "FEATURE_BRAIN_NOTIFY", brainWatchExplain: "FEATURE_BRAIN_WATCH_EXPLAIN", brainBriefLedger: "FEATURE_BRAIN_BRIEF_LEDGER", brainSuggest: "FEATURE_BRAIN_SUGGEST", brainLibrary: "FEATURE_BRAIN_LIBRARY", brainConcepts: "FEATURE_BRAIN_CONCEPTS", brainCases: "FEATURE_BRAIN_CASES", brainRulebook: "FEATURE_BRAIN_RULEBOOK", brainSelfImprove: "FEATURE_BRAIN_SELF_IMPROVE", brainStudy: "FEATURE_BRAIN_STUDY", quantRisk: "FEATURE_QUANT_RISK", taIndicatorStyle: "FEATURE_TA_INDICATOR_STYLE", taPaneTools: "FEATURE_TA_PANE_TOOLS", taToolbarV2: "FEATURE_TA_TOOLBAR_V2", taMultiStudy: "FEATURE_TA_MULTI_STUDY", taChartExtras: "FEATURE_TA_CHART_EXTRAS", taStudiesV2: "FEATURE_TA_STUDIES_V2", quantAnomaly: "FEATURE_QUANT_ANOMALY", quantRank: "FEATURE_QUANT_RANK", hlV12: "FEATURE_HL_V12", quantAnom2: "FEATURE_QUANT_ANOM2", quantRisk2: "FEATURE_QUANT_RISK2", brainCouncil: "FEATURE_BRAIN_COUNCIL", brainCouncilAi: "FEATURE_BRAIN_COUNCIL_AI" });
});
test("FEATURE_JOURNAL: mặc định tắt; chỉ 1/true/on/yes mới bật; route bị chặn bằng 404 khi tắt", async () => {
  const { featureGate } = await import("../src/market/featureFlags.js");
  for (const v of ["1", "true", " ON ", "yes"]) assert.equal(readFeatureFlags({ FEATURE_JOURNAL: v }).journal, true, v);
  for (const v of ["0", "", "abc", undefined]) assert.equal(readFeatureFlags({ FEATURE_JOURNAL: v }).journal, false, String(v));
  assert.equal(featureGate(readFeatureFlags({}), "journal").status, 404);
  assert.equal(featureGate(undefined, "journal").body.disabled, true);
  assert.equal(featureGate(readFeatureFlags({ FEATURE_JOURNAL: "1" }), "journal"), null);
});

test("FEATURE_CYCLE3D_SCHOOLS: chỉ nhận tên trường phái hợp lệ, bỏ trùng, báo tên lạ; ngưỡng cảnh báo mặc định khi giá trị sai", async () => {
  const { readCycle3dOps } = await import("../src/market/featureFlags.js");
  assert.deepEqual(readCycle3dOps({}), { schools: undefined, ignored: [], warnMs: 60_000, warnHeapMb: 350, phaSymbols: undefined, phaIgnored: [] });
  const o = readCycle3dOps({ FEATURE_CYCLE3D_SCHOOLS: "weinstein, cong0;cong0 elliot", CYCLE3D_WARN_MS: "90000", CYCLE3D_WARN_HEAP_MB: "-5" });
  assert.deepEqual(o.schools, ["weinstein", "cong0"]);
  assert.deepEqual(o.ignored, ["elliot"]);
  assert.equal(o.warnMs, 90_000);
  assert.equal(o.warnHeapMb, 350);
  assert.equal(readCycle3dOps({ FEATURE_CYCLE3D_SCHOOLS: "abc" }).schools, undefined);
});

test("FEATURE_CYCLE3D_PHA_SYMBOLS: danh sách mã bật dần, chữ thường được nâng, mã sai bị bỏ; rỗng hoặc toàn sai = mọi mã", async () => {
  const { readCycle3dOps } = await import("../src/market/featureFlags.js");
  const o = readCycle3dOps({ FEATURE_CYCLE3D_PHA_SYMBOLS: " fpt, HPG;vnm  F@T x" });
  assert.deepEqual([...o.phaSymbols].sort(), ["FPT", "HPG", "VNM"]);
  assert.deepEqual(o.phaIgnored, ["F@T", "X"]);
  assert.equal(readCycle3dOps({ FEATURE_CYCLE3D_PHA_SYMBOLS: "  " }).phaSymbols, undefined);
  assert.equal(readCycle3dOps({ FEATURE_CYCLE3D_PHA_SYMBOLS: "!!" }).phaSymbols, undefined);
});

test("bù job pha: chỉ Cổng 0 -> scanCong0 (như main); Cycle3D bật -> scanPhaseStack với asOf cũ nhất", async () => {
  const { phaseFollowUp } = await import("../src/market/featureFlags.js");
  const cong0 = { summary: async () => ({ asOf: "2026-12-11" }) };
  const cycle3d = { summary: async () => ({ asOf: "2026-12-10" }) };
  const main = phaseFollowUp({ features: { cong0: true, cycle3d: false }, cong0, cycle3d });
  assert.equal(main.name, "scanCong0");
  assert.equal(await main.asOf(), "2026-12-11");
  const both = phaseFollowUp({ features: { cong0: true, cycle3d: true }, cong0, cycle3d });
  assert.equal(both.name, "scanPhaseStack");
  assert.equal(await both.asOf(), "2026-12-10");
  const missing = phaseFollowUp({ features: { cong0: true, cycle3d: true }, cong0: { summary: async () => null }, cycle3d });
  assert.equal(await missing.asOf(), null);
  const c3dOnly = phaseFollowUp({ features: { cong0: false, cycle3d: true }, cong0: { summary: async () => null }, cycle3d });
  assert.equal(await c3dOnly.asOf(), "2026-12-10");
});

test("job + lịch theo công tắc: mặc định = scanCong0 15:50 như main; Cycle3D bật thì scanPhaseStack THAY scanCong0; tắt cả hai thì không có gì", async () => {
  const { phaseJobs } = await import("../src/market/featureFlags.js");
  const { CONG0_SCHEDULE } = await import("../src/market/cong0/cong0Service.js");
  const { CYCLE3D_SCHEDULE } = await import("../src/market/cycle3d/cycle3dService.js");
  const cong0 = { jobs: { scanCong0() {} } }, cycle3d = { jobs: { scanPhaseStack() {} } };
  const pick = (f) => phaseJobs({ features: f, cong0, cycle3d, cong0Schedule: CONG0_SCHEDULE, cycle3dSchedule: CYCLE3D_SCHEDULE });
  const main = pick(readFeatureFlags({}));
  assert.deepEqual(Object.keys(main.jobs), ["scanCong0"]);
  assert.deepEqual(main.schedule, [{ name: "scanCong0", at: "15:50", tradingDayOnly: true }]);
  const both = pick(readFeatureFlags({ FEATURE_CYCLE3D: "1" }));
  assert.deepEqual(Object.keys(both.jobs), ["scanPhaseStack"]);
  assert.deepEqual(both.schedule, [{ name: "scanPhaseStack", at: "15:50", tradingDayOnly: true }]);
  const off = pick(readFeatureFlags({ FEATURE_CONG0: "0" }));
  assert.deepEqual(off, { jobs: {}, schedule: [] });
});

test("chặn route: Cổng 0 mặc định cho qua (như main), FEATURE_CONG0=0 -> 404 disabled; Cycle3D mặc định 404 disabled", async () => {
  const { featureGate } = await import("../src/market/featureFlags.js");
  assert.equal(featureGate(readFeatureFlags({}), "cong0"), null);
  assert.equal(featureGate(undefined, "cong0"), null, "runtime cũ chưa có features -> như main");
  assert.deepEqual(featureGate(readFeatureFlags({ FEATURE_CONG0: "off" }), "cong0"), { status: 404, body: { error: "Cổng 0 đang tắt trên Gateway (FEATURE_CONG0=0).", disabled: true } });
  assert.equal(featureGate(readFeatureFlags({}), "cycle3d").status, 404);
  assert.equal(featureGate(readFeatureFlags({ FEATURE_CYCLE3D: "yes" }), "cycle3d"), null);
});

test("runtime.js và routes/market.js dùng đúng các hàm công tắc này (không tự viết lại điều kiện)", () => {
  const rt = fs.readFileSync(new URL("../src/market/runtime.js", import.meta.url), "utf8");
  const mk = fs.readFileSync(new URL("../src/routes/market.js", import.meta.url), "utf8");
  assert.match(rt, /phaseJobs\(\{ features, cong0, cycle3d/);
  assert.match(rt, /followUps: \[phaseFollowUp\(\{ features, cong0, cycle3d \}\)[,\]]/);
  // NG-v1: Nhóm cổ phiếu chỉ đăng ký job / lịch / bù phiên khi FEATURE_STOCK_GROUPS bật (tắt = y như main).
  assert.match(rt, /const stockGroups = features\.stockGroups \? createGroupService\(\{ service \}\) : null;/);
  assert.match(rt, /\.\.\.\(stockGroups \? GROUPS_SCHEDULE : \[\]\)/);
  assert.match(rt, /\.\.\.\(stockGroups \? \[\{ name: "buildStockGroups"/);
  // Radar A-r1: chỉ tạo dịch vụ khi FEATURE_SECTOR_RADAR bật; tắt -> afterBuild null (Top 20 y như main); route có cổng.
  assert.match(rt, /const sectorRadar = features\.sectorRadar \? createRadarService\(\{ service \}\) : null;/);
  // RISK-r1 G3: hook sau Top 20 nối qua chainAfterBuild (không hook -> null, chỉ Radar -> đúng sectorRadar.onAlphaBuilt; test quantRiskService).
  assert.match(rt, /afterBuild: chainAfterBuild\(\[\["radar", sectorRadar\?\.onAlphaBuilt\], \["quant-risk", quantRisk\?\.onAlphaBuilt\], \["quant-anom", quantAnomaly\?\.onAlphaBuilt\], \["quant-rank", quantRank\?\.onAlphaBuilt\], \["quant-anom2", quantAnom2\?\.onAlphaBuilt\], \["quant-risk2", quantRisk2\?\.onAlphaBuilt\]\]\)/);
  assert.match(rt, /const quantRisk = features\.quantRisk \? createRiskService\(\{ service \}\) : null;/);
  // ANOM-r2 / RISK-r2: chỉ tạo dịch vụ khi công tắc riêng bật; tắt -> null (Top 20 và r1 y như main); route có cổng.
  assert.match(rt, /const quantAnom2 = features\.quantAnom2 \? createAnom2Service\(\{ service \}\) : null;/);
  assert.match(rt, /const quantRisk2 = features\.quantRisk2 \? createRisk2Service\(\{ service \}\) : null;/);
  assert.equal((mk.match(/gated\(res, rt, "quantAnom2"\)/g) ?? []).length, 1);
  assert.equal((mk.match(/gated\(res, rt, "quantRisk2"\)/g) ?? []).length, 1);
  assert.equal((mk.match(/gated\(res, rt, "quantRisk"\)/g) ?? []).length, 2);
  assert.match(rt, /const quantAnomaly = features\.quantAnomaly \? createAnomService\(\{ service \}\) : null;/);
  assert.equal((mk.match(/gated\(res, rt, "quantAnomaly"\)/g) ?? []).length, 1);
  assert.match(rt, /const quantRank = features\.quantRank \? createRankService\(\{ service \}\) : null;/);
  assert.equal((mk.match(/gated\(res, rt, "quantRank"\)/g) ?? []).length, 1);
  assert.equal((mk.match(/gated\(res, rt, "sectorRadar"\)/g) ?? []).length, 1);
  assert.match(rt, /\.\.\.phaseSchedule/);
  assert.doesNotMatch(rt, /\.\.\.CONG0_SCHEDULE/);
  assert.equal((mk.match(/gated\(res, rt, "cong0"\)/g) ?? []).length, 2);
  assert.equal((mk.match(/gated\(res, rt, "cycle3d"\)/g) ?? []).length, 2);
  assert.match(mk, /router\.get\("\/features"/);
});

test("FEATURE_GENIE_CHAT_V2 / FEATURE_GENIE_VOICE: mặc định tắt (AI Thần đèn như main); chỉ 1/true/on/yes mới bật, độc lập nhau", () => {
  for (const v of ["1", "true", " on ", "YES"]) {
    assert.equal(readFeatureFlags({ FEATURE_GENIE_CHAT_V2: v }).genieChatV2, true, v);
    assert.equal(readFeatureFlags({ FEATURE_GENIE_VOICE: v }).genieVoice, true, v);
  }
  for (const v of ["0", "", "abc", undefined]) {
    assert.equal(readFeatureFlags({ FEATURE_GENIE_CHAT_V2: v }).genieChatV2, false, String(v));
    assert.equal(readFeatureFlags({ FEATURE_GENIE_VOICE: v }).genieVoice, false, String(v));
  }
  assert.equal(readFeatureFlags({ FEATURE_GENIE_CHAT_V2: "1" }).genieVoice, false);
  assert.equal(readFeatureFlags({ FEATURE_GENIE_VOICE: "1" }).genieChatV2, false);
});

test("FEATURE_GENIE_AURORA (T-197 Viên kính cực quang): mặc định tắt, chỉ 1/true/on/yes mới bật, không kéo theo cờ Thần đèn khác", () => {
  assert.equal(readFeatureFlags({}).genieAurora, false);
  for (const v of ["1", "true", " on ", "YES"]) assert.equal(readFeatureFlags({ FEATURE_GENIE_AURORA: v }).genieAurora, true, v);
  for (const v of ["0", "", "abc", undefined]) assert.equal(readFeatureFlags({ FEATURE_GENIE_AURORA: v }).genieAurora, false, String(v));
  const on = readFeatureFlags({ FEATURE_GENIE_AURORA: "1" });
  assert.equal(on.genieChatV2, false); assert.equal(on.genieVoice, false);
});

test("FEATURE_GENIE_TTS: mặc định tắt, chỉ bật bằng giá trị bật (T-198)", () => {
  assert.equal(readFeatureFlags({}).genieTts, false);
  for (const v of ["1", "true", " on ", "YES"]) assert.equal(readFeatureFlags({ FEATURE_GENIE_TTS: v }).genieTts, true, v);
  for (const v of ["0", "", "abc", undefined]) assert.equal(readFeatureFlags({ FEATURE_GENIE_TTS: v }).genieTts, false, String(v));
  assert.equal(featureGate({ genieTts: false }, "genieTts").status, 404);
  assert.equal(featureGate({ genieTts: true }, "genieTts"), null);
});

test("FEATURE_QMS_ROUTES: mặc định tắt, chỉ 1/true/on/yes bật, cổng 404 khi tắt", () => {
  assert.equal(readFeatureFlags({}).qmsRoutes, false);
  for (const v of ["1", "true", " on ", "YES"]) assert.equal(readFeatureFlags({ FEATURE_QMS_ROUTES: v }).qmsRoutes, true, v);
  for (const v of ["0", "", "abc", undefined]) assert.equal(readFeatureFlags({ FEATURE_QMS_ROUTES: v }).qmsRoutes, false, String(v));
  assert.equal(featureGate({ qmsRoutes: false }, "qmsRoutes").status, 404);
  assert.equal(featureGate({ qmsRoutes: true }, "qmsRoutes"), null);
});

test("FEATURE_TA_SETUP_LIBRARY (T-206): mặc định tắt; chỉ 1/true/on/yes mới bật; độc lập với cờ khác", () => {
  for (const v of ["1", "true", " on ", "YES"]) assert.equal(readFeatureFlags({ FEATURE_TA_SETUP_LIBRARY: v }).taSetupLibrary, true, v);
  for (const v of ["0", "", "off", "2", undefined]) assert.equal(readFeatureFlags({ FEATURE_TA_SETUP_LIBRARY: v }).taSetupLibrary, false, String(v));
  const on = readFeatureFlags({ FEATURE_TA_SETUP_LIBRARY: "1" });
  assert.equal(Object.entries(on).filter(([k, v]) => v !== FEATURE_DEFAULTS[k]).length, 1);
});
test("FEATURE_MTF_BASE_MAP: mặc định tắt, chỉ 1/true/on/yes mới bật, độc lập với mtf3PanelV2", () => {
  for (const v of ["1", "true", " on ", "YES"]) assert.equal(readFeatureFlags({ FEATURE_MTF_BASE_MAP: v }).mtfBaseMap, true, v);
  for (const v of ["0", "", "off", "2", undefined]) assert.equal(readFeatureFlags({ FEATURE_MTF_BASE_MAP: v }).mtfBaseMap, false, String(v));
  assert.equal(readFeatureFlags({ FEATURE_MTF3_PANEL_V2: "1" }).mtfBaseMap, false);
  assert.equal(readFeatureFlags({ FEATURE_MTF_BASE_STEPS: "1" }).mtfBaseSteps, true);
  assert.equal(readFeatureFlags({ FEATURE_MTF_BASE_MAP: "1" }).mtfBaseSteps, false, "bật Nền giá không tự bật thang 4 bước");
});

test("T-249: FEATURE_TA_DRAW_V2 mặc định tắt, chỉ giá trị bật rõ ràng mới bật", () => {
  for (const v of ["1", "true", " on "]) assert.equal(readFeatureFlags({ FEATURE_TA_DRAW_V2: v }).taDrawV2, true, v);
  for (const v of ["0", "", "2", undefined]) assert.equal(readFeatureFlags({ FEATURE_TA_DRAW_V2: v }).taDrawV2, false, String(v));
});
