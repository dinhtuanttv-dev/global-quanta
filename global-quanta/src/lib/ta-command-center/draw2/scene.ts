// T-249 — DỰNG LỚP VẼ kiểu mới: mọi hình của người dùng thành phần tử scene nét trắng sáng ở tâm, vẽ ở một lớp riêng nằm trên các lớp phân tích
// (không bị ẩn khi đổi preset, chữ không phải tranh 12 nhãn của lớp phân tích). Màu trắng là màu gốc; `style.color` đổi từng hình.
import { FIB_TIME_SEQUENCE, buildFibLevels, type DomainPoint, type DrawnPrimitive } from "../DrawingManager";
import { barPosition, dateAtPosition } from "../chart/futureDates";
import { viPrice } from "../chart/viFormat";
import { rgba, type SceneItem } from "../chart/scene";
import { SHAPE_SPEC, completeShapePoints, isProgressive, shapeScene, type ShapeKind } from "../drawing/shapes";
import { isStroke, type DrawEngine, type V2Tool } from "./engine";
import { inFrame, isStrokeShape } from "./frame";
import { channelOffset, handlesOf } from "./handles";
import { lineCheck, lineCheckText, type LineReach } from "./insight";
import { WHITE, parseColor } from "./lit";
import { positionInfo, type MarketRule } from "./position";
import type { SnapBar } from "./snap";

export interface DrawSceneInput {
  primitives: readonly DrawnPrimitive[]; bars: readonly SnapBar[]; digits: 0 | 2; selectedId: string | null; fibExtension?: boolean;
  /** Nháp của các công cụ còn vẽ bằng đường cũ (mẫu hình, mũi tên, cọ vẽ, đếm sóng). */
  shapeDraft?: { kind: ShapeKind; points: DomainPoint[]; hover: DomainPoint | null } | null; elliottDraft?: readonly DomainPoint[];
  /** Luật thị trường của mã đang xem (T+2, phí, bước giá); không truyền -> vị thế chỉ hiện R:R. */
  market?: MarketRule;
  /** Thang giá logarit. */
  log?: boolean;
  /** Trục giá đang lật ngược: chữ đặt "phía trên" phải sang phía dưới. */
  inverted?: boolean;
  /** Khung đang xem (nét kéo tay của khung khác được đặt lại theo thời gian thật). */
  tf?: string;
  engine?: Pick<DrawEngine, "stroke" | "tool" | "points" | "hover" | "hoverSnapped" | "aim" | "overId" | "overHandle" | "dragging">;
}
const UP = "#6fe3c6", DOWN = "#ff97a0", UP_FILL = "#22ab94", DOWN_FILL = "#f23645";
const DASH: Record<number, number[] | undefined> = { 1: [9, 7], 2: [2, 5] };
const sp = (p: DomainPoint) => ({ t: p.date, price: p.price });
const pct = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
const signed = (v: number, d: 0 | 2) => `${v >= 0 ? "+" : "−"}${viPrice(Math.abs(v), d)}`;
const hex = (c: unknown): string => (typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c) ? c : WHITE);

export interface Look { color: string; width: number; dash?: number[]; fill: number }
/** Kiểu dáng đã lưu của hình; thiếu trường nào thì lấy mặc định nét trắng. */
export function lookOf(p: Pick<DrawnPrimitive, "style">, width = 2, fill = 0.11): Look {
  const s = p.style ?? {};
  return { color: hex(s.color), width: typeof s.width === "number" && s.width >= 1 && s.width <= 8 ? s.width : width, dash: DASH[Number(s.dash)], fill: typeof s.fill === "number" && s.fill >= 0 && s.fill <= 1 ? s.fill : fill };
}
const lit = (it: SceneItem): SceneItem => ({ ...it, lit: true });

