// Pring Insight PI-1 (T-049, 18/12/2026, docs/pring/t049): chuỗi bối cảnh + dự báo mô hình kế tiếp + đồng thuận bộ lọc + OB gần giá.
// Chỉ tải khi Gateway bật FEATURE_PRING_INSIGHT (features.pringInsight === true); tắt -> không gọi mạng, khối không hiện.
// Dạng dữ liệu khớp backend/src/market/strategies/pring/insight.js, consensus.js, obContext.js.
import useSWR from "swr";
import { fetchMarketJson, isMarketGatewayEnabled } from "../services/marketDataClient";
import type { PringInsightShape } from "../lib/ta-command-center/chart/pringScene";

/** T-060 PI-3a: hình mô hình (chỉ khi Gateway bật FEATURE_PRING_INSIGHT_V2). Đang hình thành trước, rồi đã xác nhận (mới nhất trước). */
export interface InsightGeometry { dataAsOf: string; patterns: PringInsightShape[]; mainKey: string | null }

export type ChainKind = "BULL_CONFIRMED" | "BEAR_CONFIRMED" | "BULL_TRAP" | "BEAR_FAILED" | "TARGET1";
/** eligible = false: phiên dưới ngưỡng thanh khoản của nghiên cứu (validate.eligibility) — chỉ hiện, không vào bối cảnh/dự báo. */
export interface ChainEvent { date: string; kind: ChainKind; label: string | null; group: string | null; price: number | null; eligible?: boolean }
export interface InsightStat { n: number; excessPct?: number; restPct?: number; pf?: number; afterPct?: number; peerPct?: number; note: string }
export interface BearTrapCtx { date: string; daysAgo: number; lag: number; fast: boolean; sell: { date: string; label: string }; buy: { date: string; label: string; level: number | null }; stats: InsightStat }
export interface WhipsawCtx { date: string; daysAgo: number; steps: { kind: ChainKind | "BEAR_CONFIRMED"; date: string; label: string | null }[]; stats: InsightStat }
export interface BullTrapCtx { date: string; daysAgo: number; label: string | null; confirmDate: string | null; failLevel: number | null; breakoutLevel: number | null; closeNow: number | null; belowFailPct: number | null; recovered: boolean; stats: InsightStat }
export interface FormingCandidate { label: string; type: string; dir: "bull" | "bear"; group: string | null; levelNow: number | null; distancePct: number | null; apexBarsAhead: number | null; startDate: string; endDate: string }
export interface NextCat { cat: string; dir: "bull" | "bear"; group: string; p: number; base: number }
export interface NextForecast {
  from: { cat: string; date: string; label: string; barsAgo: number }; horizonLeft: number; sample: number;
  pBull: number; pBear: number; pNone: number; baseBull: number; baseBear: number; baseNone: number; top: NextCat[];
}
export interface ForecastModel { engine: string; horizon: number; dataTo: string; n: number; label: string; skill: { holdout: string; train: string; nTrain: number; nTest: number; brierSkill9: number; brierSkillDir: number; logLossGain: number } }
export interface ConsensusGroup { group: string; label: string; dir: "bull" | "bear" | "mixed"; votes: number; sources: string[]; items: { source: string; title: string; dir: string; timeframe: string; status: string | null }[] }
export interface Consensus { engine: string; label: string; bull: number; bear: number; mixed: number; net: number; votes: number; groups: ConsensusGroup[]; note: string }
export interface ObZoneNear { dir: "bull" | "bear"; date: string; top: number; bottom: number; touched: boolean; distancePct: number; p: number | null; prior: number | null; priorSource: string | null; history: { hold: number; broke: number } | null; matches: string[] }
export interface PringInsightDoc {
  symbol: string; engine: string; label: string; dataAsOf: string; priceBasis: string; eligibleNow?: boolean | null;
  context: { bearTrap: BearTrapCtx | null; whipsaw: WhipsawCtx | null; bullTrap: BullTrapCtx | null; chain: ChainEvent[] };
  forecast: { forming: FormingCandidate[]; next: NextForecast | null; model: ForecastModel };
  baseline: { excessPct: number; window: string };
  ob: { zones: ObZoneNear[]; verdict: { pass: boolean; skill: number | null; n: number | null } | null; ready: boolean; error?: string };
  consensus: Consensus | null;
  /** PI-2: độ rộng thị trường (null khi job chưa chạy). */
  breadth?: Breadth | null;
  /** PI-2: dự báo mô hình kế tiếp khung tuần (bảng PCF-1W); null khi chưa đủ nến tuần. */
  weekly?: WeeklyForecast | null;
  /** T-060 PI-3a: hình mô hình khung ngày (cờ v2). */
  geometry?: InsightGeometry;
  /** T-066 PR2: bản đồ mức giá MapItemV1 (cờ FEATURE_INSIGHT_MAP). Không có khi cờ tắt. */
  map?: { v: number; items: { id: string; tf: "D" | "W"; direction: "up" | "down" | "unclear"; evidence: { level: "unverified" | "engine-match"; note: string } }[] };
}
export interface BreadthDay { date: string; n: number; br: number; chg10: number | null }
export interface Breadth {
  engine: string; label: string; dataAsOf: string | null; br: number | null; chg10: number | null; n: number; state: "UP" | "DOWN" | null; stale?: boolean;
  days: BreadthDay[]; stats: { down: { excessPct: number; pf: number; note: string }; up: { excessPct: number; note: string }; prereg: string };
}
export interface WeeklyForecast { dataAsOf: string; partialDropped: boolean; forecast: { forming: FormingCandidate[]; next: NextForecast | null; model: ForecastModel }; backtest?: { forecasts: number; brierSkill9: number; brierSkillDir: number; note: string }; geometry?: InsightGeometry }

