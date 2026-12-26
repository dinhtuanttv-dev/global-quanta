// EMA-Z: ghép đợt, đối chứng, bảng và phán quyết.
import { EZ, FILTERS, zone, episodes, volumeFlags, trade, dayUniverse, matches, busy, makeBoot, holm } from "./emaZones.js";
import { mean } from "./maR3.js";

/** Sự kiện của mọi nhóm và đường giả. dates: ngày lịch; vniUp(d): VN-Index > SMA50. returns=false chỉ đếm phễu. */
export function collect(stocks, dates, { vniUp = () => false, returns = true } = {}) {
  const days = dates.length, events = [], funnel = {}, universes = new Map(), trades = new Map();
  const universe = (d) => universes.get(d) ?? universes.set(d, dayUniverse(stocks, d)).get(d);
  const cached = (s, i) => { const key = `${s.code}|${i}`; if (!trades.has(key)) trades.set(key, trade(s, i, days)); return trades.get(key); };
  for (const [g, cfg] of Object.entries({ ...EZ.groups, ...EZ.fakes })) {
    const zones = new Map(), eps = new Map();
    for (const s of stocks) { const z = zone(s, cfg.lines); zones.set(s, z); eps.set(s, episodes(s, z, cfg.K)); }
    const f = (funnel[g] = { cham: 0, gay: 0, hoi: 0, tichLuy: 0, hetHan: 0, khongKhop: 0, thieuDoiChung: 0 });
    for (const s of stocks) {
      for (const e of eps.get(s)) {
        const inRange = (i) => i != null && dates[s.d[i]] >= EZ.from && s.d[i] + 61 < days;
        if (!inRange(e.t0)) continue;
        f.cham++;
        if (e.brk != null) f.gay++;
        if (e.r != null) f.hoi++;
        if (e.base != null) f.tichLuy++;
        if (e.r == null && e.brk == null) f.hetHan++;
        for (const [entry, i] of [["A", e.r], ["B", e.base], ["X", e.brk]]) {
          if (!inRange(i) || !returns) continue;
          const t = cached(s, i);
          if (!t) { f.khongKhop++; continue; }
          const d = s.d[i], u = universe(d), controls = [];
          for (const x of matches(u, s, (x) => !busy(x.s, eps.get(x.s), d))) {
            const c = cached(x.s, x.i);
            if (c) controls.push(c);
            if (controls.length === 5) break;
          }
          if (controls.length < 3) { f.thieuDoiChung++; continue; }
          const ctl = (fn) => mean(controls.map(fn));
          events.push({
            g, entry, code: s.code, day: d, date: dates[d], depth: e.depth, t,
            d20: t.r20 - ctl((c) => c.r20),
            win: Object.fromEntries(EZ.horizons.map((h) => [h, ctl((c) => +(c[`r${h}`] > 0))])),
            ctlBar: ctl((c) => +(c.bar === 1)), ctlRet: ctl((c) => c.r20),
            flags: { ...volumeFlags(s, zones.get(s), e, entry), vni: vniUp(d), manh: (u.get(s)?.p_mom ?? 0) >= 0.7 },
          });
        }
      }
    }
  }
  return { events, funnel };
}

const med = (v) => { if (!v.length) return null; const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export function summarize(events, boot) {
  if (!events.length) return { n: 0 };
  const rate = (f) => mean(events.map(f));
  return {
    n: events.length, days: new Set(events.map((e) => e.day)).size,
    win: Object.fromEntries(EZ.horizons.map((h) => [h, { suKien: rate((e) => +(e.t[`r${h}`] > 0)), doiChung: rate((e) => e.win[h]) }])),
    ret20: rate((e) => e.t.r20), ctlRet20: rate((e) => e.ctlRet),
    ret10: rate((e) => e.t.r10), ret60: rate((e) => e.t.r60),
    barWin: rate((e) => +(e.t.bar === 1)), ctlBarWin: rate((e) => e.ctlBar), barLoss: rate((e) => +(e.t.bar === -1)),
    mfe: med(events.map((e) => e.t.mfe)), mae: med(events.map((e) => e.t.mae)),
    d: boot(events.map((e) => ({ day: e.day, v: e.d20 }))),
  };
}

export function analyse({ events, funnel }, days, opts) {
  const boot = makeBoot(days, opts);
  const of = (g, entry) => events.filter((e) => e.g === g && e.entry === entry);
  const real = Object.keys(EZ.groups), cells = [];
  for (const g of real) {
    for (const entry of ["A", "B"]) {
      const ev = of(g, entry), sum = summarize(ev, boot), fake = summarize(of(EZ.groups[g].fake, entry), boot);
      const halves = [ev.filter((e) => e.date < EZ.split), ev.filter((e) => e.date >= EZ.split)].map((x) => (x.length ? mean(x.map((e) => e.d20)) : null));
      cells.push({ g, entry, ...sum, halves, fake });
    }
  }
  const adj = holm(cells.map((c) => c.d?.p ?? 1));
  cells.forEach((c, i) => {
    c.pHolm = adj[i];
    c.checks = c.n === 0 ? {} : {
      d: c.d.mean >= 0.01, holm: c.pHolm < 0.05, ret: c.ret20 > 0, win: c.win[20].suKien - c.win[20].doiChung >= 0.03, n: c.n >= 300,
      halves: c.halves.every((x) => x > 0), fake: c.fake.n > 0 && c.d.mean - c.fake.d.mean >= 0.005,
    };
    c.verdict = c.n && Object.values(c.checks).every(Boolean) ? "ỨNG VIÊN" : "KHÔNG ĐẠT";
  });

  // bộ lọc: chọn trên 2014–2017, kiểm trên 2018–2020
  const pool = events.filter((e) => real.includes(e.g) && (e.entry === "A" || e.entry === "B"));
  const parts = { chon: pool.filter((e) => e.date < EZ.split), kiem: pool.filter((e) => e.date >= EZ.split) };
  const lift = (set, name) => {
    const base = set.length ? mean(set.map((e) => e.d20)) : 0, kept = set.filter((e) => e.flags[name]);
    // hiệu (lọc − mọi) viết thành TB trên sự kiện được lọc của (d − TB chung)
    return { n: kept.length, share: set.length ? kept.length / set.length : 0, ...summarize(kept, boot), lift: boot(kept.map((e) => ({ day: e.day, v: e.d20 - base }))) };
  };
  const filters = Object.fromEntries(FILTERS.map((name) => [name, { chon: lift(parts.chon, name), kiem: lift(parts.kiem, name) }]));
  const chosen = FILTERS.filter((n) => filters[n].chon.share >= 0.2 && filters[n].chon.n >= 200 && filters[n].chon.lift.mean > 0)
    .sort((a, b) => filters[b].chon.lift.mean - filters[a].chon.lift.mean).slice(0, 2);
  const pf = holm(chosen.map((n) => filters[n].kiem.lift.p ?? 1));
  const confirmed = chosen.map((name, i) => ({ name, lift: filters[name].kiem.lift, pHolm: pf[i], pass: filters[name].kiem.lift.mean >= 0.01 && pf[i] < 0.05 }));

  const broken = Object.fromEntries(real.map((g) => [g, summarize(of(g, "X"), boot)]));
  const byFilter = real.flatMap((g) => ["A", "B"].flatMap((entry) => FILTERS.map((name) => {
    const ev = of(g, entry).filter((e) => e.flags[name]);
    return { g, entry, name, ...summarize(ev, boot) };
  }))).filter((x) => x.n > 0);
  return { funnel, cells, filters, chosen: confirmed, broken, byFilter };
}
