// T-222 — dáng Thần đèn khi bay (Canvas 2D). Nhân vật gốc của dự án: linh khí khói chàm sinh ra từ ngọn đèn dầu — tóc là ngọn lửa,
// cổ áo đứng và hàng khuy sáng, ngọc trán như nhân vật khói trong cảnh. Màu rìa = màu lửa của đèn (độ rộng thị trường), không phải tín hiệu mua bán.
import { geniePath, mix, smooth, type Pose, type Pt } from "../core/flight";

const TAU = Math.PI * 2;
export interface GenieLook { t: number; hue: number; scale: number; lookX: number }

function blob(c: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, a: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.45, `rgba(${rgb},${a * 0.42})`); g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
}

/** Đuôi khói nối eo Thần đèn về miệng đèn; tailFrom → 1 thì đuôi rút dần khỏi đèn. */
function drawTail(c: CanvasRenderingContext2D, from: Pt, to: Pt, pose: Pose, S: number, L: GenieLook) {
  const k1 = pose.travel, k0 = k1 * pose.tailFrom, n = 30, w1 = S * 0.15;
  if (k1 - k0 < 0.01) return;
  const pts = Array.from({ length: n + 1 }, (_, i) => {
    const s = i / n, k = mix(k0, k1, s), p = geniePath(from, to, k), q = geniePath(from, to, Math.max(0, k - 0.02));
    const dx = p.x - q.x, dy = p.y - q.y, len = Math.hypot(dx, dy) || 1, wob = Math.sin(s * 9 - L.t * 4.2) * Math.sin(Math.PI * s) * S * 0.09;
    return { x: p.x - (dy / len) * wob, y: p.y + (dx / len) * wob, nx: -dy / len, ny: dx / len, s };
  });
  const a = pts[0], b = pts[n], grad = c.createLinearGradient(a.x, a.y, b.x, b.y);
  grad.addColorStop(0, "rgba(255,206,128,0.75)"); grad.addColorStop(0.3, "rgba(186,150,255,0.62)"); grad.addColorStop(1, "rgba(126,108,246,0.86)");
  c.fillStyle = grad;
  for (const [wide, alpha, off] of [[2.1, 0.22, 0], [1, 0.9, 0], [0.32, 0.5, 0.5]] as const) {
    c.globalAlpha = pose.genie * alpha * smooth(0, 0.25, k1 - k0 + (1 - pose.tailFrom) * 0.25); c.beginPath();
    const width = (s: number) => (2 + (w1 - 2) * Math.pow(s, 1.25)) * (1 + (wide - 1) * (1 - smooth(0.72, 1, s))); // sát eo thì mọi lớp thu về đúng bề rộng eo
    pts.forEach((p, i) => { const o = off * w1 * Math.sin(p.s * 7 - L.t * 3), w = width(p.s); const x = p.x + p.nx * (w + o), y = p.y + p.ny * (w + o); if (i) c.lineTo(x, y); else c.moveTo(x, y); });
    for (let i = n; i >= 0; i--) { const p = pts[i], o = off * w1 * Math.sin(p.s * 7 - L.t * 3), w = width(p.s); c.lineTo(p.x - p.nx * (w - o), p.y - p.ny * (w - o)); }
    c.closePath(); c.fill();
  }
}

