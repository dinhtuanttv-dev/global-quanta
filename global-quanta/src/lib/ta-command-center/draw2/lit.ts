// T-249 — NÉT TRẮNG SÁNG Ở TÂM: mỗi nét = viền tối (tách khỏi nến) + hai quầng mờ + thân trắng dịu + lõi trắng tinh. Không có viền tối thì
// trắng trên nến xanh chỉ có độ tương phản 1,9 (có viền: 6,5). Màu khác trắng cũng đi qua đường này: quầng và thân theo màu, lõi vẫn sáng.
import type { SceneItem } from "../chart/scene";

export const WHITE = "#ffffff";
const CASING = "rgba(6,9,16,0.62)";
const PLATE = "rgba(11,15,23,0.85)";
const TAG_FONT = "12px 'IBM Plex Sans', system-ui, sans-serif";

/** Màu bất kỳ (#rrggbb hoặc rgba) -> [r, g, b, a]. */
export function parseColor(c: string): [number, number, number, number] {
  const h = /^#([0-9a-f]{6})$/i.exec(c);
  if (h) { const n = parseInt(h[1], 16); return [n >> 16, (n >> 8) & 255, n & 255, 1]; }
  const m = /^rgba?\(([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+))?\)$/.exec(c);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])] : [255, 255, 255, 1];
}
const css = (r: number, g: number, b: number, a: number) => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${Math.round(a * 1000) / 1000})`;
const isWhite = (r: number, g: number, b: number) => r > 246 && g > 246 && b > 246;

export interface Pass { color: string; width: number; core: boolean }
/** Các lượt vẽ của một nét, từ ngoài vào trong. Nét mờ (độ đục < 0,6: đường phụ, đường giữa) không có quầng và lõi để không tranh với nét chính. */
export function penPasses(color: string, width: number): Pass[] {
  const [r, g, b, a] = parseColor(color), w = isWhite(r, g, b);
  const out: Pass[] = [{ color: css(6, 9, 16, 0.62 * Math.min(1, a + 0.2)), width: width + 3.5, core: false }];
  if (a >= 0.6) {
    out.push({ color: w ? "rgba(201,217,255,0.11)" : css(r, g, b, 0.14), width: width + 8, core: false }, { color: w ? "rgba(226,235,255,0.24)" : css(r, g, b, 0.28), width: width + 3.2, core: false });
    out.push({ color: w ? "rgba(226,234,250,0.9)" : css(r, g, b, a), width, core: true });
    const mix = (v: number) => v + (255 - v) * 0.72;
    out.push({ color: w ? WHITE : css(mix(r), mix(g), mix(b), 1), width: Math.max(0.9, width * 0.5), core: true });
  } else out.push({ color: css(r, g, b, a), width, core: true });
  return out;
}

/** Tách một phần tử `lit` thành các lượt vẽ thường: nền (sáng ở tâm) trước, rồi các lượt nét từ ngoài vào trong, chữ của điểm sau cùng. */
export function litPasses(it: SceneItem): SceneItem[] {
  if (it.kind === "zone") {
    const { stroke, ...fill } = it;
    return [fill, ...(stroke ? penPasses(stroke, it.width ?? 1).map((p): SceneItem => ({ ...it, lit: false, fill: "rgba(0,0,0,0)", stroke: p.color, width: p.width })) : [])];
  }
  if (it.kind === "poly") {
    const lines = it.width === 0 ? [] : penPasses(it.color, it.width ?? 1.5).map((p): SceneItem => ({ ...it, lit: false, color: p.color, width: p.width, nodeLabels: undefined }));
    return it.nodeLabels ? [...lines, { ...it, lit: false, width: 0 }] : lines;
  }
  if (it.kind === "pathx") {
    const strokes = penPasses(it.color, it.width ?? 1.5).map((p): SceneItem => ({ ...it, lit: false, color: p.color, width: p.width, fill: undefined, arrow: it.arrow && p.core }));
    return it.fill ? [{ ...it, color: "rgba(0,0,0,0)", arrow: false }, ...strokes] : strokes;
  }
  if (it.kind === "segment") return penPasses(it.color, it.width ?? 1.5).map((p) => ({ ...it, lit: false, color: p.color, width: p.width, arrow: it.arrow && p.core }));
  if (it.kind === "ray" || it.kind === "hline" || it.kind === "vline" || it.kind === "cycle")
    return penPasses(it.color, it.width ?? (it.kind === "ray" ? 1.5 : 1)).map((p) => ({ ...it, lit: false, color: p.color, width: p.width }) as SceneItem);
  return [it];
}

/** Nền hình: sáng nhất ở tâm, nhạt dần ra mép. */
export function softFill(ctx: CanvasRenderingContext2D, fill: string, x: number, y: number, w: number, h: number): string | CanvasGradient {
  const [r, g, b, a] = parseColor(fill);
  if (!a || !ctx.createRadialGradient) return fill;
  const G = ctx.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, Math.max(8, Math.hypot(w, h) / 2));
  if (!G) return fill;
  G.addColorStop(0, css(r, g, b, Math.min(1, a * 1.25))); G.addColorStop(1, css(r, g, b, a * 0.35));
  return G;
}

/** Nền của đa giác / đường khép kín: tâm sáng đặt ở giữa hộp bao. */
export function softFillOf(ctx: CanvasRenderingContext2D, fill: string, pts: readonly (readonly [number, number])[]): string | CanvasGradient {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return softFill(ctx, fill, x0, y0, x1 - x0, y1 - y0);
}

type Tag = Extract<SceneItem, { kind: "tag" }>;
/** Chỗ đặt chữ (hàm thuần): null = điểm neo đã ra khỏi khung. `cy` = giữa chữ. */
export function tagBox(it: Pick<Tag, "dx" | "dy" | "align" | "side">, x: number | null, y: number | null, textW: number, W: number, H: number): { x: number; cy: number; w: number } | null {
  if (x === null || y === null || y < 0 || y > H) return null;
  const w = textW + 10;
  if (it.side === "out") { // mức Fibonacci: bên trái đường, hết chỗ thì vào trong, ngay trên đường
    if (x > W) return null;
    return x - w - 2 >= 2 ? { x: x - w - 2, cy: y, w } : { x: Math.max(2, x + 2), cy: Math.max(9, y - 9), w };
  }
  if (x < 0 || x > W) return null;
  const x0 = x + (it.dx ?? 0) - (it.align === "center" ? w / 2 : it.align === "end" ? w : 0);
  return { x: Math.max(2, Math.min(W - w - 2, x0)), cy: Math.max(10, Math.min(H - 10, y + (it.dy ?? 0))), w };
}
export function drawTag2(ctx: CanvasRenderingContext2D, it: Tag, x: number | null, y: number | null, W: number, H: number): void {
  ctx.font = `${it.bold ? 600 : 500} ${TAG_FONT}`;
  const b = tagBox(it, x, y, ctx.measureText(it.text).width, W, H);
  if (!b) return;
  ctx.setLineDash([]);
  if (it.plate !== false) {
    ctx.fillStyle = PLATE; ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(b.x, b.cy - 10, b.w, 20, 4); else ctx.rect(b.x, b.cy - 10, b.w, 20);
    ctx.fill();
  } else { ctx.strokeStyle = "rgba(11,15,23,0.95)"; ctx.lineWidth = 3; ctx.lineJoin = "round"; ctx.strokeText(it.text, b.x + 5, b.cy + 4); ctx.lineJoin = "miter"; }
  ctx.fillStyle = it.color; ctx.fillText(it.text, b.x + 5, b.cy + 4);
}

/** Điểm kéo: chấm trắng có viền tối, quầng sáng khi đang rê đúng điểm đó. */
export function drawKnob(ctx: CanvasRenderingContext2D, x: number, y: number, it: Extract<SceneItem, { kind: "knob" }>): void {
  const r = it.hot ? 6 : it.ghost ? 4 : 5;
  ctx.setLineDash([]);
  if (it.hot) { ctx.fillStyle = "rgba(226,235,255,0.28)"; ctx.beginPath(); ctx.arc(x, y, r + 5, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = CASING; ctx.beginPath(); ctx.arc(x, y, r + 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#0b0f17"; ctx.strokeStyle = it.color; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, r - 1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (!it.ghost) { ctx.fillStyle = it.color; ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fill(); }
}
export function drawAim(ctx: CanvasRenderingContext2D, x: number, y: number, it: Extract<SceneItem, { kind: "aim" }>, W: number, H: number): void {
  if (it.cross) {
    ctx.setLineDash([4, 4]); ctx.strokeStyle = "rgba(226,234,250,0.6)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.strokeStyle = CASING; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, it.snapped ? 7 : 4, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = WHITE; ctx.lineWidth = it.snapped ? 2 : 1.5; ctx.beginPath(); ctx.arc(x, y, it.snapped ? 7 : 4, 0, Math.PI * 2); ctx.stroke();
}
