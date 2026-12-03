// Elliott Pro v4 · EW3 — cây sóng TỪ TRÊN XUỐNG theo thang biên độ (ew-v4.1).
//   v3 / v4.0 dựng từ dưới lên: chặng nhỏ -> ghép dần (nhiễu ở bậc dưới lan lên, cây Tuần VNINDEX vỡ thành ~90 mảnh ở bậc 1).
//   v4.1: chặng ở thang lớn nhất (≥ 3 chặng trong cửa sổ) là các sóng bậc cao nhất; mỗi chặng được chia thành sóng con bằng
//   zigzag ngưỡng thấp hơn (quét ngưỡng giảm dần, giữ cách chia thành MỘT cấu trúc 3 / 5 sóng hợp lệ có điểm cao nhất),
//   đệ quy tới thang nền. Bậc của nút = thang (degree.ts), nên cùng một bậc mang cùng ý nghĩa ở mọi thời điểm và mọi khung.
//   Giữ từ EW2: neo cực trị lớn, luật "sóng đẩy phải tiến" (L10), chặng mở đầu ở mép phải mang nhãn 1 / A theo xen kẽ.
import { zigzag, type ElliottCandle } from "../elliottGet.js";
import { innerPivots, type PatternPoint } from "../patterns";
import { labelNode, makeNode, parseNodes, wholeSpanCandidates, withParseContext, type StructureScorer, type TreePivot, type WaveNode, type WaveTree } from "../v3/waveTree";
import { rungOf, rungPct, RUNG_MAX } from "./degree";
import { findAnchor, stickyBasePct } from "./waveTreeV4";

export const WAVE_TREE_V41_VERSION = "ew-v4.1";
/** Quét ngưỡng sóng con: bắt đầu ×2^(-1/2) ngưỡng sóng cha, giảm theo bước 2^(-1/4). */
export const SWEEP_START = 2 ** -0.5, SWEEP_STEP = 2 ** -0.25;
/** Số chặng mịn tối đa khi chọn điểm chia (giới hạn tổ hợp). */
export const MAX_FINE_LEGS = 13;
/** Thưởng khi cách chia đúng loại sóng cấu trúc cha chờ (đẩy / điều chỉnh). */
export const EXPECT_BONUS = 0.8;
/** Thang lớn nhất: thang cao nhất còn ≥ 3 chặng (4 pivot) trong cửa sổ (thử ≥ 2 chặng trong mẫu: kém hơn ở M4, M5, M2 giả). */
export const TOP_MIN_PIVOTS = 4;

/** Cây v4.1: levels[l] là bậc thang kMin + l. */
export interface ScaleTree extends WaveTree { kMin: number; kTop: number }

const PT = (p: TreePivot): PatternPoint => ({ i: p.i, price: p.price, time: p.time });
const isStruct = (n: WaveNode) => n.kind === "motive" || n.kind === "corrective";

