// Sàn theo phiên cho các engine dòng tiền khi FEATURE_FLOW_LEDGER bật (Sổ phiên PR 2, T-065).
// Đọc cột `exchange` của market_daily (số sàn công bố, theo từng phiên) rồi gắn vào phiên nến phút; phiên chưa có dòng ngày
// (hôm nay) suy từ phiên trước + lịch chuyển sàn (flowDefs.exchangeByDate). Lỗi kho -> không gắn sàn: engine giữ giờ HOSE như main
// cho phiên đó, không làm hỏng route.

import { exchangeByDate, normalizeExchange } from "./flowDefs.js";
import { currentExchangeMap } from "./exchangeOf.js";
import { addDays } from "./util.js";

const COLUMNS = "symbol,trading_date,exchange";

/** Map ngày -> sàn của `symbol` cho các phiên `dates` (YYYY-MM-DD). */
export async function loadExchangeByDate(store, symbol, dates) {
  const list = [...new Set((dates ?? []).filter(Boolean))].sort();
  if (!list.length || typeof store?.getMarketDailyRange !== "function") return new Map();
  try {
    // Lùi 14 ngày để phiên đầu danh sách (hoặc hôm nay) luôn có một dòng trước nó làm căn cứ.
    const rows = await store.getMarketDailyRange({ from: addDays(list[0], -14), to: list.at(-1), symbols: [symbol], columns: COLUMNS });
    if (!rows.some((r) => r?.exchange)) return new Map();
    return exchangeByDate(rows, list);
  } catch (error) {
    console.warn(`[flow-ledger] Đọc sàn theo phiên ${symbol} lỗi: ${error.message}`);
    return new Map();
  }
}

/** Gắn `exchange` vào từng phiên đã biết sàn; phiên không biết giữ nguyên (engine dùng giờ HOSE). */
export function withExchange(sessions, byDate) {
  if (!byDate?.size) return sessions;
  return sessions.map((s) => (s && byDate.has(s.date) ? { ...s, exchange: byDate.get(s.date) } : s));
}

/**
 * Sàn HIỆN TẠI của mã cho phiên đang chạy (dòng lệnh Danh mục): bản đồ từ phiên mới nhất của market_daily + universe + lịch chuyển
 * sàn (currentExchangeMap), đệm `ttlMs`. Không biết -> null (engine dùng giờ HOSE như main).
 * @param {{ store: any, universeTickers?: () => Promise<any[]>, ttlMs?: number, now?: () => number }} deps
 */
export function createExchangeResolver({ store, universeTickers = async () => [], ttlMs = 10 * 60_000, now = Date.now }) {
  let cache = null;
  let at = 0;
  let inflight = null;
  async function load(date) {
    try {
      cache = await currentExchangeMap(store, await universeTickers(), { date });
    } catch (error) {
      console.warn(`[flow-ledger] Đọc sàn hiện tại lỗi: ${error.message}`);
      cache = cache ?? new Map();
    }
    at = now();
    return cache;
  }
  return async function exchangeOf(symbol, date) {
    if (!cache || now() - at > ttlMs) {
      inflight ??= load(date).finally(() => { inflight = null; });
      await inflight;
    }
    const ex = cache?.get(symbol);
    return ex ? normalizeExchange(ex) : null;
  };
}
