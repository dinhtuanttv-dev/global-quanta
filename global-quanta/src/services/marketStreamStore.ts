// T-042 L3 (18/12/2026): MỘT EventSource cho cả trang khi Gateway bật FEATURE_STREAM_SESSION.
// - retain(mã, nghe) / release: đếm tham chiếu; mã không còn ai cần được giữ thêm LINGER_MS (cuộn qua lại không đổi luồng).
// - Đổi mã bằng POST /api/market/stream/session/:id/symbols (gom DEBOUNCE_MS), không đóng/mở lại SSE như trước.
// - Gateway gửi `ping` mỗi 20 s: im lặng > WATCHDOG_MS, hoặc quay lại tab / có mạng lại mà luồng đã cũ -> mở lại luồng.
// - Trình duyệt tự kết nối lại (onerror): sự kiện `session` mới đến kèm danh sách mã trong URL cũ -> tự gửi phần chênh lệch.
// Chỉ dùng khi /api/market/features báo streamSession === true; nếu không, hook dùng subscribeMarket như main.
import { marketUrl, type MarketQuote } from './marketDataClient';

// T-043: Gateway đã giữ upstream 60 s sau khi bỏ mã; phía trình duyệt chỉ giữ ngắn để cuộn qua lại không POST liên tục.
export const LINGER_MS = 15_000;
export const DEBOUNCE_MS = 60;
export const WATCHDOG_MS = 45_000;
export const POST_TIMEOUT_MS = 10_000;
export const SESSION_WAIT_MS = 10_000;
export const REJECT_RETRY_MS = 15_000;
export const MAX_SYMBOLS = 450; // dưới trần 500 của Gateway (dùng chung mọi người)
const WATCHDOG_EVERY_MS = 10_000;

type QuoteListener = (quote: MarketQuote) => void;
interface Holder { symbols: Set<string>; onQuote: QuoteListener }

export interface StreamStoreDeps {
  createSource?: (url: string) => EventSource;
  post?: (url: string, body: { add: string[]; remove: string[] }, signal?: AbortSignal) => Promise<{ status: number }>;
  now?: () => number;
}

const defaultPost = async (url: string, body: { add: string[]; remove: string[] }, signal?: AbortSignal) => {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store', signal });
  return { status: res.status };
};

