// Lớp phủ canvas gắn vào series nến (LWC v5 ISeriesPrimitive): vẽ Scene trong VÙNG GIÁ (không tràn trục),
// tự vẽ lại khi zoom/pan (thư viện gọi renderer mỗi khung hình) — thay lớp SVG phủ cũ + forceTick React.

import type {
  IChartApi, ISeriesApi, ISeriesPrimitive, IPrimitivePaneRenderer, IPrimitivePaneView, Logical, SeriesAttachedParameter, SeriesType, Time,
} from "lightweight-charts-v5";
import type { CanvasRenderingTarget2D } from "fancy-canvas";
import { chartTime } from "./time";
import { EMPTY_SCENE, NOTE_FONT_PX, placeLabels, rgba as rgbaOf, type LabelBlock, type LabelBox, type Scene, type SceneItem, type SceneLabel, type ScenePoint } from "./scene";
import { mergeColumns, placePivotColumns, rowText, type PivotBox, type PivotCol, type PivotRow } from "./pivotColumns";
import { controlThrough, cycleXs, distPt, rotRectCorners, sampleCubic, sampleQuad, sineY, type XY } from "../drawing/geometry";
import { futureDates } from "./futureDates";
import { viPrice } from "./viFormat";
import { drawAim, drawKnob, drawTag2, litPasses, parseColor, softFill, softFillOf, type TagRect } from "../draw2/lit";

export const toTime = chartTime;

const FONT = "600 9px 'IBM Plex Mono', monospace";
/** Smart Note Blueprint v2: hình học chuông cảnh báo trên vòng (dùng chung cho vẽ và bấm chọn). */
export const BELL_STEM = 18, BELL_BOX = 22;
/** Vùng bấm của chuông (toạ độ pixel chart) cho vòng tại (x, y) bán kính r. */
export const bellHitBox = (x: number, y: number, r = 5) => ({ x0: x - BELL_BOX / 2, x1: x + BELL_BOX / 2, y0: y - r - BELL_STEM - BELL_BOX, y1: y - r - BELL_STEM });
/** SN2: thẻ cảnh báo mép phải (cao 18px) — bề rộng theo số ký tự (font mono cố định) để vẽ và bấm chọn khớp nhau mà không cần đo chữ. */
export const ALERT_TAG_H = 18;
export function alertTagRect(W: number, H: number, y: number, text: string) {
  const w = 26 + Math.ceil(text.length * 6.1), cy = Math.min(Math.max(y, ALERT_TAG_H / 2 + 1), H - ALERT_TAG_H / 2 - 1);
  return { x0: W - w - 4, x1: W - 4, y0: cy - ALERT_TAG_H / 2, y1: cy + ALERT_TAG_H / 2, cy, w };
}
/** Hình chuông lucide "bell" (lưới 24×24) — nét sắc thay cho chuông tự vẽ vài nét. */
const BELL_PATHS = typeof Path2D === "function"
  ? [new Path2D("M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"), new Path2D("M10.268 21a2 2 0 0 0 3.464 0")]
  : [];
function drawBellIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color: string, filled: boolean) {
  if (!BELL_PATHS.length) return;
  const k = size / 24;
  ctx.save(); ctx.translate(cx - size / 2, cy - size / 2); ctx.scale(k, k);
  ctx.lineWidth = 2; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = color; ctx.setLineDash([]);
  if (filled) { ctx.fillStyle = color; ctx.fill(BELL_PATHS[0]); }
  ctx.stroke(BELL_PATHS[0]); ctx.stroke(BELL_PATHS[1]);
  ctx.restore();
}

/** Thẻ nền đặc có mũi (LabelTag): thân bo góc + mũi tam giác. */
function drawTag(ctx: CanvasRenderingContext2D, l: LabelBox) {
  const x = l.tipX!, y = l.tipY!, top = l.y - l.h, my = Math.min(l.y - 5, Math.max(top + 5, y));
  ctx.fillStyle = l.tag!.fill; ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(l.x, top, l.w, l.h, 3); else ctx.rect(l.x, top, l.w, l.h);
  ctx.moveTo(x, y);
  if (l.tag!.tip === "up") { ctx.lineTo(x + 5, top); ctx.lineTo(x - 5, top); } else { ctx.lineTo(l.x, my - 4); ctx.lineTo(l.x, my + 4); }
  ctx.fill();
  ctx.fillStyle = l.color; ctx.fillText(l.text, l.x + 6, l.y - 5);
}

const boxAround = ([x, y]: XY, r: number): XY[] => [[x - r, y - r], [x + r, y + r]];
/** Export cho kiểm thử (SN5-A: nhãn điểm theo cặp). */
export class Renderer implements IPrimitivePaneRenderer {
  constructor(private owner: OverlayPrimitive) {}

