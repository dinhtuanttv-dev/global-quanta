// @gq/quant-core · cycle3d v1.3 — mô hình chu kỳ 3D thống nhất (đặc tả: tài liệu v1.3, tích hợp: tài liệu tích hợp mục 10–11).
export * from "./core/contract";
export { CYCLE3D_CONFIG, CYCLE3D_RULE_VERSION, cycle3dConfigHash, type Cycle3DConfig } from "./core/config";
export { analyzeCycle3d, summaryRow, ENSEMBLE_HYPS, type AnalyzeCycle3DInput, type Cycle3DRecord, type Cycle3DSummaryRow } from "./analyze";
export { consensus, mergeByGroup, timeCycleDisagrees, applyBuyCap, maLechNhieu, validBallot } from "./ensemble/consensus";
export { pairKappas, groupsByKappa } from "./ensemble/redundancy";
export { timeCycleSeries, TIME_CYCLE_W1, TIME_CYCLE_D1 } from "./schools/timeCycleCore";
