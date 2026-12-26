// MA-r3: ghép các bước của kiểm định trên dữ liệu đã nạp trong bộ nhớ (dùng chung cho script và test).
import { rng } from "./ml.js";
import { P3, PARTS, crossSection, label, percentile, spearman, pearson, ranks, ols, emaSeries, boot, power, simulate, pickTargets, mcs, bh, mean } from "./maR3.js";

/** Ngày quyết định, nhãn và các kỳ đủ 4 ngày. */
export function buildStudy(stocks, days) {
  let t0 = -1;
  for (let d = 0; d < days; d++) if (crossSection(stocks, d).ok) { t0 = d; break; }
  if (t0 < 0) throw new Error("Không ngày nào đủ rổ");
  const decisions = new Map();
  for (let d = t0; d + 1 < days; d += P3.step) {
    const sec = crossSection(stocks, d);
    sec.labeled = sec.ok && d + P3.horizon < days;
    if (sec.labeled) for (const x of sec.names) x.y = label(x.s, d);
    decisions.set(d, sec);
  }
  const periods = [];
  for (let k = 0; t0 + P3.period * k < days; k++) {
    const secs = Array.from({ length: P3.books }, (_, j) => decisions.get(t0 + P3.period * k + P3.step * j));
    const defined = (s) => ["S0", "mom", "y"].every((k) => s.names.some((x) => x[k] !== s.names[0][k]));
    if (secs.every((s) => s?.labeled && defined(s))) periods.push(secs);
  }
  return { stocks, days, t0, decisions, periods };
}

const icOf = (sec, score) => spearman(sec.names.map(score), sec.names.map((x) => x.y));
/** Chuỗi IC theo kỳ (TB 4 ngày quyết định). */
export const icSeries = (study, score, periods = study.periods) => periods.map((secs) => mean(secs.map((s) => icOf(s, score))));

export const residualScore = (sec) => {
  const x = sec.names.map((n) => [n.r.mom]), z = percentile(sec.names.map((n) => n.S0)), [a, b] = ols(x, z);
  return z.map((v, i) => v - a - b * x[i][0]);
};
const residualSeries = (study) => study.periods.map((secs) => mean(secs.map((s) => spearman(residualScore(s), s.names.map((x) => x.y)))));

export const PORTFOLIOS = {
  S0: (sec, held) => pickTargets(sec.names, (x) => x.S0, held),
  mom: (sec, held) => pickTargets(sec.names, (x) => x.mom, held),
  noK: (sec, held) => pickTargets(sec.names, (x) => x.noK, held),
  universe: (sec) => sec.names,
};
export const run = (study, targets, opts) => simulate(study.decisions, targets, { t0: study.t0, days: study.days, ...opts });
const diff = (a, b) => a.map((v, i) => v - b[i]);

/** Cổng sức kiểm: chỉ số kỳ, sai số chuẩn, mức phát hiện nhỏ nhất. */
export function powerGate(study, opts) {
  const ic = power(icSeries(study, (x) => x.S0), 2.8, opts);
  const excess = power(diff(run(study, PORTFOLIOS.S0).blocks, run(study, PORTFOLIOS.universe).blocks), 2.49, opts);
  return { ic, excess, pass: ic.mde <= 0.05 };
}

function gauss(R) {
  return () => Math.sqrt(-2 * Math.log(R() || 1e-12)) * Math.cos(2 * Math.PI * R());
}
export function placebos(study, { reps = P3.placebo, seed = P3.seed } = {}) {
  const ordered = [...study.decisions.values()].sort((a, b) => a.d - b.d);
  const corr = [];
  for (let k = 1; k < ordered.length; k++) {
    if (!ordered[k].ok || !ordered[k - 1].ok) continue;
    const prev = new Map(ordered[k - 1].names.map((x) => [x.code, x.S0])), both = ordered[k].names.filter((x) => prev.has(x.code));
    if (both.length > 2) corr.push(spearman(both.map((x) => prev.get(x.code)), both.map((x) => x.S0)));
  }
  const phi = mean(corr), used = new Set(study.periods.flat());
  const yRanks = new Map(study.periods.flat().map((s) => [s, ranks(s.names.map((x) => x.y))]));
  const R = rng(seed), N = gauss(R), shuffled = [], persistent = [];
  const meanIc = (bySec) => mean(study.periods.map((secs) => mean(secs.map((s) => pearson(ranks(bySec.get(s)), yRanks.get(s))))));
  for (let r = 0; r < reps; r++) {
    const a = new Map();
    for (const s of yRanks.keys()) {
      const x = s.names.map((n) => n.S0);
      for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; }
      a.set(s, x);
    }
    shuffled.push(meanIc(a));
    const b = new Map();
    let z = new Map();
    for (const s of ordered) {
      const next = new Map(s.names.map((n) => [n.code, z.has(n.code) ? phi * z.get(n.code) + Math.sqrt(1 - phi * phi) * N() : N()]));
      z = next;
      if (used.has(s)) b.set(s, s.names.map((n) => next.get(n.code)));
    }
    persistent.push(meanIc(b));
  }
  const p95 = (x) => [...x].sort((m, n) => m - n)[Math.floor(0.95 * x.length)];
  return { phi, shuffledP95: p95(shuffled), persistentP95: p95(persistent) };
}

