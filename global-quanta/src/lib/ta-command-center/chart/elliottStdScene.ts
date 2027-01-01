// EW-56 — lớp "Elliott theo bậc" vẽ theo MỘT quy chuẩn (waveStyle.ts): nhãn thành cột sát râu nến, đường nối sóng tô theo chiều, kênh tô theo độ dốc,
//   mốc sai và mức tỉ lệ luôn có chữ trong phần đang thấy. Chỉ trình bày cách đếm v5.3 đã có, không đếm lại. MÔ TẢ · chưa kiểm định.
import { DEGREE_VI, type V4Model, type V4Row, type V4Wave } from "../../quant-core/elliott/v4/panelModel";
import type { TreePivot } from "../../quant-core/elliott/v3/waveTree";
import { DEGREE_INK, DEGREE_ORDER, DEGREE_SIZE, degreeRank, dirInk, INVALID_INK, TARGET_INK, waveMark, waveText } from "../../quant-core/elliott/waveStyle";
import type { OhlcvBar } from "../types";
import { barIndexAt, barPosAt, focusRows, v4ProjItems, type V4Opts } from "./elliottV4Extras";
import type { PivotRow } from "./pivotColumns";
import { rgba, type SceneItem } from "./scene";

export interface StdView { /** hệ số giá lịch sử dài -> biểu đồ */ px: number; /** trục giá đang là log */ log: boolean; /** nến cuối chưa đóng */ forming: boolean; /** EW-59: một đường duy nhất, nhãn theo đỉnh của đường */ clear?: boolean; /** đường của máy mờ đi khi đang hiện cách đếm của người dùng */ faint?: boolean; /** EW-65 (cờ elliottRead): vẽ hai đường cho nêm và tam giác khi bật Kênh */ read?: boolean }
const fmt = (v: number) => (v < 1000 ? v.toLocaleString("vi-VN", { maximumFractionDigits: 2 }) : Math.round(v).toLocaleString("vi-VN"));
const day = (t: unknown) => String(t).slice(0, 10);
/** Số bậc hiện mặc định tính từ bậc đang đọc; bậc nhỏ hơn bật bằng nút "Bậc nhỏ". */
const SHOWN = 3, RECENT = 250;
/** Hai nguồn điều chỉnh giá có thể lệch nhau chút ít (SHB trước 04/2026: 1,4%): trong ngưỡng này thì neo vào đỉnh / đáy nến của biểu đồ. */
const SNAP = 0.05;

/** Nến chứa ngày `t`; null nếu ngày đó nằm ngoài dữ liệu biểu đồ hoặc rơi vào khoảng trống dài hơn một nến. */
export function barOf(bars: readonly OhlcvBar[], t: string): number | null {
  const i = barIndexAt(bars as OhlcvBar[], t);
  if (i < 0) return null;
  if (bars[i].date === t) return i;
  const gap = Date.parse(t) - Date.parse(bars[i].date), step = bars.length > 1 ? (Date.parse(bars[bars.length - 1].date) - Date.parse(bars[0].date)) / (bars.length - 1) : 0;
  return gap <= Math.max(step, 864e5) * 1.01 && gap < 7 * 864e5 ? i : null;
}
export const snapped = (raw: number, extreme: number) => (Math.abs(extreme / raw - 1) <= SNAP ? extreme : raw);

/** Bậc "đang đọc" = bậc lớn nhất có sóng kết thúc trong khoảng một năm nến gần đây. Hiện nó, mọi bậc lớn hơn và hai bậc ngay dưới: nếu chỉ lấy ba bậc lớn nhất
 *  thì mã có cấu trúc dài nhiều năm gần như không còn nhãn nào ở vùng giá đang xem. Bậc quá dày ở mức thu phóng hiện tại do lớp vẽ tự ẩn. */
