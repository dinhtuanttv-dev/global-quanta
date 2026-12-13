// @gq/quant-core · Chu kỳ 3D · lớp cấu trúc v1.2 — bộ kiểm định trên tập DEV (2012–2020). Thuần, không gọi mạng, không đọc tệp.
// Tiêu chí gốc (đặc tả ban đầu, bước 6 của kế hoạch sửa 13/12/2026):
//   1. Trúng góc: ít nhất 70% tuần ở giai đoạn 1–4 nằm đúng góc Y–Z của giai đoạn đó (1 → Cải thiện, 2 → Dẫn dắt, 3 → Suy yếu, 4 → Tụt hậu).
//   2. Độ khớp với nhãn người dùng tự gán: Cohen kappa ≥ 0,6 trên các tuần có nhãn.
// Báo cáo thêm (không có ngưỡng đạt): độ ổn định (số lần đổi giai đoạn mỗi năm, độ dài đoạn), lợi suất 13 tuần tới theo giai đoạn
// (thô và vượt trội so với trung bình rổ cùng tuần), ma trận chuyển 13 tuần.
// Hàng rào tập khóa: mọi nến, chỉ số và nhãn có ngày từ 2025-01-01 làm hàm ném lỗi. Kết quả chỉ là MÔ TẢ cho tới khi chạy trên dữ liệu thật.
import type { Bar } from "../../math";
import { assertNoLockData, PERIODS } from "../../validation/periods";
import { analyzeStructure, type Cycle3dResult } from "./engine";
import type { Cycle3dParams } from "./params";
import { marketRegime } from "./regime";
import { isoWeekKey } from "./series";
import type { Quadrant, StageRow } from "./types";
import { transitionMatrix } from "./validation";

export type StageNum = 1 | 2 | 3 | 4;
export const STAGES: readonly StageNum[] = [1, 2, 3, 4];
/** Góc kỳ vọng của từng giai đoạn trên mặt Y–Z. */
export const EXPECTED_QUADRANT: Readonly<Record<StageNum, Quadrant>> = Object.freeze({ 1: 1, 2: 2, 3: 3, 4: 4 });
export const DEV_CRITERIA = Object.freeze({ hitRate: 0.7, kappa: 0.6, minWeeks: 2000, minSymbols: 30, minLabels: 200 });
/** Tuần được chấm: từ 2013 (2012 chỉ để khởi động chỉ báo) tới hết tập dev. */
export const DEV_RANGE = Object.freeze({ from: "2013-01-01", to: PERIODS.dev.to });

export interface UserLabel { symbol: string; date: string; stage: StageNum }
export interface DevMember { symbol: string; bars: Bar[]; delisted?: boolean }

const isStage = (s: unknown): s is StageNum => s === 1 || s === 2 || s === 3 || s === 4;
const inRange = (d: string, r: { from: string; to: string }) => d.slice(0, 10) >= r.from && d.slice(0, 10) <= r.to;

export interface HitRate { n: number; hits: number; rate: number; byStage: Record<StageNum, { n: number; rate: number }> }

/** Tỉ lệ tuần (giai đoạn 1–4, góc đã xác nhận ≠ 0) nằm đúng góc kỳ vọng. Bỏ tuần khởi động và tuần chưa có góc. */
export function quadrantHitRate(rows: readonly StageRow[]): HitRate {
  const by = { 1: [0, 0], 2: [0, 0], 3: [0, 0], 4: [0, 0] } as Record<StageNum, [number, number]>;
  for (const r of rows) {
    if (!isStage(r.stage) || r.quadrant === 0) continue;
    by[r.stage][0]++;
    if (r.quadrant === EXPECTED_QUADRANT[r.stage]) by[r.stage][1]++;
  }
  const n = STAGES.reduce((s, k) => s + by[k][0], 0), hits = STAGES.reduce((s, k) => s + by[k][1], 0);
  const byStage = Object.fromEntries(STAGES.map((k) => [k, { n: by[k][0], rate: by[k][0] ? by[k][1] / by[k][0] : NaN }])) as HitRate["byStage"];
  return { n, hits, rate: n ? hits / n : NaN, byStage };
}

/** Cohen kappa giữa hai dãy nhãn cùng độ dài trên các hạng `cats`. NaN khi rỗng; 1 khi cả hai cùng một hạng duy nhất. */
export function cohenKappa<T>(a: readonly T[], b: readonly T[], cats: readonly T[]): number {
  if (a.length !== b.length) throw new Error("cohenKappa: hai dãy khác độ dài");
  const n = a.length;
  if (!n) return NaN;
  const ia = new Map(cats.map((c, i) => [c, i]));
  const k = cats.length, m = Array.from({ length: k }, () => new Array(k).fill(0));
  for (let t = 0; t < n; t++) {
    const x = ia.get(a[t]), y = ia.get(b[t]);
    if (x === undefined || y === undefined) throw new Error(`cohenKappa: nhãn ngoài danh sách (${String(a[t])}, ${String(b[t])})`);
    m[x][y]++;
  }
  let po = 0, pe = 0;
  for (let i = 0; i < k; i++) {
    po += m[i][i] / n;
    const ra = m[i].reduce((s, v) => s + v, 0) / n, cb = m.reduce((s, row) => s + row[i], 0) / n;
    pe += ra * cb;
  }
  return pe >= 1 ? 1 : (po - pe) / (1 - pe);
}