export function createMarketStreamStore(deps: StreamStoreDeps = {}) {
  const createSource = deps.createSource ?? ((url: string) => new EventSource(url));
  const post = deps.post ?? defaultPost;
  const now = deps.now ?? (() => Date.now());

  const refs = new Map<string, number>();
  const lingering = new Map<string, ReturnType<typeof setTimeout>>();
  const holders = new Set<Holder>();
  // Quote đầy đủ mới nhất / mã (gộp các bản tin, kể cả bản chỉ có trường đổi của L4): bảng mới retain mã đã có nhận ngay bản đầy đủ.
  const last = new Map<string, MarketQuote>();
  let source: EventSource | null = null;
  let sessionId: string | null = null;
  let server = new Set<string>(); // mã Gateway đang theo cho luồng này
  let syncTimer: ReturnType<typeof setTimeout> | null = null;
  let syncing = false;
  let lastEventAt = 0;
  let watchdog: ReturnType<typeof setInterval> | null = null;
  let backoffMs = 2_000;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let openedAt = 0;
  let inflight: AbortController | null = null;
  const stats = { opens: 0, posts: 0, reopens: 0, rejected: 0 };

  // T-043: tối đa MAX_SYMBOLS — mã đang xem trước, rồi mới mã đang giữ (mới bỏ gần nhất ưu tiên).
  const wanted = () => {
    const out = new Set(refs.keys());
    for (const s of [...lingering.keys()].reverse()) { if (out.size >= MAX_SYMBOLS) break; out.add(s); }
    if (out.size > MAX_SYMBOLS) return new Set([...out].slice(0, MAX_SYMBOLS));
    return out;
  };

  function dispatch(q: MarketQuote) {
    // T-043: mã không còn ai cần (POST bỏ mã chưa xong) không được ghi lại vào cache -> không có mục mồ côi.
    if (!refs.has(q.symbol) && !lingering.has(q.symbol)) return;
    const prev = last.get(q.symbol);
    // Đóng dấu lúc NHẬN số khối ngoại để bản phát lại cho bảng mới giữ đúng tuổi của số đó (không bị coi là mới).
    const stamped = q.foreignBuyVolume != null || q.foreignSellVolume != null ? ({ ...q, foreignAt: now() } as MarketQuote) : q;
    last.set(q.symbol, prev ? mergeFields(prev, stamped) : stamped);
    for (const h of holders) if (h.symbols.has(q.symbol)) h.onQuote(q);
  }

  function open() {
    close(false);
    const syms = [...wanted()].sort();
    if (!syms.length) return;
    stats.opens++;
    server = new Set(syms);
    sessionId = null;
    lastEventAt = now();
    openedAt = now();
    const es = createSource(marketUrl('/api/market/stream', { session: 1, batch: 1, symbols: syms.join(',') }));
    source = es;
    const urlSet = new Set(syms);
    const seen = () => { lastEventAt = now(); };
    es.addEventListener('session', (ev: Event) => {
      seen();
      try { sessionId = (JSON.parse((ev as MessageEvent<string>).data) as { id: string }).id; } catch { sessionId = null; }
      server = new Set(urlSet); // kể cả lần trình duyệt tự kết nối lại: Gateway chỉ biết mã trong URL
      backoffMs = 2_000;
      scheduleSync(0);
    });
    es.addEventListener('quote', (ev: Event) => {
      seen();
      try { dispatch(JSON.parse((ev as MessageEvent<string>).data) as MarketQuote); } catch { /* bỏ qua bản tin lỗi */ }
    });
    // T-042 L4: Gateway bật FEATURE_STREAM_BATCH -> `quotes` [..] (chỉ trường đổi, gộp bằng mergeQuote phía hook). Chưa bật: chỉ có `quote`.
    es.addEventListener('quotes', (ev: Event) => {
      seen();
      try { for (const q of JSON.parse((ev as MessageEvent<string>).data) as MarketQuote[]) dispatch(q); } catch { /* bỏ qua bản tin lỗi */ }
    });
    es.addEventListener('ping', seen);
    // Luồng đóng hẳn (HTTP lỗi): trình duyệt KHÔNG tự nối lại -> tự mở lại, giãn dần tới 30 s.
    es.onerror = () => {
      if (es !== source || es.readyState !== 2 || retryTimer) return;
      retryTimer = setTimeout(() => { retryTimer = null; if (es === source) reopen(); }, backoffMs);
      backoffMs = Math.min(backoffMs * 2, 30_000);
    };
    es.addEventListener('status', seen);
    es.addEventListener('index', seen);
    if (!watchdog && typeof setInterval !== 'undefined') {
      watchdog = setInterval(() => { if (source && now() - lastEventAt > WATCHDOG_MS) reopen(); }, WATCHDOG_EVERY_MS);
    }
  }

  function close(clearWatchdog = true) {
    if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
    inflight?.abort();
    inflight = null;
    source?.close();
    source = null;
    sessionId = null;
    server = new Set();
    if (clearWatchdog && watchdog) { clearInterval(watchdog); watchdog = null; }
  }

  function reopen() { stats.reopens++; open(); }

  let syncDue = 0;
  function scheduleSync(ms = DEBOUNCE_MS) {
    const due = now() + ms;
    if (syncTimer) { if (due >= syncDue) return; clearTimeout(syncTimer); } // lượt sớm hơn thay lượt muộn (VD session đến khi đang chờ 10 s)
    syncDue = due;
    syncTimer = setTimeout(() => { syncTimer = null; void sync(); }, ms);
  }

  const differs = () => { const w = wanted(); return [...w].some((s) => !server.has(s)) || [...server].some((s) => !w.has(s)); };

  async function sync() {
    const want = wanted();
    if (!want.size) { close(); return; }
    if (!source) { open(); return; }
    if (syncing) return; // lượt đang bay tự lên lịch lại khi xong
    if (!sessionId) {
      // T-043: Gateway không gửi `session` (VD vừa tắt cờ) -> đổi mã bằng cách mở lại luồng như main, tối đa mỗi SESSION_WAIT_MS.
      if (differs()) { if (now() - openedAt >= SESSION_WAIT_MS) reopen(); else scheduleSync(SESSION_WAIT_MS - (now() - openedAt)); }
      return;
    }
    const add = [...want].filter((s) => !server.has(s));
    const remove = [...server].filter((s) => !want.has(s));
    if (!add.length && !remove.length) return;
    syncing = true;
    const id = sessionId;
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    inflight = ctl;
    const timeout = setTimeout(() => ctl?.abort(), POST_TIMEOUT_MS);
    let status = 0;
    try {
      stats.posts++;
      status = (await post(marketUrl(`/api/market/stream/session/${encodeURIComponent(id)}/symbols`), { add, remove }, ctl?.signal)).status;
    } catch { status = -1; } finally {
      clearTimeout(timeout);
      if (inflight === ctl) inflight = null;
      syncing = false;
    }
    // T-043: kết quả của phiên cũ (trình duyệt đã nối lại sang phiên mới) không được sửa danh sách của phiên mới.
    if (id !== sessionId) { if (source) scheduleSync(); return; }
    if (status === 200) { for (const s of add) server.add(s); for (const s of remove) server.delete(s); }
    else if (status === 410) { reopen(); return; } // phiên hết: mở lại luồng với đúng danh sách
    else {
      // 429 quá tải / 400 / mạng lỗi / quá hạn: GIỮ luồng đang chạy cho mọi bảng, thử lại phần chênh lệch sau REJECT_RETRY_MS.
      stats.rejected++;
      scheduleSync(REJECT_RETRY_MS);
      return;
    }
    if (differs()) scheduleSync();
  }

  function retain(symbols: string[], onQuote: QuoteListener): () => void {
    const syms = new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean));
    const holder: Holder = { symbols: syms, onQuote };
    holders.add(holder);
    for (const s of syms) {
      refs.set(s, (refs.get(s) ?? 0) + 1);
      const t = lingering.get(s);
      if (t) { clearTimeout(t); lingering.delete(s); }
    }
    if (!source) open(); else scheduleSync();
    const have = [...syms].map((s) => last.get(s)).filter((q): q is MarketQuote => Boolean(q));
    if (have.length) queueMicrotask(() => { if (holders.has(holder)) for (const q of have) onQuote(q); });
    let released = false;
    return () => {
      if (released) return;
      released = true;
      holders.delete(holder);
      for (const s of syms) {
        const n = (refs.get(s) ?? 1) - 1;
        if (n > 0) { refs.set(s, n); continue; }
        refs.delete(s);
        lingering.set(s, setTimeout(() => { lingering.delete(s); last.delete(s); scheduleSync(); }, LINGER_MS));
      }
    };
  }

  /** Quay lại tab / có mạng lại: luồng đã im lâu thì mở lại ngay (không chờ watchdog). */
  function wake() {
    if (wanted().size && (!source || now() - lastEventAt > WATCHDOG_MS)) reopen();
  }

  return {
    retain,
    wake,
    stats: () => ({ ...stats, symbols: wanted().size, lingering: lingering.size, sessionId, open: Boolean(source) }),
    /** Chỉ cho test. */
    _reset() { last.clear(); for (const t of lingering.values()) clearTimeout(t); lingering.clear(); refs.clear(); holders.clear(); if (syncTimer) clearTimeout(syncTimer); syncTimer = null; close(); },
  };
}

/** Như mergeQuote của useBoardQuotes: trường rỗng (null / undefined / mảng rỗng) giữ giá trị cũ. */
function mergeFields(prev: MarketQuote, next: MarketQuote): MarketQuote {
  const out = { ...prev } as Record<string, unknown>;
  for (const [k, v] of Object.entries(next)) {
    if (v === null || v === undefined || (Array.isArray(v) && v.length === 0)) continue;
    out[k] = v;
  }
  return out as unknown as MarketQuote;
}

let shared: ReturnType<typeof createMarketStreamStore> | null = null;
/** Kho dùng chung cho cả trang (tạo lười). */
export function marketStreamStore() {
  if (!shared) {
    shared = createMarketStreamStore();
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => shared?.wake());
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') shared?.wake(); });
    }
  }
  return shared;
}