export function shownDegrees(m: V4Model, bars: readonly OhlcvBar[], all: boolean): { labels: V4Wave["degree"][]; lines: V4Wave["degree"][] } {
  const ends = (from: string) => new Set((m.waves ?? []).filter((w) => w.complete && w.end.time >= from).map((w) => w.degree));
  const has = ends(bars[0].date), near = ends(bars[Math.max(0, bars.length - RECENT)].date), list = DEGREE_ORDER.filter((d) => has.has(d)), k = Math.max(0, list.findIndex((d) => near.has(d)));
  return { labels: all ? list : list.slice(0, k + SHOWN), lines: list.slice(k, k + 2) };
}

/** Nhãn: một cột cho mỗi (nến, phía). Sóng đang chạy không ghi nhãn; sóng xong mà điểm cuối chưa chốt thì thêm "?". */
export function waveLabelItems(m: Pick<V4Model, "waves">, bars: OhlcvBar[], degrees: readonly V4Wave["degree"][], px: number): SceneItem[] {
  const by = new Map<string, Extract<SceneItem, { kind: "pivots" }>>();
  for (const w of m.waves ?? []) {
    if (!w.complete || !degrees.includes(w.degree)) continue;
    const i = barOf(bars, w.end.time);
    if (i == null) continue;
    const side = w.end.price >= w.start.price ? "H" : "L", raw = w.end.price * px, key = `${i}${side}`;
    const c = by.get(key) ?? { kind: "pivots" as const, t: bars[i].date, side: side as "H" | "L", price: snapped(raw, side === "H" ? bars[i].high : bars[i].low), rows: [] };
    const k = waveMark(w.degree, w.token), row: PivotRow = { text: k.text + (w.open ? "?" : ""), frame: k.frame, color: DEGREE_INK[w.degree], rank: degreeRank(w.degree), size: DEGREE_SIZE[w.degree], bold: degreeRank(w.degree) < 5 };
    if (!c.rows.some((r) => r.rank === row.rank && r.text === row.text)) c.rows.push(row);
    by.set(key, c);
  }
  return [...by.values()];
}

/** Đường nối sóng của bậc đang đọc và bậc ngay dưới: xanh = sóng tăng, đỏ = sóng giảm; đứt = sóng đang chạy. */
export function waveLineItems(m: V4Model, bars: OhlcvBar[], degrees: readonly V4Wave["degree"][], px: number): SceneItem[] {
  const out: SceneItem[] = [];
  const at = (p: { time: string; price: number }, high: boolean) => { const i = barOf(bars, p.time); return i == null ? null : { t: bars[i].date, price: snapped(p.price * px, high ? bars[i].high : bars[i].low) }; };
  for (const [k, d] of degrees.entries()) for (const w of m.waves ?? []) {
    if (w.degree !== d) continue;
    const up = w.end.price >= w.start.price, a = at(w.start, !up), b = at(w.end, up);
    if (a && b && a.t !== b.t) out.push({ kind: "segment", a, b, color: rgba(dirInk(up ? 1 : -1), k ? 0.5 : 0.85), width: k ? 1 : 1.6, ...(w.complete ? {} : { dash: [5, 4] }) });
  }
  return out;
}

