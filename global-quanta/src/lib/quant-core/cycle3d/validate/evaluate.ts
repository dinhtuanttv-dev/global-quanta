// @gq/quant-core · cycle3d v1.3 · kiểm định — gộp quan sát toàn rổ: báo cáo dev (chọn tham số, MDE, độ phủ) và phán quyết tập khóa.
// Mọi bảng in tổng, theo chế độ thị trường (regimeByDate), ba nhóm thanh khoản, hai nửa giai đoạn và hai mức phí (đặc tả 7.4).
import { mulberry32 } from "../../cong0/synthetic";
import { benjaminiHochberg, bootstrapCi, bootstrapP, mde, type Ci, type Obs } from "../../cong0/gate1/stats";
import { runTc1, TC1, type Verdict } from "../../cong0/gate1/tc1";
import type { Regime } from "../../phaseCore/market";
import { VOTERS, type School } from "../core/contract";
import { groupsByKappa, pairKappas, type PairKappa } from "../ensemble/redundancy";
import { ENT_GRID, STRENGTH_BINS, type SymbolCollect } from "./collect";
import type { EvObs } from "./events";

export interface EvalCtx { calendar: string[]; marketRegime: Map<string, Regime>; seed?: number; reps?: number; halfDate: string }
export interface Slice { n: number; mean: number | null }
export interface Described {
  n: number; mean: number | null; ci: Ci | null;
  slices: { regime: Record<Regime, Slice>; liquidity: Record<"thap" | "vua" | "cao", Slice>; halves: [Slice, Slice]; costSecondary: Slice };
}

const mean = (xs: readonly number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const sl = (xs: readonly number[]): Slice => ({ n: xs.length, mean: xs.length >= 30 ? mean(xs) : null }); // ô dưới 30 chỉ báo số đếm
const r6 = (x: number | null) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 1e6) / 1e6);

export function describe(obs: readonly EvObs[], c: EvalCtx): Described {
  const v = obs.map((o) => o.value);
  const ci = obs.length >= 2 ? bootstrapCi(obs, c.calendar, 0.9, { seed: c.seed, reps: c.reps }) : null;
  const advs = obs.map((o) => o.adv).filter((x): x is number => x != null).sort((a, b) => a - b);
  const q1 = advs[Math.floor(advs.length / 3)] ?? Infinity, q2 = advs[Math.floor((2 * advs.length) / 3)] ?? Infinity;
  const liq = (o: EvObs) => (o.adv == null ? null : o.adv < q1 ? "thap" : o.adv < q2 ? "vua" : "cao");
  const by = <K extends string>(keys: readonly K[], f: (o: EvObs) => K | null | undefined) => Object.fromEntries(keys.map((k) => [k, sl(obs.filter((o) => f(o) === k).map((o) => o.value))])) as Record<K, Slice>;
  return {
    n: obs.length, mean: r6(mean(v)), ci,
    slices: {
      regime: by(["UPTREND", "DOWNTREND", "SIDEWAY"] as const, (o) => c.marketRegime.get(o.date)),
      liquidity: by(["thap", "vua", "cao"] as const, liq),
      halves: [sl(obs.filter((o) => o.date < c.halfDate).map((o) => o.value)), sl(obs.filter((o) => o.date >= c.halfDate).map((o) => o.value))],
      costSecondary: sl(obs.map((o) => o.value2).filter((x): x is number => x != null && Number.isFinite(x))),
    },
  };
}

/** Khác biệt hai nhóm dạng quan sát để bootstrap khối (cùng cách runGate1 của Cổng 0): giá trị nhóm A trừ trung bình nhóm B. */
export const diffObs = (a: readonly Obs[], b: readonly Obs[]): Obs[] => { const mb = mean(b.map((x) => x.value)) ?? 0; return a.map((x) => ({ date: x.date, value: x.value - mb })); };

