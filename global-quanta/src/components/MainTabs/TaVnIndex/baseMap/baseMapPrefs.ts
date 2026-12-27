// Phần thuần của lớp "Nền giá" trên chart: lựa chọn đã lưu, tuần đã hết chưa, biên độ sàn. Không phụ thuộc React.
import { DEFAULT_BM_PARAMS, cleanBmParams, type BmParams } from "../../../../lib/quant-core/base-map/params";
import { mondayOf } from "../../../../lib/quant-core/base-map/weekly";
import { normalizeVenue, venueLimitPct } from "../../../../lib/price-action/market";
import type { VenueMove } from "../../../../lib/price-action/venueMove";
import { toDayNumber, type HolidayCalendar } from "../../../../lib/quant-cotuc";
import { BM_LAYERS, DEFAULT_BM_LAYERS, type BmLayers } from "../../../../lib/ta-command-center/chart/baseMapScene";

export type BmStageSource = "mtf3" | "ma150";
export interface BmPrefs { stageSource: BmStageSource; layers: BmLayers; params: BmParams; /** Vòng số của thang 4 bước trên biểu đồ (T-258). */ stepMarks: boolean }
export const BM_PREFS_KEY = "gq.ta.baseMap.2";

/** Đọc lựa chọn đã lưu; thiếu hoặc hỏng ở đâu thì về mặc định ở đó. */
export function cleanBmPrefs(raw: unknown): BmPrefs {
  const p = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof BmPrefs, unknown>>, l = (p.layers && typeof p.layers === "object" ? p.layers : {}) as Record<string, unknown>;
  return {
    stageSource: p.stageSource === "mtf3" ? "mtf3" : "ma150", params: cleanBmParams(p.params), stepMarks: p.stepMarks !== false,
    layers: Object.fromEntries(BM_LAYERS.map(({ key }) => [key, typeof l[key] === "boolean" ? l[key] : DEFAULT_BM_LAYERS[key]])) as BmLayers,
  };
}
export const readPrefs = (): BmPrefs => { try { return cleanBmPrefs(JSON.parse(window.localStorage.getItem(BM_PREFS_KEY) ?? "null")); } catch { return cleanBmPrefs(null); } };

/** Chỉ lưu phần KHÁC mặc định: đổi mặc định về sau vẫn tới được người đã từng bấm một nút. */
export function toSaved(p: BmPrefs): { stageSource?: BmStageSource; layers?: Partial<BmLayers>; params?: Partial<BmParams>; stepMarks?: false } {
  const diff = <T extends object>(v: T, d: Readonly<T>) => Object.fromEntries(Object.entries(v).filter(([k, x]) => x !== (d as Record<string, unknown>)[k])) as Partial<T>;
  const layers = diff(p.layers, DEFAULT_BM_LAYERS), params = diff(p.params, DEFAULT_BM_PARAMS);
  return { ...(p.stageSource === "ma150" ? {} : { stageSource: p.stageSource }), ...(Object.keys(layers).length ? { layers } : {}), ...(Object.keys(params).length ? { params } : {}), ...(p.stepMarks ? {} : { stepMarks: false as const }) };
}

/** Ngày niêm yết sớm nhất trong lịch sự kiện của mã; null = không biết. */
export const firstListing = (d: { ticker: string; events: readonly { cat?: string; date?: string | null }[] } | null, ticker: string): string | null =>
  d && d.ticker === ticker.toUpperCase() ? d.events.flatMap((e) => (e.cat === "LISTING" && e.date ? [e.date.slice(0, 10)] : [])).sort()[0] ?? null : null;

/** Tuần chứa phiên cuối đã hết = phiên giao dịch kế tiếp rơi sang tuần sau (đúng cả tuần nghỉ lễ). null nếu quá 14 ngày không thấy phiên nào. */
export function weekEnded(lastDate: string, calendar: HolidayCalendar, today?: string): boolean | null {
  if (today && mondayOf(today) > mondayOf(lastDate)) return true; // mã ngừng giao dịch giữa tuần: hôm nay đã sang tuần khác
  const last = toDayNumber(lastDate);
  if (last == null) return null;
  for (let k = 1; k <= 14; k++) if (calendar.isTradingDay(last + k)) return mondayOf(new Date((last + k) * 864e5).toISOString().slice(0, 10)) > mondayOf(lastDate);
  return null;
}
/** Biên độ ngày (%) theo sàn; chỉ số, sàn lạ và UPCoM (giá tham chiếu là bình quân phiên trước) -> null: không xét theo biên độ. */
export const limitPctOf = (exchange: string | null | undefined, isIndex: boolean): number | null => {
  const v = isIndex ? null : normalizeVenue(exchange);
  return v && v !== "UPCOM" ? Math.round(venueLimitPct(v) * 1000) / 10 : null;
};
/** Biên độ (%) của các phiên trước ngày chuyển sàn; không chuyển sàn, hoặc từ UPCoM -> null. */
export const limitBeforeOf = (moved: VenueMove | null | undefined): { until: string; pct: number } | null => {
  const pct = moved ? limitPctOf(moved.from, false) : null;
  return moved && pct != null ? { until: moved.effective, pct } : null;
};