const NO_CHANNEL = new Set(["LD", "ED", "TR", "RTR", "ETR"]); // nêm và tam giác: hai biên không song song
/** Kênh mới nhất của cấu trúc: gốc–2 ∥ 1, rồi 1–3 ∥ 2, rồi 2–4 ∥ 3; điều chỉnh: gốc–B ∥ A. Mọi điểm neo phải đã chốt. */
export function latestChannel(r: V4Row): { p: [TreePivot, TreePivot, TreePivot]; name: string } | null {
  const n = r.node, kids = n.children;
  if (n.pattern && NO_CHANNEL.has(n.pattern)) return null;
  const done = kids.findIndex((k) => !k.complete || k.end.confirmed === false), c = done < 0 ? kids.length : done, P = kids.length ? [kids[0].start, ...kids.map((k) => k.end)] : [];
  const wxy = n.pattern === "D3";
  if (n.kind === "motive") return c >= 4 ? { p: [P[2], P[4], P[3]], name: "2–4 qua 3" } : c === 3 ? { p: [P[1], P[3], P[2]], name: "1–3 qua 2" } : c === 2 ? { p: [P[0], P[2], P[1]], name: "gốc–2 qua 1" } : null;
  return c >= 2 ? { p: [P[0], P[2], P[1]], name: wxy ? "gốc–X qua W" : "gốc–B qua A" } : null;
}
/**
 * EW-65: nêm kẻ 1–3 và 2–4, tam giác kẻ A–C và B–D (hai đường không song song). Cần sóng thứ tư (hoặc D) đã chốt.
 * Đường dừng ở chỗ hai biên cắt nhau; vòng đánh dấu là nến ĐÃ ĐÓNG đầu tiên ra ngoài, tính trước đỉnh nêm.
 */