function drawBody(c: CanvasRenderingContext2D, pose: Pose, L: GenieLook) {
  const { t, hue } = L, br = Math.sin(t * 2.1) * 0.012, rim = `hsla(${hue},92%,78%,`;
  const skin = c.createLinearGradient(0, -1, 0, 0.1);
  skin.addColorStop(0, "rgb(206,190,255)"); skin.addColorStop(0.5, "rgb(150,128,250)"); skin.addColorStop(1, "rgba(112,94,238,0.9)");
  // Quầng khói quanh thân.
  c.globalCompositeOperation = "lighter";
  blob(c, 0, -0.45, 0.95, "120,100,255", 0.4); blob(c, 0, -0.02, 0.5, "150,120,255", 0.35);
  for (let i = 0; i < 9; i++) { const a = i * 2.4 + t * 0.5; blob(c, Math.cos(a) * 0.42, -0.3 + Math.sin(a * 1.3) * 0.34, 0.2, "140,122,255", 0.16); }
  c.globalCompositeOperation = "source-over"; c.lineJoin = c.lineCap = "round";

  // Tay: dang đón (arms 0) -> khoanh trước ngực (arms 1).
  const k = pose.arms, wave = Math.sin(t * 3) * 0.05 * (1 - k);
  const arm = (sg: 1 | -1) => {
    const ex = sg * mix(0.62, 0.45, k), ey = mix(-0.3, -0.1, k) + wave * sg, hx = sg * mix(0.8, -0.16, k), hy = mix(-0.72, sg > 0 ? -0.16 : -0.24, k) - wave;
    c.strokeStyle = skin; c.lineWidth = 0.15; c.beginPath(); c.moveTo(sg * 0.3, -0.42); c.quadraticCurveTo(sg * mix(0.5, 0.48, k), -0.36, ex, ey); c.stroke();
    c.lineWidth = 0.125; c.beginPath(); c.moveTo(ex, ey); c.quadraticCurveTo(mix(ex, hx, 0.6) + sg * 0.05, mix(ey, hy, 0.5), hx, hy); c.stroke();
    c.fillStyle = "rgb(214,200,255)"; c.beginPath(); c.arc(hx, hy, 0.078, 0, TAU); c.fill();
    if (k < 0.6) { c.strokeStyle = "rgb(214,200,255)"; c.lineWidth = 0.036; for (let f = -1; f <= 1; f++) { const a = -Math.PI / 2 + sg * 0.25 + f * 0.42; c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + Math.cos(a) * 0.14, hy + Math.sin(a) * 0.14); c.stroke(); } }
    c.strokeStyle = "rgba(255,214,140,0.9)"; c.lineWidth = 0.03; c.beginPath(); c.moveTo(mix(ex, hx, 0.72) - 0.05, mix(ey, hy, 0.72)); c.lineTo(mix(ex, hx, 0.72) + 0.05, mix(ey, hy, 0.72)); c.stroke();
  };
  if (k < 0.5) { arm(1); arm(-1); }

  // Thân: vai tròn, thắt eo, tan vào đuôi.
  const w = 1 + br;
  c.fillStyle = skin; c.beginPath(); c.moveTo(-0.1, -0.55);
  c.bezierCurveTo(-0.2, -0.53, -0.4 * w, -0.53, -0.41 * w, -0.38); c.bezierCurveTo(-0.38 * w, -0.2, -0.2, -0.1, -0.14, 0.06);
  c.lineTo(0.14, 0.06); c.bezierCurveTo(0.2, -0.1, 0.38 * w, -0.2, 0.41 * w, -0.38); c.bezierCurveTo(0.4 * w, -0.53, 0.2, -0.53, 0.1, -0.55); c.closePath(); c.fill();
  c.strokeStyle = `${rim}0.75)`; c.lineWidth = 0.014; c.stroke();
  // Vạt áo chéo + khuy sáng.
  c.strokeStyle = "rgba(76,58,190,0.55)"; c.lineWidth = 0.02; c.beginPath(); c.moveTo(0.02, -0.5); c.quadraticCurveTo(0.17, -0.42, 0.19, -0.3); c.quadraticCurveTo(0.16, -0.12, 0.09, 0.03); c.stroke();
  for (let i = 0; i < 4; i++) { c.fillStyle = "rgb(255,226,160)"; c.beginPath(); c.arc([0.1, 0.18, 0.165, 0.12][i], [-0.46, -0.33, -0.19, -0.06][i], 0.019, 0, TAU); c.fill(); }
  if (k >= 0.5) { arm(1); arm(-1); }

  // Tóc lửa (sau đầu), đầu, cổ áo đứng.
  const hy = -0.79;
  c.globalCompositeOperation = "lighter"; blob(c, 0, hy - 0.26, 0.38, "255,190,96", 0.55); c.globalCompositeOperation = "source-over";
  const flame = (sc: number, fill: string) => {
    const f = (o: number, v: number) => Math.sin(t * v + o) * 0.03;
    c.fillStyle = fill; c.beginPath(); c.moveTo(-0.17 * sc, hy - 0.02);
    c.bezierCurveTo(-0.27 * sc, hy - 0.2, -0.13 * sc + f(1, 7), hy - 0.24 * sc, -0.13 * sc + f(2, 8), hy - 0.38 * sc);
    c.bezierCurveTo(-0.05 * sc, hy - 0.3 * sc, -0.03 + f(0, 6), hy - 0.4 * sc, 0.03 + f(3, 9), hy - 0.56 * sc);
    c.bezierCurveTo(0.11 * sc, hy - 0.42 * sc, 0.09 * sc, hy - 0.32 * sc, 0.16 * sc + f(4, 7), hy - 0.34 * sc);
    c.bezierCurveTo(0.17 * sc, hy - 0.22, 0.27 * sc, hy - 0.16, 0.17 * sc, hy - 0.02); c.closePath(); c.fill();
  };
  flame(1.08, `hsla(${hue},92%,62%,0.8)`); flame(0.86, "rgba(255,206,112,0.95)"); flame(0.6, "rgba(255,246,214,0.95)");
  c.fillStyle = skin; c.beginPath(); c.moveTo(-0.08, -0.52); c.lineTo(-0.075, -0.66); c.lineTo(0.075, -0.66); c.lineTo(0.08, -0.52); c.closePath(); c.fill();
  c.fillStyle = "rgb(196,178,255)"; c.beginPath(); c.moveTo(0, hy + 0.2); c.bezierCurveTo(-0.12, hy + 0.19, -0.178, hy + 0.07, -0.172, hy - 0.04); c.bezierCurveTo(-0.16, hy - 0.17, -0.08, hy - 0.2, 0, hy - 0.2);
  c.bezierCurveTo(0.08, hy - 0.2, 0.16, hy - 0.17, 0.172, hy - 0.04); c.bezierCurveTo(0.178, hy + 0.07, 0.12, hy + 0.19, 0, hy + 0.2); c.closePath(); c.fill();
  c.strokeStyle = `${rim}0.8)`; c.lineWidth = 0.012; c.stroke();
  c.fillStyle = "rgb(94,76,214)"; c.strokeStyle = "rgba(255,220,150,0.9)"; c.lineWidth = 0.014;
  c.beginPath(); c.moveTo(-0.115, -0.5); c.lineTo(-0.1, -0.605); c.quadraticCurveTo(0, -0.55, 0.1, -0.605); c.lineTo(0.115, -0.5); c.quadraticCurveTo(0, -0.45, -0.115, -0.5); c.closePath(); c.fill(); c.stroke();

  // Mặt: mắt sáng nhìn theo hướng bay, mày, miệng cười, ngọc trán.
  const blink = t % 4.2 < 0.12 ? 0.12 : 1, look = L.lookX * 0.016;
  for (const sg of [-1, 1]) {
    c.fillStyle = "rgb(255,252,240)"; c.beginPath(); c.ellipse(sg * 0.072, hy + 0.005, 0.04, 0.033 * blink, sg * -0.12, 0, TAU); c.fill();
    if (blink === 1) { c.fillStyle = "rgb(48,30,120)"; c.beginPath(); c.arc(sg * 0.072 + look, hy + 0.008, 0.021, 0, TAU); c.fill(); c.fillStyle = "#fff"; c.beginPath(); c.arc(sg * 0.072 + look + 0.008, hy, 0.007, 0, TAU); c.fill(); }
    c.strokeStyle = "rgb(84,62,190)"; c.lineWidth = 0.018; c.beginPath(); c.moveTo(sg * 0.03, hy - 0.055); c.quadraticCurveTo(sg * 0.075, hy - 0.092, sg * 0.125, hy - 0.056); c.stroke();
  }
  c.strokeStyle = "rgb(84,62,190)"; c.lineWidth = 0.016; c.beginPath(); c.moveTo(-0.055, hy + 0.088); c.quadraticCurveTo(0.005, hy + 0.137, 0.065, hy + 0.08); c.stroke();
  c.beginPath(); c.moveTo(-0.008, hy + 0.045); c.quadraticCurveTo(0.012, hy + 0.058, 0.02, hy + 0.044); c.lineWidth = 0.011; c.stroke();
  c.globalCompositeOperation = "lighter"; blob(c, 0, hy - 0.125, 0.05, "255,230,170", 0.5); c.globalCompositeOperation = "source-over";
  c.fillStyle = "rgb(255,248,226)"; c.beginPath(); c.moveTo(0, hy - 0.152); c.lineTo(0.017, hy - 0.125); c.lineTo(0, hy - 0.098); c.lineTo(-0.017, hy - 0.125); c.closePath(); c.fill();
}

