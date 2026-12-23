// ANOM-r2 — hằng số CHỐT (docs/quant-models/14_PREREG_ANOM-r2.md). Chỉ là đăng ký: chưa có mã tính điểm / dịch vụ. ANOM-r1 không đổi.
// Đổi bất kỳ giá trị nào -> băm đổi -> test khoá băm báo lỗi -> phải viết ANOM-r3.
import { createHash } from "node:crypto";

export const ANOM2_ENGINE = "anom-r2-1.0.0";

export const ANOM2 = Object.freeze({
  window: 60, minWindow: 40, madScale: 1.4826, // z bền y hệt ANOM-r1
  scoreMeasures: Object.freeze(["volume", "range", "excess"]), // volume, range: đuôi trên; excess: |z|. Khoảng trống mở cửa KHÔNG vào điểm
  upperOnly: Object.freeze(["volume", "range"]),
  score: "second-largest", // S2 = giá trị lớn thứ hai trong các z còn hợp lệ (đủ 3: lớn thứ 2; còn 2: nhỏ hơn; còn ≤ 1: không chấm)
  policy: Object.freeze({ minScore: 3, capPerDay: 4, tie: "ticker-asc" }),
  outcome: Object.freeze({ horizon: 5, k: 2 }), // y hệt ANOM-r1
  maxLabelSpan: 8,
  universe: Object.freeze({ minValue: 1e9, window: 20, minSessions: 120, maxGapDays: 10 }),
  competitors: Object.freeze({ C1: "z_volume giảm dần", C2: "điểm r1 (max 4 z) giảm dần", budget: "đúng số cảnh báo mỗi ngày của ANOM-r2" }),
});

export const ANOM2_PREREG = Object.freeze({
  id: "ANOM-r2", registered: "2026-12-22", nTrialsFloor: 25, devLooks: 9,
  phases: Object.freeze({
    dev: Object.freeze({ from: "2022-07-01", lastOutcome: "2024-12-31", note: "đã bị nhìn 9 lần: chỉ mô tả" }),
    oos: Object.freeze({ from: "2025-01-02", lastForecast: "2026-11-30", approvalEnv: "ANOM_R2_OOS_APPROVED", notBefore: "2026-12-24T16:00+07:00", jointWith: "ANOM-r1" }),
    forward: Object.freeze({ minSessions: 250 }),
  }),
  gates: Object.freeze({
    N1: Object.freeze({ liftLowerCi: 1.4 }),
    N2: Object.freeze({ versus: "C2", diffLowerCi: 0 }),
    N3: Object.freeze({ versus: "C1", nonInferiorityPoints: -0.03, superiorityLowerCi: 0 }),
    N4: Object.freeze({ minAlerts: 300, minClusters: 8, clusterSessions: 20 }),
    N5: Object.freeze({ minLiftPerHalf: 1.3, minAlertsPerHalf: 150 }),
  }),
  decision: Object.freeze({ passAllAndSuperior: "S2", passButNotSuperior: "volume", fail: "none" }),
  bootstrap: Object.freeze({ block: 20, reps: 2000, seed: 20261222, level: 0.95 }),
});

export const ANOM2_PREREG_HASH = createHash("sha256").update(JSON.stringify({ ANOM2_ENGINE, ANOM2, ANOM2_PREREG })).digest("hex").slice(0, 16);
export const ANOM2_LABEL = "Mô tả, chưa kiểm định";