/** Trọng số S1 tại một ngày quyết định, chỉ từ các ngày cùng lệch có nhãn đã biết. */
export function s1Weights(study, d, coefs) {
  const past = [];
  for (let e = d - P3.period; e >= study.t0 && past.length < P3.s1Max; e -= P3.period) {
    if (e + P3.horizon >= d) continue;
    const b = coefs.get(e);
    if (b) past.push(b);
  }
  if (past.length < P3.s1Min) return null;
  const avg = PARTS.map((_, k) => mean(past.map((b) => b[k]))), norm = avg.reduce((a, x) => a + Math.abs(x), 0) || 1;
  return avg.map((x, k) => 0.5 * (x / norm) + (k < 3 ? 0.5 / 3 : 0));
}

export function analyse(study, { placeboReps = P3.placebo } = {}) {
  const S0 = (x) => x.S0, ic = icSeries(study, S0), res = residualSeries(study);
  const sim = Object.fromEntries(Object.entries(PORTFOLIOS).map(([k, f]) => [k, run(study, f)]));
  const excess = diff(sim.S0.blocks, sim.universe.blocks), vsMom = diff(sim.S0.blocks, sim.mom.blocks);
  const half = (x, first) => x.slice(first ? 0 : Math.floor(x.length / 2), first ? Math.floor(x.length / 2) : x.length);
  const null_ = placebos(study, { reps: placeboReps });
  const g = { ic: boot(ic), excess: boot(excess), vsMom: boot(vsMom), residual: boot(res) };
  const turnover = sim.S0.turnover;
  const gates = {
    G1: g.ic.lo > 0,
    G2: g.excess.q05 > 0,
    G3: g.vsMom.mean > 0 && g.vsMom.share >= 0.8,
    G3b: g.residual.lo > 0,
    G4: [true, false].every((f) => mean(half(ic, f)) > 0 && mean(half(excess, f)) > 0),
    G5: g.ic.mean > null_.shuffledP95 && g.ic.mean > null_.persistentP95,
    G6: turnover.every((t) => t.mean <= P3.maxTurnover),
  };
  const verdict = !gates.G1 || !gates.G5 ? "KHÔNG ĐẠT"
    : !gates.G2 ? "XẾP HẠNG ĐƯỢC, CHƯA CHỨNG MINH VƯỢT RỔ SAU PHÍ (chỉ mô tả)"
      : !gates.G3 || !gates.G3b ? "CHƯA CHỨNG MINH HƠN mom6_1 (không dùng điểm MA)"
        : !gates.G4 || !gates.G6 ? "CHƯA KẾT LUẬN" : "ĐẠT DEV (chưa phải đã kiểm định)";
  const sensitivity = {};
  for (const [name, opts] of [["fee0.2", { fee: 0.002 }], ["fee0.5", { fee: 0.005 }], ["delist-30", { delistMult: 0.7 }]]) {
    const u = run(study, PORTFOLIOS.universe, opts).blocks;
    sensitivity[name] = { excess: mean(diff(run(study, PORTFOLIOS.S0, opts).blocks, u)), vsMom: mean(diff(run(study, PORTFOLIOS.S0, opts).blocks, run(study, PORTFOLIOS.mom, opts).blocks)) };
  }
  sensitivity["delist-30"].ic = mean(study.periods.map((secs) => mean(secs.map((s) => spearman(s.names.map(S0), s.names.map((x) => label(x.s, s.d, { exitMult: 0.7 })))))));
  return {
    periods: ic.length, blocks: excess.length, gates, verdict, ...g, placebo: null_, turnover,
    otherBlocks: Object.fromEntries([3, 12].map((block) => [block, { ic: boot(ic, { block }), excess: boot(excess, { block }), vsMom: boot(vsMom, { block }), residual: boot(res, { block }) }])),
    halves: { ic: [mean(half(ic, true)), mean(half(ic, false))], excess: [mean(half(excess, true)), mean(half(excess, false))] },
    returns: Object.fromEntries(Object.entries(sim).map(([k, v]) => [k, mean(v.blocks)])), orders: sim.S0.stats, sensitivity,
  };
}