/** Vẽ Thần đèn + đuôi khói. L.scale = chiều cao nửa thân (px) khi đã đứng yên. */
export function drawFlyingGenie(c: CanvasRenderingContext2D, from: Pt, to: Pt, pose: Pose, L: GenieLook, scratch: HTMLCanvasElement | null = null) {
  if (pose.genie <= 0.01) return;
  const S = L.scale * pose.size, p = geniePath(from, to, pose.travel), q = geniePath(from, to, Math.max(0, pose.travel - 0.03));
  c.save(); drawTail(c, from, to, pose, S, L);
  const y = p.y + Math.sin(L.t * 1.7) * S * 0.03 * pose.travel, tilt = Math.max(-0.5, Math.min(0.5, (p.x - q.x) * 0.02)) * (1 - pose.arms);
  // Đang tan dần: vẽ cả người ra canvas phụ rồi dán một lần, để các bộ phận không lộ chồng lên nhau.
  const pad = scratch && pose.genie < 0.99 ? scratch.getContext("2d") : null;
  if (pad && scratch) {
    const k = c.getTransform().a || 1, side = Math.ceil(S * 2.8 * k);
    scratch.width = side; scratch.height = side; pad.translate(side / 2, side * 0.66); pad.rotate(tilt); pad.scale(S * k, S * k); drawBody(pad, pose, L);
    c.globalAlpha = pose.genie; c.drawImage(scratch, p.x - side / 2 / k, y - (side * 0.66) / k, side / k, side / k);
  } else { c.globalAlpha = pose.genie; c.translate(p.x, y); c.rotate(tilt); c.scale(S, S); drawBody(c, pose, L); }
  c.restore();
}

