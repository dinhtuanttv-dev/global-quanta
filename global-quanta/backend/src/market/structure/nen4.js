// NEN4 (T-261): "phá lại ở mã mạnh" và phép so chia tiền 5/10/25/50. Tiêu chí: NEN4-prereg.md. Hàm thuần, không đọc tệp.
import { P3, mean, median60, fillable } from "./maR3.js";
import { EZ, dayUniverse, matches, outsider, trade, makeBoot } from "./emaZones.js";

export const N4 = { high: 120, rs: 60, minBack: 0.04, maxBack: 0.12, minAge: 5, maxAge: 25, dry: 0.7, dryBars: 20, dedupe: 20, clear: 10, minPick: 80, minCheck: 120 };
export const VERSIONS = { goc: [], can: ["can"], khoe: ["khoe"], thitruong: ["thitruong"], caBa: ["can", "khoe", "thitruong"] };

/** Tín hiệu A / B của một mã. index: đóng cửa VN-Index theo phiên lịch. Mọi mốc chỉ dùng dữ liệu đến phiên đó. */
export function signals(s, index) {
  const out = [];
  let a = null, p = -1, low = Infinity;
  for (let i = P3.minSessions; i < s.n; i++) {
    if (a != null) {
      const age = i - p, back = 1 - low / s.h[p];
      if (s.c[i] > s.h[p] && age >= N4.minAge && age <= N4.maxAge && back >= N4.minBack - 1e-9 && back <= N4.maxBack + 1e-9) {
        if (!(median60(s, s.d[i]) >= P3.minValue60)) { a = null; continue; }
        let v = 0, w = 0;
        for (let j = p + 1; j < i; j++) v += s.value[j] / (age - 1);
        for (let j = p - N4.dryBars + 1; j <= p; j++) w += s.value[j] / N4.dryBars;
        const I = (j) => index[s.d[j]];
        out.push({ kind: "B", i, a, p, back, age, can: v <= N4.dry * w, khoe: s.c[i - 1] / s.c[p] >= I(i - 1) / I(p) });
        a = null;
        continue;
      }
      low = Math.min(low, s.l[i]);
      if (s.h[i] > s.h[p]) { p = i; low = Infinity; } // đỉnh mới: đếm lại
      else if (1 - low / s.h[p] > N4.maxBack + 1e-9 || i - p >= N4.maxAge) a = null;
      if (a != null) continue;
    }
    let top = 0;
    for (let j = i - N4.high; j < i; j++) top = Math.max(top, s.h[j]);
    if (!(s.c[i] > top) || !(s.c[i] / s.c[i - N4.rs] > index[s.d[i]] / index[s.d[i - N4.rs]]) || !(median60(s, s.d[i]) >= P3.minValue60)) continue;
    out.push({ kind: "A", i });
    a = i; p = i; low = Infinity;
  }
  return out;
}

/** Sự kiện đã gộp trùng, có đối chứng cùng ngày. */
export function collect(stocks, dates, index) {
  const days = dates.length, all = new Map(stocks.map((s) => [s, signals(s, index)])), hit = new Map();
  for (const [s, list] of all) hit.set(s, list.map((x) => s.d[x.i]));
  const near = (s, d) => hit.get(s).some((x) => x <= d && d - x < N4.clear);
  const universes = new Map(), trades = new Map(), events = [], funnel = { A: 0, B: 0, gop: 0, khongKhop: 0, kichTran: 0, thieuDoiChung: 0 };
  const universe = (d) => universes.get(d) ?? universes.set(d, dayUniverse(stocks, d)).get(d);
  const cached = (s, i) => { const k = `${s.code}|${i}`; if (!trades.has(k)) trades.set(k, trade(s, i, days)); return trades.get(k); };
  for (const [s, list] of all) {
    const last = {};
    for (const x of list) {
      const d = s.d[x.i];
      if (dates[d] < EZ.from || d + 22 >= days) continue;
      funnel[x.kind]++;
      if (last[x.kind] != null && d - last[x.kind] <= N4.dedupe) { funnel.gop++; continue; }
      last[x.kind] = d;
      const t = cached(s, x.i);
      if (t.miss) { funnel[t.miss]++; continue; }
      const u = universe(d), me = u.get(s) ?? outsider(u, s, d);
      const controls = matches(u, s, (y) => !near(y.s, d), me).slice(0, 5).map((y) => cached(y.s, y.i)).filter((c) => !c.miss);
      if (controls.length < 3) { funnel.thieuDoiChung++; continue; }
      const sma = d >= 49 ? mean(index.slice(d - 49, d + 1)) : Infinity;
      events.push({ ...x, code: s.code, day: d, date: dates[d], t, d20: t.r20 - mean(controls.map((c) => c.r20)), ctlWin: mean(controls.map((c) => +(c.r20 > 0))), ctlRet: mean(controls.map((c) => c.r20)), known: Math.max(t.end20, ...controls.map((c) => c.end20)), thitruong: index[d] > sma });
    }
  }
  return { events, funnel };
}

const use = (events, version) => events.filter((e) => e.kind === "B" && VERSIONS[version].every((f) => e[f]));
export const stats = (set) => (set.length ? { n: set.length, days: new Set(set.map((e) => e.day)).size, win: mean(set.map((e) => +(e.t.r20 > 0))), ctlWin: mean(set.map((e) => e.ctlWin)), ret: mean(set.map((e) => e.t.r20)), ctlRet: mean(set.map((e) => e.ctlRet)), d: mean(set.map((e) => e.d20)), up10: mean(set.map((e) => +(e.t.bar === 1))), down7: mean(set.map((e) => +(e.t.bar === -1))) } : { n: 0 });

