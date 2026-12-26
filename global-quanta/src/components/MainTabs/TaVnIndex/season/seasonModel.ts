// T-253 (cờ taSeason) — phần thuần của lớp Mùa vụ: lựa chọn đã lưu, màu, chữ. Không chạm chart, không tải dữ liệu.
import { MIN_YEARS, monthStat, seasonSeries, yearCurves, yearOf, type MonthStat, type SeasonBar, type SeasonSeries, type SeasonSpan } from "../../../../lib/ta-command-center/season/seasonPath";
import type { SeasonDrawing } from "../../../../lib/ta-command-center/chart/SeasonPrimitive";
import type { Timeframe } from "../../../../lib/ta-command-center/TimeframeController";
import { viPrice } from "../../../../lib/ta-command-center/chart/viFormat";

export const SEASON_PREFS_KEY = "gq.ta.season.v1";
export interface SeasonPrefs { y5: boolean; y10: boolean; band: boolean; /** Bỏ xu hướng năm. */ detrend: boolean }
export const DEFAULT_SEASON_PREFS: SeasonPrefs = { y5: true, y10: true, band: true, detrend: false };
export function parseSeasonPrefs(raw: string | null): SeasonPrefs {
  try {
    const o = JSON.parse(raw ?? "null") as Record<string, unknown> | null, p = { ...DEFAULT_SEASON_PREFS };
    if (o) for (const k of Object.keys(p) as (keyof SeasonPrefs)[]) if (typeof o[k] === "boolean") p[k] = o[k] as boolean;
    return p.y5 || p.y10 ? p : { ...p, y5: true };
  } catch { return { ...DEFAULT_SEASON_PREFS }; }
}
/** Hai đường không được cùng tắt: tắt đường cuối cùng thì đường kia bật lên. */
export function toggleSeasonPref(p: SeasonPrefs, k: keyof SeasonPrefs): SeasonPrefs {
  const n = { ...p, [k]: !p[k] };
  return n.y5 || n.y10 ? n : k === "y5" ? { ...n, y10: true } : { ...n, y5: true };
}

/** Màu riêng của hai đường: không dùng xanh / đỏ (màu có nghĩa tăng / giảm). */
export const SEASON_COLOR: Record<SeasonSpan, string> = { 5: "#fbbf24", 10: "#8ab4ff" };
const BAND: Record<SeasonSpan, string> = { 5: "rgba(251,191,36,0.14)", 10: "rgba(138,180,255,0.14)" };

export const pctText = (v: number, digits = 1): string => (Math.abs(v) < 0.5 * 10 ** -digits ? `0%` : `${v > 0 ? "+" : "−"}${viPrice(Math.abs(v), digits)}%`);
export const spanYears = (years: readonly number[]): string => (years.length ? `${years[0]} đến ${years[years.length - 1]}` : "");

export interface SeasonMonthRow { year: number; month: number; y5: MonthStat | null; y10: MonthStat | null }
export interface SeasonModel {
  series: SeasonSeries;
  /** Các đường thật sự vẽ (bỏ đường 10 năm khi mã chưa có quá 5 năm: hai đường sẽ trùng nhau). */ spans: SeasonSpan[];
  /** Mã chưa đủ lịch sử cho đường 10 năm khác đường 5 năm. */ short: boolean;
  /** Tháng hiện tại và hai tháng tới. */ months: SeasonMonthRow[];
  drawing: SeasonDrawing; values: (number | null)[];
}
export function buildSeason(a: { history: readonly SeasonBar[]; dates: readonly string[]; future: readonly string[]; timeframe: Timeframe; asOf: string; prefs: SeasonPrefs }): SeasonModel | null {
  const { history, dates, future, timeframe, asOf, prefs } = a;
  if (!dates.length || !history.length) return null;
  const curves = yearCurves(history, asOf);
  if (curves.size < MIN_YEARS) return null;
  const all = seasonSeries(history, dates, future, timeframe, asOf, { spans: [5, 10], detrend: prefs.detrend });
  const [l5, l10] = all.lines, short = !l5.current || !l10.current || l10.current.years.length <= l5.current.years.length;
  const spans = ([5, 10] as SeasonSpan[]).filter((s) => (s === 5 ? prefs.y5 || (short && prefs.y10) : prefs.y10 && !short));
  const lines = all.lines.filter((l) => spans.includes(l.span));
  if (!lines.some((l) => l.points.length)) return null;
  // Một dải là đủ đọc: dải của đường dài hơn (nhiều mẫu hơn), nằm dưới cùng. Đường 5 năm vẽ sau cùng nên nằm trên.
  const bandSpan = Math.max(...spans) as SeasonSpan;
  const y = yearOf(asOf), m0 = Number(asOf.slice(5, 7));
  const months = [0, 1, 2].map((k): SeasonMonthRow => {
    const month = ((m0 - 1 + k) % 12) + 1, year = m0 + k > 12 ? y + 1 : y;
    return { year, month, y5: monthStat(curves, year, 5, month), y10: short ? null : monthStat(curves, year, 10, month) };
  });
  return {
    series: { ...all, lines }, spans, short, months, values: lines[0].values,
    drawing: { last: dates.length - 1, lines: [...lines].reverse().map((l) => ({ points: l.points, color: SEASON_COLOR[l.span], width: l.span === 5 ? 2 : 1.5, label: `${l.span} năm`, ...(prefs.band && l.span === bandSpan ? { band: BAND[l.span] } : {}) })) },
  };
}
/** Tháng ghi trên chip: tháng này; từ ngày 20 thì tháng sau (tháng này gần xong). */
export const chipMonth = (m: SeasonModel, asOf: string): SeasonMonthRow => m.months[Number(asOf.slice(8, 10)) >= 20 ? 1 : 0];
/** Số nến ứng với khoảng ba tháng ở mỗi khung. */
export const aheadBars = (tf: Timeframe): number => (tf === "M" ? 3 : tf === "W" ? 13 : 63);
