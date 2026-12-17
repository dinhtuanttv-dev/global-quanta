// Sàn niêm yết HIỆN TẠI của từng mã: theo phiên mới nhất trong market_daily (đổi sàn có hiệu lực ngay, vd HNX -> HOSE 28/12/2026),
// universe Siêu Quét (dựng lại Chủ nhật) chỉ là dự phòng. Lỗi kho -> dùng universe. Dùng cho biên độ trần/sàn của phiên đang xét,
// KHÔNG dùng cho phiên lịch sử (phiên cũ của mã đã chuyển sàn vẫn theo sàn cũ — lấy từ dòng market_daily của phiên đó).
export async function currentExchangeMap(store, universeTickers = []) {
  const m = new Map((universeTickers ?? []).filter((x) => x?.ticker && x.exchange).map((x) => [x.ticker, x.exchange]));
  try {
    const last = (await store.getMarketDailyDates()).at(-1);
    if (last) for (const r of await store.getMarketDailyByDate(last)) if (r?.symbol && r.exchange) m.set(r.symbol, r.exchange);
  } catch { /* giữ universe */ }
  return m;
}
