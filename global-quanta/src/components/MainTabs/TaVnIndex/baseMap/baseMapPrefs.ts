// Phần thuần của lớp "Nền giá" trên chart: lựa chọn đã lưu, tuần đã hết chưa, biên độ sàn. Không phụ thuộc React.
import { cleanBmParams, type BmParams } from "../../../../lib/quant-core/base-map/params";
import { mondayOf } from "../../../../lib/quant-core/base-map/weekly";
import { normalizeVenue, venueLimitPct } from "../../../../lib/price-action/market";
import { toDayNumber, type HolidayCalendar } from "../../../../lib/quant-cotuc";
import { BM_LAYERS, DEFAULT_BM_LAYERS, type BmLayers } from "../../../../lib/ta-command-center/chart/baseMapScene";

export type BmStageSource = "mtf3" | "ma150";
export interface BmPrefs { stageSource: BmStageSource; layers: BmLayers; params: BmParams }
export const BM_PREFS_KEY = "gq.ta.baseMap.1";

/** Đọc lựa chọn đã lưu; thiếu hoặc hỏng ở đâu thì về mặc định ở đó. */
export function cleanBmPrefs(raw: unknown): BmPrefs {
  const p = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof BmPrefs, unknown>>, l = (p.layers && typeof p.layers === "object" ? p.layers : {}) as Record<string, unknown>;
  return {
    stageSource: p.stageSource === "mtf3" ? "mtf3" : "ma150", params: cleanBmParams(p.params),
    layers: Object.fromEntries(BM_LAYERS.map(({ key }) => [key, typeof l[key] === "boolean" ? l[key] : DEFAULT_BM_LAYERS[key]])) as BmLayers,
  };
}
export const readPrefs = (): BmPrefs => { try { return cleanBmPrefs(JSON.parse(window.localStorage.getItem(BM_PREFS_KEY) ?? "null")); } catch { return cleanBmPrefs(null); } };


/** Tuần chứa phiên cuối đã hết = phiên giao dịch kế tiếp rơi sang tuần sau (đúng cả tuần nghỉ lễ). null nếu quá 14 ngày không thấy phiên nào. */
export function weekEnded(lastDate: string, calendar: HolidayCalendar): boolean | null {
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
