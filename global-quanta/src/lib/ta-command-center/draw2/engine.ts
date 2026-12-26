// T-249 — MỘT BỘ THAO TÁC cho mọi công cụ vẽ (không DOM, không React: nhận toạ độ px, gọi lại chủ qua `Host`).
// Chuột: bấm từng điểm HOẶC giữ và kéo rồi nhả, công cụ nào cũng nhận cả hai. Ngón tay: kéo để đưa tâm ngắm tới chỗ cần (ngón tay không che
// điểm), chạm một cái để chốt; chạm luôn mà chưa kéo thì điểm nằm ngay dưới ngón. Hai ngón = phóng to, không bao giờ tạo điểm.
// Chọn / kéo điểm / dời hình dùng chung cho cả 44 loại hình; các loại chưa chuyển sang đây vẫn VẼ bằng đường cũ.
import type { DomainPoint, DrawnPrimitive, PrimitivePatch } from "../DrawingManager";
import { shiftPrimitive } from "../DrawingManager";
import { distToSegment, hitTest } from "../chart/drawingHit";
import { SHAPE_SPEC, completeShapePoints, type ShapeKind } from "../drawing/shapes";
import { channelOffset, handlesOf } from "./handles";
import { barOn, pickPoint, snapAngle, snapSquare, type Mapper, type Px, type SnapBar, type SnapMode } from "./snap";

export const V2_TOOLS = ["trendline", "ray", "extended", "hline", "hray", "vline", "channel", "rectangle", "fibonacci", "measure", "long", "short"] as const;
export type V2Tool = (typeof V2_TOOLS)[number];
export const isV2Tool = (k: string): k is V2Tool => (V2_TOOLS as readonly string[]).includes(k);
/** Công cụ kéo tay: giữ và kéo là nét, nhả là xong; "smart" = Bút nắn nét (T-250). */
export const STROKE_TOOLS = ["brush", "highlighter", "smart"] as const;
export type StrokeTool = (typeof STROKE_TOOLS)[number];
export type DrawTool = V2Tool | StrokeTool;
export const isStroke = (k: string | null): k is StrokeTool => k !== null && (STROKE_TOOLS as readonly string[]).includes(k);
export const isDrawTool = (k: string): k is DrawTool => isV2Tool(k) || isStroke(k);
const BOX: ReadonlySet<string> = new Set(["rectangle", "measure", "priceRange", "dateRange"]);
const LINE: ReadonlySet<string> = new Set(["trendline", "ray", "extended", "channel", "arrow", "arrowMarker"]);
const LEGACY_NAME: Partial<Record<V2Tool, string>> = { trendline: "Đường xu hướng", rectangle: "Hình chữ nhật", fibonacci: "Fibonacci thoái lui" };
export const toolName = (t: DrawTool): string => (t === "smart" ? "Bút nắn nét" : isStroke(t) ? SHAPE_SPEC[t].name : undefined) ?? LEGACY_NAME[t as V2Tool] ?? SHAPE_SPEC[t as ShapeKind].name;
export const clicksOf = (t: DrawTool): number => (isStroke(t) ? 1 : t in LEGACY_NAME ? 2 : SHAPE_SPEC[t as ShapeKind].clicks);