/** Bộ dựng nút trên một cửa sổ nến (mọi chỉ số i là chỉ số trong cửa sổ). */
export function nodeBuilder(c: ElliottCandle[], kMin: number, roleH: Set<number>, roleL: Set<number>) {
  const floor = rungPct(kMin) * 0.999;
  const basePct = rungPct(kMin);
  const addRole = (p: TreePivot) => (p.type === "H" ? roleH : roleL).add(p.i);
  const toPivot = (p: PatternPoint, prev: TreePivot, confirmed = true): TreePivot =>
    ({ i: p.i, price: p.price, time: String(p.time ?? c[p.i].time), type: p.price >= prev.price ? "H" : "L", confirmed, ci: null });

  /** Điểm chia đoạn [a, b] đã xong (gồm a, b). */
  function innerPts(a: TreePivot, b: TreePivot, pct: number): TreePivot[] {
    const pts = innerPivots(c, PT(a), PT(b), pct);
    const out: TreePivot[] = [a];
    for (let k = 1; k < pts.length - 1; k++) out.push(toPivot(pts[k], out[out.length - 1]));
    out.push(b);
    return out;
  }
  /** Điểm chia đoạn từ a tới nến cuối (mép phải): zigzag trên phần còn lại, pivot cuối chưa xác nhận. */
  function edgePts(a: TreePivot, pct: number): TreePivot[] {
    const zz = zigzag(c.slice(a.i), { pct });
    const out: TreePivot[] = [a];
    for (const z of zz) {
      if (z.i === 0) continue;
      const p: TreePivot = { i: z.i + a.i, price: z.price, time: String(z.time), type: z.type, confirmed: z.confirmed, ci: null };
      const last = out[out.length - 1];
      if (p.type === last.type) {
        if (last === a) continue; // không thể vượt điểm đầu theo cùng chiều mà không phá cấu trúc cha — bỏ
        if (p.type === "H" ? p.price >= last.price : p.price <= last.price) out[out.length - 1] = p;
        continue;
      }
      out.push(p);
    }
    if (out.length === 1) {
      // Chưa có dao động đủ ngưỡng: điểm cuối = cực trị ngược chiều từ a tới nay (chưa xác nhận).
      let j = a.i;
      for (let i = a.i + 1; i < c.length; i++) if (a.type === "H" ? c[i].low < c[j].low || j === a.i : c[i].high > c[j].high || j === a.i) j = i;
      if (j === a.i) return out;
      out.push({ i: j, price: a.type === "H" ? c[j].low : c[j].high, time: String(c[j].time), type: a.type === "H" ? "L" : "H", confirmed: false, ci: null });
    }
    return out;
  }

  function leaf(a: TreePivot, b: TreePivot, level: number): WaveNode {
    const sig = innerPivots(c, PT(a), PT(b), basePct * 0.45).length - 1;
    const bottom: WaveNode = { level: 0, kind: "leg", pattern: null, complete: b.confirmed, provisional: !b.confirmed, dir: b.price >= a.price ? 1 : -1,
      start: a, end: b, children: [], childLabels: [], sig, score: 0, fit: null };
    let n = bottom;
    for (let l = 1; l <= level; l++) n = { ...bottom, level: l, children: [n] };
    return n;
  }
  const looseNode = (a: TreePivot, children: WaveNode[], level: number): WaveNode => {
    const b = children[children.length - 1].end;
    return { level, kind: "leg", pattern: null, complete: b.confirmed, provisional: !b.confirmed, dir: b.price >= a.price ? 1 : -1,
      start: a, end: b, children, childLabels: [], sig: children.length, score: 0, fit: null };
  };

  /** Điểm xoay mịn trong sóng: ngưỡng thấp nhất (quét từ ×0,71 theo bước 2^(-1/4)) mà còn ≤ MAX_FINE_LEGS chặng. */
  function finePts(a: TreePivot, b: TreePivot | null, pct: number): TreePivot[] {
    let pick: TreePivot[] | null = null;
    for (let q = pct * SWEEP_START; q >= floor; q *= SWEEP_STEP) {
      const pts = b == null ? edgePts(a, q) : innerPts(a, b, q);
      if (pts.length - 1 > MAX_FINE_LEGS) break;
      pick = pts;
    }
    return pick ?? (b == null ? edgePts(a, Math.max(floor, pct * SWEEP_START)) : [a, b]);
  }

  /**
   * Cách chia tốt nhất của sóng [a, end] thành MỘT cấu trúc: chọn 2 (3 sóng) hoặc 4 (5 sóng) điểm trong các điểm xoay mịn,
   * xen kẽ đỉnh / đáy; ở mép phải còn cho 0–3 điểm (cấu trúc dở dang). Điểm = điểm ứng viên của bộ phân tích v3
   * (luật cứng, tỉ lệ Fibonacci, chữ ký sóng con) + EXPECT_BONUS nếu đúng loại mà sóng cha chờ (đẩy / điều chỉnh).
   */
  function bestSplit(F: TreePivot[], level: number, edge: boolean, expect: WaveNode["kind"] | null): { pts: TreePivot[]; node: WaveNode; score: number } | null {
    const a = F[0], end = F[F.length - 1], inner = F.slice(1, -1);
    const sizes = edge ? [0, 1, 2, 3, 4] : [2, 4];
    let best: { pts: TreePivot[]; node: WaveNode; score: number } | null = null;
    const pick: TreePivot[] = [];
    const evalPick = () => {
      const pts = [a, ...pick, end];
      if (pts.length === 2) return; // một chặng: xử lý riêng (nhãn 1 / A theo ngữ cảnh)
      const legs = pts.slice(1).map((p, k) => leaf(pts[k], p, 0));
      for (const cd of wholeSpanCandidates(c, legs, level, edge)) {
        const sc = cd.score + (expect && cd.kind === expect ? EXPECT_BONUS : 0);
        if (!best || sc > best.score) best = { pts, node: cd, score: sc };
      }
    };
    const rec = (from: number, need: number, lastType: "H" | "L") => {
      if (need === 0) { if (end.type !== lastType) evalPick(); return; }
      for (let k = from; k <= inner.length - need; k++) {
        if (inner[k].type === lastType) continue;
        pick.push(inner[k]); rec(k + 1, need - 1, inner[k].type); pick.pop();
      }
    };
    for (const n of sizes) if (n <= inner.length) rec(0, n, a.type);
    return best;
  }

  /** Loại sóng con mà cấu trúc cha chờ ở vị trí k (đẩy: 1, 3, 5 / A, C của zigzag; điều chỉnh: còn lại). */
  const expectChild = (parent: WaveNode, k: number): WaveNode["kind"] | null => {
    const p = parent.pattern;
    if (parent.kind === "motive") return p === "ED" ? "corrective" : k % 2 === 0 ? "motive" : "corrective";
    if (p === "ZZ" || p === "DZ") return k === 1 ? "corrective" : "motive";
    if (p === "FL" || p === "EX-FL" || p === "RFL") return k === 2 ? "motive" : "corrective";
    if (p === "TR" || p === "RTR" || p === "ETR") return "corrective";
    return null;
  };

  /**
   * Nút cho sóng [a, b] ở bậc `level` (ngưỡng pct). b = null: sóng đang chạy tới nến cuối.
   * expect: loại sóng mà cấu trúc cha chờ; prevKind: loại của sóng liền trước cùng bậc (gán 1 / A cho sóng mở đầu ở mép phải).
   */
  function build(a: TreePivot, b: TreePivot | null, level: number, pct: number, prevKind: WaveNode["kind"] | null, expect: WaveNode["kind"] | null = null): WaveNode {
    const edge = b == null;
    const F = level === 0 || pct * SWEEP_START < floor ? null : finePts(a, b, pct);
    if (!F || F.length < 2) {
      const end = b ?? edgePts(a, Math.max(floor, pct))[1] ?? a;
      return leaf(a, end, level);
    }
    const split = bestSplit(F, level, edge, expect);
    if (!split) {
      if (!edge) return leaf(a, b!, level);
      // Mép phải chưa thành cấu trúc: một chặng mở đầu, nhãn 1 nếu sóng trước là điều chỉnh / chưa rõ, A nếu là sóng đẩy
      const end = F[F.length - 1];
      const child = build(a, null, level - 1, pct * 0.5, null, null);
      const corr = prevKind === "motive";
      const n = makeNode(level, corr ? "corrective" : "motive", corr ? "ZZ" : "IM", [child], false, 0, null);
      labelNode(n);
      void end;
      return n;
    }
    const pts = split.pts;
    pts.forEach(addRole);
    const shape = split.node;
    const children: WaveNode[] = [];
    for (let k = 1; k < pts.length; k++) {
      const last = k === pts.length - 1;
      const prev = children[children.length - 1];
      children.push(build(pts[k - 1], edge && last ? null : pts[k], level - 1, pct * 0.5, prev ? prev.kind : null, expectChild(shape, k - 1)));
    }
    const cands = wholeSpanCandidates(c, children, level, edge);
    const n = cands.find((x) => x.pattern === shape.pattern && x.kind === shape.kind) ?? cands.sort((x, y) => y.score - x.score)[0];
    if (!n) return looseNode(a, children, level);
    labelNode(n);
    return n;
  }
  return { build, edgePts, innerPts, leaf, addRole, expectChild };
}