function wedgeItems(r: V4Row, bars: OhlcvBar[], v: StdView, only: boolean): SceneItem[] {
  const n = r.node, kids = n.children, done = kids.findIndex((k) => !k.complete || k.end.confirmed === false);
  if (!n.pattern || !NO_CHANNEL.has(n.pattern) || (done < 0 ? kids.length : done) < 4) return [];
  const last = bars.length - 1, g = v.log ? Math.log : (x: number) => x, inv = v.log ? Math.exp : (x: number) => x;
  const P = kids.slice(0, 4).map((k) => ({ i: barPosAt(bars, day(k.end.time)), y: k.end.price * v.px }));
  if (!P.every((q) => Number.isFinite(q.i) && q.y > 0) || P[2].i <= P[0].i || P[3].i <= P[1].i) return [];
  const line = (a: typeof P[number], b: typeof P[number]) => { const s = (g(b.y) - g(a.y)) / (b.i - a.i); return { from: a.i, slope: s, at: (i: number) => inv(g(a.y) + s * (i - a.i)) }; };
  const A = line(P[0], P[2]), B = line(P[1], P[3]), gap = (i: number) => g(A.at(i)) - g(B.at(i)), sign = Math.sign(gap(P[3].i)) || 1;
  // Đỉnh nêm: nến đầu tiên sau điểm neo cuối mà hai biên đổi chỗ cho nhau.
  const after = Math.max(0, Math.floor(P[3].i) + 1);
  let apex = after;
  while (apex <= last && gap(apex) * sign > 0) apex++;
  const limit = Math.min(last, apex - 1), end = Math.min(limit, last - (v.forming ? 1 : 0));
  const out1 = (i: number) => bars[i].close > Math.max(A.at(i), B.at(i)) || bars[i].close < Math.min(A.at(i), B.at(i));
  let brk = after;
  while (brk <= end && !out1(brk)) brk++;
  const stop = only && brk <= end ? brk : Math.max(limit, Math.floor(P[3].i)), color = only ? TARGET_INK : dirInk(0);
  const name = `${n.pattern === "LD" || n.pattern === "ED" ? "Nêm · 1–3 và 2–4" : "Tam giác · A–C và B–D"} · ${DEGREE_VI[r.degree]}`;
  const out: SceneItem[] = [A, B].map((l, k): SceneItem => { const i0 = Math.max(0, Math.ceil(l.from)); return { kind: "segment", a: { t: bars[i0].date, price: l.at(i0) }, b: { t: bars[stop].date, price: l.at(stop) }, color: rgba(color, 0.85), width: k ? 1 : 1.2, ...(k ? { dash: [6, 4] } : {}) }; });
  // Tên neo ở điểm chạm thứ tư: đầu mút của hai biên dốc có thể nằm ngoài khung nhìn.
  const at4 = Math.min(last, Math.max(0, Math.floor(P[3].i)));
  out.push({ kind: "text", t: bars[at4].date, price: Math.max(A.at(at4), B.at(at4)), dy: -5, align: "end", label: { text: name, short: n.pattern === "LD" || n.pattern === "ED" ? "Nêm" : "Tam giác", color, priority: 58 } });
  if (brk <= end) out.push({ kind: "ring", t: bars[brk].date, price: bars[brk].close, color, r: 5, label: { text: bars[brk].close > Math.max(A.at(brk), B.at(brk)) ? "đóng cửa vượt biên trên" : "đóng cửa thủng biên dưới", color, priority: 57 } });
  return out;
}
/** `only` (EW-59): chỉ vẽ kênh của các hàng này, màu xám, dừng ở nến đóng cửa phá kênh. */
export function channelItems(m: V4Model, bars: OhlcvBar[], v: StdView, only?: readonly V4Row[]): SceneItem[] {
  const out: SceneItem[] = [], last = bars.length - 1, g = v.log ? Math.log : (x: number) => x, inv = v.log ? Math.exp : (x: number) => x;
  for (const r of only ?? focusRows(m)) {
    const ch = latestChannel(r);
    if (!ch) { if (v.read) out.push(...wedgeItems(r, bars, v, !!only)); continue; }
    const [a, b, c] = ch.p.map((q) => ({ i: barPosAt(bars, day(q.time)), y: q.price * v.px }));
    if (![a, b, c].every((q) => Number.isFinite(q.i) && q.y > 0) || b.i <= a.i) continue;
    const slope = (g(b.y) - g(a.y)) / (b.i - a.i), main = (i: number) => inv(g(a.y) + slope * (i - a.i)), par = (i: number) => inv(g(c.y) + slope * (i - c.i));
    if (!(main(last) > 0) || !(par(last) > 0)) continue;
    const i0 = Math.max(0, Math.ceil(a.i)), flat = Math.abs(slope * (b.i - a.i)) < 1e-9 * Math.abs(g(a.y)), d = flat ? 0 : slope, color = only ? TARGET_INK : dirInk(d);
    const name = `Kênh ${d > 0 ? "tăng ↗" : d < 0 ? "giảm ↘" : "ngang →"} · ${ch.name} · ${DEGREE_VI[r.degree]}`;
    // Nến ĐÃ ĐÓNG đầu tiên ra khỏi kênh sau điểm neo cuối.
    const end = last - (v.forming ? 1 : 0), out1 = (i: number) => bars[i].close > Math.max(main(i), par(i)) || bars[i].close < Math.min(main(i), par(i));
    let brk = Math.max(0, Math.floor(Math.max(a.i, b.i, c.i)) + 1);
    while (brk <= end && !out1(brk)) brk++;
    const stop = only && brk <= end ? Math.max(i0, brk) : last;
    out.push({ kind: "segment", a: { t: bars[i0].date, price: main(i0) }, b: { t: bars[stop].date, price: main(stop) }, color: rgba(color, 0.85), width: 1.2 },
      { kind: "segment", a: { t: bars[i0].date, price: par(i0) }, b: { t: bars[stop].date, price: par(stop) }, color: rgba(color, 0.85), width: 1, dash: [6, 4] });
    const top = Math.max(main(stop), par(stop));
    out.push({ kind: "text", t: bars[stop].date, price: top, dy: -5, align: "end", label: { text: name, short: `Kênh ${d > 0 ? "↗" : d < 0 ? "↘" : "→"}`, color, priority: 58 } });
    if (brk <= end) out.push({ kind: "ring", t: bars[brk].date, price: bars[brk].close, color, r: 5, label: { text: bars[brk].close > Math.max(main(brk), par(brk)) ? "đóng cửa vượt kênh" : "đóng cửa thủng kênh", color, priority: 57 } });
  }
  return out;
}