/** Phần mô tả (không phán quyết). vni: Map chỉ số lịch → true nếu VN-Index trên SMA200. */
export function describe(study, { vniUp } = {}) {
  const ic0 = icSeries(study, (x) => x.S0);
  // 1. từng đường
  const lineCache = new Map();
  const lineScore = (type, len) => (x) => {
    if (type === "SMA") return (x.s.c[x.i] - x.s.sma(x.i, len)) / x.s.atr[x.i];
    const key = `${x.code}|${len}`;
    if (!lineCache.has(key)) lineCache.set(key, emaSeries(x.s.c, len));
    return (x.s.c[x.i] - lineCache.get(key)[x.i]) / x.s.atr[x.i];
  };
  const lines = {};
  for (const type of ["SMA", "EMA"]) for (const len of P3.lines) lines[`${type}${len}`] = icSeries(study, lineScore(type, len));
  const lineStats = Object.fromEntries(Object.entries(lines).map(([k, v]) => [k, boot(v)]));
  // 2. bỏ từng phần
  const without = {};
  for (const [drop, keep] of [["V", ["D", "K"]], ["D", ["V", "K"]], ["K", ["V", "D"]]]) {
    const score = (x) => x.raw[keep[0]] + x.raw[keep[1]];
    const port = run(study, (sec, held) => pickTargets(sec.names, score, held)).blocks, base = run(study, PORTFOLIOS.S0).blocks;
    without[drop] = { icDiff: boot(diff(icSeries(study, score), ic0)), excessDiff: boot(diff(port, base)) };
  }
  // 3. hệ số S0 khi có mom
  const coef = study.periods.map((secs) => secs.map((s) => {
    const p = percentile(s.names.map((x) => x.S0));
    return ols(s.names.map((x, i) => [p[i], x.r.mom]), s.names.map((x) => x.y))?.[1];
  }).filter((v) => v !== undefined)).filter((v) => v.length).map(mean);
  // 4. năm mức điểm
  const median = (v) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const quint = Array.from({ length: 5 }, () => []), counts = [0, 0, 0, 0, 0];
  const base = [];
  for (const secs of study.periods) {
    base.push(mean(secs.map((s) => { const md = median(s.names.map((x) => x.y)); return s.names.filter((x) => x.y > md).length / s.names.length; })));
    const hit = Array.from({ length: 5 }, () => [0, 0]);
    for (const s of secs) {
      const md = median(s.names.map((x) => x.y)), p = percentile(s.names.map((x) => x.S0));
      s.names.forEach((x, i) => { const q = Math.min(4, Math.floor(p[i] * 5)); hit[q][0] += x.y > md ? 1 : 0; hit[q][1]++; counts[q]++; });
    }
    hit.forEach(([a, b], q) => { if (b) quint[q].push(a / b); });
  }
  // 5. tách nhóm
  const subset = (keepName) => study.periods.map((secs) => mean(secs.map((s) => {
    const cut = median(s.names.map((x) => x.value60)), sub = s.names.filter((x) => keepName(x, cut));
    return spearman(sub.map((x) => x.S0), sub.map((x) => x.y));
  })));
  const slices = { thanhKhoanCao: subset((x, c) => x.value60 > c), thanhKhoanThap: subset((x, c) => x.value60 <= c) };
  if (vniUp) {
    for (const [name, up] of [["vniTren", true], ["vniDuoi", false]]) {
      slices[name] = study.periods.map((secs) => secs.filter((s) => vniUp.get(s.d) === up)).filter((g) => g.length).map((g) => mean(g.map((s) => icOf(s, (x) => x.S0))));
    }
  }
  const sliceStats = Object.entries(slices).map(([k, v]) => ({ name: k, ...boot(v) })), keep = bh(sliceStats.map((s) => 1 - s.share));
  // S1
  const coefs = new Map();
  for (const [d, s] of study.decisions) if (s.labeled) { const b = ols(s.names.map((x) => PARTS.map((k) => x.r[k] - 0.5)), s.names.map((x) => x.y)); if (b) coefs.set(d, b.slice(1)); }
  const common = [], s1 = [];
  study.periods.forEach((secs, k) => {
    const ws = secs.map((s) => s1Weights(study, s.d, coefs));
    if (ws.every(Boolean)) { common.push(k); s1.push(mean(secs.map((s, j) => icOf(s, (x) => PARTS.reduce((a, part, m) => a + ws[j][m] * x.r[part], 0))))); }
  });
  return {
    nhan: "Mô tả, chưa kiểm định",
    lines: lineStats, mcs: mcs(lines), without, s0GivenMom: boot(coef),
    quintiles: quint.map((v, q) => ({ level: q + 1, ...boot(v), n: counts[q], periods: v.length })),
    baseRate: mean(base),
    slices: sliceStats.map((s, i) => ({ ...s, bh: keep[i] })),
    s1: s1.length ? { periods: s1.length, ic: boot(s1), diffS0: boot(diff(s1, common.map((k) => ic0[k]))) } : null,
  };
}
