import type { OhlcvBar } from "../../types";
import type { PriceBasis } from "../../../../hooks/useTaSeries";
import type {
  Base3View,
  DowEvent,
  Stage4,
  Structure3Doc,
  Tf3,
} from "../../../../hooks/useStructure3";
import type { P3, Scene } from "../../../kqkd/canvas3d";
import type { Analysis3 } from "../../../quant-core/mtf3/frame";

export type Mtf3SpaceMode = "tunnel" | "vcp" | "trajectory";

export type TunnelLayerKey =
  | "ribbon"
  | "stage"
  | "base"
  | "levels"
  | "dow"
  | "swings"
  | "elliott";

// OhlcvBar của repo hiện chưa khai báo partial.
// Mở rộng cục bộ, giữ nguyên khả năng nhận readonly OhlcvBar[].
export type SpaceBar = OhlcvBar & {
  partial?: boolean;
};

export interface Mtf3SpaceInput {
  doc: Structure3Doc;
  dailyBars?: readonly SpaceBar[];
  dailyPriceBasis?: PriceBasis | null;
  replayDate?: string | null;
  mode: Mtf3SpaceMode;
}

export interface Mtf3SpaceOpts {
  range: 63 | 126 | 252 | 500;
  yMode: "index100" | "dev50Atr" | "templateScore";
  frames: Record<Tf3, boolean>;
  layers: Record<TunnelLayerKey, boolean>;
  vcpTf: "D" | "W";
  slopeWindow: "1m" | "5m";
  showBookBand: boolean;
  showClimax: boolean;
}

export interface SpaceHitTarget {
  id: string;
  date: string;
  tf: Tf3;
  confirmedDate?: string;
  radius: number;
  title: string;
  lines: string[];
  jumpable: boolean;
}

export interface SpaceOverlaySegment {
  from: P3;
  to: P3;
  color: string;
  width: number;
  dash?: number[];
}

export interface SpaceOverlayRing {
  id: string;
  p: P3;
  r: number;
  stroke: string;
  fill?: string;
  label?: string;
  shape?: "diamond" | "arrow";
}

export interface SpaceStatus {
  degraded: boolean;
  degradedReason: string | null;
  asOfUsed: string | null;
  basisMismatch: boolean;
  partialBarDropped: boolean;
  notices: string[];
}

export interface PreparedBars extends SpaceStatus {
  closedBars: SpaceBar[];
  snapshot: Structure3Doc | null;
  replaying: boolean;
}

export interface SpaceSource extends PreparedBars {
  a: Analysis3 | null;
  end: Record<Tf3, number>;
}

export interface Mtf3SpaceScene {
  mode: Mtf3SpaceMode;
  scene: Scene;
  overlay: {
    segments: SpaceOverlaySegment[];
    rings: SpaceOverlayRing[];
  };
  hitTargets: Record<string, SpaceHitTarget>;
  meta: SpaceStatus & {
    missingMa200: Tf3[];
    validationLabel: string;
    engineVersion: string;
    validationNote: string;
    emptyReason: string | null;
  };
  table: TunnelTableData | VcpTableData | TrajectoryTableData;
}

export interface TunnelTableData {
  kind: "tunnel";
  firstDate: string;
  firstCloseD: number | null;
  align: number | null;
  nested: "up" | "down" | null;
  // Khi thiếu firstCloseD, không tự lấy EMA làm gốc 100.
  yMode: "index100" | "dev50Atr" | "price";
  rows: {
    tf: Tf3;
    bars: number;
    close: number | null;
    index100: number | null;
    stage: Stage4;
    stageAge: number;
    dowLabel: string;
    order: number | null;
    templateScore: number;
    templateTotal: number;
    ma200Missing: boolean;
    lastEvent: {
      type: DowEvent;
      date: string;
      label: string;
    } | null;
    protectedLow: number | null;
  }[];
  bases: {
    tf: "D" | "W";
    footprint: string;
    valid: boolean;
    baseCount: number | null;
  }[];
  levelCount: number;
}

export interface VcpPoint {
  date: string;
  close: number;
  low: number;
  closePct: number;
  volRatio: number | null;
  partial: boolean;
  undercut: boolean;
  maxDown: boolean;
  highVolDown: boolean;
  bigDemand: boolean;
}

export interface VcpTableData {
  kind: "vcp";
  tf: "D" | "W";
  available: boolean;
  footprint: string | null;
  patternLabel: string | null;
  bars: number;
  depthPct: number | null;
  dryUp: number | null;
  vcpEngine: boolean;
  vShape: boolean;
  valid: boolean;
  baseCount: number | null;
  undercutCount: number;
  hasVolume: boolean;
  warnings: string[];
  h3Label: string;
  pivot: number | null;
  breakout: Base3View["breakout"];
  points: VcpPoint[];
  arcs: (Base3View["contractions"][number] & {
    label: string;
    ratioToPrev: number | null;
    meetsBookHalf: boolean | null;
    meetsEngine: boolean | null;
  })[];
}

export interface TrajectoryPoint {
  date: string;
  stage: Stage4;
  stageAge: number;
  pos52: number | null;
  dev200Atr: number | null;
  slope1m: number | null;
  slope5m: number | null;
  score: number;
  partialWindow: boolean;
}

export interface TrajectoryTableData {
  kind: "trajectory";
  available: boolean;
  windowUsed: number;
  partialWindow: boolean;
  missingRsNote: true;
  current: (TrajectoryPoint & {
    checks: {
      key: string;
      ok: boolean | null;
      text: string;
    }[];
  }) | null;
  recentRows: TrajectoryPoint[];
  thresholds: {
    x6: number;
    x7: number;
  } | null;
}