export interface Stability { years: number; changesPerYear: number; medianRunWeeks: number; jumpShare: number; fallbackShare: number }

/** Độ ổn định trên một hay nhiều chuỗi: đổi giai đoạn (1–4) mỗi năm, trung vị độ dài đoạn, tỉ lệ tuần có bước nhảy hoặc không quy tắc nào khớp đủ. */
export function stability(series: readonly (readonly StageRow[])[]): Stability {
  let weeks = 0, changes = 0, jumps = 0, fallback = 0;
  const runs: number[] = [];
  for (const rows of series) {
    let prev: StageNum | null = null, len = 0;
    for (const r of rows) {
      if (!isStage(r.stage)) continue;
      weeks++;
      if (r.flags.some((f) => f.startsWith("jump:"))) jumps++;
      if (r.flags.includes("fallback")) fallback++;
      if (prev !== null && r.stage !== prev) { changes++; runs.push(len); len = 0; }
      prev = r.stage; len++;
    }
    if (len) runs.push(len);
  }
  runs.sort((x, y) => x - y);
  const years = weeks / 52;
  const med = runs.length ? (runs.length % 2 ? runs[(runs.length - 1) / 2] : (runs[runs.length / 2 - 1] + runs[runs.length / 2]) / 2) : NaN;
  return { years, changesPerYear: years ? changes / years : NaN, medianRunWeeks: med, jumpShare: weeks ? jumps / weeks : NaN, fallbackShare: weeks ? fallback / weeks : NaN };
}

export interface ReturnStats { n: number; mean: number; median: number; upShare: number }
const stats = (v: number[]): ReturnStats => {
  const x = v.filter(Number.isFinite).sort((a, b) => a - b), n = x.length;
  if (!n) return { n: 0, mean: NaN, median: NaN, upShare: NaN };
  return { n, mean: x.reduce((s, y) => s + y, 0) / n, median: n % 2 ? x[(n - 1) / 2] : (x[n / 2 - 1] + x[n / 2]) / 2, upShare: x.filter((y) => y > 0).length / n };
};

/** Lợi suất từ mở cửa tuần t+1 tới đóng cửa tuần t+H của các tuần trong khoảng, theo giai đoạn; vượt trội = trừ trung bình rổ cùng tuần. */
export function forwardByStage(results: readonly Cycle3dResult[], range: { from: string; to: string }, H = 13) {
  const pts: { key: string; stage: StageNum; ret: number }[] = [];
  const basket = new Map<string, { s: number; n: number }>();
  for (const r of results) {
    for (let t = 0; t + H < r.weeks.length; t++) {
      const w = r.weeks[t];
      if (!inRange(w.date, range) || !inRange(r.weeks[t + H].date, range)) continue; // không nhìn qua hết tập dev
      const ret = r.weeks[t + H].close / r.weeks[t + 1].open - 1;
      if (!Number.isFinite(ret)) continue;
      const key = isoWeekKey(w.date), a = basket.get(key) ?? { s: 0, n: 0 };
      a.s += ret; a.n++; basket.set(key, a);
      const s = r.stages[t]?.stage;
      if (isStage(s)) pts.push({ key, stage: s, ret });
    }
  }
  const out = {} as Record<StageNum, { raw: ReturnStats; excess: ReturnStats }>;
  for (const s of STAGES) {
    const mine = pts.filter((p) => p.stage === s);
    out[s] = { raw: stats(mine.map((p) => p.ret)), excess: stats(mine.map((p) => { const a = basket.get(p.key)!; return p.ret - a.s / a.n; })) };
  }
  return out;
}

export interface DevReport {
  evidence: "MÔ TẢ"; range: { from: string; to: string }; criteria: typeof DEV_CRITERIA;
  symbols: number; weeks: number;
  hitRate: HitRate;
  kappa: { n: number; value: number; coverage: number; missing: number } | null;
  stability: Stability;
  forward: ReturnType<typeof forwardByStage>;
  transitions: Record<string, Record<string, number>>;
  verdict: "ĐẠT" | "KHÔNG ĐẠT" | "CHƯA ĐỦ DỮ LIỆU";
  reasons: string[];
}

export interface DevCheckOptions { params?: Partial<Cycle3dParams>; labels?: readonly UserLabel[]; range?: { from: string; to: string } }

