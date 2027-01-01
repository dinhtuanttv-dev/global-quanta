// EW-58 — cách đếm của tôi NHIỀU BẬC: mỗi sóng chia nhỏ được thành một cấu trúc con ở bậc ngay dưới. Hàm thuần.
//   Hai đầu của cấu trúc con là CHÍNH hai điểm của sóng mẹ, không phải bản sao tự do: mọi thao tác đi qua sync() nên dời điểm mẹ thì con theo.
//   Sóng đang chạy (chưa có điểm cuối) cũng chia nhỏ được; khi sóng mẹ có điểm cuối, con tự nối vào đó.
import type { OhlcvBar } from "../../ta-command-center/types";
import type { Degree, Token } from "./eval/gold";
import { checkMine, draftOf, dragPoint, EMPTY_DRAFT, machineGroup, MINE_KINDS, mineLevels, mineStatus, patternOf, refitPoints, withKind, type MineCheck, type MineDraft, type MineKind, type MineLevel, type MineState } from "./mineCount";
import type { UserCountPoint, UserCountSub, UserCountVersion } from "./userCount";
import { DEGREE_VI } from "./v4/panelModel";
import type { StructNode } from "./v5/types";
import { positionPath } from "./v5/structure";
import { childRules } from "./v51/geometry";
import { DEGREE_ORDER, degreeRank, waveText } from "./waveStyle";

/** parent: 0 = gốc, i = subs[i − 1]. leg: sóng thứ mấy của mẹ (sóng k nối điểm k − 1 với điểm k). */
export interface MineSub extends MineDraft { parent: number; leg: number }
export interface MineTree extends MineDraft { subs: MineSub[] }
export const EMPTY_TREE: MineTree = { ...EMPTY_DRAFT, subs: [] };
export const MAX_SUBS = 40;

export const groupAt = (t: MineTree, i: number): MineDraft | MineSub => (i > 0 ? t.subs[i - 1] : t) ?? t;
const parentOf = (t: MineTree, s: MineSub) => groupAt(t, s.parent);
const withGroup = (t: MineTree, i: number, g: Partial<MineDraft>): MineTree => (i ? { ...t, subs: t.subs.map((s, k) => (k === i - 1 ? { ...s, ...g } : s)) } : { ...t, ...g });
/** Chỉ số điểm cuối của một cấu trúc đủ sóng. */
const fullOf = (g: MineDraft, n = g.points.length) => (g.kind === "motive" || g.kind === "tri" ? 5 : g.kind === "wxy" && (g.pattern === "T3" || n > 4) ? 5 : 3);
export const endOf = (t: MineTree, i: number): UserCountPoint | null => (i ? parentOf(t, t.subs[i - 1]).points[t.subs[i - 1].leg] ?? null : null);
/** Cấu trúc con đã đủ sóng và đã nối tới điểm cuối của sóng mẹ. */
export const isClosed = (t: MineTree, i: number) => { const g = groupAt(t, i), e = endOf(t, i); return !!e && g.points.length === fullOf(g) + 1 && g.points[g.points.length - 1].date === e.date; };
export const nextLabelAt = (t: MineTree, i: number): string | null => {
  const g = groupAt(t, i), n = g.points.length;
  return isClosed(t, i) || (i && g.kind === "motive" && n > 5) ? null : MINE_KINDS[g.kind].labels[n] ?? null;
};

/** Đưa cây về trạng thái nhất quán: con chung hai đầu với mẹ, điểm trong nằm giữa hai đầu; đủ sóng trong thì tự nối cuối; mất mẹ thì bỏ. */
export function sync(t: MineTree): MineTree {
  const out: MineTree = { ...t, subs: [] }, at = new Map<number, number>([[0, 0]]);
  t.subs.forEach((s, k) => {
    const parent = at.get(s.parent), p = parent == null ? null : groupAt(out, parent), start = p?.points[s.leg - 1];
    if (parent == null || !start) return;
    const end = p!.points[s.leg], L = MINE_KINDS[s.kind].labels, room = s.kind === "motive" ? 5 : L.length - 1;
    let inner = s.points.slice(1).filter((q) => q.date > start.date && (!end || q.date < end.date)).slice(0, room);
    const full = fullOf(s, inner.length + 1);
    if (end) inner = inner.length >= full - 1 ? [...inner.slice(0, full - 1), end] : inner;
    out.subs.push({ ...s, parent, points: [start, ...inner].map((q, j) => (q.label === L[j] ? q : { ...q, label: L[j] })) });
    at.set(k + 1, out.subs.length);
  });
  return out;
}