  draw(target: CanvasRenderingTarget2D) {
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      const o = this.owner;
      const W = mediaSize.width;
      const H = mediaSize.height;
      const labels: LabelBox[] = [];
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      ctx.clip();
      ctx.font = FONT;
      const addLabel = (l: SceneLabel | undefined, x: number, y: number) => {
        if (!l) return;
        if (l.tag) { // (x, y) = đầu mũi; thân cao 16px, mũi 6px
          const w = ctx.measureText(l.text).width + 12, up = l.tag.tip === "up";
          labels.push({ x: up ? Math.max(0, Math.min(W - w, x - w / 2)) : x + 6, y: up ? y + 22 : y + 8, w, h: 16, text: l.text, color: l.color, priority: l.priority, tag: l.tag, tipX: x, tipY: y });
          return;
        }
        labels.push({ x, y, w: ctx.measureText(l.text).width + 4, h: 10, text: l.text, color: l.color, priority: l.priority });
      };
      this.taken = [];
      o.beginFrame?.();
      try { for (const it of o.scene.items) {
        if (it.lit) for (const pass of litPasses(it)) { ctx.lineJoin = "round"; this.drawItem(ctx, pass, W, H, () => {}); ctx.lineJoin = "miter"; } // chữ của hình kiểu mới là "tag", không qua ngân sách nhãn
        else this.drawItem(ctx, it, W, H, addLabel);
      } } finally { o.endFrame?.(); }
      const blocks = o.scene.keepClear ? o.blocks?.(ctx, W) ?? [] : [];
      const placed = placeLabels(labels, W, H, o.scene.labelBudget, blocks);
      // Số nhãn ẩn KHÔNG tính phần né bảng: số này hiện trong chú giải, chú giải dài thêm dòng sẽ đẩy bảng xuống, bảng lại đổi số nhãn -> nháy qua lại.
      const shown = blocks.length ? placeLabels(labels, W, H, o.scene.labelBudget).length : placed.length;
      // SC2: số nhãn trong khung bị lược do ngân sách -> giao diện báo "+n nhãn ẩn" (không im lặng bỏ nhãn).
      const inView = labels.filter((c) => c.x >= 0 && c.y - c.h >= 0 && c.x + c.w <= W && c.y <= H).length;
      o.onRendered?.(placed.length, o.scene.items.length, o.probe(), Math.max(0, inView - shown));
      for (let i = placed.length - 1; i >= 0; i--) if (placed[i].tag) drawTag(ctx, placed[i]); // ưu tiên cao vẽ sau cùng
      for (const l of placed) {
        if (l.tag) continue;
        ctx.fillStyle = "rgba(10,14,23,0.72)";
        ctx.fillRect(l.x, l.y - l.h + 1, l.w, l.h);
        ctx.fillStyle = l.color;
        ctx.fillText(l.text, l.x + 2, l.y - 1);
      }
      if (o.scene.items.some((x) => x.kind === "pivots")) this.drawPivots(ctx, W, H, [...placed.map((l) => ({ x0: l.x, x1: l.x + l.w, y0: l.y - l.h, y1: l.y })), ...o.blocks?.(ctx, W) ?? []]);
      ctx.restore();
    });
  }

  /** EW-56: cột nhãn sóng, vẽ sau cùng và né mọi nhãn đã đặt. */
  private drawPivots(ctx: CanvasRenderingContext2D, W: number, H: number, blocks: LabelBlock[]) {
    const o = this.owner, font = (r: PivotRow) => `${r.bold ? 700 : 500} ${r.size}px 'IBM Plex Mono', monospace`, flip = o.inverted() ? -1 : 1;
    const cols: PivotCol[] = mergeColumns(o.scene.items.filter((x): x is Extract<SceneItem, { kind: "pivots" }> => x.kind === "pivots"))
      .flatMap((c) => { const x = o.x(c.t), y = o.y(c.price); return x === null || y === null ? [] : [{ x, y, side: ((c.side === "H" ? -1 : 1) * flip) as 1 | -1, rows: c.rows }]; });
    const width = (r: PivotRow) => { ctx.font = font(r); const w = Math.ceil(ctx.measureText(rowText(r)).width) + 2; return r.frame === "circle" ? Math.max(w + 6, r.size + 3) : w; };
    const { boxes } = placePivotColumns(cols, W, H, blocks, width, (b) => o.coversBar(b.x, b.x + b.w, b.y - b.h, b.y));
    ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.setLineDash([]);
    for (const b of boxes) {
      ctx.font = font(b.row);
      ctx.fillStyle = "rgba(10,14,23,0.85)"; ctx.fillRect(b.x, b.y - b.h, b.w, b.h);
      if (b.row.frame === "circle") { ctx.strokeStyle = b.row.color; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect?.(b.x + 0.5, b.y - b.h + 0.5, b.w - 1, b.h - 1, (b.h - 1) / 2); ctx.stroke(); }
      ctx.fillStyle = b.row.color; ctx.fillText(rowText(b.row), b.x + b.w / 2, b.y - (b.row.frame === "circle" ? 3 : 2));
    }
    ctx.textAlign = "start"; ctx.font = FONT;
    o.onPivots?.(boxes);
  }

  /** Khối chữ của hình vẽ đã đặt trong khung hình này. */
  private taken: TagRect[] = [];
  private drawItem(ctx: CanvasRenderingContext2D, it: SceneItem, W: number, H: number, addLabel: (l: SceneLabel | undefined, x: number, y: number) => void) {
    const o = this.owner;
    const dash = (d?: number[]) => ctx.setLineDash(d ?? []);
    if (it.kind === "tag") {
      if (it.until && (o.x(it.until) ?? 0) < 0) return; // cả hình đã ra ngoài mép trái
      const y = o.y(it.price), gap = (p?: number) => { const q = p === undefined ? null : o.y(p); return q === null || y === null ? Infinity : Math.abs(q - y); };
      const near = gap(it.clear), dy = it.dy ?? 0, side = dy < 0 ? -1 : 1;
      drawTag2(ctx, near >= 32 ? it : { ...it, dy: gap(it.behind) >= 24 ? -dy : side * (near + 34) }, o.x(it.t), y, W, H, this.taken); ctx.font = FONT;
    }
    else if (it.kind === "knob" || it.kind === "aim") {
      const [x, y] = o.pt(it) ?? [null, null];
      if (x !== null && y !== null) { if (it.kind === "knob") drawKnob(ctx, x, y, it); else drawAim(ctx, x, y, it, W, H); }
    } else if (it.kind === "zone") {
      const x1 = o.x(it.t1);
      const x2 = it.t2 ? o.x(it.t2) : W;
      const y1 = o.y(it.top);
      const y2 = o.y(it.bottom);
      if (x1 === null || x2 === null || y1 === null || y2 === null) return;
      const left = Math.min(x1, x2);
      const w = Math.max(2, Math.abs(x2 - x1));
      const top = Math.min(y1, y2);
      const h = Math.max(2, Math.abs(y2 - y1));
      ctx.fillStyle = it.lit ? softFill(ctx, it.fill, left, top, w, h) : it.fill;
      ctx.fillRect(left, top, w, h);
      if (it.stroke) { dash(it.dash); ctx.strokeStyle = it.stroke; ctx.lineWidth = it.width ?? 1; ctx.strokeRect(left + 0.5, top + 0.5, w - 1, h - 1); }
      addLabel(it.label, left + 2, top - 1);
    } else if (it.kind === "band") {
      const x1 = o.x(it.t1);
      const x2 = o.x(it.t2);
      if (x1 === null || x2 === null) return;
      ctx.fillStyle = it.fill;
      if (it.strip) { ctx.fillRect(Math.min(x1, x2), H - it.strip, Math.max(2, Math.abs(x2 - x1)), it.strip); addLabel(it.label, Math.max(0, Math.min(x1, x2)) + 2, H - it.strip - 1); return; }
      ctx.fillRect(Math.min(x1, x2), 0, Math.max(2, Math.abs(x2 - x1)), H);
      if (it.stroke) { dash(it.dash); ctx.strokeStyle = it.stroke; ctx.strokeRect(Math.min(x1, x2) + 0.5, 0.5, Math.abs(x2 - x1), H - 1); }
      // Nhãn đặt theo đáy: dải bắt đầu ngoài khung thì chữ kẹp vào mép trái, miễn phần còn thấy đủ rộng.
      if (it.labelBottom != null) { if (Math.max(x1, x2) >= 24) addLabel(it.label, Math.max(0, Math.min(x1, x2)) + 2, H - it.labelBottom); return; }
      addLabel(it.label, Math.min(x1, x2) + 2, 12);
    } else if (it.kind === "hline") {
      const x1 = o.x(it.t1);
      const x2 = it.t2 ? o.x(it.t2) : W;
      const y = o.y(it.price);
      if (x1 === null || x2 === null || y === null) return;
      dash(it.dash); ctx.strokeStyle = it.color; ctx.lineWidth = it.width ?? 1;
      ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
      // Neo vào nến bắt đầu — ra khỏi khung (ngang hoặc dọc) thì nhãn ẩn, không trôi / kẹp vào mép.
      if (y >= 0 && y <= H) {
        const a = Math.max(0, x1), b = Math.min(W, x2);
        if (it.labelAlign === "view") { if (it.label && b > a) addLabel(it.label, Math.max(2, Math.min(W - ctx.measureText(it.label.text).width - 8, x1 + 2)), y - 2); }
        else if (it.labelAlign !== "center") addLabel(it.label, x1 + 2, y - 2);
        else if (it.label && b > a) { const w = ctx.measureText(it.label.text).width + 4; addLabel(it.label, Math.max(0, Math.min(W - w, (a + b - w) / 2)), y - 6); }
      }
    } else if (it.kind === "vline") {
      const x = o.x(it.t);
      if (x === null) return;
      dash(it.dash); ctx.strokeStyle = it.color; ctx.lineWidth = it.width ?? 1;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
      const ly = it.labelPrice !== undefined ? o.y(it.labelPrice) : 12;
      if (ly !== null) addLabel(it.label, x + 2, ly - 2);
    } else if (it.kind === "segment") {
      const a = o.pt(it.a);
      const b = o.pt(it.b);
      if (!a || !b) return;
      dash(it.dash); ctx.strokeStyle = it.color; ctx.lineWidth = it.width ?? 1.5;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      if (it.arrow) {
        // TA-T6a: đầu mũi tên tại b.
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), L = 10;
        dash([]); ctx.fillStyle = it.color; ctx.beginPath(); ctx.moveTo(b[0], b[1]);
        ctx.lineTo(b[0] - L * Math.cos(ang - 0.45), b[1] - L * Math.sin(ang - 0.45));
        ctx.lineTo(b[0] - L * Math.cos(ang + 0.45), b[1] - L * Math.sin(ang + 0.45)); ctx.closePath(); ctx.fill();
      }
    } else if (it.kind === "ray") {
      // TA-T6a: tia / đường mở rộng — kéo dài theo hướng a -> b tới ngoài khung (canvas tự cắt).
      const a = o.pt(it.a), b = o.pt(it.b);
      if (!a || !b) return;
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, K = 1e5;
      const s0 = it.both ? [a[0] - ux * K, a[1] - uy * K] : a;
      dash(it.dash); ctx.strokeStyle = it.color; ctx.lineWidth = it.width ?? 1.5;
      ctx.beginPath(); ctx.moveTo(s0[0], s0[1]); ctx.lineTo(a[0] + ux * K, a[1] + uy * K); ctx.stroke();
    } else if (it.kind === "polygon") {
      const P = it.points.map((q) => o.pt(q));
      if (P.length < 2 || P.some((q) => !q)) return;
      ctx.beginPath(); (P as [number, number][]).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
      ctx.fillStyle = it.lit ? softFillOf(ctx, it.fill, P as XY[]) : it.fill; ctx.fill();
      if (it.stroke) { dash(it.dash); ctx.strokeStyle = it.stroke; ctx.lineWidth = it.width ?? 1; ctx.stroke(); }
    } else if (it.kind === "pathx") {
      // TA-T6b: hình học / cọ vẽ — cùng công thức với shapeHit (drawing/geometry.ts).
      const P = it.points.map((q) => o.pt(q));
      if (P.length < 1 || P.some((q) => !q)) return;
      const Q = P as XY[];
      let path: XY[] | null = null, closed = false;
      ctx.beginPath();
      if (it.mode === "circle" && Q[1]) { ctx.arc(Q[0][0], Q[0][1], Math.max(1, distPt(Q[0], Q[1])), 0, Math.PI * 2); closed = true; }
      else if (it.mode === "ellipse" && Q[1]) {
        ctx.ellipse((Q[0][0] + Q[1][0]) / 2, (Q[0][1] + Q[1][1]) / 2, Math.max(1, Math.abs(Q[1][0] - Q[0][0]) / 2), Math.max(1, Math.abs(Q[1][1] - Q[0][1]) / 2), 0, 0, Math.PI * 2);
        closed = true;
      } else if (it.mode === "rotRect" && Q[2]) { path = rotRectCorners(Q[0], Q[1], Q[2]); closed = true; }
      else if (it.mode === "quad" && Q[2]) path = sampleQuad(Q[0], Q[1], Q[2]);
      else if (it.mode === "arc" && Q[2]) { path = sampleQuad(Q[0], controlThrough(Q[0], Q[1], Q[2]), Q[2]); closed = true; }
      else if (it.mode === "cubic" && Q[3]) path = sampleCubic(Q[0], Q[1], Q[2], Q[3]);
      else { path = Q; closed = it.mode === "closed"; }
      if (path) { path.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); if (closed) ctx.closePath(); }
      if (it.fill && closed) { ctx.fillStyle = it.lit ? softFillOf(ctx, it.fill, path ?? (it.mode === "circle" ? boxAround(Q[0], distPt(Q[0], Q[1])) : Q)) : it.fill; ctx.fill(); }
      dash(it.dash); ctx.strokeStyle = it.color; ctx.lineWidth = it.width ?? 1.5;
      if (it.round) { ctx.lineCap = "round"; ctx.lineJoin = "round"; }
      ctx.stroke();
      ctx.lineCap = "butt"; ctx.lineJoin = "miter";
      if (it.arrow && path && path.length >= 2) {
        const b = path[path.length - 1], p = path[path.length - 2], ang = Math.atan2(b[1] - p[1], b[0] - p[0]), L = 10;
        dash([]); ctx.fillStyle = it.color; ctx.beginPath(); ctx.moveTo(b[0], b[1]);
        ctx.lineTo(b[0] - L * Math.cos(ang - 0.45), b[1] - L * Math.sin(ang - 0.45));
        ctx.lineTo(b[0] - L * Math.cos(ang + 0.45), b[1] - L * Math.sin(ang + 0.45)); ctx.closePath(); ctx.fill();
      }
    } else if (it.kind === "cycle") {
      const A = o.pt(it.a), B = o.pt(it.b);
      if (!A || !B) return;
      dash(it.dash); ctx.strokeStyle = it.color; ctx.lineWidth = it.width ?? 1;
      const s = Math.abs(B[0] - A[0]);
      if (it.mode === "lines") {
        ctx.beginPath(); for (const x of cycleXs(A, B, W)) { ctx.moveTo(x, 0); ctx.lineTo(x, H); } ctx.stroke();
      } else if (it.mode === "arcs") {
        if (s < 2) return;
        const x0 = Math.min(A[0], B[0]);
        ctx.beginPath();
        for (let n = 0, x = x0; x <= W && n < 400; n++, x += s) { ctx.moveTo(x + s, A[1]); ctx.arc(x + s / 2, A[1], s / 2, 0, Math.PI, true); }
        ctx.stroke();
        { const [r, g, b, a] = parseColor(it.color); dash([2, 3]); ctx.strokeStyle = `rgba(${r},${g},${b},${a * 0.5})`; } ctx.beginPath(); ctx.moveTo(x0, A[1]); ctx.lineTo(W, A[1]); ctx.stroke();
      } else {
        if (s < 2) return;
        ctx.beginPath();
        for (let x = 0; x <= W; x += 2) { const y = sineY(A, B, x); if (x) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
        ctx.stroke();
      }
    } else if (it.kind === "note") {
      // TA-T8: ghi chú chữ của người dùng — 12px, nền tối, luôn vẽ (không bị lược như nhãn 9px).
      const x0 = o.x(it.t), y0 = o.y(it.price);
      if (x0 === null || y0 === null) return;
      const y = y0 + (it.dy ?? 0);
      ctx.font = `500 ${NOTE_FONT_PX}px 'IBM Plex Sans', system-ui, sans-serif`;
      const w = ctx.measureText(it.text).width;
      // T-148: căn giữa (kẹp trong khung để không tràn mép). T-151: mô hình đã kéo hẳn ra ngoài vùng nhìn -> không vẽ (trước đây bị ghim ở mép).
      if (it.align === "center" && (x0 + w / 2 < 0 || x0 - w / 2 > W)) { ctx.font = FONT; return; }
      const x = it.align === "center" ? Math.max(4, Math.min(W - w - 4, x0 - w / 2)) : x0;
      dash([]); ctx.fillStyle = "rgba(10,14,23,0.78)";
      ctx.fillRect(x - 4, y - NOTE_FONT_PX - 1, w + 8, NOTE_FONT_PX + 6);
      ctx.fillStyle = it.color; ctx.fillText(it.text, x, y);
      ctx.font = FONT;
    } else if (it.kind === "glyph") {
      const x = o.x(it.t), y = o.y(it.price);
      if (x === null || y === null) return;
      // Mũi chạm đúng giá: mũi lên nằm DƯỚI giá (chỉ lên), mũi xuống nằm TRÊN giá.
      const s = it.dir === "up" ? 1 : -1;
      dash([]); ctx.fillStyle = it.color; ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x + 8, y + s * 9); ctx.lineTo(x + 3.5, y + s * 9); ctx.lineTo(x + 3.5, y + s * 20);
      ctx.lineTo(x - 3.5, y + s * 20); ctx.lineTo(x - 3.5, y + s * 9); ctx.lineTo(x - 8, y + s * 9); ctx.closePath();
      if (it.lit) { ctx.strokeStyle = "rgba(6,9,16,0.7)"; ctx.lineWidth = 3; ctx.stroke(); }
      ctx.fill();
      addLabel(it.label, x - 4, it.dir === "up" ? y + 32 : y - 24);
    } else if (it.kind === "profile") {
      const x1 = o.x(it.t1);
      const x2 = o.x(it.t2);
      if (x1 === null || x2 === null || !(it.maxVolume > 0)) return;
      const span = Math.max(12, Math.abs(x2 - x1));
      const left = Math.min(x1, x2);
      for (const bin of it.bins) {
        if (!(bin.volume > 0)) continue;
        const yTop = o.y(bin.high);
        const yBot = o.y(bin.low);
        if (yTop === null || yBot === null) continue;
        const len = (bin.volume / it.maxVolume) * span * it.widthFrac;
        const inVa = bin.low >= it.vaLow - 1e-9 && bin.high <= it.vaHigh + 1e-9;
        ctx.fillStyle = inVa ? it.vaColor : it.color;
        ctx.fillRect(left, Math.min(yTop, yBot) + 0.5, len, Math.max(1, Math.abs(yBot - yTop) - 1));
      }
    } else if (it.kind === "future") {
      const pts = it.points.map((p) => { const x = o.xAt(it.from, p.k); const y = o.y(p.price); return x === null || y === null ? null : [x, y] as [number, number]; })
        .filter((p): p is [number, number] => p !== null);
      if (pts.length < 2) return;
      dash(it.dash); ctx.strokeStyle = it.color; ctx.lineWidth = it.width ?? 1.5;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
      if (it.arrow) {
        const [x1, y1] = pts[pts.length - 2], [x2, y2] = pts[pts.length - 1], a = Math.atan2(y2 - y1, x2 - x1);
        ctx.setLineDash([]); ctx.fillStyle = it.color; ctx.beginPath();
        ctx.moveTo(x2, y2); ctx.lineTo(x2 - 7 * Math.cos(a - 0.45), y2 - 7 * Math.sin(a - 0.45)); ctx.lineTo(x2 - 7 * Math.cos(a + 0.45), y2 - 7 * Math.sin(a + 0.45));
        ctx.closePath(); ctx.fill();
      }
      const last = pts[pts.length - 1];
      addLabel(it.label, last[0] + 4, last[1]);
    } else if (it.kind === "ring" && (it.glow || it.bell || it.dashed || it.emphasis)) {
      // Smart Note Blueprint v2: vòng phát sáng / nét đứt / chuông cảnh báo (vòng thường đi nhánh cũ bên dưới, không đổi).
      const x = o.x(it.t), y0 = o.y(it.price);
      if (x === null || y0 === null) return;
      const y = y0 + (it.dy ?? 0), r = (Number.isFinite(it.r) ? it.r! : 5) * (it.emphasis ? 1.5 : 1);
      if (it.glow || it.emphasis) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, it.emphasis ? 22 : 16);
        g.addColorStop(0, rgbaOf(it.color, 0.45)); g.addColorStop(1, rgbaOf(it.color, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, it.emphasis ? 22 : 16, 0, Math.PI * 2); ctx.fill();
        if (it.glow) { ctx.fillStyle = it.color; ctx.beginPath(); ctx.arc(x, y, Math.max(1.5, r * 0.55), 0, Math.PI * 2); ctx.fill(); }
      }
      dash(it.dashed ? [3, 3] : []); ctx.strokeStyle = it.color; ctx.lineWidth = it.width ?? 1.5;
      ctx.beginPath(); ctx.arc(x, y, Math.max(0.5, r), 0, Math.PI * 2); ctx.stroke();
      if (it.bell) {
        // Nét đứt 18px lên trên tới khung chuông 22×22 (tâm cách vòng 18 + 11 px) — khớp vùng bấm bellHitBox.
        const top = y - r - BELL_STEM, cy = top - BELL_BOX / 2, bx = x - BELL_BOX / 2;
        dash([2, 2]); ctx.strokeStyle = rgbaOf(it.color, 0.8); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x, top); ctx.stroke();
        dash([]); ctx.fillStyle = "rgba(10,14,23,0.92)"; ctx.strokeStyle = it.color; ctx.lineWidth = it.bell === "triggered" ? 1.5 : 1;
        ctx.beginPath(); ctx.roundRect?.(bx, top - BELL_BOX, BELL_BOX, BELL_BOX, 5); if (!ctx.roundRect) ctx.rect(bx, top - BELL_BOX, BELL_BOX, BELL_BOX); ctx.fill(); ctx.stroke();
        if (it.bell === "triggered") { ctx.save(); ctx.shadowColor = it.color; ctx.shadowBlur = 8; ctx.stroke(); ctx.restore(); }
        drawBellIcon(ctx, x, cy, 14, it.color, it.bell === "triggered");
        if (it.bell === "triggered") { ctx.fillStyle = "#FF0055"; ctx.beginPath(); ctx.arc(bx + BELL_BOX - 2, top - BELL_BOX + 2, 3, 0, Math.PI * 2); ctx.fill(); }
      }
      if (y >= 0 && y <= H) addLabel(it.label, x + r + 3, y + 3);
    } else if (it.kind === "alertLine") {
      // SN2: đường cảnh báo kiểu TradingView — nét đứt ngang khung + thẻ chuông mép phải (bám mép khi mức ra ngoài khung nhìn).
      const y = o.y(it.price);
      if (y === null) return;
      const t = alertTagRect(W, H, y, it.text), inView = y >= 0 && y <= H;
      if (inView) {
        dash(it.triggered ? [] : [5, 4]); ctx.strokeStyle = rgbaOf(it.color, it.emphasis ? 1 : 0.75); ctx.lineWidth = it.emphasis ? 1.6 : 1;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(t.x0, y); ctx.stroke(); dash([]);
        if (it.title) {
          ctx.save(); ctx.font = "500 10px 'IBM Plex Mono', monospace"; ctx.textAlign = "right"; ctx.fillStyle = rgbaOf(it.color, 0.9);
          ctx.shadowColor = "rgba(5,8,12,0.95)"; ctx.shadowBlur = 3; ctx.fillText(it.title.slice(0, 40), t.x0 - 6, y - 4); ctx.restore();
        }
      }
      ctx.save();
      if (it.triggered || it.emphasis) { ctx.shadowColor = it.color; ctx.shadowBlur = 10; }
      ctx.beginPath(); ctx.roundRect?.(t.x0, t.y0, t.w, ALERT_TAG_H, 9); if (!ctx.roundRect) ctx.rect(t.x0, t.y0, t.w, ALERT_TAG_H);
      ctx.fillStyle = it.triggered ? it.color : "rgba(12,17,21,0.94)"; ctx.fill();
      ctx.shadowBlur = 0; ctx.strokeStyle = it.color; ctx.lineWidth = 1; ctx.stroke();
      ctx.restore();
      const ink = it.triggered ? "#0c1115" : it.color;
      drawBellIcon(ctx, t.x0 + 11, t.cy, 11, ink, false);
      ctx.save(); ctx.font = "600 10px 'IBM Plex Mono', monospace"; ctx.fillStyle = ink; ctx.textBaseline = "middle";
      ctx.fillText(it.text, t.x0 + 20, t.cy + 0.5); ctx.restore();
      if (!inView) { // mũi tên nhỏ chỉ hướng mức đang ở ngoài khung
        ctx.fillStyle = it.color; ctx.beginPath(); const up = y < 0, ax = t.x0 - 7;
        ctx.moveTo(ax - 4, t.cy + (up ? 2 : -2)); ctx.lineTo(ax + 4, t.cy + (up ? 2 : -2)); ctx.lineTo(ax, t.cy + (up ? -4 : 4)); ctx.closePath(); ctx.fill();
      }
    } else if (it.kind === "ring") {
      const x = o.x(it.t), y0 = o.y(it.price);
      if (x === null || y0 === null) return;
      const y = y0 + (it.dy ?? 0);
      dash([]); ctx.strokeStyle = it.color; ctx.lineWidth = it.width ?? 1.5;
      ctx.beginPath(); ctx.arc(x, y, Math.max(0.5, Number.isFinite(it.r) ? it.r! : 5), 0, Math.PI * 2); if (it.num) { ctx.fillStyle = "#0F1420"; ctx.fill(); } ctx.stroke();
      if (it.num) { ctx.font = "700 11px 'IBM Plex Mono', monospace"; ctx.textAlign = "center"; ctx.fillStyle = it.color; ctx.fillText(it.num, x, y + 4); ctx.textAlign = "start"; ctx.font = FONT; }
      if (y >= 0 && y <= H) addLabel(it.label, x + (it.r ?? 5) + 3, y + 3);
    } else if (it.kind === "text") {
      const x = o.x(it.t), y = o.y(it.price);
      if (x === null || y === null) return;
      let yy = y + (it.dy ?? 0);
      if (it.fit) { // điểm neo còn trong khung -> kẹp cả chữ vào khung
        if (x < 0 || x > W || y < 0 || y > H) return;
        yy = Math.min(H, Math.max(10, yy));
        addLabel(it.label, Math.max(0, Math.min(W - ctx.measureText(it.label.text).width - 4, x - 4)), yy);
        return;
      }
      // Nhãn canh phải mà chữ đầy đủ tràn mép trái thì bị lọc mất: dùng chữ ngắn.
      const label = it.align === "end" && it.label.short && x - 8 - ctx.measureText(it.label.text).width < 0 ? { ...it.label, text: it.label.short } : it.label;
      if (yy >= 0 && yy <= H) addLabel(label, label.tag ? x : it.align === "center" ? x - (ctx.measureText(label.text).width + 4) / 2 : it.align === "end" ? x - 4 - (ctx.measureText(label.text).width + 4) : x - 4, yy);
    } else if (it.kind === "cloud") {
      // Tô từng đoạn giữa hai điểm liền kề (màu theo A ≥ B), rồi viền Senkou A / B. Chỉ đoạn trong khung nhìn.
      const P = it.points.map((p) => { const x = o.xAt(it.from, p.k); const ya = o.y(p.a), yb = o.y(p.b); return x === null || ya === null || yb === null ? null : { x, ya, yb, up: p.a >= p.b }; });
      for (let i = 1; i < P.length; i++) {
        const a = P[i - 1], b = P[i];
        if (!a || !b || (a.x < -20 && b.x < -20) || (a.x > W + 20 && b.x > W + 20)) continue;
        ctx.fillStyle = a.up ? it.up : it.down;
        ctx.beginPath(); ctx.moveTo(a.x, a.ya); ctx.lineTo(b.x, b.ya); ctx.lineTo(b.x, b.yb); ctx.lineTo(a.x, a.yb); ctx.closePath(); ctx.fill();
      }
      dash([]); ctx.lineWidth = 1;
      for (const [key, color] of [["ya", it.lineA], ["yb", it.lineB]] as const) {
        ctx.strokeStyle = color; ctx.beginPath(); let started = false;
        for (const q of P) { if (!q) { started = false; continue; } if (started) ctx.lineTo(q.x, q[key]); else { ctx.moveTo(q.x, q[key]); started = true; } }
        ctx.stroke();
      }
    } else if (it.kind === "cone") {
      const x0 = o.x(it.from), y0 = o.y(it.fromPrice);
      if (x0 === null || y0 === null) return;
      const up: [number, number][] = [[x0, y0]], dn: [number, number][] = [[x0, y0]], mid: [number, number][] = [[x0, y0]];
      for (const s of it.steps) {
        const x = o.xAt(it.from, s.k), yh = o.y(s.hi), yl = o.y(s.lo), ym = o.y(s.mid);
        if (x === null || yh === null || yl === null || ym === null) continue;
        up.push([x, yh]); dn.push([x, yl]); mid.push([x, ym]);
      }
      if (up.length < 2) return;
      ctx.fillStyle = it.fill; ctx.beginPath();
      up.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      for (let i = dn.length - 1; i >= 0; i--) ctx.lineTo(dn[i][0], dn[i][1]);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = it.stroke; ctx.lineWidth = 1; dash([3, 3]);
      for (const line of [up, dn]) { ctx.beginPath(); line.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); }
      ctx.strokeStyle = it.midColor; ctx.lineWidth = 1.5; dash([]);
      ctx.beginPath(); mid.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
      for (const l of it.labels ?? []) { const x = o.xAt(it.from, l.k), y = o.y(l.price); if (x !== null && y !== null) addLabel(l.label, x + 3, y + 3); }
    } else if (it.kind === "poly") {
      // SN5-A: giữ cặp (điểm, nhãn) khi lọc điểm không chiếu được — trước đây nhãn tra theo chỉ số SAU khi lọc nên lệch một vị trí.
      const kept = it.points.map((p, k) => ({ xy: o.pt(p), label: it.nodeLabels?.[k] ?? "", dot: !!it.nodeDots?.[k] })).filter((q): q is { xy: [number, number]; label: string; dot: boolean } => q.xy !== null);
      const pts = kept.map((q) => q.xy);
      if (pts.length < 1) return;
      if (it.width !== 0) {
        dash(it.dash); ctx.strokeStyle = it.color; ctx.lineWidth = it.width ?? 1.5;
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
      }
      if (it.nodeLabels && it.nodeStyle === "halo") {
        ctx.setLineDash([]); ctx.textAlign = "center"; ctx.font = "600 10px 'IBM Plex Mono', monospace";
        ctx.lineWidth = 3; ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(6,9,15,0.9)"; ctx.fillStyle = it.color;
        pts.forEach(([x, y], i) => {
          const t = kept[i].label;
          if (!t) {
            if (kept[i].dot) { ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.stroke(); ctx.fill(); }
            return;
          }
          const prev = pts[i - 1]?.[1], next = pts[i + 1]?.[1], ref = prev ?? next ?? y, yy = y < ref ? y - 7 : y + 14;
          ctx.strokeText(t, x, yy); ctx.fillText(t, x, yy);
        });
        ctx.textAlign = "start"; ctx.font = FONT; ctx.lineJoin = "miter";
      } else if (it.nodeLabels && it.nodeStyle === "plain") {
        ctx.setLineDash([]); ctx.fillStyle = it.color; ctx.textAlign = "center";
        pts.forEach(([x, y], i) => {
          const prev = pts[i - 1]?.[1], next = pts[i + 1]?.[1], ref = prev ?? next ?? y;
          const isHigh = y < ref;                       // y canvas: nhỏ hơn = cao hơn
          ctx.fillText(kept[i].label, x, isHigh ? y - 5 : y + 11);
        });
        ctx.textAlign = "start";
      } else if (it.nodeLabels) {
        ctx.setLineDash([]);
        pts.forEach(([x, y], i) => {
          ctx.fillStyle = "#0F1420"; ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = it.color; ctx.stroke();
          ctx.fillStyle = it.color; ctx.textAlign = "center"; ctx.fillText(kept[i].label, x, y + 3); ctx.textAlign = "start";
        });
      }
      const last = pts[pts.length - 1];
      addLabel(it.label, last[0] + 10, last[1]);
    }
    ctx.setLineDash([]);
  }
}

