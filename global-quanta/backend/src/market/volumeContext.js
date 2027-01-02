// VOL-SMART (T-330, FEATURE_TA_VOLUME_SMART) — bối cảnh cho chỉ báo "Khối lượng thông minh": thoả thuận, phiên khoá trần/sàn,
// mực triều (KL khớp CẢ BA SÀN trừ mã đang xem — không đổi khi một mã chuyển sàn, ví dụ HNX → HOSE) và RVOL cùng phút. MÔ TẢ, chưa kiểm định. Thiết kế: docs/volume-ideas/THIET-KE-CODE.md.
import { getResearchSameTimeVolume } from "./scanner/intradayService.js";

export const VOLUME_CONTEXT_SESSIONS = 300;
const RECENT_SESSIONS = 2; // phiên mới nhất còn có thể được ghi lại -> tổng sàn chỉ đệm ngắn
const RECENT_TTL_MS = 60_000;
const PACE_TIMEOUT_MS = 1_350; // cùng mức với volumeService

// Tổng KL khớp toàn thị trường của từng phiên, dùng chung cho mọi mã (mỗi kho một đệm): date -> { at, promise }.
const totalsByStore = new WeakMap();

const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);

async function sumMarket(store, date) {
  let total = 0;
  for (const r of await store.getMarketDailyByDate(date)) total += num(r.volume);
  // Mỗi phiên là một lần đọc + dựng ~1.600 dòng đồng bộ: nhường vòng lặp sự kiện.
  await new Promise((resolve) => setImmediate(resolve));
  return total;
}

function sessionTotals(cache, store, date, recent, now) {
  const hit = cache.get(date);
  if (hit && (!recent || now - hit.at < RECENT_TTL_MS)) return hit.promise;
  const promise = sumMarket(store, date);
  cache.set(date, { at: now, promise });
  promise.then((t) => { if (!t) cache.delete(date); }, () => cache.delete(date));
  return promise;
}

export function lockedSide({ high, low, ceiling, floor }) {
  if (!(high > 0) || high !== low) return null;
  if (high === ceiling) return "CEIL";
  return high === floor ? "FLOOR" : null;
}

/** ContextDay[] của một mã, tối đa 300 phiên gần nhất trong kho, tăng dần theo ngày. Thiếu dữ liệu -> []. */
export async function buildVolumeDays(store, symbol, { now = Date.now } = {}) {
  const dates = (await store?.getMarketDailyDates?.()) ?? [];
  if (!dates.length) return [];
  const window = dates.slice(-VOLUME_CONTEXT_SESSIONS);
  const rows = await store.getMarketDailyRange({ from: window[0], to: window.at(-1), symbols: [symbol] });
  if (!rows.length) return [];
  let cache = totalsByStore.get(store);
  if (!cache) totalsByStore.set(store, cache = new Map());
  for (const date of cache.keys()) if (date < window[0]) cache.delete(date);
  const recentFrom = window.at(-RECENT_SESSIONS) ?? window[0];
  const days = [];
  for (const row of [...rows].sort((a, b) => a.date.localeCompare(b.date))) {
    const total = await sessionTotals(cache, store, row.date, row.date >= recentFrom, now());
    const others = total - num(row.volume);
    days.push({
      date: row.date,
      dealRatio: num(row.volume) ? num(row.dealVolume) / num(row.volume) : 0,
      locked: lockedSide(row),
      marketVolume: others > 0 ? others : null,
    });
  }
  return days;
}

/** RVOL cùng phút của phiên đang chạy; ngoài phiên, thiếu mẫu, lỗi hoặc quá hạn -> null. */
export async function readVolumePace(service, symbol, { observedAt = new Date(), load = getResearchSameTimeVolume, timeoutMs = PACE_TIMEOUT_MS } = {}) {
  let timer;
  try {
    const result = await Promise.race([
      load(service, symbol, observedAt),
      new Promise((resolve) => { timer = setTimeout(resolve, timeoutMs, null); }),
    ]);
    const s = result?.sample;
    return s ? { date: s.session, ratio: s.ratio, median: s.median, traded: s.traded, asOfTime: s.asOfTime, sessions: s.sessions } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
