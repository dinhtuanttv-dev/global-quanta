// T-229 F2 — bản vẽ Thần đèn DÙNG CHUNG cho đường bay (flightSmoke.ts, T-222) và Thần đèn trong bảng (F3+, docs/than-den/15).
// Toạ độ: 1 đơn vị = chiều cao nửa thân, eo ở y = 0, đầu ở y = −0,79. Canvas 2D, không DOM khác.
// paintFigure / drawFace là đúng bản vẽ của đường bay trước F2 (cùng lệnh vẽ, cùng thứ tự); drawPosedFigure dùng cùng các mảnh đó,
// chỉ khác là tay và nét mặt lấy từ Pose (core/figure.ts). Màu = màu khói (Tint), không phải tín hiệu mua bán.
import { mix, type Tint } from "../core/flight";
import type { FigureStyle, Pose } from "../core/figure";

const TAU = Math.PI * 2;
export const HEAD_Y = -0.79;

export type Tone = (d: number, s: number, l: number) => string;
export function toneOf({ hue: h, grey }: Tint): Tone { return (d, s, l) => `hsl(${h + d},${grey ? 0 : s}%,${l}%)`; }

/** Tay: khuỷu (ex, ey), bàn tay (hx, hy). */
export interface ArmPose { ex: number; ey: number; hx: number; hy: number }
/** Nét tay: bề rộng viền, bề rộng thịt, bán kính bàn tay, có xoè ngón không, màu thịt. */
interface ArmInk { outer: number; inner: number; handR: number; fingers: boolean; skin: string | CanvasGradient }

interface Inks { tone: Tone; dark: string; light: string; skin: CanvasGradient }
function inks(c: CanvasRenderingContext2D, tint: Tint): Inks {
  const tone = toneOf(tint), dark = tone(-14, 80, 27), light = tone(8, 100, 82);
  const skin = c.createLinearGradient(0, -1, 0, 0.12); skin.addColorStop(0, tone(6, 98, 74)); skin.addColorStop(0.45, tone(0, 92, 58)); skin.addColorStop(1, tone(-8, 88, 42));
  return { tone, dark, light, skin };
}

function drawArm(c: CanvasRenderingContext2D, sg: number, a: ArmPose, w: ArmInk, I: Inks) {
  const { ex, ey, hx, hy } = a;
  const path = () => { c.beginPath(); c.moveTo(sg * 0.3, -0.42); c.quadraticCurveTo(sg * 0.5, -0.36, ex, ey); c.quadraticCurveTo(mix(ex, hx, 0.6) + sg * 0.05, mix(ey, hy, 0.5), hx, hy); };
  c.strokeStyle = I.dark; c.lineWidth = w.outer; path(); c.stroke(); c.strokeStyle = w.skin; c.lineWidth = w.inner; path(); c.stroke();
  c.strokeStyle = I.light; c.lineWidth = 0.025; c.beginPath(); c.moveTo(mix(ex, hx, 0.72) - 0.05, mix(ey, hy, 0.72)); c.lineTo(mix(ex, hx, 0.72) + 0.05, mix(ey, hy, 0.72)); c.stroke();
  c.fillStyle = I.tone(6, 98, 78); c.beginPath(); c.arc(hx, hy, w.handR, 0, TAU); c.fill();
  if (w.fingers) { c.strokeStyle = I.tone(6, 98, 76); c.lineWidth = 0.042; for (let f = -1; f <= 1; f++) { const a2 = -Math.PI / 2 + sg * 0.25 + f * 0.42; c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + Math.cos(a2) * 0.15, hy + Math.sin(a2) * 0.15); c.stroke(); } }
}

function torsoPath(c: CanvasRenderingContext2D) {
  c.beginPath(); c.moveTo(-0.1, -0.55); c.bezierCurveTo(-0.2, -0.53, -0.4, -0.53, -0.41, -0.38); c.bezierCurveTo(-0.38, -0.2, -0.2, -0.1, -0.14, 0.08);
  c.lineTo(0.14, 0.08); c.bezierCurveTo(0.2, -0.1, 0.38, -0.2, 0.41, -0.38); c.bezierCurveTo(0.4, -0.53, 0.2, -0.53, 0.1, -0.55); c.closePath();
}
function drawTorso(c: CanvasRenderingContext2D, I: Inks) {
  c.fillStyle = I.skin; torsoPath(c); c.fill();
  c.strokeStyle = I.light; c.lineWidth = 0.022; c.stroke();
  c.strokeStyle = I.dark; c.lineWidth = 0.028; c.beginPath(); c.moveTo(0.02, -0.5); c.quadraticCurveTo(0.17, -0.42, 0.19, -0.3); c.quadraticCurveTo(0.16, -0.12, 0.09, 0.03); c.stroke();
}

