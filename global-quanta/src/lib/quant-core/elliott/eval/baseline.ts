// Elliott Pro v4 · EW0: chạy thước đo M0–M7 cho một engine trên chuỗi thật + nhãn chuẩn, và trên dữ liệu giả.
//   Engine là tham số (mặc định cây sóng v3 "ew-v3.1") để EW2–EW4 dùng lại đúng thước đo này.
import { buildWaveTree, type WaveTree } from "../v3/waveTree";
import type { ElliottCandle } from "../elliottGet.js";
import type { Degree, GoldFrame } from "./gold";
import { inProgressByLevel, nestedOk, scoreTree, scoreWalk, scoringDegrees, treeRuleViolations, type StaticScore, type WalkScore, type WalkState } from "./score";
import { generateSynthetic } from "./synthetic";

export interface Bar { date: string; open: number; high: number; low: number; close: number; volume: number }
export type Engine = (candles: ElliottCandle[]) => WaveTree | null;
export const v3Engine: Engine = (c) => buildWaveTree(c);

export const toCandles = (bars: Bar[]): ElliottCandle[] => bars.map((b) => ({ time: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume }));

/** Tuần Thứ Hai → Thứ Sáu, ngày đại diện = phiên cuối tuần (cùng quy ước Gateway /elliott/history). */
export function aggregateWeekly(daily: Bar[]): Bar[] {
  const out: Bar[] = [];
  let key = "";
  for (const b of daily) {
    const d = new Date(`${b.date}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    const k = d.toISOString().slice(0, 10);
    if (k !== key) { out.push({ ...b }); key = k; continue; }
    const c = out[out.length - 1];
    c.date = b.date; c.high = Math.max(c.high, b.high); c.low = Math.min(c.low, b.low); c.close = b.close; c.volume += b.volume;
  }
  return out;
}

const indexOf = (bars: { date: string }[] | ElliottCandle[]) => new Map((bars as { date?: string; time?: string }[]).map((b, i) => [String(b.date ?? b.time), i]));

/** Cấu hình dữ liệu: "750" = như panel hiện tại (750 phiên ngày cuối, gộp tuần từ đó); "long" = lịch sử dài EW1. */
export type DataConfig = "750" | "long";
const DAILY_LIMIT = 750;

function weeklyAt(daily: Bar[], endIdx: number, cfg: DataConfig): Bar[] {
  const slice = daily.slice(cfg === "750" ? Math.max(0, endIdx + 1 - DAILY_LIMIT) : 0, endIdx + 1);
  return aggregateWeekly(slice);
}

/** Tuỳ chọn chạy (EW2): khoảng cuốn chiếu (mặc định: ngoài mẫu tới hết) và cấu hình dữ liệu khung Ngày. */
export interface RunOptions { walkFrom?: string; walkTo?: string; dailyCfg?: DataConfig }
const inWalk = (d: string, from: string, o: RunOptions) => d >= (o.walkFrom ?? from) && (!o.walkTo || d <= o.walkTo);
const dailyAt = (daily: Bar[], endIdx: number, cfg: DataConfig) => daily.slice(cfg === "750" ? Math.max(0, endIdx + 1 - DAILY_LIMIT) : 0, endIdx + 1);

export interface FrameReport {
  tf: "W" | "D";
  config: DataConfig;
  degrees: Degree[];
  bars: number;
  staticAll: StaticScore | null;
  staticIS: StaticScore | null;
  staticOOS: StaticScore | null;
  walkOOS: WalkScore | null;
}

/** Khung Tuần: tĩnh (cây dựng trên toàn chuỗi tới hôm nay) + cuốn chiếu ngoài mẫu (mỗi tuần dựng lại chỉ với dữ liệu tới tuần đó). */
export function runWeekly(daily: Bar[], gold: GoldFrame, cfg: DataConfig, engine: Engine = v3Engine, o: RunOptions = {}): FrameReport {
  const weeklyAll = aggregateWeekly(daily);
  const idxW = indexOf(weeklyAll);
  const lastW = weeklyAt(daily, daily.length - 1, cfg);
  const degrees = gold.scoreDegrees ?? scoringDegrees(gold, (d) => d >= gold.from);
  const tree = lastW.length >= 60 ? engine(toCandles(lastW)) : null;
  const oosFrom = nextDay(gold.inSampleUntil);
  const st = (from?: string, to?: string) => (tree ? scoreTree(tree, gold, idxW, { tol: 1, from, to, degrees }) : null);
  // Cuốn chiếu: mỗi tuần ngoài mẫu
  const dayIdx = indexOf(daily);
  const states: WalkState[] = [];
  for (const w of weeklyAll) {
    if (!inWalk(w.date, oosFrom, o)) continue;
    const end = dayIdx.get(w.date)!;
    const wk = weeklyAt(daily, end, cfg);
    const t = wk.length >= 60 ? engine(toCandles(wk)) : null;
    states.push({ time: w.date, tokens: inProgressByLevel(t), violations: t ? treeRuleViolations(t) : 0, tree: null });
  }
  return { tf: "W", config: cfg, degrees, bars: lastW.length, staticAll: st(), staticIS: st(gold.from, gold.inSampleUntil), staticOOS: st(oosFrom),
    walkOOS: states.length ? scoreWalk(states, gold, degrees) : null };
}

/** Khung Ngày: engine chỉ nhìn 500 nến cuối, nên "750" và "long" cho cùng kết quả — chỉ chạy một lần. */
export function runDaily(daily: Bar[], gold: GoldFrame, engine: Engine = v3Engine, step = 1, o: RunOptions = {}): FrameReport {
  const cfg = o.dailyCfg ?? "750";
  const idx = indexOf(daily);
  const degrees = gold.scoreDegrees ?? scoringDegrees(gold, (d) => d >= gold.from);
  const tree = engine(toCandles(dailyAt(daily, daily.length - 1, cfg)));
  const oosFrom = nextDay(gold.inSampleUntil);
  const st = (from?: string, to?: string) => (tree ? scoreTree(tree, gold, idx, { tol: 3, from, to, degrees }) : null);
  const states: WalkState[] = [];
  for (let i = 0; i < daily.length; i += 1) {
    if (!inWalk(daily[i].date, oosFrom, o) || (i % step !== 0 && i !== daily.length - 1)) continue;
    const t = engine(toCandles(dailyAt(daily, i, cfg)));
    states.push({ time: daily[i].date, tokens: inProgressByLevel(t), violations: t ? treeRuleViolations(t) : 0, tree: null });
  }
  return { tf: "D", config: cfg, degrees, bars: cfg === "750" ? Math.min(DAILY_LIMIT, daily.length) : daily.length, staticAll: st(), staticIS: st(gold.from, gold.inSampleUntil), staticOOS: st(oosFrom),
    walkOOS: states.length ? scoreWalk(states, gold, degrees) : null };
}

/** M6: tỉ lệ phiên ngoài mẫu (khung Ngày) mà sóng Ngày lồng đúng trong sóng Tuần đang chạy. */
export function runNesting(daily: Bar[], fromDate: string, cfg: DataConfig, engine: Engine = v3Engine, step = 1, dailyCfg: DataConfig = "750"): { m6: number | null; steps: number } {
  const dayIdx = indexOf(daily);
  let ok = 0, n = 0;
  for (let i = 0; i < daily.length; i++) {
    if (daily[i].date < fromDate || (i % step !== 0 && i !== daily.length - 1)) continue;
    const d = engine(toCandles(dailyAt(daily, i, dailyCfg)));
    const wk = weeklyAt(daily, i, cfg);
    const w = wk.length >= 60 ? engine(toCandles(wk)) : null;
    const r = nestedOk(d, w, dayIdx);
    if (r == null) continue;
    n++; if (r) ok++;
  }
  return { m6: n ? Math.round((ok / n) * 1000) / 1000 : null, steps: n };
}

export interface SyntheticReport { noise: number; series: number; m0: number | null; m1F1: number | null; m1Recall: number | null; m2: number | null; m3: number | null; m7: number }

/** Dữ liệu giả: trung bình chỉ số tĩnh trên n chuỗi (hạt giống seedBase … seedBase + n − 1). */
export function runSynthetic(n: number, noise: number, engine: Engine = v3Engine, seedBase = 1): SyntheticReport {
  const acc = { m0: [] as number[], m1F1: [] as number[], m1Recall: [] as number[], m2: [] as number[], m3: [] as number[] };
  let m7 = 0;
  for (let k = 0; k < n; k++) {
    const s = generateSynthetic({ seed: seedBase + k, noise });
    const tree = engine(s.candles);
    if (!tree) continue;
    const sc = scoreTree(tree, s.gold, indexOf(s.candles), { tol: 3, degrees: ["primary", "intermediate"] });
    if (sc.m0Coverage != null) acc.m0.push(sc.m0Coverage);
    if (sc.m1F1 != null) acc.m1F1.push(sc.m1F1);
    if (sc.m1Recall != null) acc.m1Recall.push(sc.m1Recall);
    if (sc.m2Label != null) acc.m2.push(sc.m2Label);
    if (sc.m3Top3 != null) acc.m3.push(sc.m3Top3);
    m7 += sc.m7Violations;
  }
  const mean = (a: number[]) => (a.length ? Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 1000) / 1000 : null);
  return { noise, series: n, m0: mean(acc.m0), m1F1: mean(acc.m1F1), m1Recall: mean(acc.m1Recall), m2: mean(acc.m2), m3: mean(acc.m3), m7 };
}

function nextDay(d: string) {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + 1);
  return x.toISOString().slice(0, 10);
}

/**
 * M6 cho engine phân tích CHUNG (EW3): mỗi phiên dựng cây Tuần + cây chỉ-bậc-Ngày từ cùng chuỗi tới phiên đó.
 * Trả kèm tỉ lệ phủ (phiên có đủ cả hai cách đếm / tổng phiên) — M6 = 100% chỉ có nghĩa khi tỉ lệ phủ cũng cao.
 */
export function runNestingJoint(daily: Bar[], fromDate: string, joint: (c: ElliottCandle[]) => { weekly: WaveTree | null; dailyOnly: WaveTree | null }, step = 1, toDate?: string): { m6: number | null; steps: number; total: number; coverage: number | null } {
  const dayIdx = indexOf(daily);
  let ok = 0, n = 0, total = 0;
  for (let i = 0; i < daily.length; i++) {
    if (daily[i].date < fromDate || (toDate && daily[i].date > toDate) || (i % step !== 0 && i !== daily.length - 1)) continue;
    total++;
    const j = joint(toCandles(daily.slice(0, i + 1)));
    const r = nestedOk(j.dailyOnly, j.weekly, dayIdx);
    if (r == null) continue;
    n++; if (r) ok++;
  }
  return { m6: n ? Math.round((ok / n) * 1000) / 1000 : null, steps: n, total, coverage: total ? Math.round((n / total) * 1000) / 1000 : null };
}
