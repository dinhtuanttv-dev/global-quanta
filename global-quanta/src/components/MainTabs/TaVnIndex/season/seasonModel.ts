// T-253 (cờ taSeason) — phần thuần của Mùa vụ: lựa chọn đã lưu, màu, chữ, và dải tô trên chart giá. Không tải dữ liệu, không chạm chart.
import { currentCurve, findZones, pickMode, slotDate, slotOf, yearCurves, yearOf, zoneDays, zoneNull, type SeasonBar, type SeasonMode, type YearCurve, type Zone, type ZoneNull } from "../../../../lib/ta-command-center/season/seasonPath";
import type { SceneItem } from "../../../../lib/ta-command-center/chart/scene";
import { viPrice } from "../../../../lib/ta-command-center/chart/viFormat";

export const SEASON_PREFS_KEY = "gq.ta.season.v2";
export interface SeasonPrefs { mode: SeasonMode; /** Làm nổi vùng tương đồng. */ zones: boolean; /** Tô vùng lên chart giá. */ onChart: boolean }
export const DEFAULT_SEASON_PREFS: SeasonPrefs = { mode: 5, zones: true, onChart: true };
export function parseSeasonPrefs(raw: string | null): SeasonPrefs {
  try {
    const o = JSON.parse(raw ?? "null") as Partial<Record<keyof SeasonPrefs, unknown>> | null;
    return { mode: o?.mode === 10 ? 10 : 5, zones: o?.zones !== false, onChart: o?.onChart !== false };
  } catch { return { ...DEFAULT_SEASON_PREFS }; }
}

// Năm năm gần nhất: năm màu phân biệt được cả với người mù màu (đã chạy bộ kiểm trên nền tối), tránh xanh lá / đỏ vì đó là màu tăng / giảm.
// Năm năm xa hơn: dải xám nhạt dần, để mười đường vẫn đọc được; bấm vào năm thì năm đó nổi lên.
const RECENT = ["#3987e5", "#c98500", "#9085e9", "#d55181", "#1fa3b8"], OLDER = ["#a3aec2", "#8b96ab", "#768196", "#626d82", "#505a6e"];
/** Màu theo khoảng cách tới năm hiện tại, nên một năm giữ nguyên màu khi đổi giữa 5 và 10 năm. */
export const yearColor = (year: number, current: number): string => { const k = current - year - 1; return RECENT[k] ?? OLDER[Math.min(OLDER.length - 1, k - RECENT.length)]; };
export const NOW_COLOR = "#f5f8fa";

export const pctText = (v: number, digits = Math.abs(v) >= 10 ? 0 : 1): string => (Math.abs(v) < 0.5 * 10 ** -digits ? "0%" : `${v > 0 ? "+" : "−"}${viPrice(Math.abs(v), digits)}%`);
/** "2021 đến 2025" hoặc liệt kê khi có năm bị thiếu ở giữa. */
export function yearsText(ys: readonly number[]): string {
  if (!ys.length) return "";
  const run = ys[ys.length - 1] - ys[0] === ys.length - 1;
  return run && ys.length > 2 ? `${ys[0]} đến ${ys[ys.length - 1]}` : ys.join(", ");
}

export interface SeasonData {
  current: number; mode: SeasonMode; years: YearCurve[]; missing: number[]; now: YearCurve | null;
  zones: Zone[]; /** Mức ngẫu nhiên của chính mã này; null khi dưới 4 năm. */ chance: ZoneNull | null;
}
/**
 * T-256: đường năm nay phải cùng cơ sở giá với các năm trước (lịch sử dài điều chỉnh cả quyền mua, nến đang vẽ thì không: DSE 2026 lệch 6 điểm).
 * Lấy lịch sử làm gốc, nối các nến mới hơn của chart theo tỷ lệ tại phiên chung cuối cùng trước nến mới nhất. Không có phiên chung -> nến chart.
 */
