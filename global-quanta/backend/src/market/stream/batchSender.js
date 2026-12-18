// T-042 L4 (18/12/2026, FEATURE_STREAM_BATCH): gom quote của MỘT luồng SSE theo cửa sổ `intervalMs` thành một sự kiện `quotes` [..],
// mỗi mã chỉ giữ bản mới nhất và chỉ gửi trường đã đổi so với lần gửi trước (luôn kèm symbol; trình duyệt gộp bằng mergeQuote).
// Backpressure: res.write trả false -> ngừng ghi tới 'drain'; trong lúc chờ vẫn chỉ giữ bản mới nhất / mã (không dồn hàng đợi).
// Sự kiện khác (status, index, session, flow, ping) gửi ngay như cũ.

const same = (a, b) => a === b || (a && b && typeof a === "object" && JSON.stringify(a) === JSON.stringify(b));

/** Trường đã đổi của `next` so với `prev` (luôn có symbol). prev rỗng -> nguyên bản. */
export function quoteDelta(prev, next) {
  if (!prev) return next;
  const out = { symbol: next.symbol };
  let n = 0;
  for (const [k, v] of Object.entries(next)) {
    if (k === "symbol" || v === undefined) continue;
    if (!same(prev[k], v)) { out[k] = v; n++; }
  }
  return n ? out : null;
}

export function createBatchedSender({ write, onDrain, intervalMs = 100, setTimer = setTimeout, clearTimer = clearTimeout }) {
  const pending = new Map(); // symbol -> quote đầy đủ mới nhất
  const sent = new Map(); // symbol -> bản đã gửi gần nhất (đầy đủ)
  let timer = null, blocked = false, closed = false;
  const stats = { events: 0, quotesIn: 0, quotesOut: 0, skipped: 0, blocked: 0 };

  function flush() {
    timer = null;
    if (closed || blocked || !pending.size) return;
    const list = [];
    for (const [sym, q] of pending) {
      const d = quoteDelta(sent.get(sym), q);
      sent.set(sym, q);
      if (d) list.push(d); else stats.skipped++;
    }
    pending.clear();
    if (!list.length) return;
    stats.events++; stats.quotesOut += list.length;
    const ok = write(`event: quotes\ndata: ${JSON.stringify(list)}\n\n`);
    if (ok === false) { blocked = true; stats.blocked++; onDrain(() => { blocked = false; if (pending.size) schedule(); }); }
  }
  function schedule() { if (!timer && !closed) timer = setTimer(flush, intervalMs); }

  return {
    send(event, data) {
      if (closed) return;
      if (event === "quote" && data?.symbol) {
        stats.quotesIn++;
        pending.set(data.symbol, pending.has(data.symbol) ? { ...pending.get(data.symbol), ...stripEmpty(data) } : data);
        if (!blocked) schedule();
        return;
      }
      write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    },
    close() { closed = true; if (timer) clearTimer(timer); timer = null; pending.clear(); },
    stats: () => ({ ...stats, pending: pending.size, blocked }),
    _flushForTest: flush,
  };
}

// Giữ giá trị cũ khi bản tin mới thiếu trường (cùng quy tắc mergeQuote phía trình duyệt).
function stripEmpty(q) {
  const o = {};
  for (const [k, v] of Object.entries(q)) if (v !== null && v !== undefined && !(Array.isArray(v) && v.length === 0)) o[k] = v;
  return o;
}