export const subIndex = (t: MineTree, parent: number, leg: number) => t.subs.findIndex((s) => s.parent === parent && s.leg === leg) + 1;
/** Chia nhỏ sóng `leg` của nhóm `i`. null = không chia được (chưa chọn bậc, đã ở bậc nhỏ nhất, quá nhiều nhóm). */
export function splitLeg(t: MineTree, i: number, leg: number): { tree: MineTree; index: number } | null {
  const had = subIndex(t, i, leg), g = groupAt(t, i), degree = g.degree && DEGREE_ORDER[degreeRank(g.degree) + 1];
  if (had) return { tree: t, index: had };
  if (!degree || leg < 1 || !g.points[leg - 1] || t.subs.length >= MAX_SUBS) return null;
  const odd = leg % 2 === 1, kind: MineKind = g.kind === "motive" ? (leg <= 5 && odd ? "motive" : "abc") : g.kind === "abc" && g.pattern === "ZZ" && odd ? "motive" : "abc";
  return { tree: sync({ ...t, subs: [...t.subs, { ...EMPTY_DRAFT, kind, degree, parent: i, leg, points: [g.points[leg - 1]] }] }), index: t.subs.length + 1 };
}
export function removeGroup(t: MineTree, i: number): MineTree { return sync({ ...t, subs: t.subs.map((s, k) => (k === i - 1 ? { ...s, leg: 99 } : s)) }); }
export const setKind = (t: MineTree, i: number, kind: MineKind) => sync(withGroup(t, i, pick(withKind(groupAt(t, i), kind))));
export const setPattern = (t: MineTree, i: number, pattern: MineDraft["pattern"]) => sync(withGroup(t, i, { pattern }));
const pick = ({ kind, pattern, degree, points }: MineDraft): MineDraft => ({ kind, pattern, degree, points });
/** Đổi bậc của gốc: mọi bậc con dời theo cùng số nấc. `deepest` cho biết bậc nhỏ nhất gốc còn chọn được. */
export function setDegree(t: MineTree, degree: Degree | null): MineTree {
  if (!degree || !t.degree) return { ...t, degree, subs: degree ? t.subs : [] };
  const by = degreeRank(degree) - degreeRank(t.degree);
  return { ...t, degree, subs: t.subs.map((s) => ({ ...s, degree: s.degree && (DEGREE_ORDER[degreeRank(s.degree) + by] ?? null) })) };
}
export const canDegree = (t: MineTree, d: Degree) => !t.degree || t.subs.every((s) => !s.degree || degreeRank(s.degree) + degreeRank(d) - degreeRank(t.degree!) < DEGREE_ORDER.length);

/** Điểm `k` của nhóm `i` thật ra thuộc nhóm nào: hai đầu của con là điểm của mẹ. */
function owner(t: MineTree, i: number, k: number): [number, number] {
  if (!i) return [i, k];
  const s = t.subs[i - 1];
  return k === 0 ? owner(t, s.parent, s.leg - 1) : isClosed(t, i) && k === s.points.length - 1 ? owner(t, s.parent, s.leg) : [i, k];
}
/** Kéo một điểm: không vượt bất kỳ điểm nào khác của cây, nên không làm mất điểm con nào. */
export function dragInTree(t: MineTree, i: number, k: number, bars: readonly OhlcvBar[], date: string, price: number): MineTree {
  const [g, j] = owner(t, i, k), pts = groupAt(t, g).points, p = pts[j];
  if (!p) return t;
  const all = [t, ...t.subs].flatMap((x) => x.points), lo = all.filter((q) => q.date < p.date).sort((a, b) => b.date.localeCompare(a.date))[0], hi = all.filter((q) => q.date > p.date).sort((a, b) => a.date.localeCompare(b.date))[0];
  const moved = dragPoint([...(lo ? [lo] : []), p, ...(hi ? [hi] : [])], lo ? 1 : 0, bars, date, price)[lo ? 1 : 0];
  return sync(withGroup(t, g, { points: pts.map((q, n) => (n === j ? { ...moved, label: q.label } : q)) }));
}
/** Đặt điểm bằng cú bấm: điểm cũ thì dời, điểm mới thì nối vào cuối. null = không còn nến trống cho điểm này. */
export function placeInTree(t: MineTree, i: number, k: number, bars: readonly OhlcvBar[], at: { date: string; price: number }): MineTree | null {
  const g = groupAt(t, i), n = g.points.length;
  if (k < n) return dragInTree(t, i, k, bars, at.date, at.price);
  const label = nextLabelAt(t, i), prev = g.points[n - 1], end = endOf(t, i);
  if (!label) return null;
  const from = prev ? bars.findIndex((b) => b.date === prev.date) + 1 : 0, to = end ? bars.findIndex((b) => b.date === end.date) - 1 : bars.length - 1;
  if (from > to || to < 0) return null;
  const hit = bars.findIndex((b) => b.date >= at.date), b = bars[Math.min(to, Math.max(from, hit < 0 ? bars.length - 1 : hit))];
  return sync(withGroup(t, i, { points: [...g.points, { date: b.date, price: Math.abs(at.price - b.high) <= Math.abs(at.price - b.low) ? b.high : b.low, label }] }));
}
/** Bỏ điểm cuối. Con đã nối tới cuối thì bỏ điểm trong gần nhất (điểm cuối là của mẹ). */
export function removeLast(t: MineTree, i: number): MineTree {
  const g = groupAt(t, i), n = g.points.length;
  return n <= (i ? 1 : 0) ? t : sync(withGroup(t, i, { points: isClosed(t, i) ? g.points.slice(0, n - 2) : g.points.slice(0, -1) }));
}

