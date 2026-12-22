// Phát hiện bất thường ANOM-r1 — hằng số CHỐT (docs/quant-models/11_PREREG_ANOM-r1.md). Kế hoạch 0 đồng, giai đoạn G2.
// Đổi bất kỳ giá trị nào -> băm đổi -> test khoá băm báo lỗi -> phải viết ANOM-r2.
import { createHash } from "node:crypto";

export const ANOM_ENGINE = "anom-r1-1.0.0";

export const ANOM = Object.freeze({
  window: 60, // trung vị + MAD của 60 phiên TRƯỚC t của chính mã
  minWindow: 40, // cần ≥ 40 giá trị hợp lệ trong 60 phiên cho mỗi thước đo
  madScale: 1.4826, // MAD -> độ lệch chuẩn khi phân phối chuẩn
  measures: Object.freeze(["volume", "range", "gap", "excess"]), // ln KL, ln(H/L), |ln(O_t/C_{t−1})|, r_t − r_VNI,t
  upperOnly: Object.freeze(["volume", "range", "gap"]), // chỉ đuôi trên; excess lấy |z|
  threshold: 4, // cờ khi điểm = max z ≥ 4
  baseline: Object.freeze({ measure: "volume", threshold: 4 }), // mốc so sánh: chỉ khối lượng (thay Stealth 5/20, xem prereg §6)
  outcome: Object.freeze({ horizon: 5, k: 2 }), // có phiên t+1..t+5 với |r − r_VNI| > 2σ, σ = độ lệch chuẩn excess 60 phiên trước t
  maxLabelSpan: 8, // phiên t+5 của mã phải rơi trong 8 phiên lịch
  universe: Object.freeze({ minValue: 1e9, window: 20, minSessions: 120, maxGapDays: 10 }),
});

export const ANOM_PREREG = Object.freeze({
  id: "ANOM-r1", registered: "2026-12-21", nTrials: 1,
  phases: Object.freeze({
    dev: Object.freeze({ from: "2022-07-01", lastOutcome: "2024-12-31" }),
    oos: Object.freeze({ from: "2025-01-02", lastForecast: "2026-11-30", approvalEnv: "ANOM_R1_OOS_APPROVED" }),
    forward: Object.freeze({ minSessions: 60 }),
  }),
  gates: Object.freeze({
    A1: Object.freeze({ minRatio: 1.3, wilsonZ: 1.96, minFlags: 300, minClusters: 8, clusterSessions: 20, beatBaseline: true, ratioLowerCi: 1 }),
  }),
  bootstrap: Object.freeze({ block: 20, reps: 2000, seed: 20261221 }),
});

export const ANOM_PREREG_HASH = createHash("sha256").update(JSON.stringify({ ANOM_ENGINE, ANOM, ANOM_PREREG })).digest("hex").slice(0, 16);
export const ANOM_LABEL = "Mô tả, chưa kiểm định";