export interface PointerIn { id: number; type: string; x: number; y: number; shift?: boolean; ctrl?: boolean; button?: number; /** Ngón đầu tiên trên màn hình. */ primary?: boolean }
export interface Host extends Mapper {
  /** Nến đang hiện (để bám giá). */
  bars: () => readonly SnapBar[];
  /** Chỉ bám giá đóng cửa (chart đường / vùng). */
  closeOnly?: () => boolean;
  /** Ngày của nến thật + nến tương lai (dời hình qua nến cuối). */
  dates: () => string[];
  size: () => { width: number; height: number };
  primitives: () => readonly DrawnPrimitive[];
  selectedId: () => string | null;
  snapMode: () => SnapMode;
  /** false = không tạo được hình (VD hai điểm cùng một nến): công cụ vẫn bật, giữ các điểm trước. */
  commit: (tool: V2Tool, points: DomainPoint[]) => boolean | void;
  /** Nét kéo tay xong: toạ độ px (để nhận dạng) và điểm miền có phần lẻ của nến. */
  commitStroke?: (tool: StrokeTool, px: Px[], points: DomainPoint[]) => void;
  toFine?: (x: number, y: number) => DomainPoint | null;
  select: (id: string | null) => void;
  /** Ghi một bước hoàn tác trước khi sửa. */
  beginEdit: () => void;
  /** Bỏ thao tác sửa đang dở: hình về như lúc `beginEdit`, không để lại bước hoàn tác thừa. false = danh sách đã đổi từ nơi khác, không trả về được. */
  cancelEdit: () => boolean | void;
  /** Bước giá nhỏ nhất khi nhích hình này bằng phím (vị thế: bước giá của sàn). */
  step?: (p: DrawnPrimitive) => number;
  now?: () => number;
  patch: (id: string, patch: PrimitivePatch) => void;
  /** true = khoá kéo / phóng của thư viện chart (đang kéo hình); false = trả về trạng thái thường (công cụ đang bật thì chủ giữ khoá). */
  lock: (on: boolean) => void;
  changed: () => void;
}

const SLOP = { mouse: 4, touch: 9 }, TOL = { mouse: 7, touch: 18 }, HANDLE = { mouse: 9, touch: 22 }, SNAP_TOL = { mouse: 9, touch: 14 };
const kindOf = (p: DrawnPrimitive): string => (p.toolType === "shape" ? p.kind : p.toolType);
const gap = (a: Px, b: Px) => Math.hypot(a.x - b.x, a.y - b.y);

type Gesture =
  | { mode: "stroke"; id: number; from: Px; px: Px[]; moved: boolean }                       // cọ vẽ, bút nắn nét
  | { mode: "place"; id: number; from: Px; added: boolean; moved: boolean }               // chuột / bút: đặt điểm
  | { mode: "aim"; id: number; from: Px; aim0: Px; moved: boolean }                        // ngón tay: kéo tâm ngắm
  | { mode: "handle"; id: number; from: Px; prim: DrawnPrimitive; index: number; off: Px; moved: boolean } // off: từ chỗ bấm tới tâm điểm kéo
  | { mode: "body"; id: number; from: Px; prim: DrawnPrimitive; start: DomainPoint; moved: boolean }
  | { mode: "tap"; id: number; from: Px; hit: string | null; moved: boolean };             // ngón tay ngoài hình đang chọn: chờ xem là chạm hay kéo chart

export class DrawEngine {
  tool: DrawTool | null = null;
  /** Nét kéo tay đang vẽ (điểm miền). */
  stroke: DomainPoint[] = [];
  /** Điểm đã đặt của hình đang vẽ và điểm theo con trỏ. */
  points: DomainPoint[] = [];
  hover: DomainPoint | null = null;
  hoverSnapped = false;
  /** Tâm ngắm (px) khi vẽ bằng ngón tay. */
  aim: Px | null = null;
  /** Hình / điểm kéo dưới con trỏ chuột. */
  overId: string | null = null;
  overHandle = -1;
  dragging = false;
  private aimed = false;
  private g: Gesture | null = null;
  private down = new Set<number>();
  private multi = false;
  /** Lần nhích bằng phím gần nhất: giữ phím = MỘT bước hoàn tác. */
  private nudged: { id: string; list: readonly DrawnPrimitive[]; at: number } | null = null;
  constructor(private host: Host) {}
  /** Đang giữ chuột / ngón tay cho một thao tác của bộ vẽ (không tính cú chạm chưa rõ là chọn hay kéo chart). */
  get busy(): boolean { return this.g !== null && this.g.mode !== "tap"; }
  get mapper(): Mapper { return this.host; }

