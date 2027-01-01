// MTF v3 (30/10/2026) — đọc Gateway /api/market/structure3/:symbol: Ngày · Tuần · Tháng (không khung 1 giờ), MTF-v3-prereg.md.
import useSWR from "swr";
import { marketUrl } from "../services/marketDataClient";

export type Tf3 = "D" | "W" | "M";
export type RibbonPhase = "squeeze" | "expanding" | "extended" | "normal" | "na";
export interface RibbonSnapshot {
  tf: Tf3; date: string | null; bars: number;
  close: number | null; ema21: number | null; ema50: number | null; ema100: number | null; ma200: number | null;
  order: number | null; orderAge: number; width: number | null; widthPct: number | null; dev50: number | null; gap: number | null;
  slope: { e21: number | null; e50: number | null; e100: number | null; ma200: number | null };
  phase: RibbonPhase; over: number; lastExpand: { ago: number; dir: number } | null; inBand: boolean | null;
}
export interface RibbonContext { D: RibbonSnapshot; W: RibbonSnapshot; M: RibbonSnapshot; align: number; nested: "up" | "down" | null }
export interface RibbonLines { dates: string[]; ema21: (number | null)[]; ema50: (number | null)[]; ema100: (number | null)[]; ma200: (number | null)[] }
export type Stage4 = "S1" | "S2" | "S3" | "S4" | "NA";
export type DowState = "UP" | "UP_WEAK" | "BROKEN_UP" | "DOWN" | "DOWN_WEAK" | "BROKEN_DOWN" | "RANGE";
export type DowEvent = "CHOCH_UP" | "CHOCH_DOWN" | "BOS_UP" | "BOS_DOWN" | "BREAK_PROTECTED_LOW" | "BREAK_PULLBACK_HIGH";
export interface FrameSnapshot {
  tf: Tf3; date: string | null; dow: DowState; dowLabel: string;
  protectedLow: number | null; pullbackHigh: number | null; lastHigh: number | null; lastLow: number | null;
  lastEvent: { type: DowEvent; label: string; ago: number; date: string; close: number } | null;
  stage: Stage4; stageLabel: string; stageAge: number; templateScore: number; template: { key: string; ok: boolean | null; text: string }[];
}
export interface MtfTrigger { side: "L" | "S" | null; steps: { key: string; ok: boolean; text: string }[]; ago: number | null }
export interface Context3 { ribbon: RibbonContext; D: FrameSnapshot; W: FrameSnapshot; M: FrameSnapshot; trigger: MtfTrigger }
export interface FrameDraw {
  swings: { kind: "H" | "L"; date: string; price: number; confirmedDate: string }[];
  swingsMajor: { kind: "H" | "L"; date: string; price: number; confirmedDate: string }[];
  events: { date: string; type: DowEvent; label: string; close: number | null }[];
  segments: { stage: Stage4; from: string; to: string; bars: number }[];
}
export interface Structure3Doc {
  version: string; symbol: string; asOf: string; priceBasis: string | null;
  bars: Record<Tf3, number>;
  ribbon: { context: RibbonContext | null; lines: Record<Tf3, RibbonLines> };
  /** S2: Dow + giai đoạn + "chân dưới đổi theo chân trên". */
  structure?: { context: Context3 | null; frames: Record<Tf3, FrameDraw> };
  /** S3: hợp lưu Elliott Pro × dải EMA (error nếu engine Elliott không chạy được). */
  elliott?: Elliott3 | { error: string } | null;
  /** S4: nền giá Ngày / Tuần + mức hỗ trợ / kháng cự ba khung. */
  bases?: { D: Base3View | null; W: Base3View | null; levels: Level3View[] };
  /** S5: lớp quyết định (mô tả). */
  decision?: Decision3View;
  evidence: Evidence3;
}
export interface Elliott3 {
  day: { label: string; position: string; template: string | null; dir: "up" | "down" | null; provisional: boolean } | null;
  week: { label: string; position: string; template: string | null; dir: "up" | "down" | null; provisional: boolean } | null;
  relation: string; relationText: string; nested3: "up" | "down" | null;
  trigger: { price: number; text: string } | null;
  waveEnd: { wave: "2" | "4"; price: number; date: string | null; retrace: number | null; inFibZone: boolean | null; inEmaBand: boolean | null; band: [number, number] | null; bandName: string } | null;
  confluence: "strong" | "partial" | "none";
  invalidation: { price: number; side: "above" | "below"; reason: string } | null;
  stopAgreement: { elliott: number; dow: number; gapAtr: number } | null;
  targets: { label: string; price: number }[];
  /** Kịch bản đã bỏ vì giá phá mốc vô hiệu (chỉ có khi Gateway bật FEATURE_MTF_EW_ALIVE). */
  dead?: { frame: "day" | "week"; label: string; price: number; side: "above" | "below"; date: string }[];
}

