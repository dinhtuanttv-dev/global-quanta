// T-222 — bộ chạy đường bay (chunk tải lười, chỉ khi FEATURE_GENIE_FLIGHT bật): hai canvas phủ màn hình + style tạm trên bảng thật.
// Bảng KHÔNG bị nhân bản hay chụp ảnh: hạt sáng bay tới đúng vị trí chữ, nút, thẻ của bảng, còn bảng thật hiện dần theo cánh quạt. Xong thì gỡ
// hết canvas + style, nên hội thoại, ô hỏi và các nút không hề bị đụng tới.
import {
  advance, cssRgb, flightCount, flightGeom, landed, particleAt, poseOf, shadesOf, sweepMask, sweepOrder,
  type Flight, type FlightDir, type FlightGeom, type FlightTier, type Pt, type Rect, type Rgb, type Shades, type Tint,
} from "../core/flight";
import { FlightGl, STRIDE } from "./flightGl";
import { drawLampGlow, drawVortex } from "./flightScene";
import { drawFlyingGenie, figureHome, landOf, panelBody, smokeKit } from "./flightSmoke";

export interface FlightHost {
  lamp: () => HTMLElement | null; tint: () => Tint; tier: FlightTier;
  /** Bảng đã mở hẳn / Thần đèn và bảng đã nằm trong đèn. */
  onSettled: () => void; onLanded: () => void;
  /** T-229 F5: bảng đang vẽ nhân vật (cờ genieFigure) -> hạ cánh vào nhân vật và báo mức hạ cánh 0..1 mỗi khung. */
  figure?: () => boolean; land?: (k: number) => void;
}

const PALE: Rgb = [0.86, 0.88, 0.95]; // chữ và viền bảng giữ màu thật; phần còn lại theo màu Thần đèn

/** Đọc màu computed "rgb(a)"; định dạng khác hoặc gần trong suốt -> null. */
export function parseRgb(s: string): Rgb | null {
  const m = /^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+))?/.exec(s);
  if (!m || (m[4] != null && Number(m[4]) < 0.04)) return null;
  return [Number(m[1]) / 255, Number(m[2]) / 255, Number(m[3]) / 255];
}
interface Patch { r: Rect; w: number; kind: "fill" | "edge" | "text"; rgb: Rgb }

/** Bản đồ hạt của bảng thật: chữ dày nhất, rồi viền nút / thẻ, vùng cảnh thưa. Chỉ lấy phần đang thấy trên màn hình. */
export function patchesOf(stage: HTMLElement, vw: number, vh: number, { main, light }: Shades): Patch[] {
  const out: Patch[] = [];
  const add = (b: { left: number; top: number; width: number; height: number }, kind: Patch["kind"], rgb: Rgb, k: number) => {
    const left = Math.max(0, b.left), top = Math.max(0, b.top), width = Math.min(vw, b.left + b.width) - left, height = Math.min(vh, b.top + b.height) - top;
    if (width < 2 || height < 2) return;
    out.push({ r: { left, top, width, height }, kind, rgb, w: k * (kind === "edge" ? (width + height) * 2 : width * height) });
  };
  add(stage.getBoundingClientRect(), "edge", PALE, 1.6); add(stage.getBoundingClientRect(), "fill", main, 0.004);
  const els = stage.querySelectorAll<HTMLElement>("*");
  for (let i = 0; i < els.length && i < 500; i++) {
    const el = els[i];
    if (el.classList.contains("genie-scene")) { add(el.getBoundingClientRect(), "fill", light, 0.006); add(el.getBoundingClientRect(), "fill", main, 0.014); continue; }
    if (el.tagName === "CANVAS" || el.namespaceURI !== "http://www.w3.org/1999/xhtml") continue;
    const cs = getComputedStyle(el);
    if (parseFloat(cs.borderTopWidth) > 0 && parseRgb(cs.borderTopColor)) add(el.getBoundingClientRect(), "edge", PALE, 1);
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.textContent?.trim()) continue;
      const range = document.createRange(); range.selectNodeContents(n);
      for (const b of range.getClientRects?.() ?? []) add(b, "text", parseRgb(cs.color) ?? PALE, 0.12);
    }
  }
  return out;
}