export function usePringInsight(symbol: string | null, enabled: boolean) {
  const key = enabled && symbol && isMarketGatewayEnabled() ? `pring-insight:${symbol.toUpperCase()}` : null;
  const { data, error, isLoading } = useSWR<PringInsightDoc>(key, () => fetchMarketJson<PringInsightDoc>(`/api/market/pring/insight/${encodeURIComponent(symbol!.toUpperCase())}`),
    { revalidateOnFocus: false, dedupingInterval: 2 * 60_000, shouldRetryOnError: false });
  return { data: data ?? null, error: error as Error | undefined, isLoading };
}

/** Mốc trên chart cho chuỗi bối cảnh (chỉ khi người dùng bật "Hiện trên chart"). */
export interface PringChartMarker { time: string; position: "aboveBar" | "belowBar"; color: string; shape: "arrowUp" | "arrowDown" | "circle" | "square"; text: string }
export function pringChainMarkers(doc: PringInsightDoc | null, colors: { bull: string; bear: string; warn: string; uv: string }): PringChartMarker[] {
  if (!doc) return [];
  const out: PringChartMarker[] = [];
  for (const e of doc.context.chain) {
    if (e.kind === "BULL_CONFIRMED") out.push({ time: e.date, position: "belowBar", color: colors.bull, shape: "arrowUp", text: "P↑" });
    else if (e.kind === "BEAR_CONFIRMED") out.push({ time: e.date, position: "aboveBar", color: colors.bear, shape: "arrowDown", text: "P↓" });
    else if (e.kind === "BULL_TRAP") out.push({ time: e.date, position: "aboveBar", color: colors.warn, shape: "square", text: "Bẫy tăng" });
    else if (e.kind === "BEAR_FAILED") out.push({ time: e.date, position: "belowBar", color: colors.uv, shape: "square", text: "Bán thất bại" });
    else if (e.kind === "TARGET1") out.push({ time: e.date, position: "aboveBar", color: colors.uv, shape: "circle", text: "T1" });
  }
  return out;
}