/** Lift của H-ENS-3 và KTC90 bằng bootstrap theo mã (lấy lại mã có hoàn lại). */
export function liftCi(syms: readonly { hits: number; pl: number; n: number }[], reps = 2000, seed = 20261212): { n: number; hits: number; pl: number; lift: number | null; lo: number | null; hi: number | null } {
  const use = syms.filter((s) => s.n > 0);
  const H = use.reduce((a, s) => a + s.hits, 0), P = use.reduce((a, s) => a + s.pl, 0), N = use.reduce((a, s) => a + s.n, 0);
  if (!use.length || !(P > 0)) return { n: N, hits: H, pl: P, lift: null, lo: null, hi: null };
  const rnd = mulberry32(seed), xs: number[] = [];
  for (let r = 0; r < reps; r++) {
    let h = 0, p = 0;
    for (let k = 0; k < use.length; k++) { const s = use[Math.floor(rnd() * use.length)]; h += s.hits; p += s.pl; }
    if (p > 0) xs.push(h / p);
  }
  xs.sort((a, b) => a - b);
  return { n: N, hits: H, pl: P, lift: r6(H / P), lo: r6(xs[Math.floor(0.05 * (xs.length - 1))]), hi: r6(xs[Math.ceil(0.95 * (xs.length - 1))]) };
}

/** MDE ở cỡ mẫu dự kiến của tập khóa: se dev co theo căn số sự kiện. Trên 1% thì KHÔNG ĐẠT không loại trừ được hiệu ứng nhỏ. */
export function mdeAtLock(ci: Ci | null, nDev: number, devYears: number, lockYears: number) {
  if (!ci || nDev < 2 || !(devYears > 0)) return { nLockExpected: null, mde: null, overOnePct: null };
  const nLock = Math.max(1, Math.round((nDev / devYears) * lockYears));
  const m = mde(ci.se * Math.sqrt(nDev / nLock));
  return { nLockExpected: nLock, mde: r6(m), overOnePct: m > 0.01 };
}

const pairedObs = (xs: readonly { date: string; d: number }[]): Obs[] => xs.map((x) => ({ date: x.date, value: x.d }));

export interface DevReportOpts extends EvalCtx { devYears: number; lockYears: number; period: "dev" | "descriptive" }