  pick(tool: DrawTool | null): void {
    this.drop();
    this.down.clear(); this.multi = false;
    this.tool = tool; this.points = []; this.stroke = []; this.hover = null; this.hoverSnapped = false; this.aim = null; this.aimed = false; this.overId = null; this.overHandle = -1;
    this.host.changed();
  }
  /** Bỏ cử chỉ đang giữ; hình đang kéo về chỗ cũ. */
  private drop(): void {
    if (this.g && (this.g.mode === "handle" || this.g.mode === "body")) this.revert();
    this.g = null; this.stroke = []; this.dragging = false;
  }
  /** Đổi mã / khung giữa chừng: bỏ cử chỉ và điểm đang đặt dở (toạ độ của chuỗi nến cũ), công cụ vẫn bật. */
  abort(): void {
    if (!this.g && !this.points.length && !this.aim && !this.hover) return;
    this.drop();
    this.points = []; this.hover = null; this.hoverSnapped = false; this.aim = null; this.aimed = false; this.overId = null; this.overHandle = -1;
    this.host.changed();
  }
  /** Esc: bỏ hình đang vẽ dở trước, rồi mới bỏ công cụ, rồi bỏ chọn. true = đã xử lý. */
  escape(): boolean {
    if (this.g && (this.g.mode === "handle" || this.g.mode === "body")) { this.revert(); return true; }
    if (this.stroke.length) { this.stroke = []; this.g = null; this.host.changed(); return true; }
    if (this.points.length) { this.points = []; this.aimed = false; this.g = null; this.host.changed(); return true; }
    if (this.tool) { this.pick(null); return true; }
    if (this.host.selectedId()) { this.host.select(null); return true; }
    return false;
  }

  private t = (e: { type: string }): "mouse" | "touch" => (e.type === "touch" ? "touch" : "mouse");
  /** Vị trí -> điểm miền sau khi bám giá và góc chẵn. Ctrl đảo tạm chế độ bám. */
  private at(e: PointerIn, p: Px, anchor: DomainPoint | null, kind: string): { point: DomainPoint; snapped: boolean } | null {
    const mode = this.host.snapMode(), eff: SnapMode = e.ctrl ? (mode === "off" ? "strong" : "off") : mode;
    const bars = this.host.bars();
    const r = pickPoint(this.host, p, (d) => barOn(bars, d), eff, SNAP_TOL[this.t(e)], this.host.closeOnly?.());
    if (!r || !e.shift || !anchor) return r;
    if (LINE.has(kind)) return { point: snapAngle(this.host, anchor, r.point), snapped: false };
    if (BOX.has(kind)) return { point: snapSquare(this.host, anchor, r.point), snapped: false };
    return r;
  }
  private clampPx(p: Px): Px { const s = this.host.size(); return { x: Math.max(0, Math.min(s.width - 1, p.x)), y: Math.max(0, Math.min(s.height - 1, p.y)) }; }
  private lastPoint = () => this.points[this.points.length - 1] ?? null;

  private place(pt: DomainPoint): boolean {
    const prev = this.lastPoint();
    // Hai điểm trùng chỗ (bấm đúp, run tay): bỏ qua cú thứ hai, không tạo hình rỗng.
    if (prev && prev.date === pt.date) { const a = this.host.toPx(prev), b = this.host.toPx(pt); if (a && b && gap(a, b) < 3) return false; }
    this.points = [...this.points, pt];
    this.aimed = false;
    if (this.points.length >= clicksOf(this.tool!)) {
      const tool = this.tool as V2Tool, pts = this.points;
      // Kênh: điểm 3 lưu tại ngày của điểm 1 -> bề rộng không đổi khi xem ở khung khác hay thêm nến mới.
      if (tool === "channel") pts[2] = { date: pts[0].date, price: pts[0].price + channelOffset(pts, this.host.bars()) };
      this.points = []; this.hover = null; this.tool = null; this.aim = null;
      if (this.host.commit(tool, tool in LEGACY_NAME ? pts : completeShapePoints(tool as ShapeKind, pts)) === false) { this.tool = tool; this.points = pts.slice(0, -1); }
    }
    return true;
  }

