// T-222 — dáng Thần đèn khi bay, làm hoàn toàn bằng KHÓI (Canvas 2D). Dáng được tô một lần lên canvas nhỏ ẩn rồi lấy mẫu thành ~2000 đốm khói:
// khói tuôn khỏi miệng đèn, vừa bay vừa tụ thành thân. Cuối đường bay các đốm chuyển sang đúng dáng bodyCloud, đúng cỡ, đúng chỗ của Thần đèn trong bảng
// nên hai hình nhập làm một. Màu = màu khói trong bảng (độ rộng thị trường: vàng cân bằng, đỏ cam bên giảm, xanh bên tăng; xám khi mất dữ liệu), không phải tín hiệu mua bán.
import { clamp01, geniePath, mix, smooth, type Pose, type Pt, type Rect } from "../core/flight";
import { bodyCloud, sceneGeom } from "./scene";

const TAU = Math.PI * 2, N = 2000, TONES = 6;
export interface Tint { hue: number; grey: boolean }
/** detail 1 = đủ đốm; < 0,9 bỏ một nửa; < 0,5 còn một phần ba (máy yếu, tụt khung hình). */
export interface GenieLook { t: number; tint: Tint; scale: number; lookX: number; home: { center: Pt; scale: number } | null; detail: number }

/** Chỗ và cỡ của Thần đèn trong bảng, theo đúng hình học của cảnh khói. */
export function panelBody(scene: Rect): { center: Pt; scale: number } {
  const g = sceneGeom(scene.width, scene.height);
  return { center: { x: scene.left + g.cx, y: scene.top + g.bodyCy }, scale: g.bodyScale };
}
const rand = (i: number, k: number) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };

/** Tô dáng Thần đèn (1 đơn vị = chiều cao nửa thân, eo ở y = 0). k = 0 dang tay đón, 1 khoanh tay. */
function paintFigure(c: CanvasRenderingContext2D, k: number, { hue: h, grey }: Tint) {
  const tone = (d: number, s: number, l: number) => `hsl(${h + d},${grey ? 0 : s}%,${l}%)`, dark = tone(-14, 80, 27), light = tone(8, 100, 82);
  const skin = c.createLinearGradient(0, -1, 0, 0.12); skin.addColorStop(0, tone(6, 98, 74)); skin.addColorStop(0.45, tone(0, 92, 58)); skin.addColorStop(1, tone(-8, 88, 42));
  c.lineJoin = c.lineCap = "round";
  const arm = (sg: number) => {
    const ex = sg * mix(0.62, 0.46, k), ey = mix(-0.3, -0.12, k), hx = sg * mix(0.8, -0.16, k), hy = mix(-0.74, sg > 0 ? -0.12 : -0.27, k);
    const path = () => { c.beginPath(); c.moveTo(sg * 0.3, -0.42); c.quadraticCurveTo(sg * 0.5, -0.36, ex, ey); c.quadraticCurveTo(mix(ex, hx, 0.6) + sg * 0.05, mix(ey, hy, 0.5), hx, hy); };
    c.strokeStyle = dark; c.lineWidth = mix(0.19, 0.185, k); path(); c.stroke(); c.strokeStyle = k < 0.5 ? skin : tone(4, 96, 68); c.lineWidth = mix(0.145, 0.105, k); path(); c.stroke();
    c.strokeStyle = light; c.lineWidth = 0.025; c.beginPath(); c.moveTo(mix(ex, hx, 0.72) - 0.05, mix(ey, hy, 0.72)); c.lineTo(mix(ex, hx, 0.72) + 0.05, mix(ey, hy, 0.72)); c.stroke();
    c.fillStyle = tone(6, 98, 78); c.beginPath(); c.arc(hx, hy, mix(0.08, 0.065, k), 0, TAU); c.fill();
    if (k < 0.5) { c.strokeStyle = tone(6, 98, 76); c.lineWidth = 0.042; for (let f = -1; f <= 1; f++) { const a = -Math.PI / 2 + sg * 0.25 + f * 0.42; c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + Math.cos(a) * 0.15, hy + Math.sin(a) * 0.15); c.stroke(); } }
  };
  if (k < 0.5) { arm(1); arm(-1); }
  c.fillStyle = skin; c.beginPath(); c.moveTo(-0.1, -0.55); c.bezierCurveTo(-0.2, -0.53, -0.4, -0.53, -0.41, -0.38); c.bezierCurveTo(-0.38, -0.2, -0.2, -0.1, -0.14, 0.08);
  c.lineTo(0.14, 0.08); c.bezierCurveTo(0.2, -0.1, 0.38, -0.2, 0.41, -0.38); c.bezierCurveTo(0.4, -0.53, 0.2, -0.53, 0.1, -0.55); c.closePath(); c.fill();
  c.strokeStyle = light; c.lineWidth = 0.022; c.stroke();
  c.strokeStyle = dark; c.lineWidth = 0.028; c.beginPath(); c.moveTo(0.02, -0.5); c.quadraticCurveTo(0.17, -0.42, 0.19, -0.3); c.quadraticCurveTo(0.16, -0.12, 0.09, 0.03); c.stroke();
  if (k >= 0.5) { arm(1); arm(-1); }
  const hy = -0.79, flame = (s: number, fill: string) => {
    c.fillStyle = fill; c.beginPath(); c.moveTo(-0.17 * s, hy - 0.02); c.bezierCurveTo(-0.27 * s, hy - 0.2, -0.13 * s, hy - 0.24 * s, -0.13 * s, hy - 0.38 * s); c.bezierCurveTo(-0.05 * s, hy - 0.3 * s, -0.03, hy - 0.4 * s, 0.03, hy - 0.56 * s);
    c.bezierCurveTo(0.11 * s, hy - 0.42 * s, 0.09 * s, hy - 0.32 * s, 0.16 * s, hy - 0.34 * s); c.bezierCurveTo(0.17 * s, hy - 0.22, 0.27 * s, hy - 0.16, 0.17 * s, hy - 0.02); c.closePath(); c.fill();
  };
  flame(1.08, tone(-16, 95, 48)); flame(0.86, tone(0, 98, 62)); flame(0.6, tone(10, 100, 86));
  c.fillStyle = dark; c.beginPath(); c.ellipse(0, -0.58, 0.115, 0.07, 0, 0, TAU); c.fill(); c.fillStyle = tone(-4, 90, 52); c.fillRect(-0.07, -0.68, 0.14, 0.1);
  c.fillStyle = tone(5, 96, 71); c.beginPath(); c.ellipse(0, hy, 0.172, 0.2, 0, 0, TAU); c.fill(); c.strokeStyle = dark; c.lineWidth = 0.016; c.stroke();
  c.strokeStyle = light; c.lineWidth = 0.03; c.beginPath(); c.moveTo(-0.115, -0.53); c.quadraticCurveTo(0, -0.46, 0.115, -0.53); c.stroke();
}