export function buildDevReport(cols: readonly SymbolCollect[], o: DevReportOpts) {
  const flat = <T,>(f: (c: SymbolCollect) => T[]) => cols.flatMap(f);
  const ens1a = flat((c) => c.ens1.a), ens1b = flat((c) => c.ens1.b), ens4a = flat((c) => c.ens4.a), ens4b = flat((c) => c.ens4.b);
  const ens2 = flat((c) => c.ens2), hi = ens2.filter((x) => !x.lech), lo = ens2.filter((x) => x.lech);
  const d1a = describe(ens1a, o), d1b = describe(ens1b, o);
  const ens2Diff = diffObs(hi, lo), ens2Ci = ens2Diff.length >= 2 ? bootstrapCi(ens2Diff, o.calendar, 0.9, { seed: o.seed, reps: o.reps }) : null;

  // H-ENT: chọn một bộ trên lưới theo chênh lệch so cặp trung bình, trong các bộ có tỷ lệ khớp ≥ 40% (không bộ nào đạt thì lấy cả lưới).
  const grid = (m: Record<string, { date: string; d: number; filled: boolean }[]>) => Object.entries(m).map(([key, xs]) => ({ key, n: xs.length, fill: xs.length ? xs.filter((x) => x.filled).length / xs.length : 0, mean: mean(xs.map((x) => x.d)) }));
  const merged = (f: (c: SymbolCollect) => Record<string, { date: string; d: number; filled: boolean }[]>) => {
    const out: Record<string, { date: string; d: number; filled: boolean }[]> = {};
    for (const c of cols) for (const [k, xs] of Object.entries(f(c))) (out[k] ??= []).push(...xs);
    return out;
  };
  const e1 = merged((c) => c.ent1), e2 = merged((c) => c.ent2);
  const pick = (g: ReturnType<typeof grid>) => { const ok = g.filter((x) => x.fill >= 0.4 && x.mean != null); const pool = ok.length ? ok : g.filter((x) => x.mean != null); return pool.sort((a, b) => (b.mean! - a.mean!) || a.key.localeCompare(b.key))[0] ?? null; };
  const g1 = grid(e1), g2 = grid(e2), p1 = pick(g1), p2 = pick(g2);
  const pairedDesc = (xs: { date: string; d: number; filled: boolean }[] | undefined) => {
    if (!xs?.length) return { n: 0, fill: null, mean: null, ci: null, mde: mdeAtLock(null, 0, o.devYears, o.lockYears) };
    const ci = xs.length >= 2 ? bootstrapCi(pairedObs(xs), o.calendar, 0.9, { seed: o.seed, reps: o.reps }) : null;
    return { n: xs.length, fill: r6(xs.filter((x) => x.filled).length / xs.length), mean: r6(mean(xs.map((x) => x.d))), ci, mde: mdeAtLock(ci, xs.length, o.devYears, o.lockYears) };
  };

  // H-REG-1
  const reg = flat((c) => c.reg1), keep = reg.filter((x) => x.regime === "GIU"), drop = reg.filter((x) => x.regime === "BO");
  const regDiff = diffObs(keep, drop), regCi = regDiff.length >= 2 ? bootstrapCi(regDiff, o.calendar, 0.9, { seed: o.seed, reps: o.reps }) : null;

  // Kappa và nhóm gộp phiếu (đặc tả 6, quy tắc 4): ngưỡng 0,8 cố định.
  const series: Partial<Record<School, ReturnType<typeof Array.prototype.slice>>> = {};
  for (const s of VOTERS) series[s] = cols.flatMap((c) => c.states[s] ?? []);
  const kappas: PairKappa[] = pairKappas(series as never);
  const groups = groupsByKappa(kappas, 0.8);

  // Độ phủ
  const sumRec = (f: (c: SymbolCollect) => Record<string, number>) => { const out: Record<string, number> = {}; for (const c of cols) for (const [k, v] of Object.entries(f(c))) out[k] = (out[k] ?? 0) + v; return out; };
  const weeks = cols.reduce((a, c) => a + c.coverage.weeks, 0);
  const share = (r: Record<string, number>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, { n: v, share: weeks ? r6(v / weeks) : null }]));
  const churnYears = cols.reduce((a, c) => a + c.churn.years, 0), churnN = cols.reduce((a, c) => a + c.churn.changes, 0), churnX = cols.reduce((a, c) => a + c.churn.cancelled, 0);

  const ens3 = liftCi(cols.map((c) => c.ens3), o.reps, o.seed);
  const probTable = STRENGTH_BINS.map((lo, i) => {
    const n = cols.reduce((a, c) => a + c.ens3.byStrength[i].n, 0), h = cols.reduce((a, c) => a + c.ens3.byStrength[i].hits, 0), p = cols.reduce((a, c) => a + c.ens3.byStrength[i].pl, 0);
    return { from: lo, to: STRENGTH_BINS[i + 1] ?? 1, n, hitRate: n ? r6(h / n) : null, placeboRate: n ? r6(p / n) : null };
  });

  return {
    period: o.period, symbols: cols.length, weeks,
    note: o.period === "descriptive" ? "Giai đoạn 2021–2024 ĐÃ BỊ NHÌN: chỉ mô tả, không tính là xác nhận phụ, không chọn tham số." : "Dev 2012–2020: chọn tham số theo độ phủ và độ dài; mọi số lợi suất là MÔ TẢ.",
    coverage: { labels: share(sumRec((c) => c.coverage.labels)), huong: share(sumRec((c) => c.coverage.huong)), validBySchool: share(sumRec((c) => c.coverage.valid as Record<string, number>)) },
    tc2: { changesPerSymbolYear: churnYears ? r6(churnN / (churnYears)) : null, cancelledShare: churnN ? r6(churnX / churnN) : null, note: "đổi nhãn đồng thuận có hướng; huỷ = quay lại nhãn cũ trong 3 tuần" },
    kappas, groups,
    hypotheses: {
      "C3D/H-ENS-1": { ...d1a, mde: mdeAtLock(d1a.ci, d1a.n, o.devYears, o.lockYears) },
      "C3D/H-ENS-1B": { ...d1b, mde: mdeAtLock(d1b.ci, d1b.n, o.devYears, o.lockYears) },
      "C3D/H-ENS-2": { nHigh: hi.length, nLow: lo.length, meanHigh: r6(mean(hi.map((x) => x.value))), meanLow: r6(mean(lo.map((x) => x.value))), ci: ens2Ci, mde: mdeAtLock(ens2Ci, hi.length, o.devYears, o.lockYears) },
      "C3D/H-ENS-3": { ...ens3, probTable },
      "C3D/H-ENS-4": { ...describe(ens4a, o), variantB: describe(ens4b, o) },
      "C3D/H-ENT-1": { grid: g1, picked: p1?.key ?? null, ...pairedDesc(p1 ? e1[p1.key] : undefined) },
      "C3D/H-ENT-2": { grid: g2, picked: p2?.key ?? null, ...pairedDesc(p2 ? e2[p2.key] : undefined) },
      "C3D/H-REG-1": { nKeep: keep.length, nDrop: drop.length, missing: cols.reduce((a, c) => a + c.regMissing, 0), meanKeep: r6(mean(keep.map((x) => x.value))), meanDrop: r6(mean(drop.map((x) => x.value))), ci: regCi, mde: mdeAtLock(regCi, keep.length, o.devYears, o.lockYears) },
    },
    entPicked: p1 && p2 ? (() => { const [L, W, b] = p1.key.split("|").map(Number); return { L, W, b, w2: Number(p2.key) }; })() : null,
  };
}
export type DevReport = ReturnType<typeof buildDevReport>;

