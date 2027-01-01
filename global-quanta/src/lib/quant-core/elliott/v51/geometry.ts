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
const DIAGONAL = new Set(["LD", "ED"]),
  TRIANGLE = new Set(["TR", "RTR", "ETR"]),
  FLAT = new Set(["FL", "EX-FL", "RFL"]);
/** Đã xong thật: đủ chân, chân cuối xong và điểm cuối là pivot đã xác nhận. */
export const settled = (n: StructNode): boolean =>
  n.complete && !n.provisional && (n.kind === "leg" || !n.children.length || n.children[n.children.length - 1].complete);

/** Luật tam giác chấm được ngay khi mới có B, C hoặc D (bộ phân loại chung chỉ chấm khi đủ 6 điểm). */
export function trianglePartial(pattern: string | null, pts: readonly Pt[]) {
  if (!TRIANGLE.has(pattern ?? "")) return [];
  const L = pts.slice(1).map((p, i) => Math.abs(p.price - pts[i].price)), out: string[] = [];
  if (L.length > 1 && pattern !== "ETR" && L[1] > L[0] !== (pattern === "RTR"))
    out.push(pattern === "RTR" ? "Tam giác chạy: B phải vượt điểm đầu A" : "Tam giác: B vượt điểm đầu A");
  for (let k = 2; k < Math.min(L.length, 5); k++)
    if (L[k] > L[k - 1] !== (pattern === "ETR"))
      out.push(`Tam giác: sóng ${"ABCDE"[k]} ${pattern === "ETR" ? "chưa vượt" : "vượt"} điểm đầu sóng trước`);
  return out;
}

type Family = "motive" | "corrective";
/** Họ cấu trúc con mà mỗi dạng đòi hỏi. null = dạng cho cả hai, xét riêng. */
function required(node: StructNode, i: number): Family | null {
  const p = node.pattern ?? "";
  if (node.kind === "motive") {
    if (i % 2) return "corrective";
    return p === "ED" ? "corrective" : p === "LD" ? null : "motive";
  }
  if (p === "ZZ") return i === 1 ? "corrective" : "motive";
  if (FLAT.has(p)) return i === 2 ? "motive" : "corrective";
  return TRIANGLE.has(p) || ["DZ", "D3", "T3"].includes(p) ? "corrective" : null;
}
const FAMILY_VI = { motive: "sóng vận động", corrective: "sóng điều chỉnh" };

/** Luật giữa một cấu trúc và các sóng con của nó (EW-58: dùng chung cho cách đếm tay). */
export function childRules(node: StructNode, errors: string[]) {
  const unknown: string[] = [];
  node.children.forEach((c, i) => {
    const name = c.label || String(i + 1), want = required(node, i);
    const third = node.kind === "motive" && !DIAGONAL.has(node.pattern ?? "") && i === 2;
    // Chân đang chạy hoặc chưa đếm được: chưa biết, không kết tội.
    if (!settled(c) || (c.kind === "leg" && !DIAGONAL.has(c.pattern ?? ""))) { unknown.push(name); return; }
    if (third) {
      if (c.kind === "corrective" || DIAGONAL.has(c.pattern ?? "")) errors.push("Sóng 3 phải là xung lực");
      return;
    }
    if (want && c.kind !== want) { errors.push(`Sóng ${name} phải là ${FAMILY_VI[want]}`); return; }
    const opening = i === 0, closing = i === node.children.length - 1 && (node.kind === "motive" ? i === 4 : i === 2);
    if (c.pattern === "LD" && !opening) errors.push(`Nêm mở đầu chỉ ở sóng 1 hoặc A, không ở sóng ${name}`);
    if (c.pattern === "ED" && !closing) errors.push(`Nêm kết thúc chỉ ở sóng 5 hoặc C, không ở sóng ${name}`);
  });
  if (node.pattern === "LD") {
    const kinds = new Set([0, 2, 4].map((i) => node.children[i]).filter((c) => c && settled(c) && c.kind !== "leg").map((c) => c.kind));
    if (kinds.size > 1) errors.push("Nêm mở đầu phải là 5-3-5-3-5 hoặc 3-3-3-3-3");
  }
  return unknown;
}

