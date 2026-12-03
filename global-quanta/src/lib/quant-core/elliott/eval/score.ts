// Elliott Pro v4 · EW0: chấm cách đếm của engine so với nhãn chuẩn (docs/elliott-pro-v4/02 §4).
//   Engine hiện tại (ew-v3.1) chỉ có bậc TƯƠNG ĐỐI (level 1…5) -> ánh xạ bậc chuẩn -> level bằng phép gán ĐƠN ĐIỆU tốt nhất
//   (bậc lớn hơn ↔ level cao hơn hoặc bằng). Cách chấm này rộng rãi với engine cũ: số mốc không bị đánh giá thấp vì khác ký hiệu.
import type { WaveNode, WaveTree } from "../v3/waveTree";
import { frameDegrees, labelAt, naturalStep, normalizeToken, type Degree, type GoldFrame, type Token } from "./gold";

export interface EngineLabel { time: string; level: number; token: Token; kind: "motive" | "corrective"; alt: boolean }

const isStruct = (n: WaveNode) => n.kind === "motive" || n.kind === "corrective";

function labelsOfNode(n: WaveNode, alt: boolean): EngineLabel[] {
  if (!isStruct(n)) return [];
  const out: EngineLabel[] = [];
  n.children.forEach((ch, k) => {
    const token = normalizeToken(n.childLabels[k]);
    if (token) out.push({ time: ch.end.time, level: n.level, token, kind: n.kind as "motive" | "corrective", alt });
  });
  return out;
}

/** Mọi nhãn sóng của cây (đường chính + phương án thay thế của cấu trúc cuối mỗi bậc). */
export function engineLabels(tree: WaveTree): EngineLabel[] {
  const out: EngineLabel[] = [];
  for (const lv of tree.levels.slice(1)) for (const n of lv) out.push(...labelsOfNode(n, false));
  for (const a of tree.alternates) out.push(...labelsOfNode(a.node, true));
  return out;
}

/** Level có cấu trúc (không chỉ toàn chặng mồ côi), từ thấp tới cao. */
export const structuredLevels = (tree: WaveTree) => tree.levels.slice(1).filter((l) => l.some(isStruct)).map((l) => l[0].level);

/** Nhãn sóng ĐANG CHẠY theo level (nhãn của nút con cuối của cấu trúc cuối mỗi level). */
export function inProgressByLevel(tree: WaveTree | null): Map<number, Token> {
  const m = new Map<number, Token>();
  if (!tree) return m;
  for (const n of tree.position) {
    if (!isStruct(n)) continue;
    const t = normalizeToken(n.childLabels[n.childLabels.length - 1]);
    if (t) m.set(n.level, t);
  }
  return m;
}

/**
 * Phép gán đơn điệu tốt nhất bậc -> level: degrees sắp từ lớn tới nhỏ; level gán phải KHÔNG TĂNG theo thứ tự đó.
 * hits(g, L) = số lần khớp nếu gán bậc g cho level L. Vét cạn (≤ 4 bậc × ≤ 5 level).
 */
export function bestMonotoneMapping(degrees: Degree[], levels: number[], hits: (g: Degree, L: number) => number): { map: Map<Degree, number>; total: number } {
  const lv = [...new Set(levels)].sort((a, b) => b - a);
  let best = { map: new Map<Degree, number>(), total: -1 };
  const rec = (i: number, maxIdx: number, cur: Map<Degree, number>, total: number) => {
    if (i === degrees.length) { if (total > best.total) best = { map: new Map(cur), total }; return; }
    // Không gán bậc này (engine không có level tương ứng)
    rec(i + 1, maxIdx, cur, total);
    for (let j = maxIdx; j < lv.length; j++) {
      cur.set(degrees[i], lv[j]);
      rec(i + 1, j, cur, total + hits(degrees[i], lv[j]));
      cur.delete(degrees[i]);
    }
  };
  rec(0, 0, new Map(), 0);
  return { map: best.map, total: Math.max(0, best.total) };
}