interface Dot { x: number; y: number; tone: number }
interface Kit { key: string; open: Dot[]; fold: Dot[]; blurOpen: HTMLCanvasElement; blurFold: HTMLCanvasElement; puffs: HTMLCanvasElement[] }
const PX = 110, BOX = { x: -1.05, y: -1.45, w: 2.1, h: 1.6 };
/** Xếp điểm theo hàng rồi theo cột: đốm thứ i của dáng này nằm gần đốm thứ i của dáng kia, nên đổi dáng là khói trôi nhẹ, không chạy loạn. */
function rowSort<T extends { x: number; y: number }>(pts: T[], rows = 44): T[] {
  const s = [...pts].sort((a, b) => a.y - b.y), n = Math.ceil(s.length / rows), out: T[] = [];
  for (let i = 0; i < s.length; i += n) out.push(...s.slice(i, i + n).sort((a, b) => a.x - b.x));
  return out;
}
const cloud = rowSort(bodyCloud(N, 11).map(([x, y]) => ({ x, y })));
let kit: Kit | null = null;

function figure(k: number, tint: Tint): { dots: Dot[]; blur: HTMLCanvasElement } | null {
  const cv = document.createElement("canvas"); cv.width = Math.round(BOX.w * PX); cv.height = Math.round(BOX.h * PX);
  const c = cv.getContext("2d", { willReadFrequently: true }); if (!c) return null;
  c.scale(PX, PX); c.translate(-BOX.x, -BOX.y); paintFigure(c, k, tint);
  const { data } = c.getImageData(0, 0, cv.width, cv.height), dots: Dot[] = [];
  for (let i = 0; dots.length < N && i < N * 40; i++) {
    const x = Math.floor(rand(i, 41) * cv.width), y = Math.floor(rand(i, 42) * cv.height), o = (y * cv.width + x) * 4; if (data[o + 3] < 128) continue;
    const lum = (Math.max(data[o], data[o + 1], data[o + 2]) * 0.5 + (data[o] + data[o + 1] + data[o + 2]) / 6) / 255;
    dots.push({ x: BOX.x + x / PX, y: BOX.y + y / PX, tone: Math.max(0, Math.min(TONES - 1, Math.floor((lum - 0.3) * 1.5 * TONES))) });
  }
  const blur = document.createElement("canvas"); blur.width = Math.round(cv.width / 5); blur.height = Math.round(cv.height / 5); const b = blur.getContext("2d");
  if (b) { b.imageSmoothingQuality = "high"; b.drawImage(cv, 0, 0, blur.width, blur.height); }
  return { dots: rowSort(dots), blur };
}
/** Bộ đốm khói cho một màu, dùng chung mọi khung. Gọi trước khi cất cánh để lúc bay không phải dựng. Không có canvas -> null. */
export function smokeKit(tint: Tint): Kit | null {
  const key = tint.grey ? "grey" : String(Math.round(tint.hue)); if (kit?.key === key) return kit;
  const open = figure(0, tint), fold = figure(1, tint); if (!open || !fold) return null;
  const puffs = Array.from({ length: TONES }, (_, i) => {
    const cv = document.createElement("canvas"); cv.width = cv.height = 32; const c = cv.getContext("2d"), k = i / (TONES - 1), col = `hsla(${tint.hue - 14 + 24 * k},${tint.grey ? 0 : 88 + 10 * k}%,${Math.round(24 + 66 * Math.pow(k, 1.1))}%,`;
    if (c) { const g = c.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, `${col}1)`); g.addColorStop(0.35, `${col}0.55)`); g.addColorStop(1, `${col}0)`); c.fillStyle = g; c.fillRect(0, 0, 32, 32); }
    return cv;
  });
  return (kit = { key, open: open.dots, fold: fold.dots, blurOpen: open.blur, blurFold: fold.blur, puffs });
}

