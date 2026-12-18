// T-042 L4 (18/12/2026, FEATURE_STREAM_BATCH): gom quote của MỘT luồng SSE theo cửa sổ `intervalMs` thành một sự kiện `quotes` [..],
// mỗi mã chỉ giữ bản mới nhất và chỉ gửi trường đã đổi so với lần gửi trước (luôn kèm symbol; trình duyệt gộp bằng mergeQuote).
// Backpressure: res.write trả false -> ngừng ghi tới 'drain'; trong lúc chờ vẫn chỉ giữ bản mới nhất / mã (không dồn hàng đợi).
// Sự kiện khác (status, index, session, flow, ping) gửi ngay như cũ.

const same = (a, b) => a === b || (a && b && typeof a === "object" && JSON.stringify(a) === JSON.stringify(b));

// Trường khối ngoại luôn đi kèm mọi delta có thay đổi khác (T-043): trình duyệt đóng dấu "khối ngoại mới lúc nào" theo bản tin có
// trường này; chỉ gửi khi đổi thì mã ít giao dịch khối ngoại bị báo nhầm "số cũ" sau 5 phút.
const ALWAYS = ["foreignBuyVolume", "foreignSellVolume"];

/** Trường đã đổi của `next` so với `prev` (luôn có symbol). prev rỗng -> nguyên bản. */
export function quoteDelta(prev, next) {
  if (!prev) return next;
  const out = { symbol: next.symbol };
  let n = 0;
  for (const [k, v] of Object.entries(next)) {
    if (k === "symbol" || v === undefined) continue;
    if (!same(prev[k], v)) { out[k] = v; n++; }
  }
  if (!n) return null;
  for (const k of ALWAYS) if (next[k] !== undefined && next[k] !== null && !(k in out)) out[k] = next[k];
  return out;
}

export function createBatchedSender({ write, onDrain, onStuck = () => {}, stuckMs = 30_000, intervalMs = 100, setTimer = setTimeout, clearTimer = clearTimeout }) {
  const pending = new Map(); // symbol -> quote đầy đủ mới nhất
  const sent = new Map(); // symbol -> bản đã gửi gần nhất (đầy đủ)
  const held = new Map(); // khi nghẽn: sự kiện khác, giữ bản mới nhất theo loại (+ mã chỉ số)
  let timer = null, blocked = false, closed = false, stuckTimer = null;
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
    if (ok === false) block();
  }
  function block() {
    if (blocked) return;
    blocked = true; stats.blocked++;
    // Mạng không đọc kịp quá stuckMs -> đóng luồng (trình duyệt tự mở lại), không để bộ đệm ghi phình mãi.
    stuckTimer = setTimer(() => { stuckTimer = null; if (blocked && !closed) onStuck(); }, stuckMs);
    stuckTimer?.unref?.();
    onDrain(() => {
      blocked = false;
      if (stuckTimer) clearTimer(stuckTimer);
      stuckTimer = null;
      if (closed) return;
      const others = [...held.values()];
      held.clear();
      for (const chunk of others) if (write(chunk) === false) { block(); return; }
      if (pending.size) schedule();
    });
  }
  function schedule() { if (!timer && !closed) { timer = setTimer(flush, intervalMs); timer?.unref?.(); } }

  return {
    send(event, data) {
      if (closed) return;
      if (event === "quote" && data?.symbol) {
        stats.quotesIn++;
        pending.set(data.symbol, pending.has(data.symbol) ? { ...pending.get(data.symbol), ...stripEmpty(data) } : data);
        if (!blocked) schedule();
        return;
      }
      const chunk = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
      if (blocked) { held.set(`${event}:${data?.code ?? data?.symbol ?? ""}`, chunk); return; }
      if (write(chunk) === false) block();
    },
    /** Quên bản đã gửi của các mã (bỏ / thêm lại mã) -> lần gửi sau là bản đầy đủ. */
    forget(symbols) { for (const s of symbols) { sent.delete(s); pending.delete(s); } },
    close() { closed = true; if (timer) clearTimer(timer); if (stuckTimer) clearTimer(stuckTimer); timer = null; stuckTimer = null; pending.clear(); held.clear(); sent.clear(); },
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
