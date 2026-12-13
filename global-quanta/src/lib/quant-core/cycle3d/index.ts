// @gq/quant-core · cycle3d v1.3 — mô hình chu kỳ 3D thống nhất (đặc tả: tài liệu v1.3, tích hợp: tài liệu tích hợp mục 10–11).
export * from "./core/contract";
export { CYCLE3D_CONFIG, CYCLE3D_BASE_CONFIG, CYCLE3D_SELECTED, CYCLE3D_RULE_VERSION, ENT_GRID, cycle3dConfigHash, validateSelected, withSelected, windowProbOf,
  type Cycle3DConfig, type SelectedFile, type SelectedValues } from "./core/config";
export { analyzeCycle3d, summaryRow, labelEvidence, cycle3dStatuses, ENSEMBLE_HYPS, type AnalyzeCycle3DInput, type Cycle3DRecord, type Cycle3DSummaryRow, type Cycle3DTrace } from "./analyze";
export { consensus, directionOnly, mergeByGroup, timeCycleDisagrees, applyBuyCap, maLechNhieu, validBallot } from "./ensemble/consensus";
export { pairKappas, groupsByKappa } from "./ensemble/redundancy";
export { timeCycleSeries, TIME_CYCLE_W1, TIME_CYCLE_D1 } from "./schools/timeCycleCore";
export { trajectory3d, type Trajectory, type TrajPoint } from "./trajectory";
// Kiểm định (validate/*) không xuất ở đây: chỉ script dev / tập khóa dùng, không vào bundle Gateway.
export { cycle3dHistory, cycle3dHistoryIter, consensusTone, consensusEvents, swingPivots, EVENT_COOLDOWN_W, type WeekState, type ConsensusTone, type ConsensusEvent, type SwingPivot } from "./history";
// Lớp cấu trúc (lõi v1.2: 11 pha con, vùng củng cố, kịch bản). Chỉ xuất phần giao diện và Gateway cần; đủ API nằm ở ./structure.
export { structureView, compactStructure, STRUCTURE_VERSION, STRUCTURE_EVIDENCE, type StructureView, type StructureWeek, type StructureZone, type StructureInput, type SubPhase as StructureSubPhase } from "./structure";