/** Màu có sẵn của bộ hình cũ -> màu gốc của hình; màu lời / lỗ và màu cảnh báo giữ nguyên. */
const OLD_BASE = new Set(["41,98,255", "199,210,254", "147,197,253", "255,235,59", "245,158,11", "244,114,182"]);
function recolor(c: string, base: string): string {
  const [r, g, b, a] = parseColor(c);
  if (!OLD_BASE.has(`${r},${g},${b}`)) return c;
  return a >= 1 ? base : rgba(base, a);
}
/** Hình của các công cụ chưa chuyển sang bộ mới: giữ nguyên hình học, đổi sang nét trắng + chữ 12px. */
function relit(items: SceneItem[], look: Look, kind: ShapeKind): SceneItem[] {
  // Màu lời / lỗ chỉ còn ở hình đo giá; mọi hình khác một màu gốc. Vạch chu kỳ lặp cả chục lần nên vẽ nhạt để không che nến.
  const paint = (c: string) => (kind === "priceRange" ? recolor(c, look.color) : parseColor(c)[3] >= 1 ? look.color : rgba(look.color, parseColor(c)[3]));
  return items.map((it): SceneItem => {
    if (it.kind === "text") return { kind: "tag", t: it.t, price: it.price, text: it.label.text, color: paint(it.label.color), dy: (it.dy ?? 0) + (it.dy && it.dy > 6 ? 0 : -6), align: "start" };
    if (it.kind === "note") return it;
    const x = { ...it, lit: true } as SceneItem & { color?: string; fill?: string; stroke?: string };
    if (typeof x.color === "string") x.color = it.kind === "cycle" ? rgba(look.color, 0.5) : kind === "highlighter" ? look.color : paint(x.color);
    if (it.kind === "cycle") x.core = true;
    if (kind === "highlighter") x.marker = true;
    if (typeof x.fill === "string") x.fill = paint(x.fill);
    if (typeof x.stroke === "string") x.stroke = paint(x.stroke);
    return x;
  });
}

interface Ctx { market?: MarketRule; log?: boolean; inverted?: boolean; bars: readonly SnapBar[]; digits: 0 | 2; first: string; last: string }
type Geo = { kind: V2Tool; points: DomainPoint[]; levels?: { ratio: number; price: number }[] };
const v2Geo = (p: DrawnPrimitive): Geo | null =>
  p.toolType === "trendline" || p.toolType === "rectangle" ? { kind: p.toolType, points: [p.p1, p.p2] }
    : p.toolType === "fibonacci" ? { kind: "fibonacci", points: [p.p1, p.p2], levels: p.levels }
      : p.toolType === "shape" && ["ray", "extended", "hline", "hray", "vline", "channel", "measure", "long", "short"].includes(p.kind) ? { kind: p.kind as V2Tool, points: p.points } : null;