/** Ghép pivot chuẩn với pivot engine: cùng loại H/L, lệch ≤ tol nến; mỗi pivot engine chỉ ghép một lần (gần nhất trước). */
export function matchPivots(gold: { date: string; type: "H" | "L" }[], engine: { time: string; type: "H" | "L" }[], indexOf: Map<string, number>, tol: number): Map<string, string> {
  const pairs: { g: string; e: string; d: number }[] = [];
  for (const g of gold) {
    const gi = indexOf.get(g.date);
    if (gi == null) continue;
    for (const e of engine) {
      const ei = indexOf.get(e.time);
      if (ei == null || e.type !== g.type) continue;
      const d = Math.abs(ei - gi);
      if (d <= tol) pairs.push({ g: g.date, e: e.time, d });
    }
  }
  pairs.sort((a, b) => a.d - b.d);
  const out = new Map<string, string>(), used = new Set<string>();
  for (const p of pairs) if (!out.has(p.g) && !used.has(p.e)) { out.set(p.g, p.e); used.add(p.e); }
  return out;
}

const r3 = (x: number) => Math.round(x * 1000) / 1000;
const ratio = (a: number, b: number) => (b > 0 ? r3(a / b) : null);

export interface StaticScore {
  windowFrom: string;
  /** M0: tỉ lệ pivot chuẩn (2 bậc lớn nhất của khung) nằm trong cửa sổ engine nhìn thấy. */
  m0Coverage: number | null;
  m1Recall: number | null; m1Precision: number | null; m1F1: number | null;
  m2Label: number | null; m2LabelHigh: number | null;
  m3Top3: number | null;
  m7Violations: number;
  mapping: Record<string, number>;
  counted: number;
}

/** Bậc dùng để chấm: 2 bậc lớn nhất có ≥ 4 pivot đã gán nhãn trong phạm vi (bậc chỉ có 1–3 pivot không đủ để đo). */
export function scoringDegrees(f: GoldFrame, inRange: (d: string) => boolean, n = 2, minPivots = 4): Degree[] {
  return frameDegrees(f).filter((g) => f.pivots.filter((p) => inRange(p.date) && labelAt(p, g) && labelAt(p, g)!.label !== "0").length >= minPivots).slice(0, n);
}

/**
 * Luật cứng của cấu trúc đẩy trên 6 điểm P0…P5 (chiều = chiều sóng 1): sóng 2 không vượt gốc · sóng 3 vượt đỉnh / đáy sóng 1 ·
 * sóng 3 không ngắn nhất · cả cấu trúc phải TIẾN (P5 vượt P0 theo chiều sóng 1) · xung lực: sóng 4 không chồng sóng 1.
 */
export function motiveViolations(P: number[], impulse: boolean): string[] {
  const d = Math.sign(P[1] - P[0]) || 1;
  const L = [1, 3, 5].map((i) => Math.abs(P[i] - P[i - 1]));
  const out: string[] = [];
  if (d * (P[2] - P[0]) <= 0) out.push("w2-beyond-origin");
  if (d * (P[3] - P[1]) <= 0) out.push("w3-not-beyond-w1");
  if (L[1] < L[0] && L[1] < L[2]) out.push("w3-shortest");
  if (d * (P[5] - P[0]) <= 0) out.push("no-net-progress");
  if (impulse && d * (P[4] - P[1]) <= 0) out.push("w4-overlap");
  return out;
}

/** Kiểm độc lập luật cứng trên mọi cấu trúc đẩy IM của cây (engine phải không bao giờ hiện cách đếm vi phạm). */
export function treeRuleViolations(tree: WaveTree): number {
  let bad = 0;
  for (const lv of tree.levels.slice(1)) for (const n of lv) {
    if (n.kind !== "motive" || n.children.length !== 5 || !n.complete) continue;
    const P = [n.children[0].start.price, ...n.children.map((c) => c.end.price)];
    if (motiveViolations(P, n.pattern === "IM").length) bad++;
  }
  return bad;
}

/**
 * Chấm "tĩnh" một cây (chạy ở một thời điểm): M0, M1, M2, M3, M7 trên pivot chuẩn nằm trong cửa sổ cây và trong [from, to].
 */
