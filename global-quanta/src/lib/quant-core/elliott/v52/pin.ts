// EW-56 — GHIM THẬT. Trước đây ghim chỉ nhớ loại cấu trúc và ngày gốc rồi đếm lại từ đầu, nên sau 60 phiên 21% bản ghim đã dời nhãn sóng lớn
//   và vài bản mất dù giá chưa phá mốc. Nay ghim lưu ẢNH CHỤP cây sóng: điểm nào đã chốt lúc ghim thì giữ nguyên, chỉ nối tiếp phần đang chạy.
//   Nối tiếp theo thứ tự: (1) cách đếm mới của máy khớp mọi điểm đã chốt; (2) kéo sóng đang chạy tới cực trị mới. Cây ghép phải qua lại toàn bộ luật.
//   Bản ghim chỉ mất khi giá phá mốc vô hiệu hoặc trái luật, và luôn nói lý do. Giá đọc lại từ nến nên không lệch sau khi điều chỉnh cổ tức.
import type { ElliottCandle } from "../elliottGet.js";
import type { Degree } from "../eval/gold";
import type { PatternTag } from "../patterns";
import { waveLabel } from "../v3/waveTree";
import { tokenOf } from "../v4/panelModel";
import { isStructNode, type Pt, type StructKind, type StructNode } from "../v5";
import { DEGREE_ORDER } from "../waveStyle";

/** [loại, mẫu, đã xong, điểm cuối chưa chốt, chiều, ngày kết thúc, sóng con] — gọn để vừa giới hạn 16 KB mỗi mã. */
export type PinNode = [0 | 1 | 2, string | 0, 0 | 1, 0 | 1, 1 | -1, string, PinNode[]];
export interface PinSnap { id: string; at: string; degree: Degree; level: number; start: string; root: PinNode }

const KINDS: StructKind[] = ["leg", "corrective", "motive"];
const day = (t: string | number) => String(t).slice(0, 10);
const pack = (n: StructNode): PinNode => [KINDS.indexOf(n.kind) as 0 | 1 | 2, n.pattern ?? 0, n.complete ? 1 : 0, n.provisional ? 1 : 0, n.dir, n.end.time, n.children.map(pack)];
export const snapOf = (x: { id: string; structure: StructNode }, at: string): PinSnap => ({ id: x.id, at, degree: x.structure.degree, level: x.structure.level, start: x.structure.start.time, root: pack(x.structure) });

/** Gán lại bậc, ký hiệu theo vị trí trong cây: cây ghép từ hai nguồn vẫn dùng một thang bậc, giữ đúng bậc lúc ghim. */
function relabel(n: StructNode, level: number, degree: Degree, label: string): StructNode {
  const lv = Math.max(0, level), below = DEGREE_ORDER[Math.min(DEGREE_ORDER.length - 1, DEGREE_ORDER.indexOf(degree) + 1)];
  return { ...n, level: lv, degree, label, token: tokenOf(label), children: n.children.map((k, i) => relabel(k, level - 1, below, waveLabel(Math.max(1, lv), i, n.pattern))) };
}
function unpack(s: PinSnap, at: Map<string, ElliottCandle>): StructNode | null {
  const pt = (t: string, high: boolean): Pt | null => { const b = at.get(t); return b ? { time: t, price: high ? b.high : b.low } : null; };
  const walk = (n: PinNode, start: string): StructNode | null => {
    const [k, p, c, v, d, end, kids] = n, a = pt(start, d < 0), b = pt(end, d > 0), children: StructNode[] = [];
    let from = start;
    for (const x of kids) { const y = walk(x, from); if (!y) return null; children.push(y); from = x[5]; }
    return a && b ? { level: 0, degree: s.degree, kind: KINDS[k], pattern: (p || null) as PatternTag | null, label: "", token: null, dir: d, start: a, end: b, complete: c === 1, ...(v ? { provisional: true as const } : {}), children } : null;
  };
  const r = walk(s.root, s.start);
  return r ? relabel(r, s.level, s.degree, "") : null;
}