/** Gom nút theo bậc (mỗi bậc phủ kín cửa sổ), tính vị trí hiện tại. */
export function assembleTree(top: WaveNode[], topLevel: number, alternates: { level: number; node: WaveNode }[], c: ElliottCandle[], kMin: number, kTop: number, basePct: number, version: string): ScaleTree {
  const levels: WaveNode[][] = Array.from({ length: topLevel + 1 }, () => []);
  const walk = (n: WaveNode) => { levels[n.level].push(n); n.children.forEach(walk); };
  // Duyệt theo thời gian: con trước khi sang nút kế tiếp cùng bậc vẫn giữ thứ tự vì mỗi bậc được nạp theo thứ tự từ trái sang phải
  top.forEach(walk);
  const lv = levels;
  const leaves = lv[0];
  const pivots = leaves.length ? [leaves[0].start, ...leaves.map((n) => n.end)] : [];
  const position = lv.slice(1).map((l) => l[l.length - 1]).reverse();
  return { version, basePct, pivots, levels: lv, position, alternates, dualLabel: null, asOf: String(c[c.length - 1].time), barCount: c.length, kMin, kTop };
}

export interface ScaleTreeOptions {
  windowStart?: number; kMin?: number; version?: string;
  /** EW4 (v4.2): điểm cộng theo hướng dẫn Elliott cho cấu trúc đã xong. Không truyền = v4.1. */
  extra?: StructureScorer | null;
}