export function scoreTree(tree: WaveTree, f: GoldFrame, indexOf: Map<string, number>, opts: { tol: number; from?: string; to?: string; degrees?: Degree[] }): StaticScore {
  const lo = opts.from ?? f.from, hi = opts.to ?? "9999";
  const windowFrom = tree.pivots[0].time;
  const inRange = (d: string) => d >= lo && d <= hi;
  const degrees = opts.degrees ?? scoringDegrees(f, inRange);
  const goldAll = f.pivots.filter((p) => inRange(p.date) && p.labels.some((l) => degrees.includes(l.degree)));
  const goldVis = goldAll.filter((p) => p.date >= windowFrom && p.date <= tree.asOf);
  const labels = engineLabels(tree);
  const levels = structuredLevels(tree);
  // M1: pivot — recall trên pivot chuẩn nhìn thấy; precision trên pivot "lớn" của engine (đầu mút cấu trúc ở 2 level cao nhất có cấu trúc).
  const match = matchPivots(goldVis, tree.pivots.map((p) => ({ time: p.time, type: p.type })), indexOf, opts.tol);
  const topLv = levels.slice(-2);
  const major = new Set(labels.filter((l) => !l.alt && topLv.includes(l.level)).map((l) => l.time));
  const goldAny = f.pivots.filter((p) => p.date >= windowFrom && inRange(p.date));
  const majorPiv = tree.pivots.filter((p) => major.has(p.time) && p.time >= lo && p.time <= hi);
  const back = matchPivots(majorPiv.map((p) => ({ date: p.time, type: p.type })), goldAny.map((p) => ({ time: p.date, type: p.type })), indexOf, opts.tol);
  const recall = ratio(match.size, goldVis.length), precision = ratio(back.size, majorPiv.length);
  const f1 = recall != null && precision != null && recall + precision > 0 ? r3((2 * recall * precision) / (recall + precision)) : null;
  // M2 / M3: nhãn đúng ở level được ánh xạ.
  const at = (time: string, L: number, alt: boolean) => labels.filter((l) => l.time === time && l.level === L && (alt || !l.alt)).map((l) => l.token);
  const altGold = (date: string, g: Degree) => f.alternates.filter((a) => a.date === date && a.degree === g).map((a) => a.label);
  const items = goldVis.flatMap((p) => p.labels.filter((l) => degrees.includes(l.degree) && l.label !== "0").map((l) => ({ p, l })));
  const hit = (g: Degree, L: number, wide: boolean, onlyHigh = false) => items.filter(({ p, l }) => {
    if (l.degree !== g || (onlyHigh && l.confidence !== "high")) return false;
    const e = match.get(p.date);
    if (!e) return false;
    const got = at(e, L, wide);
    return got.includes(l.label) || (wide && altGold(p.date, g).some((t) => got.includes(t)));
  }).length;
  const strict = bestMonotoneMapping(degrees, levels, (g, L) => hit(g, L, false));
  const wide = bestMonotoneMapping(degrees, levels, (g, L) => hit(g, L, true));
  const highItems = items.filter(({ l }) => l.confidence === "high").length;
  const highHits = degrees.reduce((s, g) => s + (strict.map.has(g) ? hit(g, strict.map.get(g)!, false, true) : 0), 0);
  return {
    windowFrom,
    m0Coverage: ratio(goldVis.length, goldAll.length),
    m1Recall: recall, m1Precision: precision, m1F1: f1,
    m2Label: ratio(strict.total, items.length), m2LabelHigh: ratio(highHits, highItems),
    m3Top3: ratio(wide.total, items.length),
    m7Violations: treeRuleViolations(tree),
    mapping: Object.fromEntries(strict.map),
    counted: items.length,
  };
}

/** Sóng chuẩn đang chạy ở bậc g tại thời điểm t: nhãn của pivot bậc g đầu tiên SAU t; hết pivot -> inProgress. */
export function goldInProgressAt(f: GoldFrame, g: Degree, t: string): Token | null {
  const next = f.pivots.find((p) => p.date > t && labelAt(p, g));
  if (next) return labelAt(next, g)!.label;
  return f.inProgress.find((l) => l.degree === g)?.label ?? null;
}

