// T-246: sổ theo dõi tiến cứu EMA-3. Hàm thuần: dựng tín hiệu của MỘT phiên và chấm khi đủ phiên. Tiêu chí: EMA3-forward-prereg.md.
// Dùng đúng mã của backtest (emaZones.js, emaRs.js) để định nghĩa tín hiệu không lệch.
import { prepareStock, mean, fillable } from "./maR3.js";
import { EZ, zone, episodes, trade, matches, busy, outsider } from "./emaZones.js";
import { context, conditions } from "./emaRs.js";
import { RULES, evaluateRules, score3, passes } from "./emaRules.js";

export const EMA3_ENGINE = "EMA3-FWD-1";
/** Số phiên lịch phải qua sau phiên tín hiệu mới chấm (mua t+1, bán mở cửa t+21, thêm biên cho phiên không bán được). */
export const SETTLE = 25;
/** Lệnh bán chưa khớp được thì chờ; quá số phiên này mới lấy giá đóng cuối (mã ngừng giao dịch), như backtest. */
export const MAX_WAIT = 60;
const r6 = (x) => (Number.isFinite(x) ? Math.round(x * 1e6) / 1e6 : null);

/** Chuỗi nến Gateway (đã điều chỉnh) -> đối tượng mã của backtest. */
export function toStock(symbol, bars, cal, exchange) {
  const clean = bars.filter((b) => !b.partial && cal.has(b.date));
  const px = clean.map((b) => [b.date, b.open, b.high, b.low, b.close, b.close, Number(b.value) > 0 ? Number(b.value) : b.close * b.volume, b.volume]);
  const raw = new Map(clean.map((b) => [b.date, Object.assign(new Array(11).fill(null), { 10: exchange ?? null })]));
  return prepareStock(symbol, px, raw, cal, false, "9999-12-31");
}

/** Tín hiệu A / B phát sinh đúng phiên lịch cuối. seen: mã đã ghi trong 20 phiên gần nhất. */
export function buildDay({ date, dates, index, stocks, seen = new Set() }) {
  const d = dates.indexOf(date);
  if (d < 0) throw new Error(`EMA3: ${date} không có trong lịch.`);
  const ctx = context(stocks, index), universe = ctx.day(d).universe, epsCache = new Map(), events = [], taken = new Set(seen);
  const epsOf = (s, g) => {
    const key = `${g}|${s.code}`;
    if (!epsCache.has(key)) epsCache.set(key, episodes(s, zone(s, EZ.groups[g].lines), EZ.groups[g].K));
    return epsCache.get(key);
  };
  const sma50 = d >= 49 ? mean(index.slice(d - 49, d + 1)) : null;
  for (const s of [...stocks].sort((a, b) => (a.code < b.code ? -1 : 1))) {
    const i = s.own[d];
    if (i < 0 || taken.has(s.code)) continue;
    for (const g of Object.keys(EZ.groups)) {
      const list = epsOf(s, g), e = list.find((x) => x.r === i || x.base === i);
      if (!e) continue;
      const entry = e.r === i ? "A" : "B", cond = conditions(ctx, s, i);
      cond.chamDau = !list.some((x) => x.t0 < e.t0 && e.t0 - x.t0 <= 60);
      const me = universe.get(s) ?? outsider(universe, s, d), m = ctx.of(s);
      const controls = matches(universe, s, (x) => !busy(x.s, epsOf(x.s, g), d), me).slice(0, 5).map((x) => x.s.code);
      let high = 0;
      for (let j = Math.max(0, i - 249); j <= i; j++) high = Math.max(high, s.h[j]);
      const values = {
        adx: r6(m.adx[i]), rs20: r6(s.c[i] / s.c[i - 20] - index[d] / index[s.d[i - 20]]), toHigh: r6(s.c[i] / high - 1),
        depth: r6(e.depth), atr: s.atr[i] > 0 ? r6(s.atr[i] / s.c[i]) : null, vniUp: sma50 == null ? null : index[d] > sma50, breadth: r6(ctx.day(d).breadth), liquidity: me?.liq ?? null,
      };
      events.push({ symbol: s.code, group: g, entry, close: s.close[i], exchange: s.ex[i], priceBasis: s.basis ?? null, cond, values, score: score3(cond), rules: evaluateRules(cond), controls });
      taken.add(s.code);
      break;
    }
  }
  // nhóm so sánh: mọi mã trong rổ cùng ngày cũng đạt quy tắc chính, để biết vùng EMA có thêm gì ngoài ba điều kiện
  const peers = events.length ? [...universe.values()].filter((x) => passes(RULES[0], conditions(ctx, x.s, x.i))).map((x) => x.s.code).sort() : [];
  return { engine: EMA3_ENGINE, rules: RULES.map((r) => r.id), date, universe: universe.size, peers, events };
}