function draw(g: Geo, style: Pick<DrawnPrimitive, "style" | "params"> & { createdAt?: number }, c: Ctx, focus: boolean): SceneItem[] {
  const [a, b] = g.points, out: SceneItem[] = [];
  if (!a) return out;
  const L = lookOf(style), { color, dash } = L, V = c.inverted ? -1 : 1; // V: "phía trên" trên màn hình
  const check = (reach: LineReach) => {
    const r = focus && b ? lineCheck(a, b, c.bars, reach, c.log) : null;
    if (r) out.push({ kind: "tag", t: b.date, price: b.price, text: lineCheckText(r), color: WHITE, dx: 10, dy: (b.price >= a.price ? -18 : 18) * V, align: "start" });
  };
  switch (g.kind) {
    case "trendline": if (b) { out.push(lit({ kind: "segment", a: sp(a), b: sp(b), color, width: L.width, dash })); check("segment"); } break;
    case "ray": case "extended": if (b) { out.push(lit({ kind: "ray", a: sp(a), b: sp(b), both: g.kind === "extended", color, width: L.width, dash })); check(g.kind); } break;
    case "hline": out.push(lit({ kind: "hline", t1: c.first, t2: null, price: a.price, color, width: lookOf(style, 1.5).width, dash })); break;
    case "hray": out.push(lit({ kind: "hline", t1: a.date, t2: null, price: a.price, color, width: lookOf(style, 1.5).width, dash })); break;
    case "vline": out.push(lit({ kind: "vline", t: a.date, color, width: lookOf(style, 1.5).width, dash })); break;
    case "rectangle":
      if (b) out.push(lit({ kind: "zone", t1: a.date, t2: b.date, top: Math.max(a.price, b.price), bottom: Math.min(a.price, b.price), fill: rgba(color, L.fill), stroke: color, width: L.width, dash }));
      break;
    case "channel": {
      if (!b) break;
      if (g.points[2]) {
        const off = channelOffset(g.points, c.bars), q0 = { t: a.date, price: a.price + off }, q1 = { t: b.date, price: b.price + off };
        out.push(lit({ kind: "polygon", points: [sp(a), sp(b), q1, q0], fill: rgba(color, L.fill * 0.9) }));
        out.push(lit({ kind: "segment", a: { t: a.date, price: a.price + off / 2 }, b: { t: b.date, price: b.price + off / 2 }, color: rgba(color, 0.55), width: 1, dash: [6, 5] }));
        out.push(lit({ kind: "segment", a: q0, b: q1, color, width: L.width, dash }));
      }
      out.push(lit({ kind: "segment", a: sp(a), b: sp(b), color, width: L.width, dash }));
      break;
    }
    case "fibonacci": {
      if (!b) break;
      const lv = [...(g.levels ?? [])].sort((x, y) => x.ratio - y.ratio), [t1, t2] = a.date <= b.date ? [a.date, b.date] : [b.date, a.date];
      const fill = lookOf(style, 1, 0.07).fill, w = lookOf(style, 1).width;
      lv.forEach((l, k) => {
        const prev = lv[k - 1];
        // Dải 0,5 – 0,618 sáng nhất, các dải khác xen kẽ nhạt để phân biệt.
        if (prev && fill) out.push(lit({ kind: "zone", t1, t2, top: Math.max(l.price, prev.price), bottom: Math.min(l.price, prev.price), fill: rgba(color, fill * (l.ratio > 0.5 && l.ratio <= 0.62 ? 2.2 : k % 2 ? 1 : 0.45)) }));
      });
      const label = (l: { ratio: number; price: number }) => `${l.ratio.toLocaleString("vi-VN", { maximumFractionDigits: 3 })} (${viPrice(l.price, c.digits)})`, widest = lv.map(label).reduce((p, q) => (q.length > p.length ? q : p), "");
      // Hai đầu luôn có chữ; rồi 0,618, 0,5, các mức còn lại: chữ nào đè lên chữ trước nó thì ẩn, vạch vẫn còn.
      const rank = (x: number) => (x === 0 || x === 1 ? 0 : x === 0.618 ? 1 : x === 0.5 ? 2 : 3);
      for (const l of [...lv].sort((x, y) => rank(x.ratio) - rank(y.ratio))) {
        const key = l.ratio === 0.5 || l.ratio === 0.618;
        out.push(lit({ kind: "hline", t1, t2, price: l.price, color: key ? color : rgba(color, 0.8), width: w + (key ? 0.6 : 0), dash }));
        out.push({ kind: "tag", t: t1, price: l.price, side: "out", plate: false, bold: key, color: key ? WHITE : "#d5deef", text: label(l), widest, until: t2, ...(rank(l.ratio) ? { yields: true } : {}) });
      }
      out.push(lit({ kind: "segment", a: sp(a), b: sp(b), color: rgba(color, 0.5), width: 1, dash: [6, 5] }));
      break;
    }
    case "measure": {
      if (!b) break;
      const d = b.price - a.price, up = d >= 0, n = Math.abs(barPosition(c.bars, b.date) - barPosition(c.bars, a.date)), top = Math.max(a.price, b.price), bottom = Math.min(a.price, b.price);
      const days = Math.round(Math.abs(Date.parse(b.date) - Date.parse(a.date)) / 86_400_000), m = (Math.max(0, barPosition(c.bars, a.date)) + Math.max(0, barPosition(c.bars, b.date))) / 2, mid = dateAtPosition(c.bars, Math.floor(m)) ?? b.date, half = m % 1 ? { f: 0.5 } : {};
      out.push(lit({ kind: "zone", t1: a.date, t2: b.date, top, bottom, fill: rgba(color, L.fill * 1.2), stroke: rgba(color, 0.75), width: 1, dash }));
      out.push(lit({ kind: "segment", a: { t: mid, price: a.price, ...half }, b: { t: mid, price: b.price, ...half }, color, width: 1.2, arrow: true }));
      out.push(lit({ kind: "segment", a: { t: a.date, price: (top + bottom) / 2 }, b: { t: b.date, price: (top + bottom) / 2 }, color, width: 1.2, arrow: true }));
      out.push({ kind: "tag", t: mid, price: b.price, align: "center", dy: (up ? -18 : 18) * V, bold: true, color: up ? UP : DOWN, text: `${up ? "▲" : "▼"} ${signed(d, c.digits)} (${pct(a.price ? (d / a.price) * 100 : 0)})`,
        sub: `${n} nến${Number.isFinite(days) && days > 0 ? `, ${days} ngày` : ""}` });
      break;
    }
    case "long": case "short": {
      if (!b) break;
      const s = g.points[2] ?? completeShapePoints(g.kind, [a, b])[2], isLong = g.kind === "long", tag = (v: number) => pct(a.price ? ((v - a.price) / a.price) * 100 : 0);
      const risk = Math.abs(a.price - s.price), rr = risk > 0 ? Math.abs(b.price - a.price) / risk : 0;
      const info = c.market ? positionInfo(g.kind, [a, b, s], c.bars, c.market, typeof style.params?.pricedAt === "number" ? style.params.pricedAt : style.createdAt) : null, one = (v: number) => v.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
      // Lời xanh, lỗ đỏ (phân biệt được ngay), đường và chữ trắng; ▲ ▼ để không chỉ dựa vào màu.
      out.push(lit({ kind: "zone", t1: a.date, t2: b.date, top: Math.max(a.price, b.price), bottom: Math.min(a.price, b.price), fill: rgba(UP_FILL, 0.24) }));
      out.push(lit({ kind: "zone", t1: a.date, t2: b.date, top: Math.max(a.price, s.price), bottom: Math.min(a.price, s.price), fill: rgba(DOWN_FILL, 0.24) }));
      // Hai phiên hàng chưa về: phủ tối, chưa bán được.
      if (info?.filled && info.sellFrom && info.filled < b.date) out.push({ kind: "zone", t1: info.filled, t2: info.sellFrom < b.date ? info.sellFrom : b.date, top: Math.max(b.price, s.price), bottom: Math.min(b.price, s.price), fill: "rgba(6,9,16,0.42)" });
      for (const v of [b.price, s.price]) out.push(lit({ kind: "hline", t1: a.date, t2: b.date, price: v, color: rgba(color, 0.75), width: 1 }));
      out.push(lit({ kind: "hline", t1: a.date, t2: b.date, price: a.price, color, width: 1.6 }));
      out.push({ kind: "tag", t: a.date, price: b.price, dy: (isLong ? -13 : 13) * V, color: UP, text: `${isLong ? "▲" : "▼"} Mục tiêu ${viPrice(b.price, c.digits)} (${tag(b.price)})` });
      let note = "";
      if (info && (focus || info.result)) {
        const why = info.why === "frame" ? "Xem kết quả ở khung ngày" : info.why === "adjusted" ? "Giá đã điều chỉnh sau khi vẽ, kiểm lại ba mức" : info.why === "unfilled" ? "Chưa khớp giá vào" : "";
        note = [why, info.sellFrom ? `Bán được từ chiều ${viDay(info.sellFrom).slice(0, 5)}` : "", info.trapped ? "thủng mức dừng khi hàng chưa về" : "",
          info.result ? `${info.result.hit === "target" ? "chạm mục tiêu" : "chạm dừng"} ${viDay(info.result.date).slice(0, 5)}: ${info.result.r >= 0 ? "+" : "−"}${one(Math.abs(info.result.r))}R${c.market!.index ? "" : " trước phí"}` : ""].filter(Boolean).join(" · ");
      }
      out.push({ kind: "tag", t: a.date, price: s.price, dy: (isLong ? 13 : -13) * V, color: DOWN, text: `${isLong ? "▼" : "▲"} Dừng ${viPrice(s.price, c.digits)} (${tag(s.price)})`, ...(note ? { sub: note[0].toUpperCase() + note.slice(1) } : {}) }); // một khối: sát mép dưới cũng không đè lên giá dừng
      out.push({ kind: "tag", t: a.date, price: a.price, dx: 4, dy: (isLong ? -12 : 12) * V, bold: true, clear: b.price, behind: s.price, color: WHITE, text: `${isLong ? "Mua" : "Bán"} ${viPrice(a.price, c.digits)} · R:R ${rr.toLocaleString("vi-VN", { maximumFractionDigits: 2 })}${info?.netRr != null ? `, sau phí ${one(info.netRr)}` : ""}` });
      break;
    }
  }
  return out;
}

