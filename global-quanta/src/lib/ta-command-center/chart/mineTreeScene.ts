// EW-58 — vẽ cách đếm của tôi nhiều bậc, kèm ẩn/hiện sóng tăng, sóng giảm, sóng con. Hàm thuần.
import type { Token } from "../../quant-core/elliott/eval/gold";
import type { MineDraft } from "../../quant-core/elliott/mineCount";
import type { TreeLevel } from "../../quant-core/elliott/mineTree";
import { DEGREE_VI } from "../../quant-core/elliott/v4/panelModel";
import { DEGREE_SIZE, degreeRank, dirInk, INVALID_INK, waveMark } from "../../quant-core/elliott/waveStyle";
import type { OhlcvBar } from "../types";
import { GQ_COLORS, LABEL_PRIORITY, rgba, type SceneItem } from "./scene";

/** true = đang hiện. Một "sóng" gồm đường nối và nhãn ở điểm cuối của nó. */
export interface MineView { up: boolean; down: boolean; sub: boolean }
export const MINE_VIEW_ALL: MineView = { up: true, down: true, sub: true };
export interface MineTreeScene {
  /** Phần tử 0 là gốc. */
  groups: Pick<MineDraft, "points" | "degree">[];
  /** Nhóm đang chỉnh (chỉ nhóm này có vòng kéo). */
  sel: number;
  levels: TreeLevel[];
  active: number | null;
  view: MineView;
}

export function mineTreeItems(s: MineTreeScene, editing: boolean, violations: number, bars: OhlcvBar[]): SceneItem[] {
  const dates = new Set(bars.map((b) => b.date)), color = GQ_COLORS.cyan, out: SceneItem[] = [], tail: SceneItem[] = [];
  s.groups.forEach((g, i) => {
    const on = editing && i === s.sel;
    if (i && !s.view.sub && !on) return;
    const main = i === 0, p = g.points, k9 = 9 + (g.degree ? degreeRank(g.degree) : 0), up = (k: number) => (k ? p[k].price >= p[k - 1].price : p.length < 2 || p[0].price > p[1].price);
    p.forEach((q, k) => {
      const shown = k === 0 || (up(k) ? s.view.up : s.view.down), here = dates.has(q.date);
      if (k && shown && here && dates.has(p[k - 1].date)) out.push({ kind: "segment", a: { t: p[k - 1].date, price: p[k - 1].price }, b: { t: q.date, price: q.price }, color: rgba(dirInk(up(k) ? 1 : -1), main || on ? 0.9 : 0.55), width: main || on ? 1.5 : 1, dash: on ? [5, 3] : [2, 2] });
      if (!here) return;
      if (on) out.push({ kind: "ring", t: q.date, price: q.price, color, r: s.active === k ? 8 : 5, width: 2 });
      // Điểm đầu của con là điểm của mẹ, đã có nhãn ở đó.
      if ((k === 0 && i) || !shown) return;
      const m = g.degree && q.label !== "0" ? waveMark(g.degree, q.label as Token) : { text: q.label, frame: null };
      tail.push({ kind: "pivots", t: q.date, side: up(k) ? "H" : "L", price: q.price, rows: [{ ...m, color, rank: k9, size: g.degree ? Math.max(main ? 11 : 10, DEGREE_SIZE[g.degree]) : 12, bold: main || on, ...(main || on ? { must: true } : {}), ...(editing ? { lift: 5 } : {}) }] });
    });
  });
  const root = s.groups[0].points, last = root[root.length - 1];
  if (!last || !dates.has(last.date)) return [...out, ...tail];
  const nested = new Set(s.levels.map((l) => l.degree)).size > 1, top = root.length < 2 || last.price >= root[root.length - 2].price;
  return [...out, ...tail,
    ...s.levels.map((l): SceneItem => ({ kind: "hline", t1: l.from, t2: null, price: l.price, color: rgba(INVALID_INK, 0.85), dash: [5, 3], labelAlign: "view",
      label: { text: `✕ Sai nếu ${l.touch ? "chạm" : "vượt"} ${Math.round(l.price).toLocaleString("vi-VN")} · ${nested && l.degree ? `${DEGREE_VI[l.degree]} của tôi` : "đếm của tôi"}`, color: INVALID_INK, priority: 79 } })),
    { kind: "text", t: last.date, price: last.price, dy: top ? -30 : 34, label: { text: `${editing ? "Đang chỉnh" : "Cách đếm của tôi"}${violations ? ` · ✕ ${violations}` : ""}`, color, priority: LABEL_PRIORITY.user } }];
}