export function analyse(events, { days, split, boot = {} }) {
  const early = events.filter((e) => e.date < EZ.split && e.known < split), late = events.filter((e) => e.date >= EZ.split);
  const ofA = (set) => set.filter((e) => e.kind === "A");
  const chon = { A: stats(ofA(early)), ...Object.fromEntries(Object.keys(VERSIONS).map((v) => [v, stats(use(early, v))])) };
  const pick = Object.keys(VERSIONS).filter((v) => chon[v].n >= N4.minPick).sort((a, b) => chon[b].d - chon[a].d)[0] ?? null;
  if (!pick || !(chon[pick].d > 0)) return { chon, pick, verdict: "DỪNG: không bản nào dương ở phần chọn" };
  // chỉ chấm bản được chọn và A
  const ci = makeBoot(days - split, boot, split), rows = (set) => set.map((e) => ({ day: e.day, v: e.d20 }));
  const cham = { A: stats(ofA(late)), [pick]: stats(use(late, pick)) }, cis = { A: ci(rows(ofA(late))), [pick]: ci(rows(use(late, pick))) };
  const set = use(late, pick), m = stats(set), good = ["2018", "2019", "2020"].filter((y) => stats(set.filter((e) => e.date.startsWith(y))).d > 0).length;
  const gates = { n: m.n >= N4.minCheck, d: m.d >= 0.01 - 1e-9, ktc: cis[pick].lo > 0, lai: m.ret > 0, nam: good >= 2, honA: m.d > (cham.A.d ?? Infinity) };
  return { chon, cham, cis, pick, gates, years: `${good}/3`, verdict: Object.values(gates).every(Boolean) ? "ĐẠT (ứng viên)" : "KHÔNG ĐẠT" };
}

// ---------------------------------------------------------------- phép 2: chia tiền
const PARTS = [5, 10, 25, 50], GAP = [0.2, 0.08, 0.08, 0.08];
export const PLAN_RISK = PARTS.reduce((a, p, k) => a + p * GAP[k], 0);
export const ARMS = { chia: PARTS, buoc1: [PLAN_RISK / GAP[0], 0, 0, 0], buoc3: [0, 0, PLAN_RISK / GAP[2], 0], buoc4: [0, 0, 0, PLAN_RISK / GAP[3]] };

/** Lãi lỗ (đơn vị R) của bốn cách trên một chuỗi {start, end, at, why}. Mỗi phần bán ở mở cửa đầu tiên bán được sau khi chuỗi kết thúc và đã đủ
 *  T+2; chưa kết thúc / chưa bán được trong dữ liệu -> tính theo giá đóng cửa cuối, như nhau cho mọi cách (mark = true). */
export function chainPnl(s, chain) {
  let mark = false;
  const net = chain.at.map((i) => {
    const k = s.own[s.d[i] + 1] ?? -1; // đúng phiên lịch kế tiếp
    if (k < 0 || !fillable(s, k, "buy")) return 0;
    let x = chain.why === "open" ? s.n : Math.max(chain.end + 1, k + 2);
    while (x < s.n && !fillable(s, x, "sell")) x++;
    if (x >= s.n) mark = true;
    const exit = x < s.n ? s.o[x] : s.c[s.n - 1];
    return (exit * (1 - EZ.fee)) / (s.o[k] * (1 + EZ.fee)) - 1;
  });
  return { steps: chain.at.length, mark, ...Object.fromEntries(Object.entries(ARMS).map(([name, w]) => [name, net.reduce((a, r, k) => a + w[k] * r, 0) / PLAN_RISK])) };
}

export function money(stocks, dates, chainsOf, boot = {}) {
  const first = dates.findIndex((d) => d >= EZ.from), rows = [];
  let open = 0;
  for (const s of stocks) for (const c of chainsOf(s)) {
    if (dates[s.d[c.start]] < EZ.from) continue;
    const r = chainPnl(s, c);
    rows.push({ code: s.code, day: s.d[c.start], date: dates[s.d[c.start]], why: c.why, ...r });
    if (r.mark) open++;
  }
  const b = makeBoot(dates.length - first, boot, first), arms = Object.keys(ARMS), q5 = (v) => [...v].sort((x, y) => x - y)[Math.floor(0.05 * v.length)];
  const of = (set) => Object.fromEntries(arms.map((a) => [a, set.length ? { tb: mean(set.map((r) => r[a])), laiShare: mean(set.map((r) => +(r[a] > 0))), xau5: q5(set.map((r) => r[a])), xauNhat: Math.min(...set.map((r) => r[a])) } : null]));
  const vs = (a) => b(rows.map((r) => ({ day: r.day, v: r.chia - r[a] })));
  const cmp = { buoc1: vs("buoc1"), buoc3: vs("buoc3"), buoc4: vs("buoc4") };
  const enough = rows.length >= 100;
  return {
    n: rows.length, open, reached: [1, 2, 3, 4].map((k) => rows.filter((r) => r.steps >= k).length), all: of(rows), bySteps: Object.fromEntries([1, 2, 3, 4].map((k) => [k, { n: rows.filter((r) => r.steps === k).length, ...of(rows.filter((r) => r.steps === k)) }])),
    own: Object.fromEntries(arms.map((a) => [a, b(rows.map((r) => ({ day: r.day, v: r[a] })))])), cmp,
    verdict: !enough ? "KHÔNG ĐỦ MẪU" : cmp.buoc1.lo > 0 && cmp.buoc3.lo > 0 ? "CHIA BƯỚC HƠN" : "CHƯA THẤY CHIA BƯỚC HƠN",
  };
}
