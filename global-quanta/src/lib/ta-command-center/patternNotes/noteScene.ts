// Smart Note v2 (N2 + N3, 28/11/2026) — hàm thuần đổi một mô hình bộ lọc (NoteModel, Gateway /pattern-notes) thành:
//   • noteSceneItems  — phần tử scene vẽ lên chart chính khi bấm "Vẽ lên chart" (toạ độ miền, ghim theo nến);
//   • notePrimitives  — hình vẽ của người dùng khi bấm "Lưu thành hình vẽ" (đường xu hướng / vùng / nét giá / chữ / tia giá);
//   • actualSketch    — hình nhỏ "Trên mã" trong Smart Note (toạ độ đơn vị 0..1, đường giá đóng cửa + điểm / đường / vùng / mức thật).
// Không tạo tín hiệu mới: chỉ vẽ lại đúng số liệu bộ lọc đã trả.
import type { DrawnPrimitive } from "../DrawingManager";
import type { SceneItem } from "../chart/scene";
import { LABEL_PRIORITY } from "../chart/scene";
import type { NoteBar, NoteLevel, NoteModel } from "../../../hooks/usePatternNotes";
import { boundaryParts, hasTouch, isInner, touchLabels } from "../patterns/boundaryTouch";

const BULL = "#34d399", BEAR = "#fb7185", LINE = "#2962FF", AMBER = "#f59e0b";
export const LEVEL_COLOR: Record<NoteLevel["kind"], string> = { pivot: "#e2e8f0", entry: "#94a3b8", stop: BEAR, target: BULL, invalid: BEAR, ref: "#7dd3fc" };
const rgba = (hex: string, a: number) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
const fmt = (v: number) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString("vi-VN") : v.toLocaleString("vi-VN", { maximumFractionDigits: 2 }));

/** Phần tử scene của một mô hình (lớp tạm trên chart, bấm lại để tắt). */
export function noteSceneItems(m: NoteModel, dates: readonly string[] = []): SceneItem[] {
  // T-333: chỉ số nến của ngày (để cắt biên tại điểm chạm); không có danh sách nến -> vẽ nguyên đường.
  const barAt = (d: string) => { let lo = 0, hi = dates.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (dates[mid] < d) lo = mid + 1; else hi = mid; } return lo; };
  const shown = touchLabels(m.points);
  const c = m.dir === "bear" ? BEAR : BULL, pr = LABEL_PRIORITY.user;
  const out: SceneItem[] = [];
  for (const z of m.zones) out.push({ kind: "zone", t1: z.from, t2: z.to, top: z.high, bottom: z.low, fill: rgba(c, 0.08), stroke: rgba(c, 0.55), dash: [4, 3], label: { text: z.label, color: c, priority: pr } });
  // SN5-A: SEPA VCP như SepaSketch — mỗi nhịp một đoạn hổ phách (nhịp cuối nét liền, nhịp trước nét đứt), nhãn "Tk −x%" dưới đáy nhịp.
  const sepa = m.source === "sepa";
  m.lines.forEach((l, k) => {
    const last = k === m.lines.length - 1;
    for (const s of boundaryParts(l.label, { t: l.a.date, price: l.a.price }, { t: l.b.date, price: l.b.price }, m.points, barAt, (d) => d))
      out.push({ kind: "segment", a: s.a, b: s.b, color: sepa ? AMBER : LINE, width: s.extended ? 1 : sepa && last ? 2.2 : 1.5, ...(s.extended ? { dash: [3, 3] } : sepa && !last ? { dash: [5, 3] } : {}) });
    if (m.connect === false && l.label) out.push({ kind: "text", t: l.b.date, price: l.b.price, dy: 14, label: { text: l.label, color: "#e2e8f0", priority: pr - 3 } });
  });
  if (m.connect !== false && m.points.length >= 2) out.push({ kind: "poly", points: m.points.map((p) => ({ t: p.date, price: p.price })), color: rgba(c, 0.9), width: 1.5 });
  if (m.points.length) out.push({ kind: "poly", points: m.points.map((p) => ({ t: p.date, price: p.price })), color: "#e2e8f0", width: 0, nodeLabels: shown, nodeStyle: "halo", ...(hasTouch(m.points) ? { nodeDots: m.points.map(isInner) } : {}) });
  for (const l of m.levels) out.push({ kind: "hline", t1: m.window.to, t2: null, price: l.price, color: rgba(LEVEL_COLOR[l.kind], 0.85), dash: l.kind === "pivot" ? undefined : [4, 3], width: 1, label: { text: `${l.label} ${fmt(l.price)}`, color: LEVEL_COLOR[l.kind], priority: pr } });
  const anchor = m.points[0] ?? (m.zones[0] ? { date: m.zones[0].from, price: m.zones[0].high } : null);
  if (anchor) out.push({ kind: "note", t: anchor.date, price: anchor.price, text: `${m.sourceLabel} · ${m.title}`, color: "#f8fafc", dy: -16 });
  return out;
}

/** Hình vẽ của người dùng từ một mô hình — tên mỗi hình ghi nguồn + mô hình để nhận ra trong danh sách Đối tượng. */
export function notePrimitives(m: NoteModel, lastDate: string): DrawnPrimitive[] {
  const name = (s: string) => `${m.title} · ${s}`.slice(0, 80);
  const base = { id: "", createdAt: 0 };
  const out: DrawnPrimitive[] = [];
  for (const l of m.lines) out.push({ ...base, toolType: "trendline", p1: { ...l.a }, p2: { ...l.b }, name: name(l.label) });
  for (const z of m.zones) out.push({ ...base, toolType: "rectangle", p1: { date: z.from, price: z.high }, p2: { date: z.to ?? lastDate, price: z.low }, name: name(z.label) });
  if (m.connect !== false && m.points.length >= 2) out.push({ ...base, toolType: "shape", kind: "brush", points: m.points.map((p) => ({ date: p.date, price: p.price })), name: name("đường giá") });
  const shown = touchLabels(m.points);
  m.points.forEach((p, k) => { if (shown[k]) out.push({ ...base, toolType: "shape", kind: "text", points: [{ date: p.date, price: p.price }], text: shown[k], name: name(shown[k]) }); });
  for (const l of m.levels.filter((x) => x.kind === "pivot" || x.kind === "stop")) out.push({ ...base, toolType: "shape", kind: "hray", points: [{ date: m.window.to, price: l.price }], name: name(l.label) });
  return out;
}

