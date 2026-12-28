// PX0 + PX-L (18/11/2026) — dịch vụ vòng đời đợt pha loãng: pha theo mã cho bảng quyết định, hồ sơ một mã (lịch sử + độ trễ niêm yết),
// và SỔ THEO DÕI TIẾN PX-L: mỗi đợt pha loãng ≥ 10% có GDKHQ từ 19/11/2026 trong vũ trụ bảng E1 được ghi TRƯỚC khi có kết quả, chấm ở
// 10 / 20 / 30 phiên sau phiên ex+1 so với đối chứng cùng ngày (trung bình vũ trụ, giá điều chỉnh) — cùng định nghĩa PX-r1. Chỉ hiển thị.
import { dilutionHistory, dilutionPhase, dilutiveEvents, linkListing, listingLags, marketListingLag, PX_R1, PX_RULES, PX_VERSION, sessionClock } from "./dilution.js";
import { DIL_V2, dilutionPhaseV2, issueList, linkIssues, marketLagV2 } from "./dilutionLink.js";

export const PXL_START = "2026-11-19";
export const PXL_KV = "local:elite:px:ledger";
const H = [10, 20, 30];
const r6 = (v) => (Number.isFinite(v) ? Math.round(v * 1e6) / 1e6 : null);

export function pxLedgerSummary(entries) {
  const out = { registered: entries.length, listed: entries.filter((e) => e.listing && e.listingSeen).length };
  for (const h of H) {
    const xs = entries.map((e) => e.x?.[h]).filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
    out[h] = xs.length ? { n: xs.length, mean: r6(xs.reduce((a, b) => a + b, 0) / xs.length), median: r6(xs[Math.floor(xs.length / 2)]), pos: r6(xs.filter((x) => x > 0).length / xs.length) } : { n: 0 };
  }
  return out;
}

/** Ngày niêm yết của một dòng sổ theo bộ nối bản 2. */
const linkOf = (e, events, asOf) => { const x = linkIssues(events, asOf, { min: 0 }).find((i) => (e.id && i.ev.id === e.id) || (i.ev.ex === e.ex && i.ev.cat === e.cat && i.ev.ratio === e.ratio)); return x?.listing ? { date: x.listing } : null; };

