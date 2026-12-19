// C4 (FEATURE_WATCHLIST_PULSE): dòng lệnh theo phút cho ngôi sao Danh mục.
//
// Mỗi phút đã đóng, Gateway gửi sự kiện SSE `flow` cho từng mã trong danh mục của trình
// duyệt đã xin (`/api/market/stream?flow=1`). Tin gồm mua, bán, không rõ theo từng phút liên
// tục, phần KL đã phân loại được bằng Lee–Ready, nguồn (LEE_READY hoặc BVC) và giá bình
// quân phiên P̄ tính từ nến phút hôm nay. Mỗi phút còn có giá đóng, P̄ và KL lũy kế tới
// cuối phút (C5). Trình duyệt tự tính lực và độ bền từ đây (src/lib/watchlistPulse.ts).
//
// - Chỉ dùng phút đã đóng: nến của phút đang chạy bị bỏ, nên tin không bao giờ chứa phút dở.
// - Lee–Ready khi tick đã phân loại ≥ 60% KL liên tục tới phút gửi, ngược lại BVC từ nến phút.
//   Cả hai chỉ là xấp xỉ chiều chủ động; nguồn đi kèm tin để giao diện ghi rõ.
// - Mỗi mã mỗi kết nối nhiều nhất 1 tin mỗi phút. Tin đầu, hoặc khi nguồn đổi, là `snapshot`
//   (mọi phút liên tục đã đóng hôm nay); các tin sau là `delta` (chỉ phút mới).
// - Cờ tắt: runtime không dựng dịch vụ này và route /stream bỏ qua `flow`, luồng y như main.

import { bvcMinutes, continuousTest, LR_MIN_COVERAGE } from "../scanner/ife.js";
import { minuteOf } from "../scanner/intradayModel.js";
import { canonicalSymbol, isIndexSymbol, isValidSymbol } from "../normalizer.js";
import { ValidationError } from "../errors.js";
import { expectsLiveTicks, vnDate, vnParts } from "../calendar.js";
import { trackJob } from "../loopLag.js";

export const FLOW_MAX_SYMBOLS = 60;
export const FLOW_INTERVAL_MS = 15_000;
const TICKER_RE = /^[A-Z][A-Z0-9]{2,5}$/;
const ATO_END = 9 * 60 + 16;
const ATC_START = 14 * 60 + 30;
const isContinuous = (minute) => minute !== null && minute >= ATO_END && minute < ATC_START;
const round = (v, d = 0) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : null);

/** Phút cuối đã đóng hẳn theo giờ Việt Nam (phút đang chạy chưa tính). */
export function lastClosedMinute(nowDate) {
  return vnParts(nowDate).minutes - 1;
}

/** Giá bình quân phiên P̄ = Σ(giá điển hình × KL) ÷ ΣKL trên nến phút tới `through`, giá điển hình = (cao + thấp + đóng) ÷ 3. */
export function sessionVwap(bars, through) {
  let pv = 0, vol = 0;
  for (const b of bars) {
    const m = minuteOf(b.date);
    const v = Number(b.volume) || 0;
    if (m === null || m > through || !(v > 0)) continue;
    const tp = [b.high, b.low, b.close].every(Number.isFinite) ? (b.high + b.low + b.close) / 3 : b.close;
    if (!Number.isFinite(tp)) continue;
    pv += tp * v;
    vol += v;
  }
  return vol > 0 ? pv / vol : null;
}

/**
 * Trạng thái dòng lệnh hôm nay của một mã tới phút đã đóng gần nhất có nến.
 * @param {{ date: string, bars: any[], refPrice?: number|null, tickFlow?: any|null, closedThrough: number }} p
 * @returns {{ date, through, source, coverage, vwap, minutes: { minute, buy, sell, unknown, volume, close, vwap, cumVolume }[] } | null}
 *   volume là KL nến của phút (Lee–Ready có thể phân loại ít hơn); vwap và cumVolume là lũy kế tới cuối phút đó.
 */