export interface Sketch {
  closes: [number, number][];
  points: { x: number; y: number; label: string; inner?: boolean }[];
  /** Phần tử thứ 5 (T-333): đoạn biên kéo thêm ngoài hai điểm chạm. */
  lines: [number, number, number, number, boolean?][];
  zones: { x0: number; x1: number; y0: number; y1: number; label: string }[];
  levels: { y: number; label: string; kind: NoteLevel["kind"] }[];
  from: string; to: string;
  /** SN5-A: nối các điểm thành đường gấp khúc (false với VCP / Base / Hợp lưu). */
  connect: boolean;
}
/** Chỉ số nến của ngày (nến chính nó hoặc nến gần nhất trước đó). */
function idxOf(bars: NoteBar[], date: string): number {
  let lo = 0, hi = bars.length - 1, ans = 0;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (bars[mid][0] <= date) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
  return ans;
}
/** Hình "Trên mã": cửa sổ quanh mô hình (đệm 15%, kéo tới nến cuối nếu gần), đường đóng cửa ≤ 160 điểm, mọi hình học theo đơn vị 0..1. */
export function actualSketch(m: NoteModel, bars: NoteBar[]): Sketch | null {
  if (bars.length < 5) return null;
  // SN5-A: cửa sổ phủ cả hai đầu mọi đoạn và ngày kết thúc vùng (trước đây bỏ sót -> đoạn vượt khung hình).
  const dates = [m.window.from, m.window.to, ...m.points.map((p) => p.date), ...m.lines.flatMap((l) => [l.a.date, l.b.date]),
    ...m.zones.flatMap((z) => [z.from, z.to ?? ""])].filter(Boolean).sort();
  const a = idxOf(bars, dates[0]), b = idxOf(bars, dates[dates.length - 1]), span = Math.max(5, b - a), last = bars.length - 1;
  const i0 = Math.max(0, a - Math.round(span * 0.15)), i1 = last - b <= span * 0.6 ? last : Math.min(last, b + Math.round(span * 0.15));
  const win = bars.slice(i0, i1 + 1);
  if (win.length < 2) return null;
  const prices = [...win.flatMap((x) => [x[2], x[3]]), ...m.points.map((p) => p.price), ...m.lines.flatMap((l) => [l.a.price, l.b.price]), ...m.zones.flatMap((z) => [z.low, z.high]),
    ...m.levels.map((l) => l.price).filter((v) => v > 0)];
  let lo = Math.min(...prices), hi = Math.max(...prices);
  // Mức quá xa (VD mục tiêu gấp đôi giá) không bóp mét hình: giới hạn khung trong ±60% quanh vùng giá của cửa sổ.
  const wLo = Math.min(...win.map((x) => x[3])), wHi = Math.max(...win.map((x) => x[2]));
  lo = Math.max(lo, wLo - (wHi - wLo) * 0.6); hi = Math.min(hi, wHi + (wHi - wLo) * 0.6);
  const X = (date: string) => (idxOf(bars, date) - i0) / Math.max(1, win.length - 1);
  const Y = (p: number) => (hi > lo ? (p - lo) / (hi - lo) : 0.5);
  const inY = (y: number) => y >= -0.02 && y <= 1.02;
  const step = Math.max(1, Math.ceil(win.length / 160));
  const closes: [number, number][] = [];
  for (let k = 0; k < win.length; k += step) closes.push([k / (win.length - 1), Y(win[k][4])]);
  if ((win.length - 1) % step) closes.push([1, Y(win[win.length - 1][4])]);
  return {
    closes,
    // CH3: điểm / đường trước nến đầu tiên Gateway gửi (VD đáy trước đà tăng của cốc dài) -> bỏ, không dồn về mép trái.
    points: ((shown) => m.points.map((p, k) => ({ p, label: shown[k] })).filter((q) => q.p.date >= bars[0][0]).map((q) => ({ x: X(q.p.date), y: Y(q.p.price), label: q.label, ...(isInner(q.p) ? { inner: true } : {}) })))(touchLabels(m.points)),
    lines: m.lines.filter((l) => l.a.date >= bars[0][0]).flatMap((l) => boundaryParts(l.label, { t: l.a.date, price: l.a.price }, { t: l.b.date, price: l.b.price }, m.points, (d) => idxOf(bars, d), (d) => d)
      .map((s) => [X(s.a.t), Y(s.a.price), X(s.b.t), Y(s.b.price), ...(s.extended ? [true] : [])] as Sketch["lines"][number])),
    zones: m.zones.map((z) => ({ x0: X(z.from), x1: z.to ? X(z.to) : 1, y0: Math.max(0, Y(z.low)), y1: Math.min(1, Y(z.high)), label: z.label })),
    levels: m.levels.map((l) => ({ y: Y(l.price), label: `${l.label} ${fmt(l.price)}`, kind: l.kind })).filter((l) => inY(l.y)),
    from: win[0][0], to: win[win.length - 1][0], connect: m.connect !== false,
  };
}