class PaneView implements IPrimitivePaneView {
  private r: Renderer;
  constructor(owner: OverlayPrimitive, private z: "normal" | "top" = "normal") { this.r = new Renderer(owner); }
  zOrder() { return this.z; }
  renderer() { return this.r; }
}

export class OverlayPrimitive implements ISeriesPrimitive<Time> {
  scene: Scene = EMPTY_SCENE;
  /** T-238: vùng nhãn phải né ở khung hình này (nhãn Cao / Thấp, bảng HTML); chỉ hỏi khi scene bật keepClear. */
  blocks?: (ctx: CanvasRenderingContext2D, width: number) => LabelBlock[];
  redraw() { this.requestUpdate?.(); }
  /** Gọi sau mỗi lần vẽ (số nhãn đã đặt, số phần tử) — dùng cho kiểm thử/giám sát. */
  onRendered?: (labels: number, items: number, probe: { date: string; itemX: number | null; candleX: number | null } | null, hiddenLabels?: number) => void;

  /** Phần tử mẫu (có ngày bắt đầu) + toạ độ của nó và của nến cùng ngày, tính ở khung hình hiện tại. */
  probe() {
    const it = this.scene.items.find((x) => "t1" in x || "a" in x || "t" in x);
    if (!it) return null;
    const date = "t1" in it ? it.t1 : "a" in it ? it.a.t : "t" in it ? it.t : "";
    // So với nến THẬT mà phần tử neo vào (VD profile phiên neo thời điểm nến 1 phút -> nến 15m chứa thời điểm đó).
    const candleX = this.chart?.timeScale().timeToCoordinate(toTime(this.resolveDate(date))) ?? null;
    return { date, itemX: this.x(date), candleX };
  }
  private chart: IChartApi | null = null;
  private series: ISeriesApi<SeriesType> | null = null;
  private requestUpdate: (() => void) | null = null;
  private views: PaneView[];
  /** "top" (T-249): lớp hình vẽ của người dùng nằm trên mọi lớp phân tích. */
  constructor(z: "normal" | "top" = "normal") { this.views = [new PaneView(this, z)]; }
  private dates: string[] = [];

