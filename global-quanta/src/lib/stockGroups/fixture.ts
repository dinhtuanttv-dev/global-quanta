// Dữ liệu mẫu cho test Nhóm cổ phiếu (không dùng trong mã chạy thật).
import type { GroupRow, StockGroupsDoc } from "./types";

export function groupRow(over: Partial<GroupRow> & { id: string }): GroupRow {
  return {
    family: "liquidity", label: over.id, n: 20, thin: false,
    ret: { 5: 0.01, 20: 0.03, 65: 0.05, 130: 0.1 }, rs: { 5: 0.005, 20: 0.02, 65: 0.03, 130: 0.04 },
    breadth: { ma50: 0.65, ma200: 0.55, nh52: 4, nl52: 1, window52: 250, shortWindow: false, ceiling: 1, floor: 0 },
    concentration: { nEff: 8, top3Share: 0.35, top3: ["AAA", "BBB", "CCC"], rs20Ex3: 0.018, leadershipGap: 0.002 },
    flow: { valueBn: 900, valueShare: 0.05, valueShare20: 0.048, flowBreadth: 0.25, flowGain: 1.3, hhi: 0.1 },
    foreign: { netBn: 5, net20Bn: 120, netToValue20: 0.01, persistence10: 7, breadth: 0.55 },
    exit: { days10Bn: 1.2, amihud: 0.01, dealShare20: 0.05 },
    rrg: { quadrant: "LEADING", ratio: 101.2, momentum: 100.6, heading: 30, velocity: 0.4, tail: [] },
    spark: [["2026-12-01", 100], ["2026-12-08", 101], ["2026-12-15", 102.5]],
    leaders: [{ symbol: "AAA", ret20: 0.12, rs20: 0.1 }],
    symbols: ["AAA", "BBB", "CCC", "DDD"],
    ...over,
  };
}

export function groupsDoc(rows: GroupRow[]): StockGroupsDoc {
  return {
    engine: "groups-ng-1.0.0", prereg: "NG-r1", hash: "f689be4fe1f72a7e", evidence: "Mô tả, chưa kiểm định", asOf: "2026-12-17", generatedAt: "2026-12-17T09:05:00Z",
    families: [{ id: "cap", label: "Quy mô (ước tính)" }, { id: "liquidity", label: "Thanh khoản" }],
    scopes: { all: rows, tradable: rows.filter((r) => r.id !== "LIQ_0") },
    picksToday: { H1: ["LIQ_50"], H2: null, H3: null, H4: ["CAP_NHO"], H5: null, H6: ["LIQ_10"] },
    ledger: { prereg: "NG-r1", hash: "f689be4fe1f72a7e", startedAt: "2026-12-17", totalRecords: 3, hypotheses: [
      { id: "H1", name: "Quán tính nhóm", rule: "RS t−130→t−5", h: 20, records: 0, pending: 1, windows: 0, mean: null, tStat: null, hitRate: null, earliest: "2027-12-31", minWindows: 12, status: "ĐANG THEO DÕI", dsr: null },
    ] },
    quality: { sessions: 320, firstDate: "2025-09-03", symbols: 1600, present: 1580, missingShares: 40, sharesFetchedAt: "2026-12-17T09:50:00Z", banks: 27,
      indexAsOf: "2026-12-17", indexFallback: false, indexArchive: 1, indexErrors: [], benchDate: "2026-12-17", shortHistory: false },
  };
}
