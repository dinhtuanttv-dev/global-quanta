// Ghi sổ lệnh tóm tắt theo phút (ĐĐ PR 6, FEATURE_BOOK_RECORDER, T-065, docs/dong-tien/04_SO_PHIEN.md mục 10).
//
// Ảnh chụp giá SSI kênh X đã có 10 bước giá mỗi bên (normalizer.levels) nhưng chỉ nằm trong bộ nhớ StreamHub. Bộ gom này nhận từng
// cặp (ảnh trước, ảnh sau) của mã ĐANG CÓ TICK và cộng dồn THEO PHÚT, không giữ ảnh thô:
//   b / a   tổng dư mua / dư bán 3 bước giá tốt nhất: trung bình phút (b, a) và cuối phút (bl, al)
//   i       mất cân bằng trung bình phút (dư mua − dư bán) / (dư mua + dư bán), ×1000 làm tròn
//   ae / be số lần dư bán ở giá tốt nhất bị ăn hết khi giá lên / dư mua ở giá tốt nhất bị ăn hết khi giá xuống
//   cb / fa dư mua ở giá trần / dư bán ở giá sàn (cuối phút; chỉ ghi khi có)
//   n / g   số ảnh chụp trong phút / khoảng hở lớn nhất giữa hai ảnh (giây); g > 20 giây là "khoảng hở" (mất kết nối)
// Mỗi mã mỗi phiên một dòng (bảng market_book_minutes). Sổ toàn 0 không ghi. Lệnh đặt rồi huỷ không thấy được trong ảnh chụp:
// chỉ đọc trung bình theo phút, gọi là "ảnh chụp sổ lệnh", không phải "tiền thật".

import { expectsLiveTicks } from "../calendar.js";
import { trackJob } from "../loopLag.js";

export const BOOK_TABLE = "market_book_minutes";
export const BOOK_LEVELS = 3;
export const GAP_SEC = 20;
export const BOOK_VERSION = "bk-1";