/** Mốc sai của cả cách đếm và của bậc nhỏ nhất từ khung Ngày; chữ luôn nằm trong phần đang thấy. */
export function invalidItems(m: V4Model, bars: OhlcvBar[], px: number, clear = false): SceneItem[] {
  const near = [...m.rows].reverse().find((r) => r.invalidation && r.level >= 2), rows = [m.rows[0], near].filter((r, i, all): r is V4Row => !!r?.invalidation && all.findIndex((q) => q?.invalidation?.price === r.invalidation!.price) === i);
  return rows.map((r) => {
    const lv = r.invalidation!, kids = r.node.children, hit = (m.waves ?? []).flatMap((w) => [w.start, w.end]).find((p) => p.price === lv.price), i = hit ? barOf(bars, hit.time) : null;
    const exact = i != null && bars[i].date === hit!.time, price = exact ? snapped(lv.price * px, lv.side === "below" ? bars[i!].low : bars[i!].high) : lv.price * px;
    const from = bars[Math.max(0, barIndexAt(bars, day(kids[kids.length - 1].start.time)))].date, verb = r.node.kind === "motive" ? "chạm" : lv.side === "below" ? "thủng" : "vượt";
    return { kind: "hline" as const, t1: from, t2: null, price, color: rgba(INVALID_INK, 0.85), dash: [5, 3], labelAlign: "view" as const,
      label: { text: clear ? `✕ ${r === m.rows[0] ? "Cả cách đếm" : r.current ? `Sóng ${waveText(r.current.degree, r.current.token)} ${DEGREE_VI[r.current.degree]}` : DEGREE_VI[r.degree]} sai nếu ${verb} ${fmt(price)}` : `✕ Sai nếu ${verb} ${fmt(price)} · ${DEGREE_VI[r.degree]}${r === m.rows[0] ? " (cả cách đếm)" : ""}`, color: INVALID_INK, priority: 79 } };
  });
}

/** Mức tỉ lệ sách của sóng đang chạy (đã lọc: còn ở phía trước, không trái luật). Màu xám: chỉ để đọc, không phải mục tiêu đã kiểm định. */
export function ratioItems(m: V4Model, bars: OhlcvBar[], px: number, all: boolean): SceneItem[] {
  const rows = all ? focusRows(m) : [[...m.rows].reverse().find((r) => r.frame === "Tuần" && r.targets.length)].filter((r): r is V4Row => !!r);
  return rows.flatMap((r) => r.targets.map((t) => {
    const k = r.node.children[r.node.children.length - 1], name = r.current ? waveText(r.current.degree, r.current.token) : "";
    return { kind: "hline" as const, t1: bars[Math.max(0, barIndexAt(bars, day(k.start.time)))].date, t2: null, price: t.price * px, color: rgba(TARGET_INK, 0.7), dash: [2, 4], labelAlign: "view" as const,
      label: { text: `${name} ${t.label.replace(/^sóng \S+ = /, "= ").replace(" sóng tham chiếu", "")} · ${fmt(t.price * px)}`, color: TARGET_INK, priority: 60 } };
  })).slice(0, 8);
}

export function elliottStdItems(m: V4Model | null, bars: OhlcvBar[], opts: V4Opts | null | undefined, v: StdView): SceneItem[] {
  if (!m?.waves || bars.length < 2 || !(v.px > 0)) return [];
  const deg = shownDegrees(m, bars, opts?.sub === true);
  return [...waveLineItems(m, bars, deg.lines, v.px), ...(opts?.channel ? channelItems(m, bars, v) : []), ...invalidItems(m, bars, v.px), ...ratioItems(m, bars, v.px, opts?.fib === true),
    ...(opts?.proj ? v4ProjItems(m, bars, v.px).map((x) => (x.kind === "future" ? { ...x, color: TARGET_INK, ...(x.label ? { label: { ...x.label, color: TARGET_INK } } : {}) } : x)) : []),
    ...waveLabelItems(m, bars, deg.labels, v.px)];
}