export function audit(node: StructNode, daily: Bar[], closeOnlyUntil: string | null) {
  const pts = pointsOf(node),
    s = node.children[0]?.dir ?? node.dir;
  const open = node.children.findIndex((c) => !c.complete);
  const fixed = open < 0 ? pts : pts.slice(0, 1 + open);
  const errors = checkRules(node.kind, node.pattern, fixed).map((r) => "Không đạt luật: " + r.text);
  if (fixed.length < 6) errors.push(...trianglePartial(node.pattern, fixed));
  const pending: string[] = [];
  if (node.pattern === "T3") pending.push("Chưa có bộ luật riêng cho W–X–Y–X–Z");
  for (let i = 1; i < fixed.length; i++) {
    if (fixed[i].time <= fixed[i - 1].time || s * (i % 2 ? 1 : -1) * (fixed[i].price - fixed[i - 1].price) <= 0)
      errors.push("Sai thứ tự hoặc hướng chân " + i);
  }
  const unknown = childRules(node, errors);
  // Sóng 3 đã xong mà chưa đếm được bên trong: chưa thể loại trừ đường chéo, nên khoá kết luận. Các chân khác chỉ báo.
  const third = node.kind === "motive" && !DIAGONAL.has(node.pattern ?? "") ? node.children[2] : undefined;
  if (third && settled(third) && third.kind === "leg" && !DIAGONAL.has(third.pattern ?? "")) pending.push("Chưa xác minh cấu trúc con 3");
  if (unknown.length) pending.push("Chưa đếm được bên trong sóng " + unknown.join(", "));
  if (node.kind === "motive") {
    const diagonal = DIAGONAL.has(node.pattern ?? "");
    if (diagonal && fixed[4] && s * (fixed[4].price - fixed[2].price) <= 0) errors.push("Sóng 4 của nêm vượt điểm cuối sóng 2");
    for (const i of [2, 4]) {
      if (!pts[i]) continue;
      const level = pts[i === 2 ? 0 : diagonal ? 2 : 1].price;
      // Chân đang chạy thì mọi nến từ lúc bắt đầu tới nay đều thuộc chân đó.
      const l = pts[i - 1].time,
        running = !node.children[i - 1].complete,
        r = running ? (daily[daily.length - 1]?.date ?? pts[i].time) : pts[i].time;
      const segment = daily.filter((x) => x.date >= l && x.date <= r);
      if (
        !segment.length ||
        segment[0].date !== l ||
        segment[segment.length - 1].date !== r ||
        (closeOnlyUntil && l <= closeOnlyUntil)
      )
        pending.push("Thiếu OHLC chân " + i);
      for (const x of segment) {
        const closeOnly = !!closeOnlyUntil && x.date <= closeOnlyUntil;
        if (s * ((closeOnly ? x.close : s > 0 ? x.low : x.high) - level) > 0) continue;
        // Chỉ nến ĐẦU chân mơ hồ: phần vi phạm có thể xảy ra trước đỉnh sóng trước. Nến cuối nằm trọn sau đỉnh đó nên chắc chắn.
        if (x.date === l) pending.push("Cần thứ tự trong nến " + x.date);
        else {
          errors.push((closeOnly ? "Giá đóng cửa " : "Râu nến ") + x.date + " vi phạm biên sóng " + i);
          break;
        }
      }
    }
  }
  if (!settled(node)) pending.push("Cấu trúc đang phát triển");
  return { errors: [...new Set(errors)], pending: [...new Set(pending)] };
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
  const last = node.children[spec.index - 2];
  // Điểm gốc phải là pivot đã xác nhận: nến cuối cùng có thể còn dời, không được dùng làm neo.
  if (!a || !b || !last?.complete || last.provisional) return null;
  const price = priceAt(a.price, b.price, spec.from.price, spec.dir, k, log);
  if (price == null) return null;
  const result = projectStep(node, { kind: "price", price });
  if (!result.ok || trianglePartial(node.pattern, [...pts.slice(0, spec.index), { time: "", price }]).length) return null;
  return { price, a, b, spec, result };
}
/** Ngày đầu tiên giá đã tới mức chiếu kể từ sau điểm gốc; null = chưa tới. Mức đã chạm không còn là mục tiêu phía trước. */
export function reachedAt(m: { price: number; spec: { from: Pt; dir: 1 | -1 } }, daily: readonly Bar[]) {
  return daily.find((x) => x.date > m.spec.from.time && m.spec.dir * ((m.spec.dir > 0 ? x.high : x.low) - m.price) >= 0)?.date ?? null;
}
/** Bộ hệ số khoá trước theo loại sóng (02-Bo-dem §4): sóng hồi và tam giác co dùng hệ số nhỏ hơn 1. */
export function ratiosFor(kind: string | null | undefined, pattern?: string | null): readonly number[] {
  if (kind === "W2/W1" || kind === "W4/W3" || kind === "B/A") return [0.382, 0.5, 0.618];
  if (kind == null && (pattern === "TR" || pattern === "RTR")) return [0.618, 0.786, 0.886];
  if (kind == null && pattern === "ETR") return [1.272, 1.382, 1.618];
  return [1, 1.618, 2.618];
}
export function sensitivity(node: StructNode, k: number, log: boolean, step: number) {
  const m = measurement(node, k, log);
  if (!m || !positive(step)) return null;
  // A shared endpoint is displaced once, with both adjacent legs updated.
  const anchors = [...new Set([m.a.time, m.b.time, m.spec.from.time])];
  const tests = anchors.flatMap((time) =>
    [-1, 1].map((side) => {
      // Neo lệch lưới (giá điều chỉnh) thì tới mức lưới kề, không dịch thẳng một bước.
      const at = [m.a, m.b, m.spec.from].find((p) => p.time === time)!.price, g = at / step, near = Math.round(g);
      const on = Math.abs(g - near) < 1e-6, target = (on ? near + side : side < 0 ? Math.floor(g) : Math.ceil(g)) * step, delta = target - at;
      const move = (p: Pt) => (p.time === time ? { ...p, price: target } : p);
      const trial = { ...node, children: node.children.map((c) => ({ ...c, start: move(c.start), end: move(c.end) })) };
      const pts = pointsOf(trial).slice(0, m.spec.index);
      const bad = pts.some(
        (p, i) => !positive(p.price) || (i > 0 && (p.price - pts[i - 1].price) * node.children[i - 1].dir <= 0),
      );
      return { time, delta, value: bad ? null : (measurement(trial, k, log)?.price ?? null) };
    }),
  );
  const prices = [m.price, ...tests.map((t) => t.value).filter((v): v is number => v != null)];
  const edge = tests.some((t) => t.value == null);
  return { tests, edge, min: Math.min(...prices), max: Math.max(...prices), valid: prices.length - 1 };
}
export type Anchor = { x: number; price: number };
export function channel(anchors: Anchor[], log: boolean, tick = 0) {
  const [a, b, c] = anchors;
  if (!a || !b || !c || a.x >= b.x || ![a, b, c].every((v) => positive(v.price) && Number.isFinite(v.x))) return null;
  const g = log ? Math.log : (p: number) => p,
    inv = log ? Math.exp : (p: number) => p;
  const m = (g(b.price) - g(a.price)) / (b.x - a.x);
  const base = (x: number) => g(a.price) + m * (x - a.x);
  const offset = g(c.price) - base(c.x);
  // Ba neo gần thẳng hàng: bề rộng dưới một bước giá thì không phải kênh.
  const width = Math.abs(inv(base(c.x) + offset) - inv(base(c.x)));
  if (!(width > Math.max(tick, Math.max(a.price, b.price, c.price) * 1e-9))) return null;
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
  return ids.every((i) => pts[i] && (!i || (node.children[i - 1]?.complete && !node.children[i - 1].provisional))) ? ids.map((i) => pts[i]) : [];
}
export function intersection(levels: number[], tolerance: number, tick: number) {
  if (levels.length < 2 || !levels.every(positive) || !positive(tick) || !Number.isFinite(tolerance) || tolerance < 0)
    return null;
  const lo = Math.max(...levels) - tolerance,
    hi = Math.min(...levels) + tolerance;
  const first = Math.ceil(lo / tick - 1e-9) * tick;
  return lo <= hi + tick * 1e-9 && first <= hi + tick * 1e-9 ? { lo, hi: Math.max(lo, hi), first } : null;
}
