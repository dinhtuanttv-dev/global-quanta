// Mô hình rủi ro RISK-r1 — hằng số CHỐT (docs/quant-models/01_PREREG_RISK-r1.md). Đổi bất kỳ giá trị nào trong
// RISK / FEATURES / CONFIGS / WALK / PREREG -> băm đổi -> test khoá băm báo lỗi -> phải viết RISK-r2.
// Kế hoạch "0 đồng: mô hình định lượng làm công cụ cho AI Thần đèn", giai đoạn G0. Chỉ hằng số, không chạy gì.
import { createHash } from "node:crypto";

export const RISK_ENGINE = "risk-r1-1.0.0";

export const RISK = Object.freeze({
  horizon: 20, // kỳ hạn nhãn (phiên của chính mã)
  maxLabelSpan: 25, // phiên thứ 20 của mã phải rơi trong 25 phiên lịch VN-Index, nếu không thì bỏ mẫu (mã tạm ngừng giữa chừng)
  drawdown: -0.1, // nhãn D: min(close t+1..t+20)/close t − 1 ≤ −10%
  rvWindows: Object.freeze([1, 5, 22]),
  pkWindows: Object.freeze([5, 22]),
  valueShort: 5, valueLong: 60,
  ewmaLambda: 0.94, ewmaInit: 22,
  rvFloor: 1e-4, // sàn cho log RV (phiên đứng giá)
  varFloor: 1e-8, // mẫu có RV20f² nhỏ hơn bị bỏ khỏi QLIKE (đứng giá cả 20 phiên)
  regime: Object.freeze({ maShort: 20, maLong: 50, slopeLag: 10 }), // classifyRegime của research/regime.js trên VN-Index
  universe: Object.freeze({ minValue: 1e9, window: 20, minSessions: 120, maxGapDays: 10 }), // research/universeAt.js
  minHistory: 61, // đủ 60 phiên GTGD + 1 lợi suất
  annualize: 250,
  logBias: "exp(2ŷ + 2s²)", // HAR / HAR-X dự báo ln RV20f; phương sai = exp(2ŷ + 2s²), s² = phương sai phần dư huấn luyện
});

// Thứ tự cột của ma trận đặc trưng (HAR-X dùng cả 9, HAR dùng 3 cột đầu).
export const FEATURES = Object.freeze(["lnRV1", "lnRV5", "lnRV22", "lnPK5", "lnPK22", "lnVniRV22", "lnValRatio", "regUp", "regDown"]);
export const HAR_FEATURES = Object.freeze(["lnRV1", "lnRV5", "lnRV22"]);

// Toàn bộ cấu hình được thử (nTrials = 11). Không thêm cấu hình nào ngoài danh sách này.
export const CONFIGS = Object.freeze([
  Object.freeze({ id: "V-RV22", target: "V", model: "rv22", role: "benchmark" }),
  Object.freeze({ id: "V-EWMA", target: "V", model: "ewma", role: "benchmark" }),
  Object.freeze({ id: "V-HAR", target: "V", model: "har", role: "benchmark" }),
  Object.freeze({ id: "V-HARX-0.1", target: "V", model: "harx", lambda: 0.1, role: "candidate" }),
  Object.freeze({ id: "V-HARX-1", target: "V", model: "harx", lambda: 1, role: "candidate" }),
  Object.freeze({ id: "V-HARX-10", target: "V", model: "harx", lambda: 10, role: "candidate" }),
  Object.freeze({ id: "V-HARX-100", target: "V", model: "harx", lambda: 100, role: "candidate" }),
  Object.freeze({ id: "D-BASE", target: "D", model: "base", role: "benchmark" }),
  Object.freeze({ id: "D-LOGIT-1", target: "D", model: "logit", lambda: 1, role: "candidate" }),
  Object.freeze({ id: "D-LOGIT-10", target: "D", model: "logit", lambda: 10, role: "candidate" }),
  Object.freeze({ id: "D-LOGIT-100", target: "D", model: "logit", lambda: 100, role: "candidate" }),
]);

export const WALK = Object.freeze({
  refit: 20, // huấn luyện lại mỗi 20 phiên lịch
  purge: 20, embargo: 5, // mẫu huấn luyện: c_mẫu + 20 + 5 < c_huấn_luyện
  anchor: "2022-07-01", // lưới huấn luyện bắt đầu ở phiên lịch đầu tiên ≥ ngày này, rồi mỗi 20 phiên (DEV và OOS dùng chung lưới)
  minTrainDates: 60, minTrainSamples: 3000,
  maxTrainSamples: 120000, // quá trần thì lấy đều theo thứ tự (ngày, mã)
  calibFrac: 0.2, // D: logistic trên 80% ngày đầu của tập huấn luyện, isotonic trên 20% ngày sau (có purge 20)
  conformal: Object.freeze({ alpha: 0.2, lookbackDates: 250, minResiduals: 2000 }), // phần dư thật của các dự báo đã đủ nhãn trước đó
});

export const PREREG = Object.freeze({
  id: "RISK-r1", registered: "2026-12-21", nTrials: 11,
  data: Object.freeze({ route: "/api/market/ta-series", range: "5y", priceBasis: "ADJUSTED_CUMULATIVE", index: "VNINDEX", dropPartial: true }),
  phases: Object.freeze({
    dev: Object.freeze({ from: "2022-07-01", lastOutcome: "2024-12-31" }),
    oos: Object.freeze({ from: "2025-01-02", lastForecast: "2026-11-30", approvalEnv: "RISK_R1_OOS_APPROVED" }),
    forward: Object.freeze({ minSessions: 60 }),
  }),
  select: Object.freeze({ V: "qlike", D: "brier" }), // chọn λ trên DEV, chỉ một lần
  gates: Object.freeze({
    // DM: phương sai dài hạn nhân chữ nhật độ trễ h − 1 = 19 (Diebold–Mariano 1995) + hiệu chỉnh mẫu nhỏ Harvey–Leybourne–Newbold;
    // phương sai ≤ 0 thì dùng Newey–West Bartlett độ trễ 20. Lý do: mô phỏng (test quantRiskModels) cho thấy chỉ Bartlett 20 bác bỏ ~11% ở n = 500.
    V1: Object.freeze({ beat: Object.freeze(["V-HAR", "V-EWMA", "V-RV22"]), dmAlpha: 0.05, dmKernel: "rect", dmLag: 19, hln: true, nwLag: 20 }),
    V2: Object.freeze({ target: 0.8, lo: 0.76, hi: 0.84 }),
    D1: Object.freeze({ bssLowerCi: 0, maxEce: 0.03, minAuc: 0.55, minSamples: 1000, eceBins: 10 }),
  }),
  bootstrap: Object.freeze({ block: 20, reps: 2000, seed: 20261221 }),
});

export const RISK_PREREG_HASH = createHash("sha256").update(JSON.stringify({ RISK_ENGINE, RISK, FEATURES, HAR_FEATURES, CONFIGS, WALK, PREREG })).digest("hex").slice(0, 16);

export const RISK_LABEL = "Mô tả, chưa kiểm định";
export const RISK_LABEL_PASS = "Có bằng chứng (RISK-r1 đạt OOS và sổ tiến)";
