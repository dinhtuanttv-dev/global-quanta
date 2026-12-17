// Radar dẫn dắt ngành A-r1 — hằng số CHỐT (docs/radar-a/00_DAC_TA.md, 01_PREREG_A-r1.md). Đổi bất kỳ giá trị nào trong
// RA / PREREG -> băm đổi -> test khoá băm báo lỗi -> phải viết A-r2.
import { createHash } from "node:crypto";

export const RADAR_ENGINE = "radar-a-1.0.0";

export const RA = Object.freeze({
  minValue60: 5e9, // cùng universe M1
  minHistory: 252,
  rsShort: 20, rsLong: 63,
  ma: 50, breadthLag: 20,
  sectorMin: 6, sectorAfterTop3Min: 3, topDrop: 3,
  persistWin: 20, persistQ: 75, persistSectorMin: 4,
  upWin: 20,
  resWin: 60, resMinDown: 10,
  wStock: 0.75, wSector: 0.25,
  leaderQ: 75, leaderPersist: 50,
  pillarTop: 10, narrowBreadth: 50,
  regimeUpBreadth: 55, regimeWeakBreadth: 35,
});

export const PORTFOLIO = Object.freeze({ size: 20, perSector: 3, maxPillars: 5, keepTop: 30, rebalance: 20, horizon: 20, costPerTurnover: 0.003 });

export const PREREG = Object.freeze({
  id: "A-r1", registered: "2026-12-17", nTrials: 2,
  variants: ["A0", "A1"],
  phases: { dev: { lastOutcome: "2024-12-31" }, oos: { from: "2025-01-02", approvalEnv: "RADAR_A_OOS_APPROVED" } },
  gates: {
    G1: { oosWindows: 20, forwardWindows: 24, minNames: 100 },
    G2: { lowerCi: 0 }, G3: { lowerCi: 0 }, G4: { beat: ["M1", "mom6_1"] },
    G5: { dsrProb: 0.95 }, G6: { maxTurnover: 0.3 }, G7: { lowerCi: 0, sectorLayerOnly: true },
  },
  bootstrap: { block: 3, reps: 10000, seed: 20261217 }, placebo: { paths: 200, seed: 20261217 },
});

export const RADAR_PREREG_HASH = createHash("sha256").update(JSON.stringify({ RADAR_ENGINE, RA, PORTFOLIO, PREREG })).digest("hex").slice(0, 16);

export const RADAR_KV = "radar:latest";
export const RADAR_LEDGER_KV = "radar:ledger";
export const RADAR_PIT_KV = "radar:pit";
export const RADAR_LABEL = "Mô tả, chưa kiểm định";

export const ROLE = Object.freeze({
  LEADER: "Dẫn dắt ngành",
  PILLAR: "Trụ",
  PILLAR_LEADER: "Trụ dẫn dắt",
  PILLAR_DRAG: "Trụ gây áp lực",
  NARROW_PULL: "Kéo chỉ số, ngành hẹp",
});
