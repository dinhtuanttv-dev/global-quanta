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
export function penPasses(color: string, width: number, core = false): Pass[] {
  const [r, g, b, a] = parseColor(color), w = isWhite(r, g, b);
  const out: Pass[] = [{ color: css(6, 9, 16, 0.62 * Math.min(1, a + 0.2)), width: width + 3.5, core: false }];
  if (a >= 0.6) {
    out.push({ color: w ? "rgba(201,217,255,0.11)" : css(r, g, b, 0.14), width: width + 8, core: false }, { color: w ? "rgba(226,235,255,0.24)" : css(r, g, b, 0.28), width: width + 3.2, core: false });
    out.push({ color: w ? "rgba(226,234,250,0.9)" : css(r, g, b, a), width, core: true });
    const mix = (v: number) => v + (255 - v) * 0.72;
    out.push({ color: w ? WHITE : css(mix(r), mix(g), mix(b), 1), width: Math.max(0.9, width * 0.5), core: true });
  } else {
    out.push({ color: css(r, g, b, a), width, core: true });
    if (core) { const mix = (v: number) => v + (255 - v) * 0.72; out.push({ color: w ? "rgba(255,255,255,0.92)" : css(mix(r), mix(g), mix(b), 0.92), width: Math.max(0.7, width * 0.55), core: true }); }
  }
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
  if (it.kind === "pathx" && it.marker) { // bút dạ: hai dải trong chồng nhau, giữa sáng hơn; không viền tối để nến bên dưới vẫn rõ
    const [r, g, b] = parseColor(it.color), w = it.width ?? 14;
    return [{ ...it, lit: false, color: css(r, g, b, 0.2), width: w }, { ...it, lit: false, color: css(r, g, b, 0.26), width: w * 0.5 }];
  }
  if (it.kind === "pathx") {
    const strokes = penPasses(it.color, it.width ?? 1.5).map((p): SceneItem => ({ ...it, lit: false, color: p.color, width: p.width, fill: undefined, arrow: it.arrow && p.core }));
    return it.fill ? [{ ...it, color: "rgba(0,0,0,0)", arrow: false }, ...strokes] : strokes;
  }
  if (it.kind === "segment") return penPasses(it.color, it.width ?? 1.5).map((p) => ({ ...it, lit: false, color: p.color, width: p.width, arrow: it.arrow && p.core }));
  if (it.kind === "ray" || it.kind === "hline" || it.kind === "vline" || it.kind === "cycle")
    return penPasses(it.color, it.width ?? (it.kind === "ray" ? 1.5 : 1), it.core).map((p) => ({ ...it, lit: false, color: p.color, width: p.width }) as SceneItem);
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
export interface TagRect { x: number; y: number; w: number; h: number }
const LINE_H = 16;
/** Chỗ đặt chữ (hàm thuần): null = điểm neo đã ra khỏi khung. `cy` = giữa khối chữ; `lines` = số dòng; `groupW` = bề rộng chữ dài nhất của nhóm. */
export function tagBox(it: Pick<Tag, "dx" | "dy" | "align" | "side">, x: number | null, y: number | null, textW: number, W: number, H: number, lines = 1, groupW = textW): { x: number; cy: number; w: number } | null {
  if (x === null || y === null || y < 0 || y > H) return null;
  const w = textW + 10, half = 10 + ((lines - 1) * LINE_H) / 2;
  if (it.side === "out") { // mức Fibonacci: bên trái đường, hết chỗ thì vào trong, ngay trên đường; cả nhóm cùng một bên
    if (x > W) return null;
    return x - groupW - 12 >= 2 ? { x: x - w - 2, cy: y, w } : { x: Math.max(2, x + 2), cy: Math.max(9, y - 9), w };
  }
  if (x < 0 || x > W) return null;
  const x0 = x + (it.dx ?? 0) - (it.align === "center" ? w / 2 : it.align === "end" ? w : 0);
  // Khối nhiều dòng: dy tính tới dòng gần điểm neo nhất, các dòng còn lại xếp ra phía ngoài.
  const dy = it.dy ?? 0, cy = y + dy + (dy < 0 ? -1 : 1) * (half - 10);
  return { x: Math.max(2, Math.min(W - w - 2, x0)), cy: Math.max(half, Math.min(H - half, cy)), w };
}
/** Câu dài hơn khung thì xuống dòng ở dấu " · " (điện thoại). */
export function wrapTag(text: string, maxW: number, measure: (t: string) => number): string[] {
  if (measure(text) <= maxW) return [text];
  const out: string[] = [];
  for (const part of text.split(" · ")) {
    const last = out[out.length - 1];
    if (last !== undefined && measure(`${last} · ${part}`) <= maxW) out[out.length - 1] = `${last} · ${part}`; else out.push(part);
  }
  return out;
}
/** `taken` = các khối chữ đã vẽ trong khung hình này (nhãn `yields` đè lên thì ẩn). */
export function drawTag2(ctx: CanvasRenderingContext2D, it: Tag, x: number | null, y: number | null, W: number, H: number, taken: TagRect[] = []): void {
  const font = (bold?: boolean) => { ctx.font = `${bold ? 600 : 500} ${TAG_FONT}`; }, size = (t: string) => ctx.measureText(t).width;
  font(true);
  const widest = it.widest ? size(it.widest) : undefined; // luôn đo bằng chữ đậm: mọi nhãn của nhóm ra cùng một số
  font(it.bold);
  const lines = wrapTag(it.text, W - 14, size), main = Math.max(...lines.map(size));
  font(false);
  const subs = it.sub ? wrapTag(it.sub, W - 14, size) : [], n = lines.length + subs.length, textW = Math.max(main, ...subs.map(size)), b = tagBox(it, x, y, textW, W, H, n, widest ?? textW);
  if (!b) return;
  const h = 20 + (n - 1) * LINE_H, top = b.cy - h / 2, inset = it.plate === false ? 3.5 : 1.5, rect = { x: b.x, y: top + inset, w: b.w, h: h - 2 * inset };
  if (it.yields && taken.some((q) => q.x < rect.x + rect.w && rect.x < q.x + q.w && q.y < rect.y + rect.h && rect.y < q.y + q.h)) return;
  taken.push(rect);
  ctx.setLineDash([]);
  if (it.plate !== false) {
    ctx.fillStyle = PLATE; ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(b.x, top, b.w, h, 4); else ctx.rect(b.x, top, b.w, h);
    ctx.fill();
  }
  [...lines, ...subs].forEach((t, i) => {
    const sub = i >= lines.length, tx = b.x + 5 + (it.align === "center" && n > 1 ? (b.w - 10 - (sub ? size(t) : (font(it.bold), size(t)))) / 2 : 0), ty = top + 14 + i * LINE_H;
    font(sub ? false : it.bold);
    if (it.plate === false) { ctx.strokeStyle = "rgba(11,15,23,0.95)"; ctx.lineWidth = 3; ctx.lineJoin = "round"; ctx.strokeText(t, tx, ty); ctx.lineJoin = "miter"; }
    ctx.fillStyle = sub ? WHITE : it.color; ctx.fillText(t, tx, ty);
  });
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
