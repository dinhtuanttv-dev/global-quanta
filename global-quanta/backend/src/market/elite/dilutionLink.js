// T-302 (cờ dilutionV2) — nối đợt phát hành với ngày cổ phiếu mới giao dịch, bản 2. Hàm thuần, chỉ dùng tin đã công bố tới phiên tính. CHỈ HIỂN THỊ.
// Sửa 4 lỗi của bản 1 (dilution.js): nối vào lần niêm yết công bố từ TRƯỚC đợt phát hành (ABB, BID 12/2026: nhiều khả năng là hàng hết hạn chế
// chuyển nhượng); chỉ trả đợt đầu tiên nên giấu quyền mua cùng ngày (ABB 50%, SJS 67%); gộp độ trễ của hai loại; cắt ở 60 phiên.
// Đặc tả: docs/ta-thoi-diem-su-kien/03_DUONG_MUA_PHA_LOANG.md mục 3.
import { rightsPrice } from "../fundamentals/sharesEps.js";
import { PX_RULES, qtyOf } from "./dilution.js";

export const DIL_V2 = Object.freeze({
  version: "PX-v1 (28/12/2026)", chartMin: 5, /** Công bố niêm yết → giao dịch, ngày lịch. Lâu hơn thường không phải cổ phiếu mới phát hành. */ maxNotice: 60,
  linkDays: 120, /** Số lượng khớp thì cho chờ lâu hơn (SHB 2026: 240 ngày). */ linkDaysMatched: 270, minOwnLags: 2,
  /** Độ trễ mặc định, phiên. Quyền mua đếm từ hạn nộp tiền. */ lagIssue: 32, lagRights: 41, maxLag: 130, postAfterListing: 5, /** Quá ngày ước tính mà chưa có công bố: còn hiện thêm ngần này phiên. */ lateGrace: 20, preSessions: PX_RULES.preSessions,
});
const CATS = new Set(["STOCK", "BONUS", "RIGHTS"]);
const fin = Number.isFinite, addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10), days = (a, b) => (Date.parse(b) - Date.parse(a)) / 864e5;
const median = (a) => { const s = [...a].sort((x, y) => x - y), k = s.length >> 1; return !s.length ? null : s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
const kind = (e) => (e.cat === "RIGHTS" ? "R" : "S");
/** Mốc mà cổ phiếu mới chỉ có thể về sau đó: hạn nộp tiền với quyền mua, GDKHQ với loại còn lại. */
export const baseOf = (e) => (e.cat === "RIGHTS" && e.end && e.end > e.ex ? e.end : e.ex);
/** "Phát hành 803,391,974 cp cho CĐHH, giá 10000 đ/cp" -> 803391974. Chỉ nhận số đứng ngay trước "cp". */
const issueQty = (title) => { const m = String(title ?? "").match(/([\d.,]{4,})\s*(?:cp|cổ phiếu)\b/i); return m ? Number(m[1].replace(/[.,]/g, "")) : null; };

/**
 * Các đợt phát hành của MỘT mã, tăng dần theo GDKHQ, mỗi đợt kèm lần niêm yết đã nối (hoặc null).
 * Mỗi lần niêm yết chỉ thuộc một ngày GDKHQ và một loại; các đợt cùng ngày, cùng loại dùng chung.
 */
export function linkIssues(events, asOf, { min = DIL_V2.chartMin, rules = DIL_V2 } = {}) {
  const known = (e) => !e.disclosed || e.disclosed <= asOf;
  const all = (events ?? []).filter((e) => CATS.has(e.cat) && e.ex && fin(e.ratio) && e.ratio > 0 && known(e)).sort((a, b) => a.ex.localeCompare(b.ex));
  const adds = (events ?? []).filter((e) => e.cat === "ADD_LISTING" && e.date && known(e)), used = new Set(), groups = new Map();
  for (const e of all) { const k = `${e.ex}|${kind(e)}`; (groups.get(k) ?? groups.set(k, []).get(k)).push(e); }
  const out = [];
  for (const g of groups.values()) {
    const base = baseOf(g[0]), ex = g[0].ex, twin = groups.get(`${ex}|R`)?.[0], twinQty = twin && issueQty(twin.title);
    // Số lượng dự tính: quyền mua ghi ngay trong tiêu đề; thưởng / cổ tức cùng ngày với quyền mua thì suy từ số cổ phiếu gốc của đợt quyền mua đó.
    const total = g.reduce((s, e) => s + e.ratio, 0), want = kind(g[0]) === "R" ? issueQty(g[0].title) : twinQty ? (twinQty / twin.ratio) * total : null;
    const fit = (a) => { const q = qtyOf(a.title); return want && q ? q / want : null; }, low = kind(g[0]) === "R" ? 0.5 : 0.9;
    const cand = adds.filter((a) => {
      if (used.has(a) || a.date <= base || (a.disclosed && (a.disclosed < base || days(a.disclosed, a.date) > rules.maxNotice))) return false;
      const r = fit(a), ok = r != null && r >= low && r <= 1.1; return days(base, a.date) <= (ok ? rules.linkDaysMatched : rules.linkDays);
    });
    // Số lượng chỉ để XẾP HẠNG (cổ đông thường không đăng ký mua hết): có số dự tính thì lấy lần gần nó nhất, không thì lần lớn nhất.
    const score = (a) => { const r = fit(a); return r != null ? -Math.abs(Math.log(r)) : (qtyOf(a.title) ?? 0); };
    // Ngoài khung ngày thường: lấy lần khớp SỚM NHẤT (ABB 2026: quyền mua về 19/06, cổ tức cổ phiếu về 12/08).
    const near = cand.filter((a) => days(base, a.date) <= rules.linkDays), first = (a, b) => (b.date < a.date ? b : a);
    const hit = near.length ? near.reduce((a, b) => (score(b) > score(a) ? b : a)) : cand.length ? cand.reduce(first) : null; if (hit) used.add(hit);
    for (const e of g) if (e.ratio >= min) out.push({ ev: e, base, listing: hit?.date ?? null });
  }
  return out;
}

/** Độ trễ mốc -> giao dịch (phiên) của các đợt đã giao dịch tới `asOf`, tách hai loại. */
export function lagsByKind(events, asOf, clock, rules = DIL_V2) {
  const out = { S: [], R: [] };
  for (const x of linkIssues(events, asOf, { min: PX_RULES.dilMin, rules })) if (x.listing && x.listing <= asOf) { const n = clock.between(x.base, x.listing); if (n > 0 && n <= rules.maxLag) out[kind(x.ev)].push(n); }
  return out;
}
export function marketLagV2(allEvents, asOf, clock, rules = DIL_V2) {
  const by = new Map(), all = { S: [], R: [] }; for (const e of allEvents ?? []) (by.get(e.t) ?? by.set(e.t, []).get(e.t)).push(e);
  for (const ev of by.values()) { const l = lagsByKind(ev, asOf, clock, rules); all.S.push(...l.S); all.R.push(...l.R); }
  const pick = (a, d) => (a.length >= 10 ? Math.round(median(a)) : d); return { S: pick(all.S, rules.lagIssue), R: pick(all.R, rules.lagRights), n: { S: all.S.length, R: all.R.length } };
}

/** Phần giá trị mất nếu có quyền mà không đăng ký: 1 − giá sau pha loãng / giá trước. Không dương (giá phát hành ≥ thị giá) -> null. */
export function skipLoss(p, ratio, price) { if (!(p > 0 && ratio > 0 && price > 0)) return null; const r = ratio / 100, v = 1 - (p + r * price) / ((1 + r) * p); return v > 0 ? Math.round(v * 1e4) / 1e4 : null; }

/** Danh sách đợt cho chart và thẻ. `pcum(ex)` = giá thật (đồng) phiên trước GDKHQ. */
export function issueList({ events, asOf, clock, market, pcum = () => null, since = addDays(asOf, -400), rules = DIL_V2 }) {
  const own = lagsByKind(events, asOf, clock, rules), linked = linkIssues(events, asOf, { rules });
  return linked.filter((x) => x.ev.ex >= since).map(({ ev, base, listing }) => {
    const k = kind(ev), mine = own[k].length >= rules.minOwnLags, lag = mine ? Math.round(median(own[k])) : market?.[k] ?? (k === "R" ? rules.lagRights : rules.lagIssue), est = listing ?? clock.shift(base, lag);
    const price = k === "R" ? rightsPrice(ev) : null, alone = !linked.some((o) => o.ev !== ev && o.ev.ex === ev.ex);
    return { ex: ev.ex, cat: ev.cat, ratio: ev.ratio, disclosed: ev.disclosed ?? null, record: ev.record ?? null, due: k === "R" ? ev.end ?? null : null, price, listing: est, basis: listing ? "ANNOUNCED" : mine ? "ESTIMATED_OWN" : "ESTIMATED_MARKET", nOwn: own[k].length,
      listed: Boolean(listing && listing <= asOf), /** Qua ngày ước tính mà chưa thấy công bố. */ late: !listing && est <= asOf, /** Cùng ngày còn đợt khác thì giá trước GDKHQ gánh cả hai, không tách được. */ skipLoss: price && alone ? skipLoss(pcum(ev.ex), ev.ratio, price) : null };
  });
}

/** Pha vòng đời, cùng hình dạng với dilutionPhase bản 1, thêm `parts` khi một ngày GDKHQ có nhiều đợt. */
export function dilutionPhaseV2({ asOf, events, clock, market, rules = DIL_V2 }) {
  const list = issueList({ events, asOf, clock, market, since: addDays(asOf, -300), rules }).filter((x) => x.ratio >= PX_RULES.dilMin), by = new Map();
  for (const x of list) (by.get(x.ex) ?? by.set(x.ex, []).get(x.ex)).push(x);
  // Đợt đã quá ngày ước tính mà chưa thấy công bố xếp cuối, không che đợt đang chờ (ABB: cổ tức tháng 7 che đợt tháng 12).
  const order = [...by].sort((a, b) => Number(a[1].every((x) => x.late)) - Number(b[1].every((x) => x.late)));
  for (const [ex, parts] of order) {
    const to = clock.between(asOf, ex); if (to > rules.preSessions) continue;
    const end = (x) => clock.shift(x.listing, x.late ? rules.lateGrace : rules.postAfterListing);
    const live = to > 0 ? parts : parts.filter((x) => asOf <= end(x)); if (!live.length) continue;
    // Phần sắp giao dịch sớm nhất làm phần chính; đã giao dịch hết thì lấy phần cuối.
    const wait = live.filter((x) => !x.listed && !x.late).sort((a, b) => a.listing.localeCompare(b.listing)), p = wait[0] ?? live.find((x) => x.late) ?? live[live.length - 1];
    const base = { ex, cat: p.cat, ratio: p.ratio, record: p.record, disclosed: p.disclosed, listing: p.listing, listingBasis: p.basis, late: p.late, lag: clock.between(ex, p.listing), until: end(p), ownLag: null, nOwn: p.nOwn,
      ...(live.length > 1 ? { parts: live.map(({ cat, ratio, listing, basis, listed, due }) => ({ cat, ratio, listing, basis, listed, due })) } : {}) };
    return to > 0 ? { phase: "PRE_EX", sessionsTo: to, ...base } : { phase: "POST_EX", day: -to, listed: p.listed, ...base };
  }
  return { phase: "NONE" };
}