/** Ngọn lửa tóc + cổ + đầu. fl = độ cao lửa (1 = đứng yên như đường bay). headLine = bề rộng viền đầu. */
function drawHead(c: CanvasRenderingContext2D, I: Inks, fl = 1, headLine = 0.016) {
  const hy = HEAD_Y, flame = (s: number, fill: string) => {
    const u = s * fl;
    c.fillStyle = fill; c.beginPath(); c.moveTo(-0.17 * s, hy - 0.02); c.bezierCurveTo(-0.27 * s, hy - 0.2, -0.13 * s, hy - 0.24 * u, -0.13 * s, hy - 0.38 * u); c.bezierCurveTo(-0.05 * s, hy - 0.3 * u, -0.03, hy - 0.4 * u, 0.03, hy - 0.56 * u);
    c.bezierCurveTo(0.11 * s, hy - 0.42 * u, 0.09 * s, hy - 0.32 * u, 0.16 * s, hy - 0.34 * u); c.bezierCurveTo(0.17 * s, hy - 0.22, 0.27 * s, hy - 0.16, 0.17 * s, hy - 0.02); c.closePath(); c.fill();
  };
  flame(1.08, I.tone(-16, 95, 48)); flame(0.86, I.tone(0, 98, 62)); flame(0.6, I.tone(10, 100, 86));
  c.fillStyle = I.dark; c.beginPath(); c.ellipse(0, -0.58, 0.115, 0.07, 0, 0, TAU); c.fill(); c.fillStyle = I.tone(-4, 90, 52); c.fillRect(-0.07, -0.68, 0.14, 0.1);
  c.fillStyle = I.tone(5, 96, 71); c.beginPath(); c.ellipse(0, hy, 0.172, 0.2, 0, 0, TAU); c.fill(); c.strokeStyle = I.dark; c.lineWidth = headLine; c.stroke();
  c.strokeStyle = I.light; c.lineWidth = 0.03; c.beginPath(); c.moveTo(-0.115, -0.53); c.quadraticCurveTo(0, -0.46, 0.115, -0.53); c.stroke();
}

/** Tay của đường bay: k = 0 dang tay đón, 1 khoanh tay. */
export function armFromK(sg: number, k: number): ArmPose {
  return { ex: sg * mix(0.62, 0.46, k), ey: mix(-0.3, -0.12, k), hx: sg * mix(0.8, -0.16, k), hy: mix(-0.74, sg > 0 ? -0.12 : -0.27, k) };
}

/** Tô dáng Thần đèn của đường bay (bản trước F2, giữ nguyên từng lệnh vẽ). k = 0 dang tay đón, 1 khoanh tay. */
export function paintFigure(c: CanvasRenderingContext2D, k: number, tint: Tint) {
  const I = inks(c, tint);
  c.lineJoin = c.lineCap = "round";
  const ink: ArmInk = { outer: mix(0.19, 0.185, k), inner: mix(0.145, 0.105, k), handR: mix(0.08, 0.065, k), fingers: k < 0.5, skin: k < 0.5 ? I.skin : I.tone(4, 96, 68) };
  const arms = () => { drawArm(c, 1, armFromK(1, k), ink, I); drawArm(c, -1, armFromK(-1, k), ink, I); };
  if (k < 0.5) arms();
  drawTorso(c, I);
  if (k >= 0.5) arms();
  drawHead(c, I);
}

const lerpArm = (a: ArmPose, b: ArmPose, k: number): ArmPose => (k <= 0 ? a : { ex: mix(a.ex, b.ex, k), ey: mix(a.ey, b.ey, k), hx: mix(a.hx, b.hx, k), hy: mix(a.hy, b.hy, k) });

