// B4 (17/12/2026, docs/vi-mo-tac-dong/02 §4) — "giá đã đi bao xa kể từ tin" cho MỘT mã đang chọn ở Vĩ mô › Tác động (FEATURE_IMPACT_V2).
// CHỈ MÔ TẢ, như đọc biểu đồ: lợi suất thô của mã và của VN-Index để riêng, KHÔNG tính lợi suất vượt theo chiều tín hiệu, KHÔNG gộp
// nhiều mã, KHÔNG đọc sổ chấm `ledger-eval` — sổ X6-F đang bịt mắt (research/impact/X6-F-prereg.md) và IMP-r1 chưa khoá.
// Mốc: giá đóng cửa phiên công bố (phiên cuối có ngày ≤ ngày tin theo giờ VN) -> phiên mới nhất. Cổ phiếu dùng giá điều chỉnh.
import { vnDateOf } from "../catalystValidation/eventStudy.js";

const r4 = (v) => (Number.isFinite(v) ? Math.round(v * 1e4) / 1e4 : null);
const lastOnOrBefore = (bars, d) => { let k = -1; for (let i = 0; i < bars.length; i++) if (bars[i].date <= d) k = i; else break; return k; };

/** Thẻ trực tiếp của một mã trong snapshot, khử trùng theo sourceId (một tin có thể nằm ở nhiều ngành). */
export function directCardsOf(snapshot, ticker) {
  const seen = new Map();
  for (const s of snapshot?.sectors ?? []) for (const c of s.primaryCards ?? []) {
    if (c.ticker !== ticker || seen.has(c.sourceId)) continue;
    seen.set(c.sourceId, { sourceId: c.sourceId, title: c.sourceTitle ?? "", direction: c.direction ?? "none", horizon: c.horizon ?? null });
  }
  return [...seen.values()];
}

/** Một dòng phản ứng: null nếu thiếu ngày tin hoặc thiếu giá. */
export function reactionRow(card, eventIso, bars, index) {
  if (!eventIso) return { ...card, publishedAt: null, reasonVi: "Không tìm thấy ngày đăng của tin trong Event Radar." };
  const d = vnDateOf(eventIso);
  const sb = (bars ?? []).filter((b) => Number.isFinite(b.close) && b.close > 0);
  const ib = (index ?? []).filter((b) => Number.isFinite(b.close) && b.close > 0);
  const k = lastOnOrBefore(sb, d), j = lastOnOrBefore(ib, d);
  if (k < 0 || !sb.length) return { ...card, publishedAt: eventIso, reasonVi: "Chưa có dữ liệu giá quanh ngày tin." };
  const last = sb[sb.length - 1], ilast = ib[ib.length - 1];
  return {
    ...card, publishedAt: eventIso, baseDate: sb[k].date, lastDate: last.date, sessions: sb.length - 1 - k, partial: Boolean(last.partial),
    stockPct: r4(last.close / sb[k].close - 1),
    indexPct: j >= 0 && ilast ? r4(ilast.close / ib[j].close - 1) : null,
  };
}

/**
 * @param {{ readSnapshot: ()=>Promise<any>, getBars: (symbol:string, from:string)=>Promise<{date:string,close:number,partial?:boolean}[]>,
 *           getRadarEvent: (id:string)=>Promise<any>, now?: ()=>number, ttlMs?: number, maxEntries?: number, maxCards?: number }} deps
 */
export function createPriceReaction({ readSnapshot, getBars, getRadarEvent, now = Date.now, ttlMs = 10 * 60_000, maxEntries = 200, maxCards = 12 }) {
  const cache = new Map();
  async function compute(ticker) {
    const snap = await readSnapshot();
    const cards = directCardsOf(snap, ticker).slice(0, maxCards);
    const base = { ticker, asOf: new Date(now()).toISOString(), scannedAt: snap?.scannedAt ?? null, method: "price-reaction-v1",
      noteVi: "Biến động thô từ giá đóng cửa phiên công bố tới phiên mới nhất; giá cổ phiếu điều chỉnh. Không phải lợi suất vượt theo chiều tín hiệu, không phải kiểm định." };
    if (!cards.length) return { ...base, items: [] };
    const dates = await Promise.all(cards.map(async (c) => { const ev = await getRadarEvent(c.sourceId).catch(() => null); return ev?.publishedAt ?? ev?.firstSeenAt ?? null; }));
    const known = dates.filter(Boolean).map((x) => vnDateOf(x)).sort();
    if (!known.length) return { ...base, items: cards.map((c) => reactionRow(c, null)) };
    const from = new Date(Date.parse(`${known[0]}T00:00:00Z`) - 10 * 86_400_000).toISOString().slice(0, 10);
    const [bars, index] = await Promise.all([getBars(ticker, from).catch(() => []), getBars("VNINDEX", from).catch(() => [])]);
    return { ...base, items: cards.map((c, i) => reactionRow(c, dates[i], bars, index)) };
  }
  return {
    async ticker(raw) {
      const ticker = String(raw ?? "").trim().toUpperCase();
      if (!/^[A-Z0-9]{3,5}$/.test(ticker)) throw Object.assign(new Error("Mã không hợp lệ."), { statusCode: 400 });
      const hit = cache.get(ticker);
      if (hit && now() - hit.at < ttlMs) return hit.value;
      const value = await compute(ticker);
      cache.delete(ticker); cache.set(ticker, { at: now(), value });
      while (cache.size > maxEntries) cache.delete(cache.keys().next().value);
      return value;
    },
    size: () => cache.size,
  };
}