export function buildFlowState({ date, bars, refPrice = null, tickFlow = null, closedThrough, exchange = null }) {
  // exchange chỉ có khi FEATURE_FLOW_LEDGER bật: giờ phiên theo sàn (HNX/UPCoM khớp liên tục từ 9:00). Không có -> giờ HOSE như main.
  const isCont = exchange ? continuousTest(exchange, date) : isContinuous;
  const closed = (bars ?? [])
    .filter((b) => { const m = minuteOf(b.date); return m !== null && m <= closedThrough && String(b.date).slice(0, 10) === date; })
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const cont = closed.filter((b) => isCont(minuteOf(b.date)));
  if (!cont.length) return null;
  const through = Math.max(...closed.map((b) => minuteOf(b.date)));
  const contVol = cont.reduce((s, b) => s + (Number(b.volume) || 0), 0);

  const lrMinutes = tickFlow?.date === date
    ? (tickFlow.minutes ?? []).filter((m) => isCont(m.minute) && m.minute <= through)
    : [];
  const classified = lrMinutes.reduce((s, m) => s + m.buy + m.sell, 0);
  const coverage = contVol > 0 ? Math.min(1, classified / contVol) : 0;

  // Giá đóng, P̄ lũy kế và KL lũy kế (kể cả ATO) tới cuối từng phút, để trình duyệt tính độ bền theo khung 5 phút.
  const perMinute = new Map();
  let pv = 0, cumVol = 0;
  for (const b of closed) {
    const v = Number(b.volume) || 0;
    const tp = [b.high, b.low, b.close].every(Number.isFinite) ? (b.high + b.low + b.close) / 3 : b.close;
    if (v > 0 && Number.isFinite(tp)) { pv += tp * v; cumVol += v; }
    perMinute.set(minuteOf(b.date), { close: Number.isFinite(b.close) ? b.close : null, vwap: cumVol > 0 ? round(pv / cumVol, 4) : null, cumVolume: cumVol, barVolume: v });
  }
  const withBar = (m) => {
    const bar = perMinute.get(m.minute);
    return { ...m, volume: bar ? bar.barVolume : m.volume, close: bar?.close ?? null, vwap: bar?.vwap ?? null, cumVolume: bar?.cumVolume ?? null };
  };

  let source, minutes;
  if (lrMinutes.length && coverage >= LR_MIN_COVERAGE) {
    source = "LEE_READY";
    minutes = lrMinutes.map((m) => withBar({ minute: m.minute, buy: m.buy, sell: m.sell, unknown: m.unknown, volume: m.buy + m.sell + m.unknown }));
  } else {
    source = "BVC";
    minutes = bvcMinutes(closed, refPrice, exchange ? { exchange, date } : {}).map((m) => {
      // Nến thiếu giá mở hoặc tham chiếu làm delta không xác định: chia đôi, không đoán chiều.
      const delta = Number.isFinite(m.delta) ? m.delta : 0;
      return withBar({ minute: m.minute, buy: round((m.volume + delta) / 2), sell: round((m.volume - delta) / 2), unknown: 0, volume: m.volume });
    });
  }
  minutes.sort((a, b) => a.minute - b.minute);
  return { date, through, source, coverage: round(coverage, 3), vwap: round(sessionVwap(closed, through), 4), minutes };
}

/**
 * Tin `flow` kế tiếp cho một kết nối, hoặc null nếu chưa có phút mới.
 * @param {string} symbol
 * @param {ReturnType<typeof buildFlowState>} state
 * @param {{ date: string, through: number, source: string } | null} last  tin đã gửi trước đó
 */
export function nextFlowMessage(symbol, state, last) {
  if (!state) return null;
  const sameSession = last && last.date === state.date;
  if (sameSession && state.through <= last.through) return null;
  const mode = sameSession && last.source === state.source ? "delta" : "snapshot";
  const minutes = mode === "delta" ? state.minutes.filter((m) => m.minute > last.through) : state.minutes;
  return { symbol, date: state.date, through: state.through, mode, source: state.source, coverage: state.coverage, vwap: state.vwap, minutes };
}