export interface WalkState { time: string; tokens: Map<number, Token>; violations: number; tree: WaveTree | null }

export interface WalkScore {
  steps: number;
  /** M4: vị trí hiện tại đúng (theo bậc chuẩn, ánh xạ đơn điệu tốt nhất trên toàn chuỗi). */
  m4Position: number | null;
  m4ByDegree: Record<string, number | null>;
  /** M5: số lần "lật" cách đếm (đổi không tự nhiên) trên 20 bước, ở các level được ánh xạ. */
  m5FlipsPer20: number | null;
  /** M7: tỉ lệ bước có cấu trúc đẩy vi phạm luật cứng. */
  m7StepsWithViolation: number | null;
  mapping: Record<string, number>;
}

/** Chấm cuốn chiếu (mỗi bước dựng cây chỉ với dữ liệu tới t — không nhìn trước). */
export function scoreWalk(states: WalkState[], f: GoldFrame, degrees: Degree[]): WalkScore {
  const levels = [...new Set(states.flatMap((s) => [...s.tokens.keys()]))];
  const truth = states.map((s) => new Map(degrees.map((g) => [g, goldInProgressAt(f, g, s.time)])));
  const hits = (g: Degree, L: number) => states.reduce((n, s, i) => n + (truth[i].get(g) != null && s.tokens.get(L) === truth[i].get(g) ? 1 : 0), 0);
  const best = bestMonotoneMapping(degrees, levels, hits);
  const denom = states.reduce((n, _, i) => n + degrees.filter((g) => truth[i].get(g) != null).length, 0);
  const byDeg: Record<string, number | null> = {};
  for (const g of degrees) {
    const n = truth.filter((t) => t.get(g) != null).length;
    byDeg[g] = best.map.has(g) ? ratio(hits(g, best.map.get(g)!), n) : n ? 0 : null;
  }
  let flips = 0;
  const lvls = [...new Set(best.map.values())];
  for (let i = 1; i < states.length; i++) for (const L of lvls) if (!naturalStep(states[i - 1].tokens.get(L) ?? null, states[i].tokens.get(L) ?? null)) flips++;
  return {
    steps: states.length,
    m4Position: ratio(best.total, denom),
    m4ByDegree: byDeg,
    m5FlipsPer20: states.length > 1 && lvls.length ? r3((flips / (states.length - 1)) * 20 / lvls.length) : null,
    m7StepsWithViolation: ratio(states.filter((s) => s.violations > 0).length, states.length),
    mapping: Object.fromEntries(best.map),
  };
}

/**
 * M6 (bản v0): sóng Ngày lớn nhất đang chạy có "lồng" trong sóng Tuần nhỏ nhất đang chạy không.
 *   Lồng = bắt đầu không sớm hơn đầu sóng Tuần (trừ 5 phiên) VÀ nếu là cấu trúc đẩy thì cùng chiều sóng Tuần.
 */
export function nestedOk(daily: WaveTree | null, weekly: WaveTree | null, dayIndex: Map<string, number>): boolean | null {
  const wStructs = weekly?.position.filter(isStruct) ?? [];
  const wNode = wStructs[wStructs.length - 1];
  const dNode = daily?.position.find(isStruct);
  if (!wNode || !dNode) return null;
  const wChild = wNode.children[wNode.children.length - 1];
  const ws = dayIndexOnOrBefore(dayIndex, wChild.start.time), ds = dayIndex.get(dNode.start.time);
  if (ws == null || ds == null) return null;
  if (ds < ws - 5) return false;
  if (dNode.kind === "motive" && dNode.dir !== wChild.dir) return false;
  return true;
}

/** Chỉ số phiên ngày của ngày đại diện tuần (ngày cuối tuần đã có trong chuỗi ngày, hoặc phiên gần nhất trước đó). */
function dayIndexOnOrBefore(idx: Map<string, number>, date: string): number | null {
  if (idx.has(date)) return idx.get(date)!;
  let best: number | null = null, bestDate = "";
  for (const [d, i] of idx) if (d <= date && d > bestDate) { bestDate = d; best = i; }
  return best;
}