/** L.scale = chiều cao nửa thân khi bay (px), như bản trước. */
export function drawFlyingGenie(c: CanvasRenderingContext2D, from: Pt, hover: Pt, pose: Pose, L: GenieLook) {
  if (pose.genie <= 0.01) return;
  const K = smokeKit(L.tint); if (!K) return;
  const t = L.t, S = L.scale * pose.size, land = L.home ? smooth(0.3, 1, pose.tailFrom) : 0, step = L.detail < 0.5 ? 3 : L.detail < 0.9 ? 2 : 1;
  const w = geniePath(from, hover, pose.travel), back = geniePath(from, hover, Math.max(0, pose.travel - 0.03)), wy = w.y + Math.sin(t * 1.7) * S * 0.03 * pose.travel;
  const tilt = Math.max(-0.5, Math.min(0.5, (w.x - back.x) * 0.02)) * (1 - pose.arms), ct = Math.cos(tilt), st = Math.sin(tilt), big = S / 170;
  const formed = smooth(0.5, 0.95, pose.travel);
  c.save();

  // Dải khói từ miệng đèn lên eo: cụm trôi dọc đường bay, mảnh ở đèn, nở dần khi lên cao rồi thu vào eo.
  const k0 = pose.travel * pose.tailFrom, span = pose.travel - k0; c.globalCompositeOperation = "lighter";
  if (span > 0.01) for (let i = 0; i < 480 / step; i++) {
    const s = (rand(i, 5) + t * (0.3 + 0.3 * rand(i, 6))) % 1, p = geniePath(from, hover, k0 + span * s), wide = S * (0.02 + 0.2 * Math.pow(s, 1.2) * (1 - 0.35 * smooth(0.8, 1, s)));
    const wob = Math.sin(s * 9 - t * 4.2) * Math.sin(Math.PI * s) * S * 0.08, side = (rand(i, 7) + rand(i, 9) - 1) * wide, z = 5 + S * 0.22 * s * (0.35 + 0.65 * rand(i, 8));
    c.globalAlpha = pose.genie * smooth(0, 0.05, s) * (0.1 + 0.2 * (1 - s)) * smooth(0, 0.2, span) * Math.min(1, 0.25 + span) * (1 - land);
    c.drawImage(K.puffs[i % 6 ? 2 + (i % 2) : 5], p.x + wob + side - z / 2, p.y + side * 0.25 - z / 2, z, z);
  }
  // Quầng sáng sau lưng, rồi khối khói mềm (dáng làm nhoè) cho thân đầy đặn.
  const halo = S * 2.3, hx = w.x, hy2 = wy - 0.5 * S; c.globalAlpha = 0.2 * pose.genie * formed * (1 - land); c.drawImage(K.puffs[2], hx - halo / 2, hy2 - halo / 2, halo, halo);
  c.globalCompositeOperation = "source-over";
  if (formed > 0.02 && land < 1) {
    c.save(); c.translate(w.x, wy); c.rotate(tilt); c.scale(S, S); c.imageSmoothingQuality = "high";
    const a = 0.72 * pose.genie * formed * (1 - smooth(0, 0.4, land));
    c.globalAlpha = a * (1 - smooth(0, 0.4, pose.arms)); c.drawImage(K.blurOpen, BOX.x, BOX.y, BOX.w, BOX.h); c.globalAlpha = a * smooth(0.6, 1, pose.arms); c.drawImage(K.blurFold, BOX.x, BOX.y, BOX.w, BOX.h); c.restore();
  }

  // Đốm khói: đi sau đầu một chút, lượn quanh đường bay rồi tụ vào đúng chỗ; dang tay → khoanh tay → dáng trong bảng.
  const zBase = Math.max(3.4, 8.2 * Math.sqrt(big)) * (0.75 + 0.25 * step), home = L.home;
  for (let i = 0; i < N; i += step) {
    const A = K.open[i], B = K.fold[i]; if (!A || !B) continue;
    const r1 = rand(i, 1), r2 = rand(i, 2), r3 = rand(i, 3), a = r2 * TAU, lag = 0.55 * clamp01((A.y + 1.4) / 1.5) + 0.45 * r1, u = clamp01(pose.travel * 1.6 - lag * 0.4); if (u <= 0) continue;
    const f = smooth(0.1, 0.85, u), rise = clamp01((-A.y - 0.95) / 0.4), jx = (Math.sin(t * 0.8 + a) * 0.012 + Math.sin(t * 6 + A.y * 9) * 0.03 * rise), jy = Math.cos(t * 0.9 + a) * 0.012;
    const lx = mix(A.x, B.x, pose.arms) + jx, ly = mix(A.y, B.y, pose.arms) + jy;
    let x = w.x + (lx * ct - ly * st) * S, y = wy + (lx * st + ly * ct) * S;
    if (f < 1) { const p = geniePath(from, hover, pose.travel * mix(0.35, 1, u)), q = (1 - f) * (8 + S * 0.4) * (0.3 + r3) * smooth(0, 0.3, u), b = a + u * 5 + t * 1.6; x = mix(p.x, x, f) + Math.cos(b) * q; y = mix(p.y, y, f) + Math.sin(b) * q * 0.7; }
    let z = zBase * (0.7 + 0.6 * r3) * (1 + 1.4 * (1 - f)), al = mix(0.3, 0.62, f);
    if (land > 0 && home) { const h = cloud[i % cloud.length], e = smooth(0, 1, clamp01(land * 1.5 - r1 * 0.5)); x = mix(x, home.center.x + h.x * home.scale, e); y = mix(y, home.center.y + h.y * home.scale, e); z = mix(z, 5.5, e); al = mix(al, 0.34, e); }
    c.globalAlpha = pose.genie * smooth(0, 0.12, u) * al * (0.9 + 0.1 * Math.sin(t * 5 + a * 3)); c.drawImage(K.puffs[pose.arms < 0.5 ? A.tone : B.tone], x - z / 2, y - z / 2, z, z);
  }
  const fa = pose.genie * smooth(0.55, 0.95, formed) * (1 - smooth(0.1, 0.6, land));
  if (fa > 0.01) { c.translate(w.x, wy); c.rotate(tilt); c.scale(S, S); drawFace(c, fa, L); }
  c.restore();
}