export const waveName = (g: Pick<MineDraft, "degree" | "kind" | "points">, leg: number) => { const l = MINE_KINDS[g.kind].labels[leg] ?? String(leg); return g.degree ? waveText(g.degree, l as Token) : l; };
export const groupName = (t: MineTree, i: number) => { const g = groupAt(t, i), d = g.degree ? DEGREE_VI[g.degree] : "Chưa chọn bậc"; return i ? `${d} trong sóng ${waveName(parentOf(t, t.subs[i - 1]), t.subs[i - 1].leg)}` : d; };

/** Luật giữa hai bậc, dùng nguyên childRules của bộ đếm chính thức: chỉ xét sóng đã xong và đã chia nhỏ xong. */
function crossErrors(t: MineTree, i: number): string[] {
  const g = groupAt(t, i), out: string[] = [], n = g.kind === "motive" ? Math.min(5, g.points.length - 1) : g.points.length - 1;
  if (n < 1) return out;
  const pt = (p: UserCountPoint) => ({ time: p.date, price: p.price }), kindOf = (k: MineKind) => (k === "motive" ? "motive" : "corrective") as StructNode["kind"];
  const children = Array.from({ length: n }, (_, k): StructNode => {
    const at = subIndex(t, i, k + 1), c = at && isClosed(t, at) ? groupAt(t, at) : null, a = g.points[k], b = g.points[k + 1];
    return { level: 1, degree: g.degree ?? "minor", kind: c ? kindOf(c.kind) : "leg", pattern: c ? patternOf(c) : null, label: waveName(g, k + 1), token: null, dir: b.price > a.price ? 1 : -1, start: pt(a), end: pt(b), complete: true, children: [] };
  });
  childRules({ level: 0, degree: g.degree ?? "minor", kind: kindOf(g.kind), pattern: patternOf(g), label: "", token: null, dir: children[0].dir, start: children[0].start, end: children[n - 1].end, complete: true, children }, out);
  return out.map((x) => `${x}.`);
}
/** Kiểm từng nhóm; phần tử 0 là gốc. */
export function checkTree(t: MineTree, bars: readonly OhlcvBar[]): MineCheck[] {
  return [t, ...t.subs].map((g, i) => {
    const r = checkMine(g, bars), legs = g.kind === "wxy" ? g.points.map((_, k) => k).filter((k) => k % 2) : [], known = legs.length > 1 && legs.every((k) => { const s = subIndex(t, i, k); return s > 0 && isClosed(t, s); });
    return { errors: [...r.errors, ...(r.errors.length ? [] : crossErrors(t, i))], notes: known ? r.notes.filter((x) => !x.startsWith("W, Y và Z")) : r.notes };
  });
}
export const treeErrors = (t: MineTree, bars: readonly OhlcvBar[]) => checkTree(t, bars).flatMap((c, i) => c.errors.map((e) => (i ? `${groupName(t, i)}: ${e}` : e)));

