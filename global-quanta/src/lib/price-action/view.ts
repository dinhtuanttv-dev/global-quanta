// PA2 (16/12/2026, docs/price-action-dock): dữ liệu cho tab Price Action dưới chart Kỹ thuật — chỉ đọc kết quả engine pa-book-2,
// không tính lại mẫu hình / vùng / setup. Mọi con số là MÔ TẢ (PA-VOL-r1, PA-SMC-r1 KHÔNG ĐẠT).
import { eventStudy, type EventStudyResult } from "./backtest.ts";
import { RECENT_TRIGGER_BARS } from "./summary.ts";
import { liveZonesAt } from "./zones.ts";
import { sessionsSinceTrigger } from "./market.ts";
import type { Bar, Direction, PAPattern, PASetup, PASwing, PAZone, PriceActionResult, TrendState } from "./types.ts";

export interface PaSetupView {
  setup: PASetup;
  /** null = đang chờ kích hoạt; 0 = kích hoạt ở phiên đang xem; n = n phiên trước (đã tính nến chưa đóng — F1). */
  sessionsAgo: number | null;
}
export interface PaSideView {
  pending: PaSetupView | null;
  recent: PaSetupView | null;
  /** Số setup bị ẩn vì mức không nhất quán (F4): mua cần cắt lỗ < kích hoạt, bán cần cắt lỗ > kích hoạt. */
  hiddenInconsistent: number;
}

/**
 * F4 (PA2, 16/12/2026): inside bar / NR7 là mẫu hai chiều nhưng engine pa-book-2 đặt kích hoạt = đỉnh, cắt lỗ = đáy cho MỌI chiều;
 * setup BÁN tiếp diễn dùng nguyên hai mức đó nên bị ngược (kích hoạt trên, cắt lỗ dưới). Chiều mua đúng. Engine không sửa ở đây
 * (đổi công thức cần chủ dự án duyệt) — tab chỉ ẩn setup có mức không nhất quán và ghi số đã ẩn.
 */
export function setupLevelsConsistent(s: PASetup): boolean {
  if (s.entryReference == null || s.invalidationLevel == null) return true;
  return s.direction === "bullish" ? s.invalidationLevel < s.entryReference : s.invalidationLevel > s.entryReference;
}
export interface PaZoneView {
  id: string;
  role: PAZone["role"];
  state: "active" | "flipped";
  low: number; high: number; mid: number;
  touches: number; rejections: number;
  /** Trung bình 3 thành phần 0–1 của engine (số chạm, độ mới, tỉ lệ từ chối); chỉ để xếp hạng hiển thị. */
  strength: number;
  /** (giữa vùng − giá đóng cửa cuối) / giá đóng cửa cuối. */
  distance: number;
  /** Giá đang nằm trong vùng. */
  inside: boolean;
  confirmedDate: string;
}
export interface PaPatternView { pattern: PAPattern; sessionsAgo: number }
export interface PaStudyView {
  /** Số setup mua đã kích hoạt trong lịch sử mã (mỗi setup một lần vào lệnh ở giá mở phiên sau). */
  triggered: number;
  summary: EventStudyResult["summary"];
  feePctPerSide: number;
}
export interface PaView {
  asOfDate: string | null;
  lastClose: number | null;
  closed: boolean;
  trend: TrendState;
  broken: boolean;
  buy: PaSideView;
  sell: PaSideView;
  zones: PaZoneView[];
  patterns: PaPatternView[];
  swings: PASwing[];
  study: PaStudyView | null;
}

/** Phí như PA-VOL-r1 (0,20% mua + 0,25% bán) chia đều hai chiều cho eventStudy (bps/chiều). */
export const PA_STUDY_FEE_BPS_PER_SIDE = 22.5;
export const PA_STUDY_HORIZONS = Object.freeze([5, 10, 20]);
export const PA_PATTERN_WINDOW = 20;
export const PA_SWING_COUNT = 8;
export const PA_ZONE_COUNT = 8;