export function joinCurrent(history: readonly SeasonBar[], daily: readonly SeasonBar[]): readonly SeasonBar[] {
  const end = daily[daily.length - 1]?.date ?? "", onDaily = new Map(daily.map((b) => [b.date.slice(0, 10), b.close]));
  for (let i = history.length - 1; i >= 0; i--) {
    const base = history[i], day = base.date.slice(0, 10), anchor = onDaily.get(day);
    if (day >= end.slice(0, 10) || !anchor) continue;
    return [...history.slice(0, i + 1), ...daily.filter((b) => b.date.slice(0, 10) > day).map((b) => ({ ...b, close: (b.close * base.close) / anchor }))];
  }
  return daily;
}
export function buildSeason(a: { history: readonly SeasonBar[]; daily: readonly SeasonBar[]; today: string; mode: SeasonMode }): SeasonData {
  const current = yearOf(a.today), { years, missing } = pickMode(yearCurves(a.history, current), current, a.mode), logs = years.map((y) => y.log), zones = findZones(logs);
  // Năm nay lấy từ nến đang vẽ (có giá mới nhất); chuỗi đó chưa có cuối năm trước thì dùng lịch sử dài.
  return { current, mode: a.mode, years, missing, now: currentCurve(joinCurrent(a.history, a.daily), current) ?? currentCurve(a.daily, current) ?? currentCurve(a.history, current), zones, chance: logs.length >= 4 ? zoneNull(logs, zoneDays(zones)) : null };
}

export type ZoneWhen = "now" | "next" | null;
/** Vùng đang diễn ra; không có thì vùng sắp tới gần nhất trong 45 ngày (kể cả đầu năm sau). */
export function zoneWhen(zones: readonly Zone[], today: string): { i: number; when: Exclude<ZoneWhen, null> } | null {
  const t = slotOf(today), i = zones.findIndex((z) => t >= z.from && t <= z.to);
  if (i >= 0) return { i, when: "now" };
  let best = -1, gap = 46;
  zones.forEach((z, k) => { const g = (z.from - t + 366) % 366; if (g < gap) { gap = g; best = k; } });
  return best < 0 ? null : { i: best, when: "next" };
}

/** Câu so với ngẫu nhiên. "Hơn hẳn" chỉ khi dưới 5% lần xáo phủ được từng ấy ngày. */
export function chanceText(d: SeasonData): string {
  if (!d.chance) return `Cần ít nhất 4 năm trọn vẹn để tìm vùng tương đồng.`;
  const { mean, atLeast, runs } = d.chance, k = d.zones.length, days = zoneDays(d.zones);
  const head = k ? `Mã này có ${k} vùng, phủ ${days} ngày.` : `Không có khoảng nào từ bốn tuần trở lên mà các năm đi cùng chiều.`;
  const base = ` Thử xáo lịch từng năm ${runs} lần: trung bình ${viPrice(mean, 1)} vùng`;
  return head + base + (k ? `, ${atLeast < 0.01 ? "chưa tới 1" : Math.round(atLeast * 100)}% số lần phủ được từ ${days} ngày: ${atLeast < 0.05 ? "nhiều hơn mức ngẫu nhiên" : "chưa khác ngẫu nhiên"}.` : ".");
}

/** Dải tô trên chart giá: cùng khoảng ngày ở mỗi năm đang dùng, năm nay và phần đầu năm sau (nếu trục có ngày tương lai). */
export function seasonBands(d: SeasonData, firstDate: string, lastDate: string): SceneItem[] {
  const out: SceneItem[] = [], ys = [...d.years.map((y) => y.year), d.current, d.current + 1];
  for (const y of ys) for (const z of d.zones) {
    const t1 = slotDate(z.from, y), t2 = slotDate(z.to, y);
    if (t2 <= firstDate || t1 >= lastDate) continue;
    const rgb = z.dir > 0 ? "52,211,153" : "251,113,133";
    out.push({ kind: "band", t1: t1 < firstDate ? firstDate : t1, t2: t2 > lastDate ? lastDate : t2, fill: `rgba(${rgb},${y > d.current ? 0.05 : 0.09})`, stroke: `rgba(${rgb},0.28)`, dash: [3, 4],
      labelBottom: 10, label: { text: `${z.dir > 0 ? "▲" : "▼"} ${z.agree}/${z.n} năm`, short: `${z.agree}/${z.n}`, color: `rgba(${rgb},0.95)`, priority: 2 } });
  }
  return out;
}
