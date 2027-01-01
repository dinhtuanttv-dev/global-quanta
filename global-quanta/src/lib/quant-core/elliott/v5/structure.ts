// Elliott Pro v5 · EV1 — chuyển cây ew-v4.2 (WaveNode) <-> cấu trúc lưu trữ (StructNode) và các phép đo dùng chung.
//   toWaveNode() dựng lại "nút giả" đủ trường để DÙNG LẠI luật của v3/v4 (invalidationOf, targetsOf, scenarioFromNode):
//   không viết luật mới (04_DAC_TA §5).
import type { Degree } from "../eval/gold";
import type { TreePivot, WaveNode } from "../v3/waveTree";
import { degreeOfRung } from "../v4/degree";
import { tokenOf } from "../v4/panelModel";
import type { Pt, StructNode } from "./types";

const day = (t: string | number) => String(t).slice(0, 10);
const pt = (p: TreePivot): Pt => ({ time: day(p.time), price: p.price });
export const isStructNode = (n: StructNode) => n.kind === "motive" || n.kind === "corrective";

/** WaveNode (cây v4.2) -> StructNode. `degreeOf(level)` = bậc tuyệt đối (thang kMin + level). */
export function toStruct(n: WaveNode, degreeOf: (level: number) => Degree, label = ""): StructNode {
  const kids = n.kind === "motive" || n.kind === "corrective" ? n.children : [];
  return {
    level: n.level, degree: degreeOf(n.level), kind: n.kind === "orphan" ? "leg" : n.kind, pattern: n.pattern, label, token: tokenOf(label),
    dir: n.dir, start: pt(n.start), end: pt(n.end), complete: n.complete, ...(n.provisional || n.end.confirmed === false ? { provisional: true as const } : {}),
    children: kids.map((c, k) => toStruct(c, degreeOf, n.childLabels[k] ?? "")),
  };
}
export const degreeFn = (kMin: number) => (level: number) => degreeOfRung(kMin + level);

/** StructNode -> WaveNode giả (chỉ số nến -1, pivot coi như đã xác nhận, ci = null). */
export function toWaveNode(s: StructNode): WaveNode {
  const piv = (p: Pt, type: "H" | "L"): TreePivot => ({ i: -1, price: p.price, time: p.time, type, confirmed: true, ci: null });
  const endType = s.dir > 0 ? "H" : "L", startType = s.dir > 0 ? "L" : "H";
  const children = s.children.map(toWaveNode);
  return {
    level: s.level, kind: s.kind, pattern: s.pattern, complete: s.complete, provisional: false, dir: s.dir,
    start: piv(s.start, startType), end: piv(s.end, endType), children, childLabels: s.children.map((c) => c.label),
    sig: s.kind === "motive" ? 5 : s.kind === "corrective" ? 3 : 1, score: 0, fit: null,
  };
}

/** Điểm 0..k của cấu trúc (điểm đầu + điểm cuối từng sóng con). */
export const pointsOf = (s: StructNode): Pt[] => (s.children.length ? [s.children[0].start, ...s.children.map((c) => c.end)] : [s.start, s.end]);
export const lenOf = (a: Pt, b: Pt) => Math.abs(b.price - a.price);

/** Đường "vị trí hiện tại" trong một cách đếm: gốc -> sóng con cuối -> … (chỉ nút cấu trúc). */
export function positionPath(root: StructNode): StructNode[] {
  const out: StructNode[] = [];
  let cur: StructNode | undefined = root;
  while (cur && isStructNode(cur)) { out.push(cur); cur = cur.children[cur.children.length - 1]; }
  return out;
}

/** Ngày của điểm cuối cùng có trong cấu trúc (pivot mới nhất). */
export function lastTime(root: StructNode): string {
  let t = root.end.time;
  const walk = (n: StructNode) => { if (n.end.time > t) t = n.end.time; n.children.forEach(walk); };
  walk(root);
  return t;
}
