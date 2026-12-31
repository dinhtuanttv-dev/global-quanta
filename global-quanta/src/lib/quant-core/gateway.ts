// Điểm vào đóng gói quant-core cho Gateway (Node thuần, không biên dịch TS):
//   npm run bundle:gateway  ->  backend/src/market/vendor/quantCore.mjs (file sinh, có test chống lệch).
export { convergenceAt, clusterLevels, CONVERGENCE, CONVERGENCE_VERSION } from "./convergence";
export type { ConvergenceResultV2, ConvergenceComponent, ConvergenceZone, ConvergenceLevel } from "./convergence";
export { ENGINE_VERSION, WYCKOFF_DEFAULT_ENGINE } from "./index";
export { analyzeStructureMtf, analyzeTf as analyzeStructureTf, analyzeTfSeries as analyzeStructureTfSeries, closedHtfIndex, alignMatrix, recentBuy, patternStatusAt, minutesToH1, toWeekly, MTF_STRUCTURE_VERSION, STAGE_LABEL, STAGE_TEXT, PATTERN_NAME, PATTERN_CONTEXT_TEXT, SIGNAL_TEXT, rrNowAt as structureRrNowAt, VERDICT_DESCRIPTIVE, verdictLabel } from "./mtf";
export type { MtfStructure, TfAnalysis as StructureTfAnalysis, Annotation as StructureAnnotation, Scenario as StructureScenario } from "./mtf";
// EP2 (24/10/2026): Elliott Pro — cây sóng v3 + kịch bản có vòng đời cho sổ theo dõi trên Gateway.
export { buildWaveTree, WAVE_TREE_VERSION } from "./elliott/v3/waveTree";
export { scenariosFromTree, evaluateLifecycle, scoreLedger, randomWalkHitProb, EP2_PREREG, SCENARIO_ENGINE_VERSION, STATE_LABEL as EW_STATE_LABEL, TEMPLATE_TITLE as EW_TEMPLATE_TITLE } from "./elliott/v3/scenarios";
export type { EwScenario, ScenarioLifecycle, ScenarioState } from "./elliott/v3/scenarios";
// EW6 (03/12/2026): Elliott Pro v4 — ảnh chụp cách đếm ew-v4.2 hằng ngày, độ ổn định thật, sổ kịch bản ew-v4.
export { snapshotFromDaily, liveStability, scenarioOf as v4ScenarioOf, outcomeOf as v4OutcomeOf, scoreV4Ledger, EW6_PREREG, V4_LEDGER_VERSION } from "./elliott/v4/liveLedger";
export type { V4Snapshot, V4Scenario } from "./elliott/v4/liveLedger";
// Elliott Pro v5 (24/12/2026, docs/elliott-pro-v5): bản đồ cấu trúc sóng — thư viện cách đếm + lớp kịch bản ew-scn-1.0 + dải VN (sổ ew-scn-v5, MÔ TẢ).
export { buildElliottMap, scenariosForCount, scoreTwoBaselines, nextWaveSpec, waveSpec, positionPath, lenOf, empiricalBands, ELLIOTT_V5_VERSION, BANDS_V1_HASH } from "./elliott/v5";
export { BANDS_V1 } from "./elliott/v5/bandsV1";
// EW-51 (Elliott v5.1): gom kỳ + chấm bản khoá, dùng chung để web và Gateway ra cùng kết quả.
export * as study51 from "./elliott/v51/gateway";
export type { WaveCount, ElliottMap, CountScenario } from "./elliott/v5";
// MTF v3 (30/10/2026): cấu trúc Ngày · Tuần · Tháng — S1 dải EMA21/50/100 + MA200, S2 sóng / Dow / giai đoạn S1–S4, S3 hợp lưu Elliott × EMA, S4 nền giá / VCP + mức hỗ trợ–kháng cự, S5 lớp quyết định (mô tả).
export { MTF3_VERSION, ribbon3, contextAt as ribbonContextAt, compactRibbon3, ribbonSeries, analyze3 as analyzeMtf3, context3At, compactStructure3, elliott3, compactBases3, decisionAt as decision3At, buildStructure3, mtfTriggerAt as mtf3TriggerAt, baseAt as base3At } from "./mtf3";
// Nền giá · thang mua 4 bước (T-258): job 15:47 thêm b4 vào bản tóm tắt và ghi sổ sự kiện. MÔ TẢ.
export { buildSteps, stepRow, stepEvents, STEPS_VERSION } from "./base-map/steps";
// "Mẫu Wyckoff" (05/12/2026, docs/wyckoff-pro/30): tóm tắt Wyckoff Pro cho Bộ lọc Hợp lưu — THỬ NGHIỆM · MÔ TẢ, không vào điểm.
export { wyckoffProScreen, WY_SCREEN_ENGINE, WY_SCREEN_VERSION } from "./wyckoffPro/screen";
export type { WyScreen, WyScreenFrame, WyScreenMatch } from "./wyckoffPro/screen";
// OBP-r1 (05/12/2026, docs/smc-ob-probability/01): kết cục + xác suất GIỮ vùng của Order Block — MÔ TẢ tới khi OBP-r1 ĐẠT.
export { buildObRecords, baseRates, priorRate, obProbability, obOutcome, scoreObp, OBP_ENGINE, OBP_SPLIT, OBP_HP } from "./obProbability";
export type { ObRecord, ObOutcome, BaseRates, ObProbability, ObpVerdict } from "./obProbability";
// SM4b (05/12/2026, docs/smc-ob-probability/00 §3.4): "OB gần nhất" cho Bộ lọc Hợp lưu — MÔ TẢ, không vào điểm (OBP-r1 KHÔNG ĐẠT).
export { obNearScreen, OB_NEAR_VERSION } from "./obNear";
export type { ObNear } from "./obNear";

// Cổng 0 v0.4 (Bộ Lọc phần 1): pha W1 P0–P6, Granville v0.4, vùng điều chỉnh, đa khung Tháng · Tuần · Ngày. Chỉ mô tả trước Cổng 1.
export { analyzeCong0, CONG0_RULE_VERSION, CAU_HINH_V04 as CONG0_CONFIG, TUYEN_BO as CONG0_TUYEN_BO } from "./cong0/analyze";
export type { Cong0Analysis, Cong0Record, Cong0SummaryRow } from "./cong0/analyze";
// H-JOIN (Cổng 1): ánh xạ sổ market_signal_ledger -> tín hiệu phía mua của bộ lọc phần 2 (chỉ dùng khi chạy Cổng 1, không trong job).
export { part2FromLedger, filterOfSignal } from "./cong0/gate1/hjoin";
export { part1FromSummary, waitingForPattern } from "./cong0/join";

// Cycle3D v1.3 (12/12/2026, tài liệu tích hợp mục 11): năm trường phái × ba khung + đồng thuận khung W. MÔ TẢ tới khi H-ENS-* ĐẠT trên tập khóa.
// Gateway chỉ gọi khi FEATURE_CYCLE3D bật (backend/src/market/featureFlags.js).
export { analyzeCycle3d, summaryRow as cycle3dSummaryRow, cycle3dStatuses, trajectory3d, cycle3dHistory, cycle3dHistoryIter, CYCLE3D_RULE_VERSION, CYCLE3D_CONFIG, cycle3dConfigHash } from "./cycle3d";
export type { Cycle3DRecord, Cycle3DSummaryRow, Trajectory } from "./cycle3d";
export { structureView as cycle3dStructureView, STRUCTURE_VERSION as CYCLE3D_STRUCTURE_VERSION } from "./cycle3d";
export type { StructureView as Cycle3DStructureView } from "./cycle3d";