  attached(p: SeriesAttachedParameter<Time>) {
    this.chart = p.chart as IChartApi;
    this.series = p.series as ISeriesApi<SeriesType>;
    this.requestUpdate = p.requestUpdate;
  }
  detached() { this.chart = null; this.series = null; this.requestUpdate = null; }
  paneViews() { return this.views; }

  setDates(dates: string[]) { this.dates = dates; this.index = new Map(dates.map((d, i) => [d, i])); this.future = futureDates(dates); }
  /** Ngày -> vị trí nến (T-252: trước đây dò cả danh sách cho từng điểm của từng lượt vẽ, vài nét cọ là giật). */
  private index = new Map<string, number>();
  /** Toạ độ x nhớ trong MỘT khung hình: một nét vẽ nhiều lượt nhưng chỉ chiếu một lần. */
  private memo: Map<string, number | null> | null = null;
  beginFrame() { this.memo = new Map(); }
  endFrame() { this.memo = null; }
  private once(key: string, at: () => number | null): number | null {
    if (!this.memo) return at();
    let v = this.memo.get(key);
    if (v === undefined) { v = at(); this.memo.set(key, v); }
    return v;
  }
  /** Bề rộng khung giá. */
  width(): number { return this.chart?.paneSize(0).width ?? 0; }
  /** SN3: ngày tương lai sau nến cuối (theo nhịp chuỗi, bỏ ngày nghỉ) — hình vẽ có điểm neo vượt nến cuối. */
  private future: string[] = [];
  futureDates(): readonly string[] { return this.future; }
  // Only opt-in projections affect scale, and only while the last candle is in view.
  private fanRange: { from: string; minValue: number; maxValue: number } | null = null;
  autoscaleInfo(start: Logical, end: Logical) {
    const range = this.fanRange;
    if (!range || range.from !== this.dates[this.dates.length - 1]) return null;
    const ts = this.chart?.timeScale();
    const x = ts?.timeToCoordinate(toTime(range.from));
    const anchor = x == null ? null : ts?.coordinateToLogical(x);
    if (anchor == null || anchor < start || anchor > end) return null;
    return { priceRange: { minValue: range.minValue, maxValue: range.maxValue } };
  }
  setScene(scene: Scene) {
    this.scene = scene;
    this.fanRange = null;
    for (const item of scene.items) {
      if (item.kind !== "cone" || !item.fitScale || !item.steps.length) continue;
      const minValue = Math.min(...item.steps.map(s => s.lo));
      const maxValue = Math.max(...item.steps.map(s => s.hi));
      if (Number.isFinite(minValue) && Number.isFinite(maxValue)) this.fanRange = { from: item.from, minValue, maxValue };
    }
    this.requestUpdate?.();
  }

