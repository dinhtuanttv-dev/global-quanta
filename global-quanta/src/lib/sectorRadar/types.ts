// Radar dẫn dắt ngành A-r1 — kiểu dữ liệu của GET /api/market/sector-radar (backend/src/market/radar/radarService.js).
type N = number | null;

export interface RadarSector {
  code: string | null; name: string; n: number; thin: boolean;
  S: N; M: N; B: N; D: N; rs20: N; rs63: N; b50: N; dB: N; rs20ex: N; gap: N;
}

export interface RadarWarn { k: "foreign" | "npAccel" | "breadth" | "volume" | "narrow"; text: string }

export interface RadarRow {
  ticker: string; sector: string | null; sectorName: string; avgValue60: number; rank: number;
  A1: number; A0: number; stock: number; S: number; L: number; P: number; C: number; R: number;
  qIn: N; rankIn: number; nIn: number; trend: number; U: number;
  rsex20: N; rsex63: N; r20: N; resRaw: N; foreign20: N; npAccel: N;
  impact: { weight: N; rank: number; i1: N; i5: N; i20: N } | null;
  leader: boolean; pillar: boolean; roles: string[]; warns: RadarWarn[];
  m1Rank: number | null; inBook: boolean;
}

export interface RadarGate { pass: boolean; mean: N; lo: N; hi: N }

export interface SectorRadarDoc {
  engine: string; prereg: string; hash: string; label: string; dataAsOf: string; builtAt: string; universe: number;
  context: { regime: "TĂNG" | "TÍCH LUỸ" | "YẾU" | null; breadth: N; divergence20: N; vni20: N };
  shares: { source: string; fetchedAt: string | null; hose: number };
  sectors: RadarSector[];
  rows: RadarRow[];
  portfolio: {
    picks: string[]; since: string | null; candidate: string[]; cash: number;
    excluded: { ticker: string; reason: "sector" | "pillar" }[];
    rebalancedToday: boolean; nextRebalanceIn: number;
    rules: { size: number; perSector: number; maxPillars: number; keepTop: number; rebalance: number };
  };
  ledger: {
    prereg: string; hash: string; startedAt: string | null; records: number; matured: number; pending: number;
    verdict: "ĐẠT" | "KHÔNG ĐẠT" | "ĐANG GHI";
    gates: Record<"G1" | "G2" | "G3" | "G4" | "G5" | "G6" | "G7", RadarGate>;
    recent: { date: string; A1: N; A0: N; mom: N; M1: N; uni: N; placebo: N; toA1: N }[];
  };
  pit: { days: number; since: string | null; icbChanges: number };
}