const settled = (n: StructNode) => n.complete && !n.provisional;
/** Số sóng con đã chốt tính từ đầu: phần này không bao giờ đổi sau khi ghim. */
const frozen = (n: StructNode) => { const i = n.children.findIndex((k) => !settled(k)); return i < 0 ? n.children.length : i; };
const samePrefix = (a: StructNode, b: StructNode, n: number) => a.kind === b.kind && a.pattern === b.pattern && a.start.time === b.start.time && b.children.length >= n
  && a.children.slice(0, n).every((k, i) => settled(b.children[i]) && b.children[i].end.time === k.end.time && b.children[i].dir === k.dir);

export type PinResult = { ok: true; structure: StructNode; /** Máy vẫn đếm tiếp được từ các điểm đã chốt, hay chỉ kéo dài sóng đang chạy. */ by: "engine" | "extend" } | { ok: false; reason: string };

/**
 * `sound` = qua toàn bộ luật và chưa phá mốc nào (do nơi gọi cung cấp để dùng đúng một bộ luật). `broke` = lý do khi phá mốc của cả cách đếm.
 */
export function resolvePin(s: PinSnap, c: readonly ElliottCandle[], roots: readonly StructNode[], sound: (n: StructNode) => boolean, broke: (n: StructNode) => string | null): PinResult {
  const at = new Map(c.map((b) => [day(b.time), b])), snap = unpack(s, at);
  if (!snap) return { ok: false, reason: "dữ liệu giá đã thay đổi, không còn đủ các phiên của bản ghim" };
  const extreme = (from: string, d: 1 | -1): Pt => {
    let best: Pt | null = null;
    for (let i = c.length - 1; i >= 0 && day(c[i].time) > from; i--) { const p = d > 0 ? c[i].high : c[i].low; if (!best || d * (p - best.price) >= 0) best = { time: day(c[i].time), price: p }; }
    return best ?? { time: from, price: 0 };
  };
  /** Kéo sóng đang chạy tới cực trị mới; cấu trúc bên trong còn hợp luật thì giữ, không thì để trống (chưa đếm được). */
  const extend = (n: StructNode): StructNode => {
    const f = frozen(n);
    if (isStructNode(n) && f < n.children.length) {
      const kid = extend(n.children[f]), t: StructNode = { ...n, complete: false, provisional: undefined, children: [...n.children.slice(0, f), kid], end: kid.end };
      delete t.provisional;
      if (sound(t)) return t;
    }
    const end = extreme(n.start.time, n.dir), leg: StructNode = { ...n, kind: "leg", pattern: null, complete: false, children: [], end: end.price > 0 ? end : n.end };
    delete leg.provisional;
    return leg;
  };
  const merge = (a: StructNode, b: StructNode | undefined): StructNode => {
    if (settled(a)) return a;
    const f = frozen(a);
    if (b && f > 0 && samePrefix(a, b, f)) {
      const next = b.children[f], own = a.children[f];
      return { ...b, children: [...a.children.slice(0, f), ...(next ? [own && own.dir === next.dir ? merge(own, next) : next] : []), ...b.children.slice(f + 1)] };
    }
    if (b && (b.complete || f === 0)) return b;
    const own = extend(a);
    return own.kind !== "leg" || !b ? own : b;
  };
  const f = frozen(snap), done = f === snap.children.length;
  if (settled(snap) && done) return { ok: true, structure: snap, by: "engine" };
  const match = roots.find((r) => samePrefix(snap, r, f));
  if (match) {
    for (const t of [merge(snap, match), { ...match, children: [...snap.children.slice(0, f), ...match.children.slice(f)] }]) {
      const r = relabel(t, s.level, s.degree, "");
      if (sound(r)) return { ok: true, structure: r, by: "engine" };
    }
  }
  const e = extend(snap);
  if (e.kind !== "leg") return { ok: true, structure: relabel(e, s.level, s.degree, ""), by: "extend" };
  return { ok: false, reason: broke(snap) ?? "sóng đang chạy đã trái luật của cách đếm này" };
}