/** Kết quả của một ngày đã đủ phiên; null nếu chưa đủ. */
export function scoreDay(doc, { dates, stocks }) {
  const d = dates.indexOf(doc.date), days = dates.length;
  if (d < 0 || days - 1 - d < SETTLE) return null;
  const byCode = new Map(stocks.map((s) => [s.code, s]));
  let waiting = false;
  const sellable = (s, from) => { for (let c = from; c < days; c++) { const k = s.own[c]; if (k >= 0 && fillable(s, k, "sell")) return true; } return false; };
  const run = (code) => {
    const s = byCode.get(code), i = s ? s.own[d] : -1;
    if (i < 0) return { miss: "khongCoDuLieu" };
    const t = trade(s, i, days);
    if (!t.miss && days - 1 - d < MAX_WAIT && !sellable(s, s.d[i] + 21)) waiting = true;
    return t;
  };
  const events = doc.events.map((e) => {
    const t = run(e.symbol);
    if (t.miss) return { symbol: e.symbol, miss: t.miss };
    const controls = e.controls.map(run).filter((c) => !c.miss);
    const control = controls.length >= 3 ? mean(controls.map((c) => c.r20)) : null;
    const peers = (doc.peers ?? []).filter((c) => c !== e.symbol).map(run).filter((c) => !c.miss);
    const peer = peers.length ? mean(peers.map((c) => c.r20)) : null;
    return { symbol: e.symbol, peers: peers.length, dPeer: peer == null ? null : r6(t.r20 - peer), r10: r6(t.r10), r20: r6(t.r20), mfe: r6(t.mfe), mae: r6(t.mae), controls: controls.length, control: r6(control), d: control == null ? null : r6(t.r20 - control) };
  });
  return waiting ? null : { engine: EMA3_ENGINE, date: doc.date, events };
}

/** Tổng hợp theo quy tắc: nhóm đạt quy tắc và phần còn lại. */
export function summarize(evDocs, outDocs) {
  const outs = new Map(outDocs.map((o) => [o.date, new Map(o.events.map((e) => [e.symbol, e]))]));
  const all = evDocs.flatMap((doc) => doc.events.map((e) => ({ ...e, date: doc.date, out: outs.get(doc.date)?.get(e.symbol) })));
  const scored = all.filter((e) => e.out && !e.out.miss);
  const stats = (set) => {
    const withD = set.filter((e) => e.out.d != null), withPeer = set.filter((e) => e.out.dPeer != null);
    return {
      n: set.length, win: set.length ? r6(set.filter((e) => e.out.r20 > 0).length / set.length) : null, ret20: set.length ? r6(mean(set.map((e) => e.out.r20))) : null,
      nControl: withD.length, d: withD.length ? r6(mean(withD.map((e) => e.out.d))) : null,
      dPeer: withPeer.length ? r6(mean(withPeer.map((e) => e.out.dPeer))) : null,
    };
  };
  return {
    signals: all.length, scored: scored.length, all: stats(scored),
    byScore: [0, 1, 2, 3].map((k) => ({ score: k, signals: all.filter((e) => e.score === k).length, ...stats(scored.filter((e) => e.score === k)) })),
    rules: RULES.map((r) => ({ id: r.id, name: r.name, signals: all.filter((e) => e.rules?.[r.id]).length, pass: stats(scored.filter((e) => e.rules?.[r.id])), rest: stats(scored.filter((e) => !e.rules?.[r.id])) })),
  };
}