// ------------------------------------------------------------------------------------------------------------------------------
// Tập khóa: phán quyết theo tiêu chí ghi trước. Không có nhánh "chỉnh rồi chạy lại".
export interface LockVerdict { id: string; verdict: Verdict; p: number | null; n: number; summary: string; detail: unknown }

const pct = (x: number | null | undefined) => (x == null || !Number.isFinite(x) ? "—" : `${(x * 100).toFixed(2).replace(".", ",")}%`);

export function lockVerdicts(cols: readonly SymbolCollect[], c: EvalCtx & { lockStart: string; minN?: number }): LockVerdict[] {
  const minN = c.minN ?? TC1.minN;
  const flat = <T,>(f: (x: SymbolCollect) => T[]) => cols.flatMap(f);
  const out: LockVerdict[] = [];
  const pOf = (obs: readonly Obs[]) => (obs.length >= 2 ? bootstrapP(obs, c.calendar, { seed: c.seed, reps: c.reps }) : null);

  // H-ENS-1 và 1B: TC-1 từng biến thể, rồi BH q 0,1 trên hai p (cùng họ đồng thuận).
  const tc = (["a", "b"] as const).map((v) => { const obs = flat((x) => x.ens1[v]); return { v, obs, tc1: runTc1(obs, c.calendar, { lockStart: c.lockStart, seed: c.seed, reps: c.reps, minN }), p: pOf(obs) }; });
  const ps = tc.map((x) => x.p ?? 1), bh = benjaminiHochberg(ps, 0.1);
  tc.forEach((x, i) => {
    const verdict: Verdict = x.tc1.verdict === "DAT" && bh.reject[i] ? "DAT" : x.tc1.verdict === "DAT" ? "KHONG_DAT" : x.tc1.verdict;
    out.push({ id: x.v === "a" ? "C3D/H-ENS-1" : "C3D/H-ENS-1B", verdict, p: x.p, n: x.obs.length,
      summary: `${pct(x.tc1.ci?.point)} [${pct(x.tc1.ci?.lo)}; ${pct(x.tc1.ci?.hi)}] n ${x.obs.length}, q ${bh.adjusted[i].toFixed(3).replace(".", ",")}`, detail: { tc1: x.tc1, q: bh.adjusted[i], describe: describe(x.obs, c) } });
  });

  // H-ENS-2: chênh lệch tín hiệu mua Cổng 0 không LECH_NGUOC trừ có LECH_NGUOC; cận dưới KTC90 > 0; mỗi nhóm ≥ 30.
  const e2 = flat((x) => x.ens2), hi = e2.filter((x) => !x.lech), lo = e2.filter((x) => x.lech), d2 = diffObs(hi, lo);
  const ci2 = d2.length >= 2 ? bootstrapCi(d2, c.calendar, 0.9, { seed: c.seed, reps: c.reps }) : null;
  out.push({ id: "C3D/H-ENS-2", verdict: hi.length < 30 || lo.length < 30 || !ci2 ? "KHONG_KET_LUAN" : ci2.lo > 0 ? "DAT" : "KHONG_DAT", p: pOf(d2), n: e2.length,
    summary: `cao − thấp ${pct(ci2?.point)} [${pct(ci2?.lo)}; ${pct(ci2?.hi)}], n ${hi.length} / ${lo.length}`, detail: { ci: ci2 } });

  // H-ENS-3: lift ≥ 1,2 và cận dưới KTC90 > 1.
  const l3 = liftCi(cols.map((x) => x.ens3), c.reps, c.seed);
  out.push({ id: "C3D/H-ENS-3", verdict: l3.lift == null || l3.n < 30 ? "KHONG_KET_LUAN" : l3.lift >= 1.2 && (l3.lo ?? 0) > 1 ? "DAT" : "KHONG_DAT", p: null, n: l3.n,
    summary: `lift ${l3.lift ?? "—"} [${l3.lo ?? "—"}; ${l3.hi ?? "—"}], ${l3.n} cửa sổ`, detail: l3 });

  // H-ENS-4: cận trên KTC90 < 0; n ≥ minN.
  const e4 = flat((x) => x.ens4.a), ci4 = e4.length >= 2 ? bootstrapCi(e4, c.calendar, 0.9, { seed: c.seed, reps: c.reps }) : null;
  out.push({ id: "C3D/H-ENS-4", verdict: e4.length < minN || !ci4 ? "KHONG_KET_LUAN" : ci4.hi < 0 ? "DAT" : "KHONG_DAT", p: e4.length >= 2 ? 1 - (pOf(e4) ?? 0) : null, n: e4.length,
    summary: `${pct(ci4?.point)} [${pct(ci4?.lo)}; ${pct(ci4?.hi)}] n ${e4.length}`, detail: { ci: ci4 } });

  // Họ điểm vào: H-ENT-1, H-ENT-2, H-REG-1 — tiêu chí riêng rồi BH q 0,1 trong họ.
  const fam: { id: string; obs: Obs[]; ok: (ci: Ci) => boolean; extra: Record<string, unknown>; n: number; enough: boolean }[] = [];
  const entOne = (m: (x: SymbolCollect) => Record<string, { date: string; d: number; filled: boolean }[]>) => { const xs = cols.flatMap((x) => Object.values(m(x)).flat()); return xs; };
  for (const [id, xs] of [["C3D/H-ENT-1", entOne((x) => x.ent1)], ["C3D/H-ENT-2", entOne((x) => x.ent2)]] as const) {
    const fill = xs.length ? xs.filter((x) => x.filled).length / xs.length : 0;
    fam.push({ id, obs: pairedObs(xs), ok: (ci) => ci.lo > 0 && fill >= 0.4, extra: { fill }, n: xs.length, enough: xs.length >= 30 });
  }
  const reg = flat((x) => x.reg1), keep = reg.filter((x) => x.regime === "GIU"), drop = reg.filter((x) => x.regime === "BO");
  const mk = mean(keep.map((x) => x.value));
  fam.push({ id: "C3D/H-REG-1", obs: diffObs(keep, drop), ok: (ci) => ci.lo > 0 && (mk ?? 0) > 0, extra: { nKeep: keep.length, nDrop: drop.length, meanKeep: mk }, n: reg.length, enough: keep.length >= 30 && drop.length >= 30 });
  const famCi = fam.map((f) => (f.obs.length >= 2 ? bootstrapCi(f.obs, c.calendar, 0.9, { seed: c.seed, reps: c.reps }) : null));
  const famP = fam.map((f) => pOf(f.obs));
  const fbh = benjaminiHochberg(famP.map((p) => p ?? 1), 0.1);
  fam.forEach((f, i) => {
    const ci = famCi[i];
    const verdict: Verdict = !f.enough || !ci ? "KHONG_KET_LUAN" : f.ok(ci) && fbh.reject[i] ? "DAT" : "KHONG_DAT";
    out.push({ id: f.id, verdict, p: famP[i], n: f.n, summary: `${pct(ci?.point)} [${pct(ci?.lo)}; ${pct(ci?.hi)}] n ${f.n}, q ${fbh.adjusted[i].toFixed(3).replace(".", ",")}`, detail: { ci, q: fbh.adjusted[i], ...f.extra } });
  });
  return out;
}

export { ENT_GRID };