const fetcher = async (url: string): Promise<Structure3Doc> => {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error || `Gateway trả HTTP ${r.status}`);
  return r.json();
};

/** Cấu trúc MTF v3 của một mã — làm mới 60 giây trong phiên (Gateway đệm 60 giây). */
/** `refreshMs`: chu kỳ làm mới (mặc định 60 giây như cũ; 0 = không làm mới, VD Bản tin ngoài giờ giao dịch). */
export function useStructure3(symbol: string | null, refreshMs = 60_000) {
  const key = symbol ? marketUrl(`/api/market/structure3/${encodeURIComponent(symbol.toUpperCase())}`) : null;
  const { data, error, isLoading } = useSWR<Structure3Doc>(key, fetcher, { refreshInterval: refreshMs, revalidateOnFocus: false, dedupingInterval: 30_000 });
  return { data, error: error as Error | undefined, isLoading };
}

export type BasePattern = "VCP" | "FLAT" | "CUP_HANDLE" | "DOUBLE_BOTTOM" | "TRIANGLE" | "RECTANGLE" | "GENERIC";
export interface Base3View {
  from: string; to: string; bars: number; weeks: number; leftHigh: number; low: number; lowDate: string; depthPct: number;
  contractions: { hiDate: string; hi: number; loDate: string; lo: number; depthPct: number }[];
  vcp: boolean; footprint: string; pivot: number; pivotDate: string; dryUp: number | null; dry: boolean; undercuts: string[]; vShape: boolean;
  valid: boolean; reasons: string[]; pattern: BasePattern; patternLabel: string; baseCount: number | null; breakout: { date: string; volRatio: number } | null;
}
export interface Level3View { price: number; lo: number; hi: number; strength: number; touches: number; frames: Tf3[]; role: "support" | "resistance"; flipped: boolean; lastTouch: string }
export type SetupKey = "pullback" | "breakout" | "expansion" | "reversal";
export type GateKey = "over" | "htfResistance" | "spent" | "againstWeek";
export interface Decision3View {
  setups: { key: SetupKey; label: string; on: boolean; why: string }[];
  gates: { key: GateKey; label: string; hit: boolean; detail: string | null }[];
  active: SetupKey | null; late: boolean;
  plan: { entry: number; stop: number; stopBasis: string; target1: number; target1Basis: string; target2: number | null; rr1: number; ok: boolean; trail: number | null } | null;
  state: "setup" | "blocked" | "wait"; headline: string;
}

export interface EvStat { n: number; nF?: number | null; nA?: number | null; mean: number | null; ci: [number, number] | null; p: number | null }
export interface Evidence3 {
  label: string; note: string; prereg?: string; ranAt?: string;
  verdicts?: Record<"H1" | "H2" | "H3" | "H4" | "H5" | "H6", "PASS" | "FAIL">;
  H?: Record<string, { verdict: "PASS" | "FAIL"; q: number | null; IS: EvStat | null; OOS: EvStat | null }>;
  stageTable?: Record<string, { IS: EvStat | null; OOS: EvStat | null }>;
  universe?: { symbols: number; delisted: number };
}