/** Rải n hạt lên bản đồ theo trọng số. Trả mảng 8 số / hạt cho FlightGl; lớp 2D đọc chung mảng này. */
export function scatter(patches: Patch[], g: FlightGeom, n: number, rnd: () => number = Math.random): Float32Array {
  const data = new Float32Array(patches.length ? n * STRIDE : 0), sum: number[] = []; let total = 0;
  for (const p of patches) { total += p.w; sum.push(total); }
  for (let i = 0; i < data.length / STRIDE; i++) {
    const pick = rnd() * total; let lo = 0, hi = sum.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (sum[m] < pick) lo = m + 1; else hi = m; }
    const p = patches[lo], r = p.r; let x = r.left + rnd() * r.width, y = r.top + rnd() * r.height;
    if (p.kind === "edge") { const e = rnd() * (r.width + r.height) * 2; if (e < r.width * 2) y = e < r.width ? r.top : r.top + r.height; else x = e < r.width * 2 + r.height ? r.left : r.left + r.width; }
    else if (p.kind === "text") y = r.top + r.height * (0.26 + 0.48 * rnd());
    data.set([x, y, sweepOrder(g, x, y), rnd(), p.rgb[0], p.rgb[1], p.rgb[2], p.kind === "text" ? 2.1 : 2.6 + rnd() * 1.6], i * STRIDE);
  }
  return data;
}

const maskOk = () => typeof CSS !== "undefined" && Boolean(CSS.supports?.("mask-image", "conic-gradient(#000, transparent)") || CSS.supports?.("-webkit-mask-image", "conic-gradient(#000, transparent)"));

export class FlightDirector {
  private f: Flight = { p: 0, dir: 1 };
  private overlay: HTMLElement | null = null; private panel: HTMLElement | null = null;
  private box: HTMLDivElement | null = null; private c2d: CanvasRenderingContext2D | null = null; private gl: FlightGl | null = null; private glCanvas: HTMLCanvasElement | null = null;
  private home: { center: Pt; scale: number } | null = null; private figHome: { waist: Pt; scale: number } | null = null; private tint: Tint = { hue: 42, grey: false }; private shades = shadesOf(this.tint);
  private g: FlightGeom | null = null; private spot: Pt = { x: 0, y: 0 }; private size = 160; private rect: Rect = { left: 0, top: 0, width: 1, height: 1 };
  private data: Float32Array = new Float32Array(0);
  private raf = 0; private last = 0; private t = 0; private dpr = 1; private slow = 0; private share = 1;
  private mask = false;

  constructor(private host: FlightHost) { this.mask = host.tier === "full" && maskOk(); }

  get progress() { return this.f.p; }

  /** Bảng gắn / gỡ. Gắn giữa lúc bay thì ẩn ngay trong cùng lượt vẽ, không chớp một khung. */
  setStage(el: HTMLElement | null) {
    this.overlay = el; this.panel = el?.querySelector<HTMLElement>(".genie-stage") ?? null; this.g = null;
    if (el && this.raf) this.paint();
  }

  /** Bay theo chiều dir từ đúng chỗ đang đứng. */
  play(dir: FlightDir) {
    const lamp = this.host.lamp();
    this.f = { p: this.f.p, dir };
    if (!lamp || document.hidden) { this.finish(); return; }
    if (this.raf) return; // đang bay: chỉ đổi chiều
    // Màu chốt một lần cho cả chuyến, dựng đốm khói trước khi đồng hồ chạy.
    this.tint = this.host.tint(); this.shades = shadesOf(this.tint); smokeKit(this.tint);
    this.g = null; this.mount(); this.last = performance.now(); this.slow = 0; this.share = 1;
    this.paint(); this.raf = requestAnimationFrame(this.frame);
  }