function side(setups: readonly PASetup[], dir: Direction, asOfIndex: number, closed: boolean): PaSideView {
  const all = setups.filter((s) => s.direction === dir);
  const mine = all.filter(setupLevelsConsistent);
  const pending = mine.filter((s) => s.state === "forming").sort((a, b) => b.confirmedIndex - a.confirmedIndex)[0] ?? null;
  const recent = mine
    .filter((s) => s.state === "triggered")
    .map((s) => ({ setup: s, sessionsAgo: sessionsSinceTrigger(s.stateIndex, asOfIndex, closed) }))
    .filter((v) => v.sessionsAgo < RECENT_TRIGGER_BARS)
    .sort((a, b) => a.sessionsAgo - b.sessionsAgo)[0] ?? null;
  const live = (s: PASetup) => s.state === "forming" || (s.state === "triggered" && sessionsSinceTrigger(s.stateIndex, asOfIndex, closed) < RECENT_TRIGGER_BARS);
  const hiddenInconsistent = all.filter((s) => !setupLevelsConsistent(s) && live(s)).length;
  return { pending: pending ? { setup: pending, sessionsAgo: null } : null, recent, hiddenInconsistent };
}

/**
 * @param bars chuỗi nến đã đưa vào engine (cùng chỉ số với result).
 * @param closed nến cuối đã đóng (engine bỏ nến chưa đóng khỏi phân tích).
 */
export function buildPaView(result: PriceActionResult | null, bars: readonly Bar[], closed: boolean, limitPct: number | null = null): PaView | null {
  if (!result || result.status !== "ready") return null;
  const i = result.trend.asOfIndex;
  if (i < 0) return null;
  const lastClose = bars[i]?.close ?? null;
  const zones: PaZoneView[] = lastClose == null ? [] : (["support", "resistance"] as const)
    .flatMap((role) => liveZonesAt(result.zones, i, role).map(({ zone, low, high, mid }) => ({ zone, role, low, high, mid })))
    .map(({ zone, role, low, high, mid }) => {
      const c = zone.strengthComponents;
      return {
        id: zone.id, role, state: zone.state === "flipped" ? "flipped" as const : "active" as const, low, high, mid,
        touches: zone.touches, rejections: zone.rejections, strength: (c.touches + c.recency + c.rejection) / 3,
        distance: (mid - lastClose) / lastClose, inside: lastClose >= low && lastClose <= high, confirmedDate: zone.confirmedDate,
      };
    })
    .sort((a, b) => Math.abs(a.distance) - Math.abs(b.distance))
    .slice(0, PA_ZONE_COUNT);
  const patterns = result.patterns
    .filter((p) => i - p.confirmedIndex < PA_PATTERN_WINDOW && p.confirmedIndex <= i)
    .map((p) => ({ pattern: p, sessionsAgo: sessionsSinceTrigger(p.confirmedIndex, i, closed) }))
    .sort((a, b) => b.pattern.confirmedIndex - a.pattern.confirmedIndex || a.pattern.id.localeCompare(b.pattern.id));
  const swings = [...result.swings].sort((a, b) => b.originIndex - a.originIndex).slice(0, PA_SWING_COUNT);
  const bullTriggered = result.setups.filter((s) => s.direction === "bullish" && s.state === "triggered");
  // Chỉ chiều mua: thị trường cơ sở VN không bán khống được.
  const analysisBars = bars.slice(0, i + 1);
  const study = bullTriggered.length ? {
    triggered: bullTriggered.length,
    summary: eventStudy(analysisBars, bullTriggered, { horizons: PA_STUDY_HORIZONS, feeBpsPerSide: PA_STUDY_FEE_BPS_PER_SIDE, slippageBpsPerSide: 0, limitPct }).summary,
    feePctPerSide: PA_STUDY_FEE_BPS_PER_SIDE / 100,
  } : null;
  return {
    asOfDate: result.trend.asOfDate, lastClose, closed, trend: result.trend.state, broken: result.trend.broken,
    buy: side(result.setups, "bullish", i, closed), sell: side(result.setups, "bearish", i, closed),
    zones, patterns, swings, study,
  };
}