export function primitiveItems(p: DrawnPrimitive, c: Ctx, focus: boolean): SceneItem[] {
  const g = v2Geo(p);
  if (g) return draw(g, p, c, focus);
  const look = lookOf(p);
  if (p.toolType === "shape") return relit(shapeScene(p.kind, p.points, p.text, { bars: c.bars, digits: c.digits }), look, p.kind);
  if (p.toolType === "elliott") {
    const bad = p.violations.length > 0, color = bad ? DOWN : look.color, end = p.points[p.points.length - 1];
    return [lit({ kind: "poly", points: p.points.map(sp), color, width: look.width, dash: bad ? [6, 4] : look.dash, nodeLabels: p.labels, nodeStyle: "halo" }),
      ...(bad ? [{ kind: "tag", t: end.date, price: end.price, dx: 12, dy: 0, color: DOWN, text: `Vi phạm ${p.violations.length} quy tắc` } as SceneItem] : [])];
  }
  if (p.toolType === "fibTimeZone") {
    const i = barPosition(c.bars, p.anchor.date), out: SceneItem[] = [];
    if (i < 0) return out;
    for (const n of FIB_TIME_SEQUENCE) {
      const t = dateAtPosition(c.bars, i + n);
      if (t === null) break;
      out.push(lit({ kind: "vline", t, color: rgba(look.color, 0.5), width: 1, dash: look.dash, core: true }), { kind: "tag", t, price: p.anchor.price, dx: 3, dy: 0, color: WHITE, text: String(n), yields: true });
    }
    return out;
  }
  return [];
}

