// Xếp hạng mã RANK-r1 — hằng số CHỐT (docs/quant-models/21_PREREG_RANK-r1.md). Kế hoạch 0 đồng, giai đoạn G4.
// Danh mục, phí, universe và cổng chép từ Radar A-r1 (radarDefs.js) để so được với nhau. Đổi giá trị -> băm đổi -> RANK-r2.
import { createHash } from "node:crypto";
import { PORTFOLIO as A_PORTFOLIO, RA } from "../radar/radarDefs.js";

export const RANK_ENGINE = "rank-r1-1.0.0";

export const RANK = Object.freeze({
  // universe như A-r1 (radarEngine.universeAt): GTGD TB 60 phiên ≥ 5 tỷ, ≥ 252 phiên lịch sử
  universe: Object.freeze({ minValue60: RA.minValue60, minHistory: RA.minHistory }),
  features: Object.freeze(["mom20", "mom63", "mom6_1", "ma50Gap", "lnRV22", "lnPK22", "valRatio", "hi52Gap", "sectorMom20", "anomScore"]),
  anomWindow: 60, // điểm bất thường rút gọn (G2, không có khoảng trống mở cửa): max z bền của ln GTGD, ln(H/L), |lợi suất − VN-Index|
  horizon: A_PORTFOLIO.horizon, // nhãn: lợi suất ce+1 -> ce+21 của mã > trung vị universe cùng ngày
  trainStride: 5, // ngày mẫu huấn luyện cách nhau 5 phiên
  purge: 21, embargo: 5, // mẫu huấn luyện: c + 21 + 5 < ce
  minTrainDates: 24, minTrainSamples: 2000,
  lambdas: Object.freeze([1, 10, 100]),
});

export const RANK_PORTFOLIO = Object.freeze({ ...A_PORTFOLIO, maxPillars: null });

export const RANK_PREREG = Object.freeze({
  id: "RANK-r1", registered: "2026-12-21", nTrials: 3,
  phases: Object.freeze({
    dev: Object.freeze({ lastOutcome: "2024-12-31" }),
    oos: Object.freeze({ from: "2025-01-02", approvalEnv: "RANK_R1_OOS_APPROVED", note: "phụ — 2025–2026 đã được A-r1 nhìn; sổ tiến là phán quyết chính" }),
    forward: Object.freeze({ minWindows: 24 }),
  }),
  select: "ic", // λ chọn theo IC trung bình (Spearman p với lợi suất 20 phiên) trên DEV
  gates: Object.freeze({
    G1: Object.freeze({ oosWindows: 20, forwardWindows: 24, minNames: 100 }),
    G2: Object.freeze({ lowerCi: 0 }), G3: Object.freeze({ lowerCi: 0 }), G4: Object.freeze({ beat: Object.freeze(["mom6_1"]) }),
    G5: Object.freeze({ dsrProb: 0.95 }), G6: Object.freeze({ maxTurnover: 0.3 }),
  }),
  bootstrap: Object.freeze({ block: 3, reps: 10000, seed: 20261221 }), placebo: Object.freeze({ paths: 200, seed: 20261221 }),
});

export const RANK_PREREG_HASH = createHash("sha256").update(JSON.stringify({ RANK_ENGINE, RANK, RANK_PORTFOLIO, RANK_PREREG })).digest("hex").slice(0, 16);
export const RANK_LABEL = "Mô tả, chưa kiểm định";
