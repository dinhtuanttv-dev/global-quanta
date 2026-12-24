// T-222 — nền của đường bay (Canvas 2D): vòng xoáy nét cọ quanh bảng và ánh ở miệng đèn. Dáng Thần đèn ở flightSmoke.ts.
import { cssRgb, type Pt, type Shades } from "../core/flight";

const TAU = Math.PI * 2;
function blob(c: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, a: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.45, `rgba(${rgb},${a * 0.42})`); g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
}

/** Vòng xoáy nét cọ quanh tâm bảng (ý video mẫu): nét dẹt theo dáng bảng, cùng màu với Thần đèn — sắc đậm làm nền, sắc sáng điểm xuyết. */
export function drawVortex(c: CanvasRenderingContext2D, center: Pt, half: Pt, k: number, p: number, t: number, shades: Shades) {
  const deep = cssRgb(shades.deep), main = cssRgb(shades.main), light = cssRgb(shades.light);
  if (k <= 0.01) return;
  // Rực nhất lúc Thần đèn đang bay, dịu lại khi chữ trong bảng bắt đầu hiện để không lấn chữ.
  const glow = 1.4 - 0.6 * Math.min(1, Math.max(0, (p - 0.55) / 0.2));
  c.save(); c.globalCompositeOperation = "lighter"; c.lineCap = "round"; c.translate(center.x, center.y); c.scale(1, half.y / half.x);
  for (let i = 0; i < 64; i++) {
    const f = (i * 0.7548) % 1, r = half.x * (0.3 + 1.05 * f), a = i * 2.399 + p * (8 - 4 * f) + t * 0.25, len = 0.5 + 0.9 * ((i * 0.377) % 1);
    c.strokeStyle = i % 7 === 0 ? light : i % 3 === 0 ? main : deep;
    c.globalAlpha = k * glow * (0.08 + 0.16 * ((i * 0.271) % 1)); c.lineWidth = half.x * (0.012 + 0.06 * ((i * 0.733) % 1));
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
