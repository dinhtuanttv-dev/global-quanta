// Nhóm cổ phiếu NG-v1 — kiểu dữ liệu của GET /api/market/groups (backend/src/market/groups/groupService.js).
export type GroupFamily = "index" | "cap" | "price" | "liquidity" | "exchange" | "leader" | "room";
export type GroupScope = "all" | "tradable";
export type Horizon = 5 | 20 | 65 | 130;
export type Quadrant = "LEADING" | "WEAKENING" | "IMPROVING" | "LAGGING";
type N = number | null;

export interface GroupRow {
  id: string; family: GroupFamily; label: string; n: number; thin: boolean;
  ret: Record<Horizon, N>; rs: Record<Horizon, N>;
  breadth: { ma50: N; ma200: N; nh52: number; nl52: number; window52: number; shortWindow: boolean; ceiling: number; floor: number };
  concentration: { nEff: N; top3Share: N; top3: string[]; rs20Ex3: N; leadershipGap: N };
  flow: { valueBn: N; valueShare: N; valueShare20: N; flowBreadth: N; flowGain: N; hhi: N };
  foreign: { netBn: N; net20Bn: N; netToValue20: N; persistence10: number; breadth: N };
  exit: { days10Bn: N; amihud: N; dealShare20: N };
  rrg: { quadrant: Quadrant; ratio: number; momentum: number; heading: N; velocity: N; tail: [string, number, number][] } | null;
  spark: [string, number][];
  leaders: { symbol: string; ret20: N; rs20: N }[];
  symbols: string[];
}
export interface HypothesisRow {
  id: string; name: string; rule: string; h: number; records: number; pending: number; windows: number;
  mean: N; tStat: N; hitRate: N; earliest: string; minWindows: number; status: string;
  dsr: { sr: number; sr0: number; deflated: number; prob: number; T: number } | null;
}
export interface StockGroupsDoc {
  engine: string; prereg: string; hash: string; evidence: string; asOf: string; generatedAt: string;
  families: { id: GroupFamily; label: string }[];
  scopes: Record<GroupScope, GroupRow[]>;
  picksToday: Record<string, string[] | null>;
  ledger: { prereg: string; hash: string; startedAt: string | null; totalRecords: number; hypotheses: HypothesisRow[] };
  quality: { sessions: number; firstDate: string; symbols: number; present: number; missingShares: number; sharesFetchedAt: string | null; banks: number;
    indexAsOf: string | null; indexFallback: boolean; indexArchive: number; indexErrors: string[]; benchDate: string; shortHistory: boolean };
}
