// EW-56 — nhãn sóng Elliott đặt thành CỘT sát râu nến: canh giữa nến, bậc nhỏ ở trong, bậc lớn ở ngoài, không đè nến và không đè nhãn lớp khác.
//   Trước đây mỗi bậc có một độ lệch cố định (14 / 26 / 38 px) nên nhãn đứng một mình vẫn cách nến gần 40 px. Hàm thuần, toạ độ pixel.
import type { LabelBlock } from "./scene";

/** rank = bậc tuyệt đối (0 = lớn nhất). size = cỡ chữ px. */
export interface PivotRow { text: string; color: string; rank: number; size: number; bold?: boolean; /** Kiểu bao theo bậc: vòng (tự vẽ) hoặc ngoặc. */ frame?: "circle" | "paren" | null; /** EW-57: nhãn người dùng tự đặt, luôn phải thấy: hết chỗ trống thì được đè lên nến. */ must?: boolean; /** Đẩy thêm khỏi điểm neo (chừa vòng kéo). */ lift?: number }
export const rowText = (r: PivotRow) => (r.frame === "paren" ? (r.text.endsWith("?") ? `(${r.text.slice(0, -1)})?` : `(${r.text})`) : r.text);
export interface PivotCol { x: number; /** y của đỉnh / đáy nến. */ y: number; /** −1 = phía trên trên MÀN HÌNH, 1 = phía dưới. */ side: 1 | -1; rows: PivotRow[] }
export interface PivotBox { x: number; /** đáy ô */ y: number; w: number; h: number; row: PivotRow; /** khoảng cách từ râu nến tới mép gần của ô */ gap: number }

export const PIVOT_GAP = 4;
const PAD = 1, PUSH = [0, 4, 8, 12];
/** Hai điểm xoay liền nhau của một bậc gần hơn chừng này (trung vị) thì ẩn cả bậc: chữ chồng chữ không đọc được. Chỉ đổi khi thu phóng, không đổi khi kéo. */
export const MIN_PITCH = 13;

const hit = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) => a.x < b.x + b.w && b.x < a.x + a.w && a.y - a.h < b.y && b.y - b.h < a.y;

function layout(c: PivotCol, rows: readonly PivotRow[], push: number, width: (r: PivotRow) => number): PivotBox[] {
  let gap = PIVOT_GAP + push + Math.max(0, ...rows.map((r) => r.lift ?? 0));
  return [...rows].sort((a, b) => b.rank - a.rank).map((row) => {
    const w = width(row), h = row.size + (row.frame === "circle" ? 3 : 1), b = { x: Math.round(c.x - w / 2), w, h, y: Math.round(c.side < 0 ? c.y - gap : c.y + gap + h), row, gap };
    gap += h + PAD;
    return b;
  });
}

/** Bậc còn đủ thưa để đọc ở mức thu phóng này; bậc lớn nhất luôn giữ. */
export function readableRanks(cols: readonly PivotCol[]): Set<number> {
  const ranks = [...new Set(cols.flatMap((c) => c.rows.map((r) => r.rank)))].sort((a, b) => a - b), keep = new Set(ranks.slice(0, 1));
  for (const rank of ranks.slice(1)) {
    const xs = cols.filter((c) => c.rows.some((r) => r.rank === rank)).map((c) => c.x).sort((a, b) => a - b);
    const gaps = xs.slice(1).map((x, i) => x - xs[i]).sort((a, b) => a - b);
    if (!gaps.length || gaps[gaps.length >> 1] >= MIN_PITCH) keep.add(rank);
  }
  return keep;
}

/**
 * Bậc lớn giữ chỗ trước, rồi bậc nhỏ chen vào phía trong. Cột bị vướng thì đẩy ra tối đa 12 px; vẫn vướng thì bỏ đúng nhãn đó.
 * `blocks` = nhãn lớp khác, bảng HTML. `wick(box)` = ô có đè lên nến nào không. Điểm neo ngoài khung: không vẽ (chữ không lơ lửng).
 */
export function placePivotColumns(cols: readonly PivotCol[], W: number, H: number, blocks: readonly LabelBlock[], width: (r: PivotRow) => number, wick: (b: PivotBox) => boolean = () => false): { boxes: PivotBox[]; hidden: number } {
  const seen = cols.filter((c) => c.x >= 0 && c.x <= W && c.y >= 0 && c.y <= H), keep = readableRanks(cols);
  const st = seen.map((c) => ({ c, rows: [] as PivotRow[], boxes: [] as PivotBox[] })).sort((a, b) => b.c.x - a.c.x);
  const walls = blocks.map((b) => ({ x: b.x0, w: b.x1 - b.x0, y: b.y1, h: b.y1 - b.y0 }));
  let hidden = 0;
  for (const rank of [...new Set(seen.flatMap((c) => c.rows.map((r) => r.rank)))].sort((a, b) => a - b)) for (const s of st) for (const r of s.c.rows) {
    if (r.rank !== rank) continue;
    let ok = false;
    for (const push of keep.has(rank) ? PUSH : []) {
      const boxes = layout(s.c, [...s.rows, r], push, width);
      if (boxes.some((b) => b.x < 0 || b.x + b.w > W || b.y - b.h < 0 || b.y > H || walls.some((k) => hit(b, k)) || wick(b) || st.some((o) => o !== s && o.boxes.some((k) => hit(b, k))))) continue;
      s.rows.push(r); s.boxes = boxes; ok = true;
      break;
    }
    if (!ok && r.must) for (const last of [false, true]) {
      const boxes = layout(s.c, [...s.rows, r], 0, width), b = boxes.find((k) => k.row === r)!;
      if (b.x < 0 || b.x + b.w > W || b.y - b.h < 0 || b.y > H || (!last && st.some((o) => o !== s && o.boxes.some((k) => hit(b, k))))) continue;
      s.rows.push(r); s.boxes = boxes; ok = true;
      break;
    }
    if (!ok) hidden++;
  }
  return { boxes: st.flatMap((s) => s.boxes), hidden };
}

/** Gom mọi cột cùng nến, cùng phía (kể cả từ nhiều lớp Elliott) thành một; cùng bậc cùng chữ thì giữ một. */
export function mergeColumns<K extends { t: string; side: "H" | "L"; price: number; rows: PivotRow[] }>(items: readonly K[]): { t: string; side: "H" | "L"; price: number; rows: PivotRow[] }[] {
  const by = new Map<string, { t: string; side: "H" | "L"; price: number; rows: PivotRow[] }>();
  for (const it of items) {
    const key = `${it.t}|${it.side}`, c = by.get(key) ?? { t: it.t, side: it.side, price: it.price, rows: [] };
    for (const r of it.rows) if (!c.rows.some((q) => q.rank === r.rank && q.text === r.text)) c.rows.push(r);
    by.set(key, c);
  }
  return [...by.values()];
}