/** Cây v4.1 cho một khung (chuỗi DÀI; neo như v4.0). */
export function buildScaleTree(candles: ElliottCandle[], opts: ScaleTreeOptions = {}): ScaleTree | null {
  if (candles.length < 60) return null;
  const base = stickyBasePct(candles);
  const start = opts.windowStart ?? findAnchor(candles, base) ?? Math.max(0, candles.length - 500);
  const c = candles.slice(start);
  if (c.length < 20) return null;
  const kMin = opts.kMin ?? rungOf(base);
  let kTop = -1;
  let P: ReturnType<typeof zigzag> = [];
  for (let k = RUNG_MAX; k > kMin; k--) {
    const zz = zigzag(c, { pct: rungPct(k) });
    if (zz.length >= TOP_MIN_PIVOTS) { kTop = k; P = zz; break; }
  }
  if (kTop < 0) return null;
  const roleH = new Set<number>(), roleL = new Set<number>();
  for (const p of zigzag(c, { pct: rungPct(kMin) })) (p.type === "H" ? roleH : roleL).add(p.i);
  return withParseContext({ roleH, roleL, strictMotive: true, edgeStart: true, extra: opts.extra ?? null }, () => {
    const B = nodeBuilder(c, kMin, roleH, roleL);
    const piv: TreePivot[] = P.map((p) => ({ i: p.i, price: p.price, time: String(p.time), type: p.type, confirmed: p.confirmed, ci: p.ci }));
    piv.forEach(B.addRole);
    const L = kTop - kMin;
    const last = piv[piv.length - 1];
    // Đuôi sau cực trị cuối: thành sóng mới ở bậc cao nhất chỉ khi dao động ngược đủ một bậc thang dưới (≥ ½ ngưỡng thang lớn nhất);
    // nhỏ hơn thì sóng cuối vẫn "đang chạy" và đoạn hồi nằm bên trong nó (tránh lật nhãn bậc cao mỗi lần điều chỉnh nhỏ).
    let counter = last.price;
    for (let i = last.i + 1; i < c.length; i++) counter = last.type === "H" ? Math.min(counter, c[i].low) : Math.max(counter, c[i].high);
    const hasTail = Math.abs(counter / last.price - 1) >= rungPct(kTop) * 0.5;
    const ends: (TreePivot | null)[] = piv.slice(1).map((p, k) => (k === piv.length - 2 && !hasTail ? null : { ...p, confirmed: true }));
    const starts = piv.slice(0, -1);
    if (hasTail) { starts.push({ ...last, confirmed: true }); ends.push(null); }
    // Hai lượt: dựng sóng bậc cao nhất, đếm chúng; dựng lại với loại sóng mà cách đếm bậc trên chờ (đẩy / điều chỉnh), đếm lại.
    const buildLegs = (expect: (WaveNode["kind"] | null)[]) => {
      const legs: WaveNode[] = [];
      for (let k = 0; k < starts.length; k++) legs.push(B.build(starts[k], ends[k], L, rungPct(kTop), legs[legs.length - 1]?.kind ?? null, expect[k] ?? null));
      return legs;
    };
    let legs = buildLegs([]);
    const first = parseNodes(c, legs, L + 1, true)[0]?.nodes ?? [];
    const expect: (WaveNode["kind"] | null)[] = [];
    for (const n of first) n.children.forEach((_, k) => expect.push(isStruct(n) ? B.expectChild(n, k) : null));
    legs = buildLegs(expect);
    const paths = parseNodes(c, legs, L + 1, true);
    const topNodes = paths[0]?.nodes ?? [];
    const hasStruct = topNodes.some(isStruct);
    topNodes.forEach(labelNode);
    const alternates: { level: number; node: WaveNode }[] = [];
    const alt = paths[1]?.nodes[paths[1].nodes.length - 1];
    if (hasStruct && alt && isStruct(alt)) { labelNode(alt); alternates.push({ level: L + 1, node: alt }); }
    return assembleTree(hasStruct ? topNodes : legs, hasStruct ? L + 1 : L, alternates, c, kMin, kTop, rungPct(kMin), opts.version ?? WAVE_TREE_V41_VERSION);
  });
}