export interface AxisMark { price?: number; date?: string; color: string; text: string }
export interface DrawScene { items: SceneItem[]; axis: AxisMark[] }

export function buildDrawScene(inp: DrawSceneInput): DrawScene {
  const { bars, digits, engine: e } = inp;
  if (!bars.length) return { items: [], axis: [] };
  const c: Ctx = { market: inp.market, log: inp.log, inverted: inp.inverted, bars, digits, first: bars[0].date, last: bars[bars.length - 1].date };
  const items: SceneItem[] = [], axis: AxisMark[] = [];
  const shown = inp.primitives.filter((p) => !p.hidden).map((p) => (inp.tf ? inFrame(p, inp.tf, bars) : p)).map((p, i) => ({ p, i })).sort((a, b) => (a.p.z ?? 0) - (b.p.z ?? 0) || a.i - b.i).map((x) => x.p);
  for (const p of shown) {
    items.push(...primitiveItems(p, c, p.id === inp.selectedId));
    // Đường ngang / tia ngang: giá nằm trên trục giá như TradingView.
    if (p.toolType === "shape" && (p.kind === "hline" || p.kind === "hray") && p.id !== inp.selectedId) axis.push({ price: p.points[0].price, color: lookOf(p).color, text: viPrice(p.points[0].price, digits) });
  }
  // Hình đang vẽ dở: đúng kiểu dáng thật, không phải nét đứt tạm.
  if (e?.stroke.length && isStroke(e.tool)) items.push(...relit(shapeScene(e.tool === "highlighter" ? "highlighter" : "brush", e.stroke, undefined, { bars, digits }), lookOf({}), e.tool === "highlighter" ? "highlighter" : "brush"));
  else if (e?.tool && !isStroke(e.tool)) {
    const tool = e.tool, pts = e.hover ? [...e.points, e.hover] : e.points;
    if (pts.length) items.push(...draw({ kind: tool, points: (tool === "long" || tool === "short") && pts.length >= 2 ? completeShapePoints(tool as ShapeKind, pts) : pts, ...(tool === "fibonacci" && pts[1] ? { levels: buildFibLevels(pts[0], pts[1], !!inp.fibExtension) } : {}) }, {}, c, pts.length > 1));
    for (const p of e.points) items.push({ kind: "knob", t: p.date, price: p.price, color: WHITE });
    if (e.hover) {
      items.push({ kind: "aim", t: e.hover.date, price: e.hover.price, cross: !!e.aim, snapped: e.hoverSnapped });
      if (e.aim) items.push({ kind: "tag", t: e.hover.date, price: e.hover.price, dx: 12, dy: -20, color: WHITE, bold: true, text: `${viPrice(e.hover.price, digits)}${e.hoverSnapped ? " · bám giá" : ""}` });
    }
  } else if (e?.hover && e.hoverSnapped) items.push({ kind: "aim", t: e.hover.date, price: e.hover.price, cross: false, snapped: true });
  if (inp.shapeDraft?.points.length) {
    // Cùng quy tắc với buildScene: mẫu hình / bấm nhiều / kéo tay vẽ dần; loại khác đủ điểm mới ra hình, chưa đủ thì nối các điểm.
    const d = inp.shapeDraft, drag = SHAPE_SPEC[d.kind].mode === "drag", pts = d.hover && !drag ? [...d.points, d.hover] : d.points;
    if (isProgressive(d.kind) || pts.length >= SHAPE_SPEC[d.kind].clicks)
      items.push(...relit(shapeScene(d.kind, isProgressive(d.kind) ? pts : completeShapePoints(d.kind, pts), undefined, { bars, digits }), lookOf({}), d.kind));
    else if (pts.length >= 2) items.push(lit({ kind: "poly", points: pts.map(sp), color: WHITE, width: 2 }));
    if (!drag) for (const p of d.points) items.push({ kind: "knob", t: p.date, price: p.price, color: WHITE });
  }
  if (inp.elliottDraft?.length) items.push(lit({ kind: "poly", points: inp.elliottDraft.map(sp), color: WHITE, width: 2, nodeLabels: inp.elliottDraft.map((_, k) => String(k)), nodeStyle: "halo" }));
  // Điểm kéo: hình đang chọn (rõ) và hình dưới con trỏ (mờ).
  const sel = shown.find((p) => p.id === inp.selectedId), over = e?.overId && e.overId !== inp.selectedId ? shown.find((p) => p.id === e.overId) : undefined;
  if (over && !over.locked) handlesOf(over, bars).forEach((h, k) => items.push({ kind: "knob", t: h.at.date, price: h.at.price, ...(h.at.f ? { f: h.at.f } : {}), color: WHITE, ghost: true, hot: k === e!.overHandle }));
  if (sel) {
    const hs = handlesOf(sel, bars), color = sel.locked ? "#FFB020" : lookOf(sel).color;
    hs.forEach((h, k) => items.push({ kind: "knob", t: h.at.date, price: h.at.price, ...(h.at.f ? { f: h.at.f } : {}), color, hot: !e?.dragging && e?.overId === sel.id && e.overHandle === k }));
    // Nhãn trên trục: chỉ những điểm ĐÃ LƯU (điểm kéo ở giữa cạnh là phụ); ngày chỉ hai đầu, hình nhiều điểm không phủ kín trục.
    const pts = sel.toolType === "shape" || sel.toolType === "elliott" ? sel.points : sel.toolType === "fibTimeZone" ? [sel.anchor] : [sel.p1, sel.p2], kind = sel.toolType === "shape" ? sel.kind : sel.toolType;
    const ends = pts.length > 1 ? [pts[0], pts[pts.length - 1]] : pts, seen = new Set<string>();
    const add = (m: AxisMark) => { if (!seen.has(m.text)) { seen.add(m.text); axis.push(m); } };
    if (kind !== "vline" && kind !== "fibTimeZone") for (const p of pts.length > 6 ? ends : pts) add({ price: p.price, color: WHITE, text: viPrice(p.price, digits) });
    if (kind !== "hline") for (const p of kind === "channel" ? pts.slice(0, 2) : ends) add({ date: p.date, color: WHITE, text: viDay(p.date) });
    if (!hs.length && isStrokeShape(sel)) for (const p of ends) items.push({ kind: "knob", t: p.date, price: p.price, ...(p.f ? { f: p.f } : {}), color });
  }
  // Nét trước, chữ sau, điểm kéo trên cùng: số đo của hình này không bị nét của hình khác gạch ngang.
  const layer = (it: SceneItem) => (it.kind === "knob" || it.kind === "aim" ? 2 : it.kind === "tag" ? (it.yields ? 1.5 : 1) : 0);
  return { items: items.map((it, i) => ({ it, i })).sort((p, q) => layer(p.it) - layer(q.it) || p.i - q.i).map((x) => x.it), axis };
}
const viDay = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}${d.length > 10 ? ` ${d.slice(11, 16)}` : `/${d.slice(2, 4)}`}`;