/** Vòng xoáy nét cọ quanh tâm bảng (ý video mẫu): nét chàm tím dẹt theo dáng bảng, điểm hồng nhạt phía dưới. */
export function drawVortex(c: CanvasRenderingContext2D, center: Pt, half: Pt, k: number, p: number, t: number) {
  if (k <= 0.01) return;
  c.save(); c.globalCompositeOperation = "lighter"; c.lineCap = "round"; c.translate(center.x, center.y); c.scale(1, half.y / half.x);
  for (let i = 0; i < 64; i++) {
    const f = (i * 0.7548) % 1, r = half.x * (0.3 + 1.05 * f), a = i * 2.399 + p * (8 - 4 * f) + t * 0.25, len = 0.5 + 0.9 * ((i * 0.377) % 1);
    c.strokeStyle = i % 7 === 0 ? "rgb(255,176,214)" : i % 3 === 0 ? "rgb(150,138,255)" : "rgb(96,88,226)";
    c.globalAlpha = k * (0.08 + 0.16 * ((i * 0.271) % 1)); c.lineWidth = half.x * (0.012 + 0.06 * ((i * 0.733) % 1));
    c.beginPath(); c.arc(0, 0, r, a, a + len); c.stroke();
  }
  c.restore();
}

/** Ánh và tia ở miệng đèn: bùng lúc rời đi và lúc bị hút về. */
export function drawLampGlow(c: CanvasRenderingContext2D, lamp: Pt, k: number, burst: number, hue: number, t: number) {
  if (k <= 0.01) return;
  c.save(); c.globalCompositeOperation = "lighter"; c.translate(lamp.x, lamp.y);
  blob(c, 0, 0, 46 + 60 * burst, "255,226,160", 0.55 * k); c.globalAlpha = 0.5 * k; c.fillStyle = `hsla(${hue},90%,64%,0.35)`; c.beginPath(); c.arc(0, 0, 9 + 8 * burst, 0, TAU); c.fill();
  c.strokeStyle = "rgb(255,236,190)"; c.lineCap = "round"; c.lineWidth = 1.4;
  for (let i = 0; i < 12; i++) { const a = -Math.PI / 2 + (i - 5.5) * 0.26, r0 = 12 + 10 * burst, r1 = r0 + (10 + 34 * burst) * (0.6 + 0.4 * Math.sin(t * 8 + i * 2)); c.globalAlpha = burst * k * 0.8; c.beginPath(); c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); c.stroke(); }
  c.restore();
}