/** Tay theo Pose (core/figure.ts). sg = 1 tay phải (phía +x), −1 tay trái. t: đồng hồ cảnh, cho tay reo / vẫy rung nhẹ. */
export function armFromPose(sg: number, p: Pose, t: number): ArmPose {
  let a = armFromK(sg, p.arms);
  a = lerpArm(a, { ex: sg * 0.58, ey: -0.78, hx: sg * (0.66 + 0.04 * Math.sin(t * 6 + sg)), hy: -1.16 + 0.05 * Math.sin(t * 6 + sg) }, p.raise);
  a = lerpArm(a, { ex: sg * 0.5, ey: -0.2, hx: sg * 0.62, hy: -0.35 }, p.offer);
  if (sg > 0) {
    a = lerpArm(a, { ex: 0.44, ey: -0.18, hx: 0.1, hy: -0.6 }, p.chin);
    a = lerpArm(a, { ex: 0.4, ey: -0.62, hx: 0.24, hy: -0.86 }, p.ear);
    a = lerpArm(a, { ex: 0.62, ey: -0.55, hx: 0.78 + 0.12 * Math.sin(t * 10), hy: -1.0 }, p.wave);
  } else a = lerpArm(a, { ex: -0.42, ey: -0.1, hx: 0.05, hy: -0.2 }, p.chin);
  const pt = Math.max(0, p.point * sg); // tay phía được chỉ duỗi ra
  a = lerpArm(a, { ex: sg * 0.62, ey: -0.45, hx: sg * 1.02, hy: -0.55 }, pt);
  if (p.talk > 0.01) a = { ...a, hy: a.hy + Math.sin(t * 4 + sg) * 0.04 * p.talk };
  return a;
}

/** Bàn tay xoè (ngón) khi mở ra: dang tay, giơ, vẫy, dâng, chỉ; khép khi khoanh / chống cằm. */
function openHand(sg: number, p: Pose): number {
  const open = Math.max(1 - p.arms, p.raise, p.offer, Math.max(0, p.point * sg), sg > 0 ? Math.max(p.wave, p.ear) : 0);
  return open * (1 - p.chin);
}
/** Tay nằm trước ngực (khoanh / chống cằm) thì vẽ sau thân. */
function armInFront(sg: number, p: Pose): boolean {
  return p.arms * (1 - p.raise) * (1 - p.offer) * (1 - Math.max(0, p.point * sg)) >= 0.5 || p.chin >= 0.5;
}

export interface FaceLook { tint: Tint; t: number; lookX: number; lookY?: number; pose?: Pose | null; eyeScale?: number; blush?: number }

/** Mặt: mắt nhìn theo hướng, mày, miệng, ngọc trán. Không có pose -> đúng bản của đường bay trước F2. */
export function drawFace(c: CanvasRenderingContext2D, a: number, L: FaceLook) {
  const hy = HEAD_Y, p = L.pose ?? null, es = L.eyeScale ?? 1, ink = `hsl(${L.tint.hue - 18},${L.tint.grey ? 0 : 75}%,16%)`;
  const blink = L.t % 4.2 < 0.12 ? 0.12 : 1, look = L.lookX * 0.016, lookY = (L.lookY ?? 0) * 0.012, closed = !!p && p.sleep > 0.5;
  c.globalAlpha = a; c.lineCap = "round"; c.strokeStyle = ink;
  if (p && (L.blush ?? 0) > 0.01) {
    c.fillStyle = `rgba(255,120,140,${(0.35 * (L.blush ?? 0)).toFixed(3)})`;
    for (const sg of [-1, 1]) { c.beginPath(); c.ellipse(sg * 0.12, hy + 0.07, 0.035, 0.02, 0, 0, TAU); c.fill(); }
  }
  for (const sg of [-1, 1]) {
    const ex = sg * 0.072 * es;
    if (closed) { c.lineWidth = 0.016; c.beginPath(); c.arc(ex, hy - 0.005, 0.03 * es, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); }
    else {
      c.fillStyle = "rgb(255,253,242)"; c.beginPath(); c.ellipse(ex, hy + 0.005, 0.042 * es, 0.035 * blink * es, sg * -0.12, 0, TAU); c.fill();
      if (blink === 1) { c.fillStyle = ink; c.beginPath(); c.arc(ex + look * es, hy + 0.008 + lookY, 0.022 * es, 0, TAU); c.fill(); c.fillStyle = "#fff"; c.beginPath(); c.arc(ex + look * es + 0.008, hy + lookY, 0.007 * es, 0, TAU); c.fill(); }
    }
    c.lineWidth = 0.02; c.beginPath();
    if (!p) { c.moveTo(sg * 0.03, hy - 0.055); c.quadraticCurveTo(sg * 0.075, hy - 0.092, sg * 0.125, hy - 0.056); }
    else {
      const inY = hy - 0.055 * es - 0.035 * Math.max(0, -p.brow), outY = hy - 0.056 * es - 0.022 * Math.max(0, p.brow) + 0.012 * Math.max(0, -p.brow);
      c.moveTo(sg * 0.03, inY); c.quadraticCurveTo(sg * 0.075 * es, Math.min(inY, outY) - 0.032, sg * 0.125 * es, outY);
    }
    c.stroke();
  }
  if (!p) { c.lineWidth = 0.018; c.beginPath(); c.moveTo(-0.055, hy + 0.088); c.quadraticCurveTo(0.005, hy + 0.137, 0.065, hy + 0.08); c.stroke(); }
  else if (p.talk > 0.05 && !closed) {
    c.fillStyle = ink; c.beginPath(); c.ellipse(0.005, hy + 0.098, 0.05, 0.01 + 0.04 * p.talk, 0, 0, TAU); c.fill();
    c.fillStyle = toneOf(L.tint)(-10, 90, 60); c.beginPath(); c.ellipse(0.005, hy + 0.11 + 0.02 * p.talk, 0.025, 0.006 + 0.012 * p.talk, 0, 0, TAU); c.fill();
  } else { c.lineWidth = 0.018; c.beginPath(); c.moveTo(-0.06, hy + 0.092); c.quadraticCurveTo(0.005, hy + 0.092 + 0.05 * p.smile, 0.065, hy + 0.086); c.stroke(); }
  c.fillStyle = "rgb(255,253,240)"; c.beginPath(); c.moveTo(0, hy - 0.155); c.lineTo(0.019, hy - 0.125); c.lineTo(0, hy - 0.095); c.lineTo(-0.019, hy - 0.125); c.closePath(); c.fill();
}