  private mount() {
    this.dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const box = document.createElement("div"); box.className = "gf-layer"; box.setAttribute("aria-hidden", "true"); box.dataset.testid = "genie-flight";
    const glc = document.createElement("canvas"), cv = document.createElement("canvas"); box.append(cv, glc); document.body.append(box);
    this.box = box; this.c2d = cv.getContext("2d");
    if (this.host.tier === "full") { try { this.gl = new FlightGl(glc); this.glCanvas = glc; } catch { glc.remove(); } } else glc.remove();
    this.fit();
    window.addEventListener("resize", this.onResize); document.addEventListener("visibilitychange", this.onHide);
  }
  private fit() {
    for (const cv of [this.c2d?.canvas, this.glCanvas]) if (cv) { cv.width = Math.round(window.innerWidth * this.dpr); cv.height = Math.round(window.innerHeight * this.dpr); }
  }
  private onResize = () => { this.fit(); this.g = null; };
  private onHide = () => { if (document.hidden) this.finish(); };

  /** Đo đèn + bảng + chữ trong bảng (một lần mỗi chuyến, đo lại khi đổi cỡ màn hình). */
  private measure() {
    const lamp = this.host.lamp(); if (!lamp) return;
    const lb = (lamp.querySelector("svg") ?? lamp).getBoundingClientRect(), mouth = { x: lb.left + lb.width / 2, y: lb.top + (lb.height * 4.2) / 34 };
    const vw = window.innerWidth, vh = window.innerHeight;
    if (this.panel) { this.panel.style.transform = "none"; this.panel.style.maskImage = this.panel.style.webkitMaskImage = "none"; }
    const pb = this.panel?.getBoundingClientRect(), sb = this.panel?.querySelector(".genie-scene")?.getBoundingClientRect();
    this.rect = pb && pb.width > 0 ? { left: pb.left, top: pb.top, width: pb.width, height: pb.height } : { left: 0, top: vh * 0.08, width: vw, height: vh * 0.8 };
    // Chưa có bảng: đoán vùng cảnh ở nửa trên; có bảng: đúng vùng cảnh (cuộn khuất thì kẹp vào màn hình).
    const scene: Rect = sb && sb.height > 0 ? { left: sb.left, top: Math.max(10, sb.top), width: sb.width, height: sb.height } : { left: vw * 0.1, top: vh * 0.12, width: vw * 0.8, height: Math.min(360, vh * 0.42) };
    this.g = flightGeom(mouth, scene, this.rect);
    this.size = Math.max(96, Math.min(210, scene.height * 0.56, vw * 0.44));
    this.spot = { x: this.g.center.x, y: Math.max(this.size * 1.42, this.g.center.y + this.size * 0.5) };
    this.data = this.panel ? scatter(patchesOf(this.panel, vw, vh, this.shades), this.g, this.gl ? flightCount("full", vw) : flightCount("lite", vw)) : new Float32Array(0);
    this.home = sb && sb.height > 0 ? panelBody({ left: sb.left, top: sb.top, width: sb.width, height: sb.height }) : null;
    this.figHome = sb && sb.height > 0 ? figureHome({ left: sb.left, top: sb.top, width: sb.width, height: sb.height }) : null;
    this.gl?.setTargets(this.data);
  }

  private frame = (now: number) => {
    const ms = Math.min(100, now - this.last); this.last = now; this.t += ms / 1000;
    // Tụt dưới ~38 khung/giây trong nhiều khung liền: bớt hạt, rồi bỏ vòng xoáy.
    this.slow = ms > 26 ? this.slow + 1 : Math.max(0, this.slow - 1);
    if (this.slow >= 8 && this.share > 0.3) { this.share *= 0.6; this.slow = 0; }
    this.f = advance(this.f, ms, Boolean(this.panel));
    if (landed(this.f)) { this.finish(); return; }
    this.paint(); this.raf = requestAnimationFrame(this.frame);
  };