/** Mặt: mắt nhìn theo hướng bay, mày, nụ cười, ngọc trán, khuy sáng. */
function drawFace(c: CanvasRenderingContext2D, a: number, L: GenieLook) {
  const hy = -0.79, ink = `hsl(${L.tint.hue - 18},${L.tint.grey ? 0 : 75}%,16%)`, blink = L.t % 4.2 < 0.12 ? 0.12 : 1, look = L.lookX * 0.016;
  c.globalAlpha = a; c.lineCap = "round"; c.strokeStyle = ink;
  for (const sg of [-1, 1]) {
    c.fillStyle = "rgb(255,253,242)"; c.beginPath(); c.ellipse(sg * 0.072, hy + 0.005, 0.042, 0.035 * blink, sg * -0.12, 0, TAU); c.fill();
    if (blink === 1) { c.fillStyle = ink; c.beginPath(); c.arc(sg * 0.072 + look, hy + 0.008, 0.022, 0, TAU); c.fill(); c.fillStyle = "#fff"; c.beginPath(); c.arc(sg * 0.072 + look + 0.008, hy, 0.007, 0, TAU); c.fill(); }
    c.lineWidth = 0.02; c.beginPath(); c.moveTo(sg * 0.03, hy - 0.055); c.quadraticCurveTo(sg * 0.075, hy - 0.092, sg * 0.125, hy - 0.056); c.stroke();
  }
  c.lineWidth = 0.018; c.beginPath(); c.moveTo(-0.055, hy + 0.088); c.quadraticCurveTo(0.005, hy + 0.137, 0.065, hy + 0.08); c.stroke();
  c.fillStyle = "rgb(255,253,240)"; c.beginPath(); c.moveTo(0, hy - 0.155); c.lineTo(0.019, hy - 0.125); c.lineTo(0, hy - 0.095); c.lineTo(-0.019, hy - 0.125); c.closePath(); c.fill();
}