  private hitHandle(p: DrawnPrimitive | undefined, at: Px, k: "mouse" | "touch"): number {
    if (!p || p.hidden || p.locked) return -1;
    const Q = handlesOf(p, this.host.bars()).map((h) => this.host.toPx(h.at)), seen = Q.filter((q): q is Px => !!q);
    let best = -1, d = HANDLE[k];
    if (k === "touch" && seen.length > 1) {
      // Hình nhỏ: vùng chạm của điểm kéo không được phủ hết hình, nếu không thì chỉ kéo được điểm chứ không dời được cả hình.
      const xs = seen.map((q) => q.x), ys = seen.map((q) => q.y), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
      d = Math.min(d, Math.max(8, (seen.length === 8 ? Math.min(w, h) : Math.hypot(w, h)) / 3));
    }
    Q.forEach((q, i) => { if (q && gap(q, at) <= d) { d = gap(q, at); best = i; } });
    return best;
  }
  /** Hình dưới con trỏ. Fibonacci chỉ bắt vào đường (như TradingView), để vùng giữa các mức vẫn kéo được chart. */
  hit(at: Px, tol: number): string | null {
    const all = this.host.primitives(), rest = all.filter((p) => p.toolType !== "fibonacci");
    const h = hitTest(rest as DrawnPrimitive[], at, (q) => this.host.toPx(q), { tol, height: this.host.size().height });
    let best = h ? { id: h.id, d: h.dist } : null;
    for (const p of all) {
      if (p.toolType !== "fibonacci" || p.hidden) continue;
      const a = this.host.toPx(p.p1), b = this.host.toPx(p.p2);
      if (!a || !b) continue;
      let d = distToSegment(at, a, b);
      const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x);
      for (const l of p.levels) { const y = this.host.toPx({ date: p.p1.date, price: l.price })?.y; if (y != null) d = Math.min(d, distToSegment(at, { x: x0, y }, { x: x1, y })); }
      if (d <= tol && (!best || d < best.d)) best = { id: p.id, d };
    }
    return best?.id ?? null;
  }

  /** true = bộ thao tác nhận cử chỉ này (chart không kéo theo). */
  pointerDown(e: PointerIn): boolean {
    if ((e.button ?? 0) > 0) return false;
    const at = { x: e.x, y: e.y }, k = this.t(e), size = this.host.size();
    // Đang giữ bút / chuột mà lòng bàn tay chạm màn hình: bỏ qua cú chạm, không cướp thao tác đang dở.
    if (e.type === "touch" && this.busy && this.g!.id !== e.id && !this.down.has(this.g!.id)) return true;
    if (e.type === "touch") {
      // Ngón đầu tiên mà vẫn còn "ngón cũ": lần trước mất sự kiện nhấc tay -> xoá, nếu không công cụ tưởng đang chụm mãi.
      if (e.primary && this.down.size) { this.drop(); this.down.clear(); this.multi = false; }
      this.down.add(e.id);
      if (this.down.size > 1) { // ngón thứ hai: đang chụm -> trả mọi thứ về như trước khi chạm
        this.multi = true;
        if (this.g?.mode === "aim") { this.aim = this.g.aim0; this.track(e); }
        if (this.g && (this.g.mode === "handle" || this.g.mode === "body")) this.revert();
        this.g = null; this.stroke = []; this.host.lock(false); this.host.changed(); // nhường hai ngón cho thư viện chart phóng to
        return !!this.tool;
      }
    }
    if (at.x < 0 || at.y < 0 || at.x > size.width || at.y > size.height) return false;
    if (isStroke(this.tool)) {
      const p = this.fine(at);
      this.g = { mode: "stroke", id: e.id, from: at, px: [at], moved: false };
      this.stroke = p ? [p] : [];
      return true;
    }
    if (this.tool) {
      if (k === "touch") {
        if (!this.aim) this.aim = at;
        this.g = { mode: "aim", id: e.id, from: at, aim0: this.aim, moved: false };
        return true;
      }
      const r = this.at(e, at, this.lastPoint(), this.tool);
      if (!r) return true;
      const added = this.place(r.point);
      this.g = { mode: "place", id: e.id, from: at, added, moved: false };
      this.hover = this.tool ? r.point : null;
      this.host.changed();
      return true;
    }
    const sel = this.host.primitives().find((p) => p.id === this.host.selectedId());
    let prim = sel, index = this.hitHandle(sel, at, k);
    if (index < 0) {
      const id = this.hit(at, TOL[k]);
      if (k === "touch" && (!id || id !== sel?.id)) { this.g = { mode: "tap", id: e.id, from: at, hit: id, moved: false }; return false; }
      if (!id) { if (sel) this.host.select(null); return false; }
      prim = this.host.primitives().find((p) => p.id === id);
      if (id !== sel?.id) { this.host.select(id); index = this.hitHandle(prim, at, k); }
    }
    if (!prim || prim.locked) return false;
    const start = this.host.toDomain(at.x, at.y);
    if (!start) return false;
    this.host.lock(true);
    // Đường ngang / dọc: kéo ở đâu cũng là kéo chính đường đó (bám giá được), không phải dời cả hình.
    const kind = kindOf(prim), axis = kind === "hline" ? "y" : kind === "vline" ? "x" : null;
    if (axis) index = 0;
    const c = index >= 0 ? this.host.toPx(handlesOf(prim, this.host.bars())[index].at) : null;
    const off = { x: c && axis !== "y" ? c.x - at.x : 0, y: c && axis !== "x" ? c.y - at.y : 0 };
    this.g = index >= 0 ? { mode: "handle", id: e.id, from: at, prim, index, off, moved: false } : { mode: "body", id: e.id, from: at, prim, start, moved: false };
    return true;
  }

  /** Cập nhật điểm xem trước theo tâm ngắm. */
  private track(e: PointerIn): void {
    const r = this.aim && this.tool ? this.at(e, this.aim, this.lastPoint(), this.tool) : null;
    this.hover = r?.point ?? null; this.hoverSnapped = !!r?.snapped;
  }

  pointerMove(e: PointerIn): boolean {
    const at = { x: e.x, y: e.y }, k = this.t(e), g = this.g;
    if (this.multi) return !!this.tool;
    if (g && g.id === e.id) {
      if (!g.moved && gap(g.from, at) > SLOP[k]) g.moved = true;
      if (g.mode === "tap") return false;
      if (g.mode === "stroke") {
        const q = this.clampPx(at), p = this.fine(q);
        if (p && gap(q, g.px[g.px.length - 1]) >= 2) { g.px.push(q); this.stroke = [...this.stroke, p]; this.host.changed(); }
        return true;
      }
      if (g.mode === "aim") {
        if (g.moved) { this.aim = this.clampPx({ x: g.aim0.x + at.x - g.from.x, y: g.aim0.y + at.y - g.from.y }); this.aimed = true; this.track(e); this.host.changed(); }
        return true;
      }
      if (g.mode === "place") { if (this.tool) this.preview(e, at); return true; }
      if (!g.moved) return true;
      if (!this.dragging) { this.dragging = true; this.host.beginEdit(); }
      if (g.mode === "body") {
        const cur = this.host.toDomain(this.clampPx(at).x, this.clampPx(at).y);
        if (!cur) return true;
        const dates = this.host.dates();
        let di = dates.indexOf(cur.date) - dates.indexOf(g.start.date), dp = cur.price - g.start.price;
        if (e.shift) { if (Math.abs(at.x - g.from.x) > Math.abs(at.y - g.from.y)) dp = 0; else di = 0; } // giữ Shift: dời thẳng ngang hoặc dọc
        this.host.patch(g.prim.id, shiftPrimitive(g.prim, di, dp, dates));
        return true;
      }
      const hs = handlesOf(g.prim, this.host.bars()), h = hs[g.index], kind = kindOf(g.prim);
      const anchor = hs.length === 2 || (kind === "channel" && g.index < 4) ? hs[g.index ^ 1].at : hs.length === 8 && g.index % 2 === 0 ? hs[(g.index + 4) % 8].at : null;
      const r = this.at(e, this.clampPx({ x: at.x + g.off.x, y: at.y + g.off.y }), anchor, kind);
      if (!h || !r) return true;
      this.hover = r.snapped ? r.point : null; this.hoverSnapped = r.snapped;
      this.host.patch(g.prim.id, h.set(r.point));
      return true;
    }
    if (k === "touch") return false;
    if (isStroke(this.tool)) return false;
    if (this.tool) { this.preview(e, at); return false; }
    // Rê chuột: sáng điểm kéo của hình bên dưới.
    const s = this.host.size(), inside = at.x >= 0 && at.y >= 0 && at.x <= s.width && at.y <= s.height;
    const sel = this.host.primitives().find((p) => p.id === this.host.selectedId());
    let id: string | null = null, hi = inside ? this.hitHandle(sel, at, "mouse") : -1;
    if (hi >= 0) id = sel!.id;
    else if (inside) { id = this.hit(at, TOL.mouse); hi = id ? this.hitHandle(this.host.primitives().find((p) => p.id === id), at, "mouse") : -1; }
    if (id !== this.overId || hi !== this.overHandle) { this.overId = id; this.overHandle = hi; this.host.changed(); }
    return false;
  }
  private preview(e: PointerIn, at: Px): void {
    const r = this.at(e, at, this.lastPoint(), this.tool!);
    this.hover = r?.point ?? null; this.hoverSnapped = !!r?.snapped;
    this.host.changed();
  }

  pointerUp(e: PointerIn): boolean {
    this.down.delete(e.id);
    if (this.multi) { this.endMulti(); return !!this.tool; }
    const g = this.g;
    if (!g || g.id !== e.id) return false;
    this.g = null;
    const at = { x: e.x, y: e.y };
    if (g.mode === "stroke") {
      const tool = this.tool, pts = this.stroke;
      this.stroke = [];
      if (g.moved && pts.length > 1 && isStroke(tool)) { this.tool = null; this.host.commitStroke?.(tool, g.px, pts); } // chạm chơi một cái: giữ công cụ, không tạo hình
      this.host.changed();
      return true;
    }
    if (g.mode === "tap") { if (!g.moved) this.host.select(g.hit); return false; }
    if (g.mode === "aim") {
      if (!g.moved && this.tool) {
        if (!this.aimed) this.aim = this.clampPx(at); // chưa kéo tâm ngắm: chạm đâu đặt đó
        this.track(e);
        if (this.hover) this.place(this.hover);
      }
      this.host.changed();
      return true;
    }
    if (g.mode === "place") {
      // Giữ và kéo: nhả chuột = điểm kế tiếp. Bấm rồi nhả tại chỗ: chờ cú bấm sau.
      if (g.added && g.moved && this.tool) { const r = this.at(e, this.clampPx(at), this.lastPoint(), this.tool); if (r) this.place(r.point); }
      this.host.changed();
      return true;
    }
    this.host.lock(false);
    this.dragging = false; this.hover = null; this.hoverSnapped = false;
    this.host.changed();
    return true;
  }
  /** Mất con trỏ / trình duyệt giành cử chỉ: hình đang kéo về chỗ cũ, không đặt điểm. */
  pointerCancel(id: number): void {
    this.down.delete(id);
    if (this.multi) { this.endMulti(); return; }
    if (this.g?.id !== id) return;
    if (this.g.mode === "handle" || this.g.mode === "body") this.revert();
    this.g = null; this.stroke = []; this.host.changed();
  }
  private fine = (p: Px) => (this.host.toFine ?? this.host.toDomain)(p.x, p.y);
  private endMulti(): void { if (this.down.size) return; this.multi = false; this.host.lock(false); }
  pointerLeave(): void {
    if (this.g) return;
    this.overId = null; this.overHandle = -1;
    if (!this.aim) { this.hover = null; this.hoverSnapped = false; }
    this.host.changed();
  }
  private revert(): void {
    const g = this.g;
    // Danh sách đã đổi giữa chừng (vừa gộp hình của thiết bị khác): chỉ trả riêng hình đang kéo về chỗ cũ.
    if (this.dragging && this.host.cancelEdit() === false && g && (g.mode === "handle" || g.mode === "body")) this.host.patch(g.prim.id, shiftPrimitive(g.prim, 0, 0, this.host.dates()));
    this.host.lock(false);
    this.g = null; this.dragging = false; this.hover = null; this.hoverSnapped = false;
    this.host.changed();
  }

  /** Phím mũi tên khi có hình đang chọn: một nến ngang hoặc một px dọc (Shift: 10). Giữ phím là một bước hoàn tác. true = đã xử lý. */
  nudge(key: string, big = false): boolean {
    const p = this.host.primitives().find((x) => x.id === this.host.selectedId());
    const dir = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[key];
    if (!dir) return false;
    if (this.dragging) return true; // đang kéo bằng chuột: phím không chen vào
    if (!p || p.locked || p.hidden || this.tool) return false;
    // Dời ngang một đường ngang (hay dọc một đường dọc) không thấy gì: để phím cho chart.
    if (dir[kindOf(p) === "hline" ? 0 : 1] && (kindOf(p) === "hline" || kindOf(p) === "vline")) return false;
    const n = big ? 10 : 1, s = this.host.size(), y = s.height / 2;
    const a = this.host.toDomain(s.width / 2, y), b = this.host.toDomain(s.width / 2, y + dir[1] * n);
    if (!a || !b) return false;
    let dp = dir[1] ? b.price - a.price : 0;
    const step = (this.host.step?.(p) ?? 0) * n;
    if (dp && Math.abs(dp) < step) dp = Math.sign(dp) * step;
    const patch = shiftPrimitive(p, dir[0] * n, dp, this.host.dates());
    if (Object.entries(patch).every(([k, v]) => JSON.stringify((p as unknown as Record<string, unknown>)[k]) === JSON.stringify(v))) return true; // chạm mép dữ liệu
    const now = (this.host.now ?? Date.now)(), last = this.nudged;
    if (!last || last.id !== p.id || last.list !== this.host.primitives() || now - last.at > 1000) this.host.beginEdit();
    this.host.patch(p.id, patch);
    this.nudged = { id: p.id, list: this.host.primitives(), at: now };
    return true;
  }
  get cursor(): string {
    if (this.tool) return "crosshair";
    if (this.dragging) return this.g?.mode === "body" ? "grabbing" : "move";
    if (!this.overId) return "default";
    const p = this.host.primitives().find((x) => x.id === this.overId);
    if (!p || p.locked) return "pointer";
    if (this.overHandle < 0) return "pointer";
    const hs = handlesOf(p, this.host.bars()), h = hs[this.overHandle];
    // Góc hộp: hướng con trỏ theo vị trí THẬT trên màn hình (thang giá lật ngược thì chéo ngược lại).
    if (h && hs.length === 8 && this.overHandle % 2 === 0) { const a = this.host.toPx(h.at), b = this.host.toPx(hs[(this.overHandle + 4) % 8].at); if (a && b) return (a.x - b.x) * (a.y - b.y) >= 0 ? "nwse-resize" : "nesw-resize"; }
    return h?.cursor ?? "move";
  }
}