const sum3 = (side) => (side ?? []).slice(0, BOOK_LEVELS).reduce((s, l) => s + (Number(l?.volume) > 0 ? Number(l.volume) : 0), 0);
const minuteOfTime = (iso) => {
  const m = String(iso ?? "").match(/T(\d{2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/**
 * @param {{ maxSymbols?: number, now?: () => number }} opts
 *   maxSymbols: giới hạn số mã gom cùng lúc (mã thứ maxSymbols+1 bị bỏ qua, có đếm) để chặn bộ nhớ Gateway.
 */
export function createBookAggregator({ maxSymbols = Number(process.env.BOOK_RECORDER_MAX_SYMBOLS) || 50, now = Date.now } = {}) {
  /** symbol -> { date, minutes: Map(minute -> agg), lastAt, dirty } */
  const books = new Map();
  const stats = { observed: 0, skippedEmpty: 0, skippedCap: 0, sessionsReset: 0 };

  function observe(prev, next, atMs = now()) {
    if (!next?.symbol) return;
    const bid3 = sum3(next.bid), ask3 = sum3(next.ask);
    if (!(bid3 > 0) && !(ask3 > 0)) { stats.skippedEmpty++; return; } // sổ toàn 0 / chưa có sổ: không ghi
    const date = String(next.time ?? "").slice(0, 10);
    const minute = minuteOfTime(next.time);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || minute === null) return;
    let book = books.get(next.symbol);
    if (book && book.date !== date) { books.delete(next.symbol); book = null; stats.sessionsReset++; } // sang phiên: giải phóng phiên cũ
    if (!book) {
      if (books.size >= maxSymbols) { stats.skippedCap++; return; }
      book = { date, minutes: new Map(), lastAt: null, dirty: false };
      books.set(next.symbol, book);
    }
    let agg = book.minutes.get(minute);
    if (!agg) { agg = { b: 0, a: 0, i: 0, bl: 0, al: 0, ae: 0, be: 0, cb: 0, fa: 0, n: 0, g: 0 }; book.minutes.set(minute, agg); }
    agg.b += bid3;
    agg.a += ask3;
    agg.i += bid3 + ask3 > 0 ? (bid3 - ask3) / (bid3 + ask3) : 0;
    agg.bl = bid3;
    agg.al = ask3;
    agg.n++;
    if (book.lastAt !== null) agg.g = Math.max(agg.g, Math.round((atMs - book.lastAt) / 1000));
    book.lastAt = atMs;
    // Bước giá tốt nhất bị ăn hết: giá khớp chạm giá chào cũ và giá chào tốt nhất mới đã dịch ra xa.
    const pAsk = prev?.ask?.[0]?.price, pBid = prev?.bid?.[0]?.price;
    const nAsk = next.ask?.[0]?.price, nBid = next.bid?.[0]?.price;
    if (pAsk > 0 && next.price >= pAsk && (!(nAsk > 0) || nAsk > pAsk)) agg.ae++;
    if (pBid > 0 && next.price > 0 && next.price <= pBid && (!(nBid > 0) || nBid < pBid)) agg.be++;
    agg.cb = next.ceiling > 0 && next.bid?.[0]?.price >= next.ceiling ? Number(next.bid[0].volume) || 0 : 0;
    agg.fa = next.floor > 0 && next.ask?.[0]?.price > 0 && next.ask[0].price <= next.floor ? Number(next.ask[0].volume) || 0 : 0;
    book.dirty = true;
    stats.observed++;
  }

  /** Dòng gọn của một phiên: mảng cột theo các phút có ảnh chụp (≈ 10 KB cho cả phiên). */
  function rowOf(symbol, book) {
    const ms = [...book.minutes.keys()].sort((x, y) => x - y);
    const col = (f) => ms.map((m) => f(book.minutes.get(m)));
    const any = (k) => ms.some((m) => book.minutes.get(m)[k] > 0);
    const minutes = {
      s: BOOK_VERSION, m: ms,
      b: col((x) => Math.round(x.b / x.n)), a: col((x) => Math.round(x.a / x.n)),
      bl: col((x) => x.bl), al: col((x) => x.al),
      i: col((x) => Math.round((x.i / x.n) * 1000)),
      ae: col((x) => x.ae), be: col((x) => x.be),
      ...(any("cb") ? { cb: col((x) => x.cb) } : {}), ...(any("fa") ? { fa: col((x) => x.fa) } : {}),
      n: col((x) => x.n), g: col((x) => x.g),
    };
    const snaps = minutes.n.reduce((s, x) => s + x, 0);
    const maxGap = minutes.g.reduce((s, x) => Math.max(s, x), 0);
    return {
      symbol, trading_date: book.date, version: BOOK_VERSION, minutes,
      summary: { snapshots: snaps, minutes: ms.length, maxGapSec: maxGap, gaps: minutes.g.filter((x) => x > GAP_SEC).length, askEaten: minutes.ae.reduce((s, x) => s + x, 0), bidEaten: minutes.be.reduce((s, x) => s + x, 0) },
      updated_at: new Date(now()).toISOString(),
    };
  }

  /** Lấy dòng của các mã đã đổi từ lần trước (bản đầy đủ của phiên, ghi lại nhiều lần vẫn idempotent). */
  function drain() {
    const rows = [];
    for (const [symbol, book] of books) {
      if (!book.dirty) continue;
      rows.push(rowOf(symbol, book));
      book.dirty = false;
    }
    return rows;
  }
  /** Ghi lỗi -> đánh dấu lại để lần sau ghi tiếp; bỏ qua mã đã sang phiên khác. */
  function markDirty(rows) {
    for (const r of rows) { const b = books.get(r.symbol); if (b && b.date === r.trading_date) b.dirty = true; }
  }
  /** Sổ phút trong bộ nhớ của phiên hiện tại (cho route lịch sử khi chưa kịp ghi). */
  function snapshot(symbol) { const b = books.get(symbol); return b ? rowOf(symbol, b) : null; }

  return { observe, drain, markDirty, snapshot, stats: () => ({ ...stats, symbols: books.size, maxSymbols }), size: () => books.size };
}

/**
 * Bộ ghi: mỗi `intervalMs` lấy các dòng đã đổi và upsert; ghi lỗi thì đánh dấu lại (không mất phút). Ngoài giờ có tick thì không làm gì.
 * @param {{ aggregator: ReturnType<typeof createBookAggregator>, store: any, intervalMs?: number, now?: () => Date }} deps
 */
export function createBookRecorder({ aggregator, store, intervalMs = Number(process.env.BOOK_RECORDER_FLUSH_MS) || 5 * 60_000, now = () => new Date() }) {
  let timer = null, flushing = false;
  const stats = { flushes: 0, rowsWritten: 0, errors: 0, lastError: null, lastFlushAt: null };
  async function flush() {
    if (flushing || typeof store?.upsertRows !== "function") return 0;
    flushing = true;
    const rows = aggregator.drain();
    try {
      if (rows.length) await store.upsertRows(BOOK_TABLE, rows, "symbol,trading_date");
      stats.flushes++;
      stats.rowsWritten += rows.length;
      stats.lastFlushAt = now().toISOString();
      return rows.length;
    } catch (error) {
      aggregator.markDirty(rows);
      stats.errors++;
      stats.lastError = error.message;
      console.warn(`[book] Ghi sổ lệnh lỗi (${rows.length} mã, sẽ thử lại): ${error.message}`);
      return 0;
    } finally {
      flushing = false;
    }
  }
  return {
    flush,
    start() {
      if (timer) return;
      timer = setInterval(() => { if (expectsLiveTicks(now())) void trackJob("loop:bookRecorder", flush); }, intervalMs);
      timer.unref?.();
    },
    async stop() { if (timer) clearInterval(timer); timer = null; await flush(); },
    status: () => ({ ...stats, ...aggregator.stats() }),
  };
}

/** Dọn dòng cũ hơn `keepDays` ngày (giữ như tick: RESEARCH_TICK_KEEP_DAYS, mặc định 60). */
export async function pruneBookMinutes(store, { today, keepDays = Number(process.env.RESEARCH_TICK_KEEP_DAYS) || 60 }) {
  // Bộ lọc kho chỉ có gte / lte: xoá mọi phiên ≤ (hôm nay − keepDays − 1 ngày), tức giữ đúng keepDays ngày gần nhất.
  const last = new Date(Date.parse(`${today}T00:00:00Z`) - (keepDays + 1) * 86_400_000).toISOString().slice(0, 10);
  await store.deleteRows(BOOK_TABLE, { lte: { trading_date: last } });
  return { deletedThrough: last };
}
