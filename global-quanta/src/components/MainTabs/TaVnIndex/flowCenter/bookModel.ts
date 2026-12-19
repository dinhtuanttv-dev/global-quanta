// Đồng hồ áp lực sổ lệnh (T-065 ĐĐ PR 8): tính từ sổ lệnh 10 bước giá mà luồng giá đã gửi cho chart (0 request mới).
// Mô tả, chưa kiểm định: sổ lệnh là lệnh CHỜ, có thể đặt rồi huỷ; không phải dòng tiền đã khớp.
export interface BookLevel { price: number; volume: number }
export interface BookQuote {
  symbol: string; price: number | null; ceiling: number | null; floor: number | null;
  bid: BookLevel[]; ask: BookLevel[]; time: string | null; session?: string | null;
}
/** Số bước giá cho mất cân bằng: 3, khớp với bản ghi theo phút của Gateway (/book-minutes) để so được với lịch sử. */
export const GAUGE_LEVELS = 3;
export const DEPTH_LEVELS = 10;
/** Bản tin cũ hơn 60 giây: không coi là trực tiếp. */
export const LIVE_STALE_MS = 60_000;
export const SPARK_MINUTES = 30;

export const sideSum = (levels: BookLevel[] | undefined, n: number) =>
  (levels ?? []).slice(0, n).reduce((s, l) => s + (Number.isFinite(l?.volume) ? Math.max(0, l.volume) : 0), 0);

/** Mất cân bằng (dư mua − dư bán) ÷ tổng trên n bước giá tốt nhất, trong [−1, 1]; null khi sổ trống. */
export function bookImbalance(q: Pick<BookQuote, "bid" | "ask">, n = GAUGE_LEVELS) {
  const bid = sideSum(q.bid, n), ask = sideSum(q.ask, n);
  return { bid, ask, imb: bid + ask > 0 ? (bid - ask) / (bid + ask) : null };
}

/** Khoá trần: giá khớp = trần, dư mua tốt nhất ở trần, không còn dư bán -> chỉ còn hàng đợi mua. Khoá sàn ngược lại. */
export function limitQueue(q: BookQuote): { kind: "CEILING" | "FLOOR"; price: number; volume: number } | null {
  const b0 = q.bid?.[0], a0 = q.ask?.[0];
  if (q.ceiling && q.price === q.ceiling && b0?.price === q.ceiling && sideSum(q.ask, DEPTH_LEVELS) === 0) return { kind: "CEILING", price: q.ceiling, volume: b0.volume };
  if (q.floor && q.price === q.floor && a0?.price === q.floor && sideSum(q.bid, DEPTH_LEVELS) === 0) return { kind: "FLOOR", price: q.floor, volume: a0.volume };
  return null;
}

const vnDate = (ms: number) => new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10);
/** Phút trong ngày theo giờ VN. */
export const vnMinute = (ms: number) => { const d = new Date(ms + 7 * 3_600_000); return d.getUTCHours() * 60 + d.getUTCMinutes(); };

/** Trực tiếp khi: luồng báo phiên đang chạy (không phải đóng cửa / nghỉ trưa), bản tin thuộc hôm nay và mới hơn 60 giây. */
export function isLive(q: BookQuote | null, streamSession: string | null | undefined, receivedAt: number | null, now: number) {
  if (!q || receivedAt == null || now - receivedAt > LIVE_STALE_MS) return false;
  const s = (streamSession ?? q.session ?? "").toUpperCase();
  if (!s || s === "CLOSED" || s === "BREAK") return false;
  if (q.time && /^\d{4}-\d{2}-\d{2}/.test(q.time) && q.time.slice(0, 10) !== vnDate(now)) return false;
  return sideSum(q.bid, DEPTH_LEVELS) + sideSum(q.ask, DEPTH_LEVELS) > 0;
}

export interface MinutePoint { m: number; imb: number; n: number }
/** Trung bình mất cân bằng theo phút ở phía trình duyệt (giữ SPARK_MINUTES phút gần nhất). */
export function createMinuteAverager(keep = SPARK_MINUTES) {
  const rows = new Map<number, { sum: number; n: number }>();
  return {
    push(imb: number | null, atMs: number) {
      if (imb == null || !Number.isFinite(imb)) return;
      const m = vnMinute(atMs);
      const r = rows.get(m) ?? { sum: 0, n: 0 };
      r.sum += imb; r.n += 1; rows.set(m, r);
      for (const k of [...rows.keys()].sort((a, b) => a - b).slice(0, Math.max(0, rows.size - keep))) rows.delete(k);
    },
    points(): MinutePoint[] { return [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([m, r]) => ({ m, imb: r.sum / r.n, n: r.n })); },
    reset() { rows.clear(); },
  };
}

/** Lịch sử từ /book-minutes (Gateway ghi khi bật FEATURE_BOOK_RECORDER): i = mất cân bằng ×1000. */
export interface BookMinutesResponse { symbol: string; date: string | null; source: string; minutes: { m: number[]; i: number[]; n: number[] } | null }
export function historyPoints(r: BookMinutesResponse | null | undefined): MinutePoint[] {
  const mm = r?.minutes;
  if (!mm?.m?.length) return [];
  return mm.m.map((m, k) => ({ m, imb: (mm.i?.[k] ?? 0) / 1000, n: mm.n?.[k] ?? 0 }));
}
/** Gộp lịch sử với phút trình duyệt tự gom: phút trình duyệt (mới hơn) đè lên. */
export function mergePoints(history: MinutePoint[], local: MinutePoint[], keep = SPARK_MINUTES): MinutePoint[] {
  const by = new Map<number, MinutePoint>();
  for (const p of history) by.set(p.m, p);
  for (const p of local) by.set(p.m, p);
  return [...by.values()].sort((a, b) => a.m - b.m).slice(-keep);
}

export const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export function imbalanceText(imb: number | null): { text: string; tone: "buy" | "sell" | "flat" | "none" } {
  if (imb == null) return { text: "sổ lệnh trống", tone: "none" };
  const pct = Math.round(Math.abs(imb) * 100);
  if (imb >= 0.2) return { text: `dư mua nhiều hơn dư bán (lệch ${pct}%)`, tone: "buy" };
  if (imb <= -0.2) return { text: `dư bán nhiều hơn dư mua (lệch ${pct}%)`, tone: "sell" };
  return { text: `hai bên gần cân bằng (lệch ${pct}%)`, tone: "flat" };
}
/** Góc kim đồng hồ bán nguyệt: −1 -> 180° (trái, bán), 0 -> 90°, +1 -> 0° (phải, mua). */
export const needleAngle = (imb: number) => 90 - Math.max(-1, Math.min(1, imb)) * 90;