export function parseFlowSymbols(rawSymbols) {
  const symbols = [...new Set((rawSymbols ?? []).map(canonicalSymbol).filter(Boolean))];
  if (!symbols.length) throw new ValidationError("Cần ít nhất 1 mã cho dòng lệnh.");
  if (symbols.length > FLOW_MAX_SYMBOLS) throw new ValidationError(`Dòng lệnh tối đa ${FLOW_MAX_SYMBOLS} mã.`);
  const bad = symbols.filter((s) => !TICKER_RE.test(s) || !isValidSymbol(s) || isIndexSymbol(s));
  if (bad.length) throw new ValidationError(`Mã không hợp lệ: ${bad.join(", ")}.`);
  return symbols;
}

/**
 * @param {{ service: any, hub: any, now?: () => number, intervalMs?: number, concurrency?: number, log?: Console }} deps
 */
export function createWatchlistFlowService({ service, hub, now = Date.now, intervalMs = FLOW_INTERVAL_MS, concurrency = 4, log = console, exchangeOf = null }) {
  const subs = new Set();
  let timer = null;
  let inflight = null;

  async function todayBars(symbol, today) {
    const provider = service.router?.providers?.ssiFcV2;
    if (!provider?.isConfigured?.() || typeof provider.getIntradayOhlcv !== "function") return [];
    // Cùng khoá đệm 60 giây với chu kỳ KL và IFE, nên mở thêm danh mục không gọi SSI thêm lần nữa.
    return service.cache.wrap(`intraday-cycle-today:${symbol}:${today}`, 60_000, () => provider.getIntradayOhlcv(symbol, today).catch(() => []));
  }

  /** Một vòng: vòng đang chạy thì chờ chính vòng đó, không chạy chồng. */
  function tick() {
    if (!inflight) inflight = run().finally(() => { inflight = null; });
    return inflight;
  }

  async function run() {
    if (!subs.size) return;
    const nowDate = new Date(now());
    if (!expectsLiveTicks(nowDate)) return;
    const today = vnDate(nowDate);
    const closedThrough = lastClosedMinute(nowDate);
    const symbols = [...new Set([...subs].flatMap((s) => [...s.symbols]))];
    const queue = [...symbols];
    const worker = async () => {
      while (queue.length) {
        const symbol = queue.shift();
        try {
          const bars = await todayBars(symbol, today);
          // exchangeOf chỉ được truyền khi FEATURE_FLOW_LEDGER bật (runtime.js).
          const exchange = exchangeOf ? await exchangeOf(symbol, today) : null;
          const state = buildFlowState({ date: today, bars, refPrice: hub?.getQuote?.(symbol)?.refPrice ?? null, tickFlow: hub?.getTickFlow?.(symbol) ?? null, closedThrough, exchange });
          for (const sub of subs) {
            if (!sub.symbols.has(symbol)) continue;
            const msg = nextFlowMessage(symbol, state, sub.last.get(symbol) ?? null);
            if (!msg) continue;
            sub.last.set(symbol, { date: msg.date, through: msg.through, source: msg.source });
            sub.send("flow", msg);
          }
        } catch (error) {
          log.warn?.(`[watchlist-flow] ${symbol}: ${error.message}`);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, symbols.length) }, worker));
  }

  function subscribe({ symbols, send }) {
    const sub = { symbols: new Set(parseFlowSymbols(symbols)), send, last: new Map() };
    subs.add(sub);
    if (!timer) {
      timer = setInterval(() => { void trackJob("loop:watchlistFlow", tick); }, intervalMs);
      timer.unref?.();
    }
    void tick();
    return () => {
      subs.delete(sub);
      if (!subs.size) shutdown();
    };
  }

  function shutdown() {
    clearInterval(timer);
    timer = null;
  }

  return { subscribe, tick, shutdown, subscribers: () => subs.size };
}

/**
 * Nối dòng lệnh vào một kết nối /stream. Cờ tắt hoặc không xin `flow=1` thì không làm gì,
 * để luồng giữ nguyên như main.
 * @returns {(() => void) | null}
 */
export function attachFlowToStream({ features, flowService, query, symbols, send }) {
  if (!features?.watchlistPulse || !flowService || String(query?.flow ?? "") !== "1") return null;
  return flowService.subscribe({ symbols, send });
}
