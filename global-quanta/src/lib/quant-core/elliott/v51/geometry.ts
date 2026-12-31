import { checkRules, nextWaveSpec, pointsOf, projectStep, type Pt, type StructNode } from "../v5";
import type { Bar } from "./series";

export const positive = (n: number) => Number.isFinite(n) && n > 0;
export function readNumber(raw: string, fallback?: number) {
  const t = raw.trim();
  if (!t) return fallback != null && positive(fallback) ? fallback : null;
  if (!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(t)) return null;
  const n = Number(t.replace(",", "."));
  return positive(n) ? n : null;
}
export const degrees = [
  "Grand Supercycle",
  "Supercycle",
  "Cycle",
  "Primary",
  "Intermediate",
  "Minor",
  "Minute",
  "Minuette",
  "Subminuette",
];
export function branches(root: StructNode) {
  const list: { node: StructNode; key: string; address: string }[] = [];
  function visit(node: StructNode, key: string, address: string) {
    if (node.kind === "leg") return;
    const next = [address, node.degree + " " + (node.label || node.pattern || "")].filter(Boolean).join(" › ");
    list.push({ node, key, address: next });
    node.children.forEach((child, i) => visit(child, key + "." + i, next));
  }
  visit(root, "0", "");
  return list;
}
export function audit(node: StructNode, daily: Bar[], closeOnlyUntil: string | null) {
  const pts = pointsOf(node),
    s = node.children[0]?.dir ?? node.dir;
  const finished = pts.slice(0, 1 + node.children.findIndex((c) => !c.complete));
  const fixed = node.children.some((c) => !c.complete) ? finished : pts;
  const errors = checkRules(node.kind, node.pattern, fixed).map((r) => r.text);
  const pending: string[] = [];
  if (node.pattern === "T3") pending.push("Chưa có bộ luật riêng cho W–X–Y–X–Z");
  for (let i = 1; i < fixed.length; i++) {
    if (fixed[i].time <= fixed[i - 1].time || s * (i % 2 ? 1 : -1) * (fixed[i].price - fixed[i - 1].price) <= 0)
      errors.push("Sai thứ tự hoặc hướng chân " + i);
  }
  if (node.kind === "motive") {
    const third = node.children[2];
    if (third?.pattern === "LD" || third?.pattern === "ED" || third?.kind === "corrective")
      errors.push("Sóng 3 phải là xung lực");
    else if (!third?.complete || third.pattern !== "IM") pending.push("Chưa xác minh cấu trúc con 3");
    for (const i of [2, 4]) {
      if (!pts[i] || (i === 4 && (node.pattern === "LD" || node.pattern === "ED"))) continue;
      const level = pts[i === 2 ? 0 : 1].price;
      const l = pts[i - 1].time,
        r = pts[i].time;
      const segment = daily.filter((x) => x.date >= l && x.date <= r);
      if (
        !segment.length ||
        segment[0].date !== l ||
        segment[segment.length - 1].date !== r ||
        (closeOnlyUntil && l <= closeOnlyUntil)
      )
        pending.push("Thiếu OHLC chân " + i);
      for (const x of segment) {
        if (closeOnlyUntil && x.date <= closeOnlyUntil) continue;
        if (s * ((s > 0 ? x.low : x.high) - level) <= 0) {
          if (x.date === l || x.date === r) pending.push("Cần thứ tự trong nến " + x.date);
          else {
            errors.push("Râu nến " + x.date + " vi phạm biên sóng " + i);
            break;
          }
        }
      }
    }
  }
  if (!node.complete) pending.push("Cấu trúc đang phát triển");
  return { errors, pending };
}
export function priceAt(a: number, b: number, origin: number, sign: 1 | -1, k: number, log: boolean) {
  if (![a, b, origin, k].every(positive) || a === b) return null;
  const t = log
    ? Math.exp(Math.log(origin) + sign * k * Math.abs(Math.log(b) - Math.log(a)))
    : origin + sign * k * Math.abs(b - a);
  return positive(t) && sign * (t - origin) > 0 ? t : null;
}
// Respect the reference segment used by waveSpec, including wave 4 and triangles.
export function measurement(node: StructNode, k: number, log: boolean) {
  const spec = nextWaveSpec(node),
    pts = pointsOf(node);
  if (!spec) return null;
  const ref =
    spec.kind === "W4/W3"
      ? 2
      : spec.kind == null && node.kind === "corrective" && ["TR", "RTR", "ETR", "T3"].includes(node.pattern ?? "")
        ? spec.index - 2
        : 0;
  const a = pts[ref],
    b = pts[ref + 1];
  if (!a || !b || !node.children[spec.index - 2]?.complete) return null;
  const price = priceAt(a.price, b.price, spec.from.price, spec.dir, k, log);
  if (price == null) return null;
  const result = projectStep(node, { kind: "price", price });
  if (!result.ok) return null;
  return { price, a, b, spec, result };
}
export function sensitivity(node: StructNode, k: number, log: boolean, step: number) {
  const m = measurement(node, k, log);
  if (!m || !positive(step)) return null;
  // A shared endpoint is displaced once, with both adjacent legs updated.
  const anchors = [...new Set([m.a.time, m.b.time, m.spec.from.time])];
  const tests = anchors.flatMap((time) =>
    [-step, step].map((delta) => {
      const move = (p: Pt) => (p.time === time ? { ...p, price: p.price + delta } : p);
      const trial = { ...node, children: node.children.map((c) => ({ ...c, start: move(c.start), end: move(c.end) })) };
      const pts = pointsOf(trial).slice(0, m.spec.index);
      const bad = pts.some(
        (p, i) => !positive(p.price) || (i > 0 && (p.price - pts[i - 1].price) * node.children[i - 1].dir <= 0),
      );
      return { time, delta, value: bad ? null : (measurement(trial, k, log)?.price ?? null) };
    }),
  );
  const prices = [m.price, ...tests.map((t) => t.value).filter((v): v is number => v != null)];
  return { tests, min: Math.min(...prices), max: Math.max(...prices), valid: prices.length - 1 };
}
export type Anchor = { x: number; price: number };
export function channel(anchors: Anchor[], log: boolean) {
  const [a, b, c] = anchors;
  if (!a || !b || !c || a.x >= b.x || ![a, b, c].every((v) => positive(v.price) && Number.isFinite(v.x))) return null;
  const g = log ? Math.log : (p: number) => p,
    inv = log ? Math.exp : (p: number) => p;
  const m = (g(b.price) - g(a.price)) / (b.x - a.x);
  const base = (x: number) => g(a.price) + m * (x - a.x);
  const offset = g(c.price) - base(c.x);
  if (Math.abs(offset) < 1e-12) return null;
  return (x: number, close: number) => {
    if (!positive(close)) return null;
    const u = base(x),
      v = u + offset,
      lo = inv(Math.min(u, v)),
      hi = inv(Math.max(u, v));
    const q = (g(close) - Math.min(u, v)) / Math.abs(offset);
    return positive(lo) && positive(hi) && Number.isFinite(q) ? { lo, hi, q } : null;
  };
}
export function channelPoints(node: StructNode, kind: string) {
  const ids = kind === "final" ? [2, 4, 3] : kind === "guide" ? [1, 3, 2] : [0, 2, 1];
  const pts = pointsOf(node);
  return ids.every((i) => pts[i] && (!i || node.children[i - 1]?.complete)) ? ids.map((i) => pts[i]) : [];
}
export function intersection(levels: number[], tolerance: number, tick: number) {
  if (levels.length < 2 || !levels.every(positive) || !positive(tick) || !Number.isFinite(tolerance) || tolerance < 0)
    return null;
  const lo = Math.max(...levels) - tolerance,
    hi = Math.min(...levels) + tolerance;
  const first = Math.ceil(lo / tick - 1e-9) * tick;
  return lo <= hi && first <= hi + tick * 1e-9 ? { lo, hi, first } : null;
}
// Only the terminal child can share its parent's projected end.
// Different frames or different ratios of a common price leg are never independent.
export function convergence(root: StructNode, node: StructNode, k: number, log: boolean, tick: number) {
  const path = branches(root);
  const parent = path.find((x) => x.node.children.includes(node))?.node;
  if (!parent || parent.children[parent.children.length - 1] !== node || node.complete) return null;
  const m = measurement(node, k, log),
    p = measurement(parent, k, log);
  if (
    !m ||
    !p ||
    !p.spec.running ||
    m.spec.dir !== p.spec.dir ||
    m.spec.index !== (node.kind === "motive" ? 5 : 3) ||
    (node.kind === "corrective" && !["ZZ", "FL"].includes(node.pattern ?? "")) ||
    !(m.a.time >= p.b.time || p.a.time >= m.b.time)
  )
    return null;
  return intersection([m.price, p.price], tick, tick);
}
