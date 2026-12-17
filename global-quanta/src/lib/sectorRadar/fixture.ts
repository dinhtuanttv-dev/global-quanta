// Dữ liệu mẫu cho test giao diện Radar A-r1 (không dùng ở production).
import type { RadarRow, RadarSector, SectorRadarDoc } from "./types";

export function radarRow(over: Partial<RadarRow> & { ticker: string }): RadarRow {
  return {
    sector: "8300", sectorName: "Ngân hàng", avgValue60: 2e11, rank: 1,
    A1: 70, A0: 68, stock: 68, S: 76, L: 80, P: 60, C: 70, R: 62, qIn: 90, rankIn: 1, nIn: 10, trend: 5, U: 64,
    rsex20: 0.05, rsex63: 0.08, r20: 0.06, resRaw: 0.004, foreign20: 0.01, npAccel: 0.1,
    impact: null, leader: true, pillar: false, roles: ["Dẫn dắt ngành"], warns: [], m1Rank: 12, inBook: false,
    ...over,
  };
}

export function radarSector(over: Partial<RadarSector> & { code: string | null }): RadarSector {
  return { name: "Ngân hàng", n: 10, thin: false, S: 76, M: 80, B: 70, D: 78, rs20: 0.03, rs63: 0.05, b50: 60, dB: 5, rs20ex: 0.02, gap: 0.01, ...over };
}

export function radarDoc(rows: RadarRow[], sectors: RadarSector[]): SectorRadarDoc {
  const gate = { pass: false, mean: null, lo: null, hi: null };
  return {
    engine: "radar-a-1.0.0", prereg: "A-r1", hash: "302d03341bc6719e", label: "Mô tả, chưa kiểm định", dataAsOf: "2026-12-17", builtAt: "2026-12-17T09:20:00Z",
    universe: rows.length, context: { regime: "TÍCH LUỸ", breadth: 48, divergence20: 0.012, vni20: 0.02 },
    shares: { source: "VNDirect", fetchedAt: "2026-12-17", hose: 380 },
    sectors, rows,
    portfolio: { picks: rows.filter((r) => r.inBook).map((r) => r.ticker), since: "2026-12-17", candidate: rows.filter((r) => r.inBook).map((r) => r.ticker), cash: 0,
      excluded: [{ ticker: "ZZZ", reason: "sector" }], rebalancedToday: true, nextRebalanceIn: 0, rules: { size: 20, perSector: 3, maxPillars: 5, keepTop: 30, rebalance: 20 } },
    ledger: { prereg: "A-r1", hash: "302d03341bc6719e", startedAt: "2026-12-17", records: 1, matured: 0, pending: 1, verdict: "ĐANG GHI",
      gates: { G1: gate, G2: gate, G3: gate, G4: gate, G5: gate, G6: gate, G7: gate }, recent: [] },
    pit: { days: 1, since: "2026-12-17", icbChanges: 0 },
  };
}