export function createDilution({ store, corpEvents, panel, adjustedCloses = null, pricesOf = () => null, isTradingDay, log = console, /** T-302: bộ nối bản 2. */ v2 = false, today = () => new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10) }) {
  const clock = sessionClock(isTradingDay);
  const allEvents = () => corpEvents?.doc?.()?.events ?? [];
  let byTMemo = null;
  const byTicker = () => {
    const ev = allEvents(); if (byTMemo?.src === ev) return byTMemo.map;
    const m = new Map(); for (const e of ev) { if (!m.has(e.t)) m.set(e.t, []); m.get(e.t).push(e); }
    byTMemo = { src: ev, map: m }; return m;
  };
  const lagMemo = new Map();
  const mLag = (date) => { if (!lagMemo.has(date)) lagMemo.set(date, marketListingLag(allEvents(), date, clock)); return lagMemo.get(date); };

  const lag2Memo = new Map();
  const mLag2 = (date) => { if (!lag2Memo.has(date)) { if (lag2Memo.size > 8) lag2Memo.clear(); lag2Memo.set(date, marketLagV2(allEvents(), date, clock)); } return lag2Memo.get(date); };
  /** Bản 2: ngày niêm yết trong lịch sử các đợt cũng theo bộ nối mới. */
  const relink = (rows, ev, asOf) => (v2 ? rows.map((r) => { const l = linkOf(r, ev, asOf)?.date ?? null; return { ...r, listing: l, lag: l && l <= asOf ? clock.between(r.ex, l) : null }; }) : rows);
  const phaseOf = (asOf, ev, lag) => (v2 ? dilutionPhaseV2({ asOf, events: ev, clock, market: mLag2(asOf) }) : dilutionPhase({ asOf, events: ev, clock, marketLag: lag }));
  /** Giá thật (đồng) phiên cuối trước `ex`; kho giá: [ngày, giá điều chỉnh, giá trị, giá thật nghìn đồng]. */
  const pcum = (t) => (ex) => { let p = null; for (const r of pricesOf(t) ?? []) { if (r[0] >= ex) break; if (r[3] > 0) p = r[3] * 1000; } return p; };

  /** Pha của các mã tại phiên `date` (chỉ mã có pha khác NONE). */
  function phases(date, tickers) {
    const m = byTicker(), lag = mLag(date).lag, out = {};
    for (const t of tickers) { const ev = m.get(t); if (!ev) continue; const p = phaseOf(date, ev, lag); if (p.phase !== "NONE") out[t] = p; }
    return out;
  }

  async function loadLedger() { return (await store.getKv(PXL_KV))?.value ?? { version: PX_VERSION, start: PXL_START, entries: [], updatedAt: null }; }

  /** Ghi đợt mới + chấm kết quả tới phiên E1 mới nhất. Gọi mỗi khi có bảng E1 mới. */
  async function tick() {
    const p = await panel.panel(); if (!p?.date) return null;
    const date = p.date, uni = new Set(p.rows.map((r) => r.ticker));
    const led = await loadLedger(); const have = new Set(led.entries.map((e) => e.id));
    const m = byTicker();
    for (const t of uni) for (const ev of dilutiveEvents(m.get(t) ?? [], date)) {
      if (ev.ex < PXL_START || have.has(ev.id)) continue;
      // Ghi trước khi có kết quả: chỉ nhận đợt chưa qua phiên vào (ex+1).
      if (clock.between(ev.ex, date) > 1) continue;
      led.entries.push({ id: ev.id, t, ex: ev.ex, cat: ev.cat, ratio: ev.ratio, disclosed: ev.disclosed ?? null, registeredAt: date, entry: clock.shift(ev.ex, 1), listing: null, listingSeen: null, x: {} });
      have.add(ev.id);
    }
    for (const e of led.entries) {
      const l = v2 ? linkOf(e, m.get(e.t) ?? [], date) : linkListing(e, m.get(e.t) ?? [], date); if (l && l.date !== e.listing) { e.listing = l.date; e.listingSeen = date; }
      else if (v2 && !l && e.listing) { e.listing = null; e.listingSeen = null; } // bản 1 đã nối nhầm
    }
    const due = led.entries.filter((e) => H.some((h) => e.x[h] == null && clock.shift(e.entry, h) <= date));
    if (due.length && adjustedCloses) {
      const px = await adjustedCloses([...uni], date);
      const at = (t, d) => { const rows = px?.get(t); if (!rows) return null; const r = rows.find((x) => x[0] === d); return r && r[1] > 0 ? r[1] : null; };
      const ctrl = new Map();
      const control = (d, h) => {
        const k = `${d}:${h}`; if (ctrl.has(k)) return ctrl.get(k);
        const end = clock.shift(d, h); let s = 0, n = 0;
        for (const t of uni) { const a = at(t, d), b = at(t, end); if (a && b) { s += Math.log(b / a); n++; } }
        const v = n >= 50 ? s / n : null; ctrl.set(k, v); return v;
      };
      for (const e of due) for (const h of H) {
        if (e.x[h] != null) continue; const end = clock.shift(e.entry, h); if (end > date) continue;
        const a = at(e.t, e.entry), b = at(e.t, end), c = control(e.entry, h);
        if (a && b && c != null) e.x[h] = r6(Math.log(b / a) - c);
      }
    }
    led.updatedAt = date; led.version = PX_VERSION;
    await store.setKv(PXL_KV, led);
    return { date, entries: led.entries.length, due: due.length };
  }

  async function ledger() { const led = await loadLedger(); return { version: led.version, start: led.start, updatedAt: led.updatedAt, label: "THĂM DÒ — sổ theo dõi tiến, không phải quy tắc", pxR1: PX_R1, summary: pxLedgerSummary(led.entries), entries: led.entries.slice(-60).reverse() }; }

  /** Hồ sơ một mã: pha hiện tại, đợt đang chạy, lịch sử các đợt (kết quả vượt VN-Index), độ trễ niêm yết của mã và thị trường. */
  async function ticker(t, date = null) {
    const p = date ? null : await panel.panel(); const asOf = date ?? p?.date; if (!asOf) return null;
    const ev = byTicker().get(t) ?? [], lagM = mLag(asOf);
    const px = pricesOf(t), vn = pricesOf("VNINDEX"), mkt = new Map((vn ?? []).map((r) => [r[0], r[1]]));
    const lags = v2 ? relink(dilutiveEvents(ev, asOf), ev, asOf).filter((x) => x.lag > 0).map(({ ex, listing, lag }) => ({ t, ex, listing, lag })) : listingLags(ev, asOf, clock);
    // Danh sách đợt tính tới HÔM NAY (tin công bố sau phiên của bảng vẫn thấy); các phần khác giữ mốc phiên của bảng.
    const led = await loadLedger(), now = date ?? today();
    return {
      version: PX_VERSION, asOf, ticker: t, rules: PX_RULES, pxR1: PX_R1,
      phase: phaseOf(asOf, ev, lagM.lag),
      ...(v2 ? { linkVersion: DIL_V2.version, issuesAsOf: now, issues: issueList({ events: ev, asOf: now, clock, market: mLag2(now), pcum: pcum(t) }) } : {}),
      ownLags: lags.slice(-6), marketLag: lagM,
      history: px && vn ? relink(dilutionHistory(ev, asOf, px, mkt, clock), ev, asOf).slice(0, 8) : [],
      historyNote: px && vn ? null : "Chưa có chuỗi giá VNDirect của mã — không tính được kết quả các đợt trước.",
      ledger: led.entries.filter((e) => e.t === t),
    };
  }

  return { phases, tick, ledger, ticker, marketLag: mLag, clock };
}
