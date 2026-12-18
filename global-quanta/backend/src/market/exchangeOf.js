// Sàn niêm yết HIỆN TẠI của từng mã: theo phiên mới nhất trong market_daily (đổi sàn có hiệu lực ngay, vd HNX -> HOSE 28/12/2026),
// universe Siêu Quét (dựng lại Chủ nhật) chỉ là dự phòng. Lỗi kho -> dùng universe. Dùng cho biên độ trần/sàn của phiên đang xét,
// KHÔNG dùng cho phiên lịch sử (phiên cũ của mã đã chuyển sàn vẫn theo sàn cũ — xem historicalExchange).

/**
 * Lịch chuyển sàn. Từ 28/12/2026 toàn bộ cổ phiếu niêm yết HNX (~299 mã) giao dịch tại HOSE; mã chuyển giao tạm ngừng 24–25/12
 * (theo công bố của Bộ Tài chính / VNDirect 15/12/2026). Trong cửa sổ [haltFrom, graceTo] sàn nguồn được phép vơi đi mà không bị coi là
 * "thiếu dữ liệu". Sàn đích và các sàn khác vẫn bị kiểm như thường.
 */
export const EXCHANGE_TRANSITIONS = Object.freeze([
  Object.freeze({ from: "HNX", to: "HOSE", haltFrom: "2026-12-24", haltTo: "2026-12-25", effective: "2026-12-28", graceTo: "2027-01-15" }),
]);

export const vnToday = (ms = Date.now()) => new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10);

/**
 * Sàn của mã tại ngày `date` khi chỉ biết sàn ở phiên `lastDate` (phiên mới nhất có dữ liệu): phiên đó trước ngày hiệu lực chuyển sàn
 * mà `date` đã từ ngày hiệu lực -> sàn đích. Còn lại giữ nguyên.
 */
export function exchangeOnDate(exchange, lastDate, date, transitions = EXCHANGE_TRANSITIONS) {
  // Không biết phiên cuối (kho lỗi / rỗng) -> không đoán: giữ sàn đã biết.
  if (!exchange || !date || !lastDate) return exchange;
  for (const t of transitions) {
    if (exchange === t.from && date >= t.effective && lastDate < t.effective) return t.to;
  }
  return exchange;
}

/**
 * Mã đã chuyển sàn (Map mã -> { from, effective }) theo lịch: sàn hiện tại là sàn đích và đã từng ở sàn nguồn trước ngày hiệu lực.
 * `before` = Map mã -> sàn ở phiên cuối trước ngày hiệu lực (dòng market_daily của phiên đó).
 */
export function movedSymbols(before, transitions = EXCHANGE_TRANSITIONS) {
  const out = new Map();
  for (const t of transitions) for (const [s, ex] of before ?? []) if (ex === t.from) out.set(s, { from: t.from, to: t.to, effective: t.effective });
  return out;
}

/** Sàn của mã tại một phiên LỊCH SỬ: mã đã chuyển thì phiên trước ngày hiệu lực dùng sàn nguồn (biên độ trần/sàn của nến cũ). */
export function historicalExchange(symbol, date, current, moved) {
  const m = moved?.get?.(symbol);
  return m && date < m.effective ? m.from : current;
}

export async function currentExchangeMap(store, universeTickers = [], { date = vnToday(), transitions = EXCHANGE_TRANSITIONS } = {}) {
  const m = new Map((universeTickers ?? []).filter((x) => x?.ticker && x.exchange).map((x) => [x.ticker, x.exchange]));
  let last = null;
  try {
    last = (await store.getMarketDailyDates()).at(-1) ?? null;
    if (last) for (const r of await store.getMarketDailyByDate(last)) if (r?.symbol && r.exchange) m.set(r.symbol, r.exchange);
  } catch { /* giữ universe */ }
  // Phiên đầu trên sàn mới (sáng 28/12) kho mới có phiên 23/12: áp lịch chuyển sàn.
  for (const [s, ex] of m) m.set(s, exchangeOnDate(ex, last, date, transitions));
  return m;
}