  /** Nến mà một ngày/thời điểm neo vào: chính nó nếu có nến, ngược lại nến gần nhất TRƯỚC đó (VD khung W, 15m, ngày nghỉ). */
  resolveDate(date: string): string {
    if (!this.dates.length || this.index.has(date)) return date;
    if (date < this.dates[0]) return this.dates[0];
    let lo = 0;
    let hi = this.dates.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.dates[mid] <= date) lo = mid; else hi = mid - 1; }
    return this.dates[lo];
  }

  /** Ngày -> x của nến neo (resolveDate). */
  x(date: string): number | null { return this.once(date, () => this.xNow(date)); }
  private xNow(date: string): number | null {
    if (!this.chart) return null;
    const ts = this.chart.timeScale();
    const direct = ts.timeToCoordinate(toTime(date));
    if (direct !== null) return direct;
    if (!this.dates.length) return null;
    const last = this.dates[this.dates.length - 1];
    if (date > last && this.future.length) {
      // SN3: ngày sau nến cuối -> chỉ số logic (nến cuối + k), vẫn ghim theo trục thời gian khi kéo / zoom.
      let lo = 0, hi = this.future.length - 1, k = -1;
      while (lo <= hi) { const m = (lo + hi) >> 1; if (this.future[m] <= date) { k = m; lo = m + 1; } else hi = m - 1; }
      if (k >= 0) return this.afterLast(k + 1);
    }
    return ts.timeToCoordinate(toTime(this.resolveDate(date)));
  }
  y(price: number): number | null { return this.series?.priceToCoordinate(price) ?? null; }
  /** EW-56: cột nhãn đã vẽ (kiểm thử / E2E). */
  onPivots?: (boxes: PivotBox[]) => void;
  /** Trục giá đang đảo: đỉnh nằm phía dưới màn hình. */
  inverted(): boolean { return this.series?.priceScale?.().options().invertScale === true; }
  /** Ô pixel có đè lên thân hoặc râu nến nào không. */
  coversBar(x0: number, x1: number, y0: number, y1: number): boolean {
    const ts = this.chart?.timeScale();
    if (!ts || !this.series) return false;
    const a = ts.coordinateToLogical(x0), b = ts.coordinateToLogical(x1);
    if (a === null || b === null) return false;
    for (let i = Math.max(0, Math.floor(a)); i <= Math.ceil(b); i++) {
      const d = this.series.dataByIndex?.(i) as { high?: number; low?: number; close?: number; value?: number } | null, x = ts.logicalToCoordinate(i as Logical);
      const hi = d?.high ?? d?.close ?? d?.value, lo = d?.low ?? d?.close ?? d?.value;
      if (hi == null || lo == null || x === null || x < x0 || x > x1) continue;
      const p = this.y(hi), q = this.y(lo);
      if (p !== null && q !== null && Math.min(p, q) < y1 && Math.max(p, q) > y0) return true;
    }
    return false;
  }
  /** T-257: thang % / chỉ số hoá thì chữ trên trục phải theo thang (gốc = đóng cửa nến đầu khung nhìn, như thư viện). null = thang giá. */
  scaledPrice(price: number): string | null {
    const mode = this.series?.priceScale?.().options().mode;
    if (mode !== 2 && mode !== 3) return null;
    const from = this.chart?.timeScale().getVisibleLogicalRange()?.from;
    const base = (from == null ? null : (this.series?.dataByIndex(Math.max(0, Math.ceil(from)), 1) as { close?: number } | null))?.close;
    if (!base) return null;
    const v = mode === 2 ? (price / base - 1) * 100 : (price / base) * 100;
    return mode === 2 ? `${v >= 0 ? "+" : "−"}${viPrice(Math.abs(v), 2)}%` : viPrice(v, 2);
  }
  /**
   * x của nến neo `date` dịch thêm k nến (k lẻ được; k > 0 vượt nến cuối: vùng tương lai). SN5-C: trục thời gian của thư viện là
   * HỢP thời gian mọi series, nên chỉ số logic ≠ vị trí trong danh sách nến khi có mốc khác -> trong chuỗi nến nội suy giữa toạ độ
   * THỜI GIAN của hai nến kề; ngoài chuỗi tính từ chỉ số logic thật của nến cuối (đầu).
   */
  xAt(date: string, k: number): number | null { return this.once(`${date}|${k}`, () => this.xAtNow(date, k)); }
  private xAtNow(date: string, k: number): number | null {
    if (!this.chart || !this.dates.length) return null;
    // Ngày ở vùng tương lai: đếm tiếp sau nến cuối (trước đây quy về nến cuối nên nét kéo tay bị gập lại).
    if (k && date > this.dates[this.dates.length - 1]) { const m = this.future.indexOf(date); if (m >= 0) return this.afterLast(m + 1 + k); }
    const d = this.resolveDate(date);
    const i = this.index.get(d);
    if (i === undefined) return null;
    const ts = this.chart.timeScale(), n = this.dates.length, j = i + k;
    if (j >= 0 && j <= n - 1) {
      const a = Math.floor(j), b = Math.ceil(j);
      const xa = ts.timeToCoordinate(toTime(this.dates[a])), xb = b === a ? xa : ts.timeToCoordinate(toTime(this.dates[b]));
      if (xa !== null && xb !== null) return xa + (xb - xa) * (j - a);
    }
    if (j > n - 1) return this.afterLast(j - (n - 1));
    const x0 = ts.timeToCoordinate(toTime(this.dates[0])), l0 = x0 === null ? null : ts.coordinateToLogical(x0);
    return ts.logicalToCoordinate(((l0 ?? 0) + j) as Logical) ?? null;
  }
  /** x của vị trí `m` nến sau nến cuối (m có thể lẻ), theo chỉ số logic thật của nến cuối. */
  private afterLast(m: number): number | null {
    if (!this.chart || !this.dates.length) return null;
    const ts = this.chart.timeScale(), n = this.dates.length;
    const xl = ts.timeToCoordinate(toTime(this.dates[n - 1])), ll = xl === null ? null : ts.coordinateToLogical(xl);
    // Thư viện trả 0 cho chỉ số lẻ (không phải null) -> tự nội suy giữa hai chỉ số nguyên, nếu không nét chạm nến cuối vọt về mép trái.
    const at = (j: number) => ts.logicalToCoordinate(((ll ?? n - 1) + j) as Logical) ?? null, a = Math.floor(m), xa = at(a);
    if (m === a || xa === null) return xa;
    const xb = at(a + 1);
    return xb === null ? xa : xa + (xb - xa) * (m - a);
  }
  pt(p: Pick<ScenePoint, "t" | "price"> & { f?: number }): [number, number] | null {
    const x = p.f ? this.xAt(p.t, p.f) ?? this.x(p.t) : this.x(p.t);
    const y = this.y(p.price);
    return x === null || y === null ? null : [x, y];
  }
}