/** Các nhóm dọc sóng đang chạy, từ gốc xuống bậc nhỏ nhất. */
export function runningPath(t: MineTree): number[] {
  const out = [0];
  for (;;) { const i = out[out.length - 1], s = subIndex(t, i, groupAt(t, i).points.length); if (!s || out.includes(s)) return out; out.push(s); }
}
/** Mốc sai của gốc và của nhóm đang chạy nhỏ nhất (hai mức là đủ đọc; vẽ cả chuỗi thì rối). Trùng giá thì giữ mốc của bậc lớn. */
export interface TreeLevel extends MineLevel { degree: Degree | null; /** Ngày điểm cuối của nhóm có mốc này. */ from: string }
export function treeLevels(t: MineTree): TreeLevel[] {
  const path = runningPath(t), out: TreeLevel[] = [];
  for (const i of new Set([0, [...path].reverse().find((k) => mineLevels(groupAt(t, k)).length) ?? 0])) for (const l of mineLevels(groupAt(t, i)))
    if (!out.some((o) => o.price === l.price && o.side === l.side)) { const g = groupAt(t, i); out.push({ ...l, degree: g.degree, from: g.points[g.points.length - 1].date }); }
  return out;
}
/** Cả cách đếm chỉ "vô hiệu" khi gốc sai. Bậc con sai thì báo riêng: chỉ phần đó cần đếm lại. */
export function treeStatus(t: MineTree, status: UserCountVersion["status"], bars: readonly OhlcvBar[]): MineState {
  const root = mineStatus({ points: t.points, pattern: patternOf(t), degree: t.degree, status }, bars);
  if (root.status === "invalidated") return root;
  for (const i of runningPath(t).slice(1)) {
    const g = groupAt(t, i), s = mineStatus({ points: g.points, pattern: patternOf(g), degree: g.degree, status }, bars);
    if (s.status === "invalidated") return { status: "stale", text: `Đếm lại ${groupName(t, i)}. ${s.text}` };
  }
  return root;
}

export const treeOf = (v: Pick<UserCountVersion, "points" | "pattern" | "degree" | "subs">, bars: readonly OhlcvBar[]): MineTree => {
  const fit = (x: Pick<UserCountVersion, "points" | "pattern" | "degree">) => { const d = draftOf(x); return { ...d, points: refitPoints(d.points, bars) }; };
  return sync({ ...fit(v), subs: (v.subs ?? []).map((s) => ({ ...fit(s), parent: s.parent, leg: s.leg })) });
};
/** Dạng lưu. Nhóm con mới có điểm đầu thì bỏ: chưa có nội dung. */
export function savedOf(t: MineTree): { points: UserCountPoint[]; degree: Degree | null; pattern: MineDraft["pattern"]; subs: UserCountSub[] } {
  const s = sync({ ...t, subs: t.subs.map((x) => (x.points.length < 2 ? { ...x, leg: 99 } : x)) });
  return { points: s.points, degree: s.degree, pattern: patternOf(s), subs: s.subs.map((x) => ({ parent: x.parent, leg: x.leg, degree: x.degree, pattern: patternOf(x), points: x.points })) };
}
/** Gateway nhận tối đa 64 KB cho mỗi mã và khung: bỏ bớt bản cũ nhất, không bao giờ bỏ bản đang dùng. */
export function fitVersions(versions: UserCountVersion[], activeId: string, max = 56 * 1024): UserCountVersion[] {
  let v = [...versions].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(-20);
  const size = () => new TextEncoder().encode(JSON.stringify(v)).length;
  while (v.length > 1 && size() > max) { const k = v.findIndex((x) => x.id !== activeId); v = v.filter((_, i) => i !== k); }
  return v;
}

/** Lấy cả cây của máy từ một bậc trên đường đang chạy, kèm tối đa hai bậc bên dưới. */
export function machineTrees(root: StructNode | null | undefined, bars: readonly OhlcvBar[], at: (date: string) => number | null, depth = 2): MineTree[] {
  return !root ? [] : positionPath(root).flatMap((n) => {
    const g = machineGroup(n, bars, at);
    if (!g) return [];
    const t: MineTree = { ...g, subs: [] };
    const walk = (node: StructNode, i: number, left: number) => node.children.forEach((c, k) => {
      const s = left > 0 && groupAt(t, i).points[k] ? machineGroup(c, bars, at) : null, up = groupAt(t, i).degree;
      if (!s || t.subs.length >= MAX_SUBS || (up && degreeRank(s.degree!) <= degreeRank(up))) return;
      t.subs.push({ ...s, points: s.points.slice(0, 6), parent: i, leg: k + 1 });
      walk(c, t.subs.length, left - 1);
    });
    walk(n, 0, depth);
    return [sync(t)];
  });
}