  private paint() {
    if (!this.g) this.measure();
    const g = this.g, pose = poseOf(this.f.p), c = this.c2d; if (!g) return;
    const fig = this.host.figure?.() ? this.figHome : null; // F5: báo mức hạ cánh cả khi không có canvas (bảng vẫn hiện nhân vật đúng nhịp)
    if (fig) this.host.land?.(landOf(pose));
    if (this.overlay && this.panel) {
      const o = this.overlay.style, s = this.panel.style;
      o.visibility = ""; o.setProperty("--gf-dim", pose.dim.toFixed(3)); this.overlay.dataset.flying = "true";
      s.transformOrigin = `${(g.lamp.x - this.rect.left).toFixed(1)}px ${(g.lamp.y - this.rect.top).toFixed(1)}px`;
      s.transform = `scale(${(1 - (this.mask ? 0.03 : 0.55) * pose.pull).toFixed(4)})`;
      if (this.mask) { const m = sweepMask(g, this.rect, pose.sweep) ?? "none"; s.maskImage = m; s.webkitMaskImage = m; } else s.opacity = pose.sweep.toFixed(3);
    }
    const lamp = this.host.lamp()?.style; lamp?.setProperty("--gf-burst", pose.burst.toFixed(3)); lamp?.setProperty("--gf-lit", pose.lamp.toFixed(3));
    const W = window.innerWidth, H = window.innerHeight;
    if (this.gl && !this.gl.lost) this.gl.draw(g, pose.reveal, this.t, W, H, this.dpr, this.share, this.shades);
    if (!c) return; // không có canvas: bảng vẫn mờ / co về đèn bằng CSS
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, W, H);
    if (this.host.tier === "full" && this.share > 0.5) drawVortex(c, g.center, g.half, pose.vortex, this.f.p, this.t, this.shades);
    if (!this.gl || this.gl.lost) this.dots(c, g, pose.reveal);
    drawFlyingGenie(c, g.lamp, this.spot, pose, { t: this.t, tint: this.tint, scale: this.size, lookX: this.f.dir === 1 ? -Math.sign(g.lamp.x - g.center.x) * (1 - pose.arms) : Math.sign(g.lamp.x - g.center.x) , home: this.home, figure: fig, detail: this.host.tier === "full" ? this.share : 0.4 });
    drawLampGlow(c, g.lamp, pose.lamp, pose.burst, this.tint.grey ? 42 : this.tint.hue, this.t);
  }

  /** Hạt dự phòng Canvas 2D (máy yếu, không WebGL, mất ngữ cảnh GPU). */
  private dots(c: CanvasRenderingContext2D, g: FlightGeom, R: number) {
    const D = this.data, n = Math.min(D.length / STRIDE, 260), main = cssRgb(this.shades.main), light = cssRgb(this.shades.light);
    c.save(); c.globalCompositeOperation = "lighter";
    for (let i = 0; i < n; i++) {
      const o = i * STRIDE, q = particleAt(g, { x: D[o], y: D[o + 1] }, D[o + 2], D[o + 3], R); if (q.a < 0.02) continue;
      c.globalAlpha = q.a; c.fillStyle = q.u < 0.2 || i % 5 === 0 ? light : main;
      c.beginPath(); c.arc(q.x, q.y, 2.2 + 1.6 * D[o + 3], 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  /** Về đích ngay (hết đường bay, tab bị ẩn, hoặc bảng tự báo đã đóng). Gỡ sạch canvas + style tạm. */
  finish() {
    const dir = this.f.dir; this.f = { p: dir === 1 ? 1 : 0, dir }; this.clear();
    if (dir === 1) this.host.onSettled(); else this.host.onLanded();
  }
  private clear() {
    cancelAnimationFrame(this.raf); this.raf = 0;
    window.removeEventListener("resize", this.onResize); document.removeEventListener("visibilitychange", this.onHide);
    this.gl?.dispose(); this.gl = null; this.glCanvas = null; this.c2d = null; this.box?.remove(); this.box = null; this.g = null; this.data = new Float32Array(0);
    if (this.overlay) { this.overlay.style.visibility = ""; this.overlay.style.removeProperty("--gf-dim"); delete this.overlay.dataset.flying; }
    if (this.panel) for (const k of ["transform", "transform-origin", "mask-image", "-webkit-mask-image", "opacity"]) this.panel.style.removeProperty(k);
    const lamp = this.host.lamp()?.style; lamp?.removeProperty("--gf-burst"); lamp?.removeProperty("--gf-lit");
  }
  /** Gỡ khi trang rời đi: dọn, không gọi callback. */
  dispose() { this.clear(); this.f = { p: 0, dir: 1 }; this.overlay = this.panel = null; }
}
