// RISK-r2 — hằng số CHỐT (docs/quant-models/04_PREREG_RISK-r2.md). Chỉ là đăng ký: chưa có mã tính / dịch vụ. RISK-r1 không đổi.
// Đổi bất kỳ giá trị nào -> băm đổi -> test khoá băm báo lỗi -> phải viết RISK-r3.
import { createHash } from "node:crypto";

export const RISK2_ENGINE = "risk-r2-1.0.0";

export const RISK2 = Object.freeze({
  horizon: 20, drawdown: -0.1, epsilon: 1e-9, // D = 1 khi minClose/close − 1 <= drawdown + epsilon (sửa biên số thực của r1)
  maxLabelSpan: 25, // phiên thứ 20 của mã phải rơi trong 25 phiên lịch VN-Index
  ranker: Object.freeze({ feature: "lnPK22", alertFraction: 0.05, minAlerts: 1, tie: "ticker-asc", fit: "none" }), // không huấn luyện
  floor: 1e-4,
  universe: Object.freeze({ source: "riskDefs.PREREG.data (như r1)" }),
  competitors: Object.freeze({ E1: "xác suất D-LOGIT-1 của r1", E2: "RV22", E0: "toàn bộ mã cùng ngày", budget: "đúng k_t mã mỗi ngày" }),
  statement: Object.freeze({ kind: "lift-vs-same-day-average", round: 0.1, trailingSessions: 250, refreshSessions: 20, absoluteProbability: "forbidden" }),
});

export const RISK2_PREREG = Object.freeze({
  id: "RISK-r2", registered: "2026-12-22", nTrialsFloor: 20, devLooks: 9,
  phases: Object.freeze({
    dev: Object.freeze({ from: "2022-07-01", lastOutcome: "2024-12-31", note: "đã bị nhìn 9 lần: chỉ mô tả" }),
    oos: Object.freeze({ from: "2025-01-02", lastForecast: "2026-11-30", approvalEnv: "RISK_R2_OOS_APPROVED", notBefore: "2026-12-24T16:00+07:00", jointWith: "RISK-r1" }),
    forward: Object.freeze({ minSessions: 250 }),
  }),
  gates: Object.freeze({
    Q1: Object.freeze({ minLift: 1.5, liftLowerCi: 1.3 }),
    Q2: Object.freeze({ minLiftPerSegment: 1.3, minAlertsPerSegment: 700, segmentSessions: 125, shortTail: "merge-into-previous" }),
    Q3: Object.freeze({ versus: "E1", nonInferiorityPoints: -0.015, superiorityLowerCi: 0 }),
    Q4: Object.freeze({ minErrorRatio: 2 }),
    Q5: Object.freeze({ minAlertsPerSegment: 700, minClusters: 8, clusterSessions: 20 }),
  }),
  bootstrap: Object.freeze({ block: 20, reps: 2000, seed: 20261222, level: 0.95 }),
});

export const RISK2_PREREG_HASH = createHash("sha256").update(JSON.stringify({ RISK2_ENGINE, RISK2, RISK2_PREREG })).digest("hex").slice(0, 16);
export const RISK2_LABEL = "Mô tả, chưa kiểm định";
