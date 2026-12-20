// Elliott Pro v4 · EW5 — lớp chart "Elliott v4" (mặc định TẮT, ghim vào nến): nhãn sóng theo bậc tuyệt đối,
//   mức vô hiệu của cách đếm chính, vùng mục tiêu Fibonacci của sóng đang chạy. Cùng một cây với panel (ew-v4.2).
import type { V4Model, V4Row } from "../../quant-core/elliott/v4/panelModel";
import { DEGREE_VI } from "../../quant-core/elliott/v4/panelModel";
import type { Degree } from "../../quant-core/elliott/eval/gold";
import type { OhlcvBar } from "../types";
import { GQ_COLORS, rgba, type SceneItem } from "./scene";
import { v4ChannelItems, v4FibItems, v4ProjItems, v4SubItems, type V4Opts } from "./elliottV4Extras";

export const ELLIOTT_V4_LABEL_BUDGET = 24;
/** Màu theo bậc (bậc lớn sáng hơn); trung tính theo QUANTA UI v2 — vàng chỉ dành cho cảnh báo. */
const DEG_COLOR: Record<Degree, string> = {
  supercycle: "#ffffff", cycle: "#f8fafc", primary: "#79a8ff", intermediate: "#6ee7b7", minor: "#cbd5e1", minute: "#94a3b8", minuette: "#64748b",
};
const fmt = (v: number) => Math.round(v).toLocaleString("vi-VN");

/** Ngày nến chứa thời điểm `time` (nến cuối có ngày ≤ time) — đúng cho cả nến Ngày lẫn nến Tuần gắn Thứ Hai. */
export function barDateAt(bars: OhlcvBar[], time: string): string | null {
  let lo = 0, hi = bars.length - 1, hit = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (bars[m].date <= time) { hit = m; lo = m + 1; } else hi = m - 1; }
  return hit >= 0 ? bars[hit].date : null;
}

/** Đơn vị giá: lịch sử dài Gateway tính bằng NGHÌN đồng, biểu đồ bằng đồng -> nhân `px` (suy từ giá đóng cửa cuối của hai nguồn; 1 nếu cùng đơn vị). */
export function elliottV4Items(m: V4Model | null, bars: OhlcvBar[], opts?: V4Opts | null, px = 1): SceneItem[] {
  if (!m || bars.length < 2) return [];
  const first = bars[0].date, out: SceneItem[] = [];
  const inRange = m.labels.filter((l) => l.time >= first);
  // Ba bậc lớn nhất có ít nhất 2 nhãn trong vùng nến đang có; bậc lớn chữ đậm hơn (ưu tiên nhãn cao hơn).
  const counts = new Map<number, number>();
  for (const l of inRange) counts.set(l.level, (counts.get(l.level) ?? 0) + 1);
  const levels = [...counts.entries()].filter(([, n]) => n >= 2).map(([lv]) => lv).sort((a, b) => b - a).slice(0, 3);
  for (const l of inRange) {
    const rank = levels.indexOf(l.level);
    if (rank < 0) continue;
    const t = barDateAt(bars, l.time);
    if (!t) continue;
    const dy = (l.type === "H" ? -1 : 1) * (14 + rank * 12);
    out.push({ kind: "text", t, price: l.price * px, dy, label: { text: l.text, color: DEG_COLOR[l.degree], priority: 70 - rank * 6 } });
  }
  // Mức vô hiệu: cách đếm chính (bậc cao nhất) + bậc gần giá nhất (Tuần/Ngày nhỏ nhất) nếu khác.
  const last = bars[bars.length - 1];
  const inv: { r: V4Row; tag: string }[] = [];
  if (m.rows[0]?.invalidation) inv.push({ r: m.rows[0], tag: "chính" });
  const near = [...m.rows].reverse().find((r) => r.invalidation && r.level >= 2);
  if (near && near !== m.rows[0]) inv.push({ r: near, tag: DEGREE_VI[near.degree] });
  for (const { r, tag } of inv) {
    const p = { ...r.invalidation!, price: r.invalidation!.price * px };
    const from = barDateAt(bars, String(r.node.children[r.node.children.length - 1].start.time).slice(0, 10)) ?? first;
    out.push({ kind: "hline", t1: from, t2: null, price: p.price, color: rgba(GQ_COLORS.bear, 0.8), dash: [5, 3],
      label: { text: `✕ Vô hiệu (${tag}) ${fmt(p.price)}`, color: GQ_COLORS.bear, priority: 79 } });
  }
  // Vùng mục tiêu Fibonacci của sóng đang chạy ở bậc Tuần nhỏ nhất có mục tiêu phía trước.
  const tg = [...m.rows].reverse().find((r) => r.frame === "Tuần" && r.targets.length);
  if (tg && tg.current) {
    const ps = tg.targets.map((x) => x.price * px);
    const from = barDateAt(bars, String(tg.node.children[tg.node.children.length - 1].start.time).slice(0, 10)) ?? last.date;
    out.push({ kind: "zone", t1: from, t2: null, top: Math.max(...ps), bottom: Math.min(...ps), fill: rgba(GQ_COLORS.text2, 0.08), stroke: rgba(GQ_COLORS.text2, 0.5), dash: [2, 3],
      label: { text: `Vùng mục tiêu ${tg.current.text}: ${ps.map(fmt).join(" – ")}`, color: GQ_COLORS.text2, priority: 74 } });
  }
  if (opts?.fib) out.push(...v4FibItems(m, bars, px));
  if (opts?.channel) out.push(...v4ChannelItems(m, bars, px));
  if (opts?.sub) out.push(...v4SubItems(m, bars, levels, px));
  if (opts?.proj) out.push(...v4ProjItems(m, bars, px));
  return out;
}
