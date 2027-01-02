// Smart Note v2 (28/11/2026) — mô hình mà các bộ lọc tab Kỹ thuật đang phát hiện cho một mã (Gateway /api/market/pattern-notes/:symbol)
// + tóm tắt AI 3 câu bằng Gemini trên Gateway (Q4). Chỉ đọc kết quả bộ lọc; dạng dữ liệu khớp backend/src/market/strategies/patternNotes.js.
import useSWR from "swr";
import { fetchMarketJson, isMarketGatewayEnabled, MarketApiError } from "../services/marketDataClient";
import { getAccessToken } from "../services/api";
import type { CupGeometry } from "../lib/ta-command-center/cupHandle/cupGeometry";
import type { IhsGeometry } from "../lib/ta-command-center/ihs/ihsTypes";
import { renameNoteLevels } from "../lib/ta-command-center/patternNotes/levelLabels";

export type NoteSource = "patterns" | "camslim" | "ihs" | "base-breakout" | "sepa" | "convergence";
export interface NotePoint { label: string; date: string; price: number; /** T-333: chạm biên (Gateway FEATURE_PATTERN_TOUCH). */ touch?: boolean }
export interface NoteLine { label: string; a: { date: string; price: number }; b: { date: string; price: number } }
export interface NoteZone { label: string; from: string; to: string | null; low: number; high: number }
export interface NoteLevel { label: string; kind: "pivot" | "stop" | "target" | "entry" | "invalid" | "ref"; price: number }
export interface NoteRatio { label: string; value: number; unit: string; norm: string | null; ok: boolean | null }
export interface NoteModel {
  id: string; source: NoteSource; sourceLabel: string; template: string; title: string; family: string | null; timeframe: "D" | "W";
  dir: "bull" | "bear"; status: string | null; statusLabel: string; score: number | null; window: { from: string; to: string };
  points: NotePoint[]; lines: NoteLine[]; zones: NoteZone[]; levels: NoteLevel[]; ratios: NoteRatio[];
  checks: { label: string; ok: boolean | null; info?: boolean }[]; plan: { entry: number | null; stop: number | null; target: number | null; rr: number | null } | null;
  footprint?: string | null; evidence: string | null;
  /** CAN SLIM v2 (CH3): hình học cốc tay cầm đầy đủ để vẽ lên chart. */
  cup?: CupGeometry;
  /** Vai đầu vai ngược (ihs-1.0.0, chỉ khi Gateway bật FEATURE_IHS): hình học đầy đủ để vẽ lên chart như bảng IHS. */
  ihs?: IhsGeometry;
  /** SN5-A: false = các điểm KHÔNG nối thành đường gấp khúc (VD VCP: mỗi nhịp là một đoạn riêng trong `lines`). Mặc định nối. */
  connect?: boolean;
  /** SN5-A: ngày quét của nguồn, cơ sở giá của dòng kết quả, và cờ "cũ hơn phiên dữ liệu của chart". */
  asOf?: string | null; priceBasis?: string | null; stale?: boolean;
  /** T-236 PR C (Gateway FEATURE_TA_BRIEF_LEVELS, chỉ Pattern Scanner): mức Pring engine đã tính mà `levels` không mang. */
  pring?: PringExtra;
  /** T-237 F3 (Gateway): cảnh báo của engine và cờ nến tuần chưa trọn. */
  warnings?: string[];
  partialWeek?: boolean;
  /** T-237: biên đối diện hiện tại (mô hình đang hình thành); ngày + lý do thất bại. */
  borderOpposite?: number;
  failure?: { date: string; reason: string | null };
}
export interface PringExtra {
  levelAtBreakout: number | null; levelNow: number | null; breakoutDate: string | null; breakoutClose: number | null;
  failLevel: number | null; invalidation: number | null; pullbackDate: string | null; pctFromBreakout: number | null;
}
/** Nến gọn [ngày, mở, cao, thấp, đóng, KL] (khung tuần thêm ngày đầu tuần). */
export type NoteBar = [string, number, number, number, number, number, string?];
export interface PatternNotesDoc {
  symbol: string; engine: string; dataAsOf: string | null; priceBasis: string | null;
  hits: { source: NoteSource; label: string; count: number }[]; models: NoteModel[];
  bars: { daily: NoteBar[]; weekly: NoteBar[] }; disclaimer: string;
  /** T-237 (FEATURE_SN_V4): mô hình vừa thất bại nhưng bị mô hình mới hơn che. */
  recentEnded?: { type: string; label: string; timeframe: "D" | "W"; dir: "bull" | "bear"; startDate: string; endDate: string; failDate: string | null }[];
  /** SN5-A: nguồn bị bỏ qua vì dữ liệu quét không đọc được. */
  warnings?: string[];
}

export function usePatternNotes(symbol: string | null) {
  const key = symbol && isMarketGatewayEnabled() ? `pattern-notes:${symbol.toUpperCase()}` : null;
  const { data, error, isLoading } = useSWR<PatternNotesDoc>(key, async () => renameNoteLevels(await fetchMarketJson<PatternNotesDoc>(`/api/market/pattern-notes/${encodeURIComponent(symbol!.toUpperCase())}`)), // T-237 F4: tên mức phá vỡ
    { revalidateOnFocus: false, dedupingInterval: 2 * 60_000 });
  return { data: data ?? null, error: error as Error | undefined, isLoading };
}

export interface ExplainResult {
  symbol: string; ids: string[]; sentences: string[]; dropped: { banned: number; numbers: number };
  model: string | null; dataAsOf: string | null; at: string; label: string; cached?: boolean;
}
/** T-233 R4 (FEATURE_SN_V3): AI diễn giải ≤ 3 mô hình đứng đầu. Chỉ gửi id — Gateway tự dựng dữ kiện, kiểm số, chặn cụm cấm. */
export async function explainPatternModels(symbol: string, ids: string[]): Promise<ExplainResult> {
  if (!isMarketGatewayEnabled()) throw new Error("Chưa kết nối Gateway.");
  const token = await getAccessToken().catch(() => null);
  if (!token) throw new Error("Đăng nhập để dùng AI diễn giải.");
  try {
    return await fetchMarketJson<ExplainResult>(`/api/market/pattern-notes/${encodeURIComponent(symbol.toUpperCase())}/explain`, {},
      { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ ids: ids.slice(0, 3) }) });
  } catch (e) {
    if (e instanceof MarketApiError && e.status === 401) throw new Error("Phiên đăng nhập hết hạn — đăng nhập lại để dùng AI diễn giải.");
    throw e;
  }
}

export interface NarrateResult { sentences: string[]; model: string; dataAsOf: string | null; at: string; cached?: boolean }
/** Tóm tắt 3 câu bằng AI trên Gateway (cần đăng nhập). `facts` = dữ kiện đã tính phía giao diện (Wyckoff / SMC / VSA / động lượng). */
export async function narratePatternNotes(symbol: string, facts: string[]): Promise<NarrateResult> {
  if (!isMarketGatewayEnabled()) throw new Error("Chưa kết nối Gateway.");
  const token = await getAccessToken().catch(() => null);
  if (!token) throw new Error("Đăng nhập để dùng tóm tắt AI.");
  try {
    return await fetchMarketJson<NarrateResult>(`/api/market/pattern-notes/${encodeURIComponent(symbol.toUpperCase())}/narrate`, {},
      { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ facts }) });
  } catch (e) {
    if (e instanceof MarketApiError && e.status === 401) throw new Error("Phiên đăng nhập hết hạn — đăng nhập lại để dùng tóm tắt AI.");
    throw e;
  }
}