export interface PosedLook { tint: Tint; t: number; lookX: number; lookY: number; alpha: number }

/**
 * Thần đèn có dáng, vẽ trực tiếp mỗi khung (bảng, F3+). Gốc toạ độ ở eo, đã scale theo cỡ thân trước khi gọi.
 * Dùng chung mảnh với paintFigure; giọng diễn quyết định viền (B), viền sáng (C), mắt to + má hồng (B). Đốm khói, tia sáng, sao: lớp cảnh (F4).
 */
export function drawPosedFigure(c: CanvasRenderingContext2D, p: Pose, s: FigureStyle, L: PosedLook) {
  const I = inks(c, L.tint), fl = 1 + 0.08 * Math.sin(L.t * 9 * s.tempo) + 0.05 * Math.sin(L.t * 13 * s.tempo + 1);
  c.save(); c.globalAlpha = L.alpha; c.lineJoin = c.lineCap = "round";
  const ink = (sg: number): ArmInk => {
    const open = openHand(sg, p), fold = 1 - open;
    return { outer: mix(0.19, 0.185, fold) + 0.015 * s.outline, inner: mix(0.145, 0.105, fold), handR: mix(0.08, 0.065, fold), fingers: open >= 0.5, skin: open >= 0.5 ? I.skin : I.tone(4, 96, 68) };
  };
  const arm = (sg: number) => drawArm(c, sg, armFromPose(sg, p, L.t), ink(sg), I);
  for (const sg of [1, -1]) if (!armInFront(sg, p)) arm(sg);
  drawTorso(c, I);
  if (s.outline > 0.01) { c.globalAlpha = L.alpha * s.outline; c.strokeStyle = I.dark; c.lineWidth = 0.035; torsoPath(c); c.stroke(); c.globalAlpha = L.alpha; }
  if (s.rim > 0.01) { c.save(); c.globalAlpha = L.alpha * s.rim; c.shadowColor = I.light; c.shadowBlur = 14; c.strokeStyle = I.light; c.lineWidth = 0.022; torsoPath(c); c.stroke(); c.restore(); }
  for (const sg of [1, -1]) if (armInFront(sg, p)) arm(sg);
  drawHead(c, I, fl, 0.016 + 0.014 * s.outline);
  drawFace(c, L.alpha, { tint: L.tint, t: L.t, lookX: L.lookX, lookY: L.lookY, pose: p, eyeScale: s.eyeScale, blush: s.blush });
  c.restore();
}

/** Băm giả ngẫu nhiên cố định theo chỉ số (đốm, sao đứng đúng chỗ mỗi khung, không nhấp nháy ngẫu nhiên). */
function hash(i: number) { const r = Math.sin(i * 127.1 + 311.7) * 43758.5453; return r - Math.floor(r); }

/**
 * T-229 F4 — lớp phủ SAU lưng nhân vật: tia sáng xoay chậm (giọng C, Giảm). Cùng hệ toạ độ drawPosedFigure (gốc ở eo).
 * Cộng sáng; cường độ = style.rays × alpha, nên chuyển giọng diễn là mờ dần, không bật tắt.
 */