/** Chạy lớp cấu trúc cho cả rổ trên dữ liệu dev và lập báo cáo. Ném lỗi nếu bất kỳ dữ liệu nào chạm tập khóa. */
export function runStructureDevCheck(universe: readonly DevMember[], index: readonly Bar[], opt: DevCheckOptions = {}): DevReport {
  const range = opt.range ?? DEV_RANGE;
  if (range.to >= PERIODS.lock.from) throw new Error(`khoảng chấm ${range.from}→${range.to} chạm tập khóa (từ ${PERIODS.lock.from})`);
  assertNoLockData(index.map((b) => b.date), "VN-Index");
  for (const u of universe) assertNoLockData(u.bars.map((b) => b.date), u.symbol);
  if (opt.labels) assertNoLockData(opt.labels.map((l) => l.date), "nhãn người dùng");

  const regime = marketRegime([...index], universe.map((u) => u.bars));
  const results = universe.map((u) => analyzeStructure({ symbol: u.symbol, bars: u.bars, index: [...index], regime, delisted: u.delisted, params: opt.params }));
  const scored = results.map((r) => r.stages.filter((s, t) => inRange(s.date, range) && r.weeks[t]?.closed !== false));
  const hit = quadrantHitRate(scored.flat());

  let kappa: DevReport["kappa"] = null;
  if (opt.labels && opt.labels.length) {
    const bySym = new Map(results.map((r, k) => [r.symbol, scored[k]]));
    const a: StageNum[] = [], b: StageNum[] = [];
    let missing = 0;
    for (const l of opt.labels) {
      if (!isStage(l.stage) || !inRange(l.date, range)) { missing++; continue; }
      const rows = bySym.get(l.symbol), key = isoWeekKey(l.date);
      const row = rows?.find((s) => isoWeekKey(s.date) === key);
      if (!row || !isStage(row.stage)) { missing++; continue; }
      a.push(l.stage); b.push(row.stage);
    }
    kappa = { n: a.length, value: cohenKappa(a, b, STAGES), coverage: a.length / opt.labels.length, missing };
  }

  const reasons: string[] = [];
  const symbols = scored.filter((s) => s.some((r) => isStage(r.stage))).length;
  let enough = true;
  if (symbols < DEV_CRITERIA.minSymbols) { enough = false; reasons.push(`chỉ ${symbols} mã có giai đoạn (cần ≥ ${DEV_CRITERIA.minSymbols})`); }
  if (hit.n < DEV_CRITERIA.minWeeks) { enough = false; reasons.push(`chỉ ${hit.n} tuần được chấm góc (cần ≥ ${DEV_CRITERIA.minWeeks})`); }
  if (!kappa) { enough = false; reasons.push("chưa có nhãn người dùng: chưa tính được kappa"); }
  else if (kappa.n < DEV_CRITERIA.minLabels) { enough = false; reasons.push(`chỉ ${kappa.n} tuần có nhãn khớp (cần ≥ ${DEV_CRITERIA.minLabels})`); }
  let failed = false;
  if (!(hit.rate >= DEV_CRITERIA.hitRate)) { failed = true; reasons.push(`trúng góc ${(hit.rate * 100).toFixed(1)}% (< 70%)`); }
  if (kappa && kappa.n > 0 && !(kappa.value >= DEV_CRITERIA.kappa)) { failed = true; reasons.push(`kappa ${kappa.value.toFixed(3)} (< 0,6)`); }

  return {
    evidence: "MÔ TẢ", range, criteria: DEV_CRITERIA, symbols, weeks: hit.n, hitRate: hit, kappa,
    stability: stability(scored), forward: forwardByStage(results, range, results[0]?.params.horizon ?? 13),
    transitions: transitionMatrix(scored, 13),
    verdict: !enough ? "CHƯA ĐỦ DỮ LIỆU" : failed ? "KHÔNG ĐẠT" : "ĐẠT", reasons,
  };
}

/** Đọc nhãn người dùng từ CSV `symbol,date,stage` (có hoặc không dòng tiêu đề; dòng có stage trống bị bỏ). */
export function parseLabelsCsv(text: string): UserLabel[] {
  const out: UserLabel[] = [];
  for (const line of text.split(/\r?\n/)) {
    const [sym, date, st] = line.split(",").map((x) => (x ?? "").trim());
    if (!sym || !/^\d{4}-\d{2}-\d{2}$/.test(date ?? "")) continue;
    const s = Number(st);
    if (!st || !isStage(s)) continue;
    out.push({ symbol: sym.toUpperCase(), date, stage: s });
  }
  return out;
}

/** Mẫu CSV để người dùng tự gán nhãn: `perSymbol` tuần ngẫu nhiên (có hạt giống) của mỗi mã trong khoảng, cột stage để trống. */
export function labelTemplate(weeksBySymbol: Record<string, readonly string[]>, perSymbol = 10, seed = 20261213, range = DEV_RANGE): string {
  let s = seed >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const lines = ["symbol,date,stage"];
  for (const sym of Object.keys(weeksBySymbol).sort()) {
    const pool = weeksBySymbol[sym].filter((d) => inRange(d, range));
    const pick = new Set<number>();
    while (pick.size < Math.min(perSymbol, pool.length)) pick.add(Math.floor(rnd() * pool.length));
    for (const i of [...pick].sort((a, b) => a - b)) lines.push(`${sym},${pool[i]},`);
  }
  return lines.join("\n") + "\n";
}