export function drawFigureBack(c: CanvasRenderingContext2D, s: FigureStyle, L: PosedLook) {
  const k = s.rays * L.alpha; if (k <= 0.01) return;
  const n = 12, rot = L.t * 0.12 * s.tempo;
  c.save(); c.globalCompositeOperation = "lighter";
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * TAU, w = 0.07 + 0.04 * hash(i), len = 1.9 + 0.5 * Math.sin(L.t * 0.7 + i);
    const g = c.createLinearGradient(0, -0.45, Math.cos(a) * len, -0.45 + Math.sin(a) * len);
    g.addColorStop(0, `hsla(${L.tint.hue + 8},${L.tint.grey ? 0 : 90}%,78%,${(0.16 * k).toFixed(3)})`); g.addColorStop(1, `hsla(${L.tint.hue},80%,70%,0)`);
    c.fillStyle = g; c.beginPath(); c.moveTo(0, -0.45);
    c.lineTo(Math.cos(a - w) * len, -0.45 + Math.sin(a - w) * len); c.lineTo(Math.cos(a + w) * len, -0.45 + Math.sin(a + w) * len); c.closePath(); c.fill();
  }
  c.restore();
}

/**
 * T-229 F4 — lớp phủ TRƯỚC nhân vật: đốm khói quanh thân (giọng A, Đi ngang), sao lấp lánh quanh đầu (giọng B, Tăng),
 * chữ "z" bay lên khi ngủ gật (Q3). Mỗi lớp nhân với trọng số của giọng diễn, nên chuyển giọng là mờ dần.
 */
export function drawFigureFront(c: CanvasRenderingContext2D, p: Pose, s: FigureStyle, L: PosedLook) {
  const tone = toneOf(L.tint);
  c.save(); c.globalCompositeOperation = "lighter";
  const dk = s.dots * L.alpha;
  if (dk > 0.01) { // đốm khói trôi quanh thân và đầu (như thân kết từ khói của đường bay)
    for (let i = 0; i < 90; i++) {
      const h = hash(i), u = hash(i + 91), ph = (L.t * (0.18 + 0.2 * u) + h) % 1;
      const ang = h * TAU + L.t * 0.3 * (u - 0.5), rad = 0.42 + 0.35 * u, x = Math.cos(ang) * rad * 1.05, y = -0.42 + Math.sin(ang) * rad * 0.95 - ph * 0.25;
      c.globalAlpha = dk * 0.55 * Math.sin(Math.PI * ph); c.fillStyle = tone(4, 95, 72);
      c.beginPath(); c.arc(x, y, 0.012 + 0.02 * u, 0, TAU); c.fill();
    }
  }
  const sk = s.sparkle * L.alpha * (1 - p.sleep);
  if (sk > 0.01) { // sao bốn cánh quanh đầu
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + L.t * 0.6, x = Math.cos(a) * 0.48, y = HEAD_Y - 0.05 + Math.sin(a) * 0.3, tw = 0.5 + 0.5 * Math.sin(L.t * 5 + i * 1.7), r = 0.03 + 0.04 * tw;
      c.globalAlpha = sk * (0.35 + 0.65 * tw); c.fillStyle = "rgb(255,246,214)";
      c.beginPath(); c.moveTo(x, y - r); c.quadraticCurveTo(x, y, x + r, y); c.quadraticCurveTo(x, y, x, y + r); c.quadraticCurveTo(x, y, x - r, y); c.quadraticCurveTo(x, y, x, y - r); c.fill();
    }
  }
  c.restore();
  if (p.sleep > 0.5) { // ba chữ "z" bay lên chéo phải đầu, vẽ bằng nét (không dùng font: cỡ chữ < 1 px sau scale dễ vẽ sai)
    c.save(); c.strokeStyle = "rgb(236,240,255)"; c.lineJoin = c.lineCap = "round"; c.lineWidth = 0.022;
    for (let i = 0; i < 3; i++) {
      const ph = (L.t * 0.45 + i / 3) % 1, h = 0.05 + 0.05 * ph, x = 0.22 + ph * 0.28 + 0.04 * Math.sin(ph * 9), y = HEAD_Y - 0.12 - ph * 0.55;
      c.globalAlpha = L.alpha * (p.sleep - 0.5) * 2 * Math.sin(Math.PI * ph);
      c.beginPath(); c.moveTo(x - h, y - h); c.lineTo(x + h, y - h); c.lineTo(x - h, y + h); c.lineTo(x + h, y + h); c.stroke();
    }
    c.restore();
  }
}
