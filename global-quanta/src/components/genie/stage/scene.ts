// Cảnh AI Thần đèn bằng Canvas 2D (T1: không thêm thư viện 3D). Đèn dầu hoả thuỷ tinh Việt Nam (Q2) + khói dữ liệu + nhân vật KHÓI (Q3):
// hạt khói tụ vào đám mây điểm dáng bán thân, đuôi xoáy nối vào miệng thông phong. Mọi màu/tốc độ lấy từ SmokeParams (dữ liệu thật).
import type { GenieState } from "../core/types";
import type { Quality, SmokeParams } from "../core/smoke";
import { shotOf, type Shot } from "../core/director";
import type { Ritual } from "../core/rhythm";
import { FIGURE_STYLES, poseOf, sleepLevel, stepStyle, type FigureStyle, type MoodClass } from "../core/figure";
import { drawFigureBack, drawFigureFront, drawPosedFigure } from "./figureDraw";

export interface TickerItem { text: string; tone: "up" | "down" | "flat" | "info" }
/** Một khung cho lớp hạt ngoài (DA2 WebGL): cùng hình học với cảnh 2D để thân, đèn, mặt khớp từng điểm ảnh. */
export interface SmokeFrame {
  t: number; cx: number; mouthY: number; baseY: number; lampH: number; bodyScale: number; bodyCy: number; formed: number; hue: number; grey: boolean;
  speed: number; swirl: number; breathe: number; pointDir: number;
  /** DA3: shot của Director (ánh sáng nghi thức, tia sáng, bụi, hạt phim) + dầu = tiền mặt, lửa = nhịp phiên, con trỏ cho parallax. */
  shot: Shot; oil: number; flame: number; pointer: { x: number; y: number };
  /** DA5: 0..1 độ mở "kính lúp" khói chữ số quanh con trỏ (chỉ khi đã thành hình, con trỏ vừa di chuyển, không giảm hoạt ảnh). */
  lens: number;
}
/** Lớp hạt ngoài; không có -> cảnh 2D tự vẽ hạt (fallback). Chỉ là kiểu, không kéo three.js vào chunk sân khấu. */
export interface ParticleLayer { resize(W: number, H: number, dpr: number): void; setCount(count2d: number): void; render(f: SmokeFrame): void; dispose(): void; lost?: boolean; /** lớp tự vẽ đèn 3D -> cảnh 2D chỉ vẽ lửa + núm */ lamp3d?: boolean; setGlyphText?(text: string): void }
interface P { x: number; y: number; vx: number; vy: number; life: number; max: number; body: boolean; tx: number; ty: number; seed: number }

const TAU = Math.PI * 2;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Nửa bề rộng thân theo y (toạ độ chuẩn hoá: y −0,15 vai … 0,8 đuôi). */
function halfWidth(y: number): number {
  if (y < -0.15) return 0;
  if (y < 0.08) { const k = (y + 0.15) / 0.23; return 0.2 + 0.36 * Math.sqrt(k); } // vai tròn
  if (y < 0.45) return 0.56 - ((y - 0.08) / 0.37) * 0.2; // ngực -> eo
  if (y < 0.82) return 0.36 * (1 - (y - 0.45) / 0.37) + 0.04; // đuôi khói thu nhỏ
  return 0;
}
/** Trong dáng: đầu (elip), cổ, thân, hai tay khoanh trước ngực. `shrink` > 0 cho lõi trong (để dày hạt ở viền). */
function insideBody(x: number, y: number, shrink = 0): boolean {
  const hx = 0.19 - shrink, hy = 0.24 - shrink;
  const head = hx > 0 && hy > 0 && (x * x) / (hx * hx) + ((y + 0.6) * (y + 0.6)) / (hy * hy) <= 1;
  const neck = Math.abs(x) < 0.08 - shrink && y > -0.4 && y < -0.12;
  const torso = Math.abs(x) <= halfWidth(y) - shrink;
  const arms = y > 0.22 + shrink && y < 0.36 - shrink && Math.abs(x) < 0.62 - shrink; // tay khoanh
  return head || neck || torso || arms;
}
/** Đám mây điểm dáng bán thân (y 0 = vai, âm = lên trên). Lấy mẫu loại bỏ; lõi trong chỉ giữ 40% -> viền sáng như hologram. */
export function bodyCloud(n: number, seed = 7): [number, number][] {
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const out: [number, number][] = [];
  let guard = 0;
  while (out.length < n && guard++ < n * 60) {
    const x = r() * 1.5 - 0.75, y = r() * 1.7 - 0.86;
    if (!insideBody(x, y)) continue;
    if (insideBody(x, y, 0.07) && r() > 0.4) continue;
    out.push([x, y]);
  }
  return out;
}

/** Hình học của cảnh theo cỡ khung (dùng chung với đường bay T-222 để hai hình trùng nhau). */
export function sceneGeom(W: number, H: number) {
  const s = Math.min(W, H * 1.1);
  const cx = W / 2, baseY = H * 0.9, lampH = s * 0.3;
  const mouthY = baseY - lampH; // miệng thông phong
  // Đầu (y −0,86) cách mép trên ≥ 24 px; đuôi (y 0,8) chạm gần miệng thông phong.
  const bodyScale = Math.max(30, Math.min(W * 0.2, (mouthY - 34) / 1.66)), bodyCy = mouthY - 10 - 0.8 * bodyScale;
  return { s, cx, baseY, lampH, mouthY, bodyScale, bodyCy };
}

export class GenieScene {
  private ctx: CanvasRenderingContext2D;
  private W = 0; private H = 0; private dpr = 1;
  private ps: P[] = [];
  private cloud: [number, number][] = [];
  private raf = 0; private last = 0; private t = 0;
  private params: SmokeParams;
  private state: GenieState = "dormant"; private stateAt = 0;
  private pointer = { x: 0, y: 0 };
  private ticker: TickerItem[] = []; private tickerOffset = 0;
  private oil = 0.3; private flame = 1; private mouth = 0; private pointDir = 0;
  private sprites = new Map<number, HTMLCanvasElement>();
  private frames = 0; private fpsAt = 0; fps = 60;
  private reduced = false;
  private layer: ParticleLayer | null = null;
  private ritual: Ritual = "session";
  private mouthDecay = false; private tier: string | null = null;
  private pointerAt = -99; private glyphText = "";
  private camEl: HTMLElement | null = null; private camKey = "";
  /** T-229 (cờ genieFigure): thân là nhân vật của đường bay (figureDraw.ts), không phải đám mây hạt. Tắt = y như main. */
  private figureOn = false; private figStyle: FigureStyle = FIGURE_STYLES.flat;
  // T-229 F4: giọng diễn đích (theo độ rộng), ngoài giờ, bậc máy, mức ngủ gật đã làm mượt, lần tương tác gần nhất.
  private figTarget: MoodClass = "flat"; private closed = false; private quality: Quality = "high"; private sleepV = 0;
  // Đồng hồ thật (không bị kẹp 0,05 s/khung như t): máy chậm < 20 khung/giây vẫn ngủ đúng 20 s. restAt = lần cuối có tương tác / đổi trạng thái.
  private wall = 0; private restAt = 0;
  // T-229 F5: mức hạ cánh của đường bay (0..1). null = không có đường bay, nhân vật tự mọc từ đèn theo formed.
  private flightReveal: number | null = null;

  constructor(private canvas: HTMLCanvasElement, params: SmokeParams) {
    const c = canvas.getContext("2d");
    if (!c) throw new Error("Canvas 2D không khả dụng");
    this.ctx = c; this.params = params;
  }

  setParams(p: SmokeParams) { const grow = p.count !== this.params.count; this.params = p; if (grow) { this.alloc(); this.layer?.setCount(this.layerCount()); } }
  /** T-229: bật nhân vật. Hạt thân trả về làm khói tự do (2D và WebGL nhận formed = 0). */
  setFigure(on: boolean) { if (on === this.figureOn) return; this.figureOn = on; this.layer?.setCount(this.layerCount()); }
  /** Có nhân vật: lớp WebGL chỉ giữ phần khói tự do (38% như khi có đám mây), không thêm cột khói sáng trùm lên đầu. */
  /** T-229 F4: giọng diễn theo moodClass (GenieStage tính, có vùng trễ). Chuyển mượt ~1,2 s (stepStyle). */
  setMoodClass(m: MoodClass) { this.figTarget = m; }
  /** Ngoài giờ (mood.state === "closed"): đứng yên 20 s thì ngủ gật (Q3). */
  setClosed(b: boolean) { this.closed = b; }
  /** Bậc máy: trung bình bỏ tia sáng, thấp bỏ cả viền sáng (docs/than-den/15 §4). */
  setQuality(q: Quality) { this.quality = q; }
  /** Có tương tác (chạm, bấm, gõ): tỉnh ngủ, đếm lại 20 s. Rê chuột đã tính qua setPointer. */
  wake() { this.restAt = this.wall; }
  /**
   * T-229 F5: đường bay (cờ genieFlight) báo mức hạ cánh. Có số thì nhân vật đứng sẵn ở dáng đã thành hình (đúng chỗ đường bay hạ xuống),
   * độ đậm = k: bay ra 0 -> 1 (thân khói nhập vào nhân vật), thu về 1 -> 0. null = tự mọc từ đèn như F3/F4.
   */
  setFlightReveal(k: number | null) { this.flightReveal = k == null ? null : Math.max(0, Math.min(1, k)); }
  private layerCount() { return this.figureOn ? Math.max(1, Math.round(this.params.count * 0.38)) : this.params.count; }
  setState(s: GenieState) { if (s !== this.state) { this.state = s; this.stateAt = this.t; this.restAt = this.wall; } }
  setPointer(nx: number, ny: number) { this.pointerAt = this.t; this.restAt = this.wall; this.pointer = { x: Math.max(-1, Math.min(1, nx)), y: Math.max(-1, Math.min(1, ny)) }; }
  setTicker(items: TickerItem[]) { this.ticker = items.slice(0, 24); }
  setOil(level: number | null) { this.oil = level == null ? 0.3 : Math.max(0.04, Math.min(1, level)); }
  setFlame(f: number) { this.flame = f; }
  setMouth(m: number) { this.mouth = Math.max(0, Math.min(1, m)); this.mouthDecay = false; }
  /** DA4: một nhịp miệng cho một từ (sự kiện ranh giới từ của giọng nói / mốc ước lượng); tự khép trong ~0,2 s. */
  pulseMouth(k = 1) { this.mouth = Math.max(this.mouth, Math.min(1, k)); this.mouthDecay = true; }
  /** DA4: bậc câu trả lời đang nói (C = có vòng sáng thứ hai quanh AI Thần đèn). */
  setTier(t: string | null) { this.tier = t; }
  setPoint(dir: number) { this.pointDir = Math.max(-1, Math.min(1, dir)); }
  setReduced(r: boolean) { this.reduced = r; }
  /** Gắn / gỡ lớp hạt WebGL. Mất ngữ cảnh GPU -> tự gỡ, quay lại hạt 2D. */
  attachLayer(l: ParticleLayer | null) {
    if (this.layer && this.layer !== l) this.layer.dispose();
    this.layer = l;
    if (l) { l.resize(this.W, this.H, this.dpr); l.setCount(this.layerCount()); l.setGlyphText?.(this.glyphText); }
  }
  /** Điểm xuất phát vệt dẫn đường (bàn tay phải của AI Thần đèn) theo toạ độ khung nhìn. */
  anchor(): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect(), g = this.geom();
    return { x: r.left + g.cx + g.bodyScale * 0.55, y: r.top + g.bodyCy + g.bodyScale * 0.28 };
  }
  get renderer(): "webgl" | "2d" { return this.layer ? "webgl" : "2d"; }
  setRitual(r: Ritual) { this.ritual = r; }
  /** DA5: chuỗi chữ số thật cho "khói chữ số" (chỉ lớp WebGL dùng). */
  setGlyphText(text: string) { this.glyphText = text; this.layer?.setGlyphText?.(text); }
  /** Phần tử bọc cả hai canvas: Director đẩy máy quay (dolly / parallax) bằng transform CSS -> hai lớp luôn khớp nhau. */
  setCamera(el: HTMLElement | null) { this.camEl = el; this.camKey = ""; }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(1.5, window.devicePixelRatio || 1);
    this.W = Math.max(1, r.width); this.H = Math.max(1, r.height);
    this.canvas.width = Math.round(this.W * this.dpr); this.canvas.height = Math.round(this.H * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.alloc();
    this.layer?.resize(this.W, this.H, this.dpr);
  }

  private geom() { return sceneGeom(this.W, this.H); }

  private alloc() {
    const n = this.params.count;
    this.cloud = bodyCloud(Math.round(n * 0.62));
    const g = this.geom();
    while (this.ps.length < n) this.ps.push(this.spawn(g.cx, g.mouthY, true));
    if (this.ps.length > n) this.ps.length = n;
    this.ps.forEach((p, i) => { p.body = i < this.cloud.length; });
  }

  private spawn(cx: number, y: number, scatter = false): P {
    return { x: cx + rnd(-3, 3), y: y - (scatter ? rnd(0, this.H * 0.4) : 0), vx: rnd(-0.2, 0.2), vy: rnd(-1.2, -0.4), life: scatter ? rnd(0, 1) : 0, max: rnd(2.2, 4.5), body: false, tx: 0, ty: 0, seed: Math.random() * 1000 };
  }

  private sprite(hue: number, grey: boolean): HTMLCanvasElement {
    const key = grey ? -1 : Math.round(hue / 6) * 6;
    let c = this.sprites.get(key);
    if (!c) {
      c = document.createElement("canvas"); c.width = c.height = 32;
      const x = c.getContext("2d")!, gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
      const col = grey ? "hsla(0,0%,70%," : `hsla(${key},85%,62%,`;
      gr.addColorStop(0, `${col}0.9)`); gr.addColorStop(0.35, `${col}0.35)`); gr.addColorStop(1, `${col}0)`);
      x.fillStyle = gr; x.fillRect(0, 0, 32, 32); this.sprites.set(key, c);
    }
    return c;
  }

  /** Mức "thành hình" 0..1 theo trạng thái (2,5 s triệu hồi, 1,5 s trở về). */
  private formed(): number {
    const age = this.t - this.stateAt;
    if (this.state === "dormant" || this.state === "offline") return this.state === "offline" ? 0.55 : 0;
    if (this.state === "summoning") return Math.min(1, age / 2.5);
    if (this.state === "returning") return Math.max(0, 1 - age / 1.5);
    return 1;
  }

  start() { if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); } }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }
  dispose() { this.stop(); this.ps = []; this.sprites.clear(); this.layer?.dispose(); this.layer = null; }

  /** Vẽ đúng một khung (giảm hoạt ảnh: gọi khi đổi trạng thái thay cho vòng lặp). */
  renderOnce(dt = 1 / 30) { this.update(dt); this.draw(); }

  private loop = (now: number) => {
    const raw = (now - this.last) / 1000, dt = Math.min(0.05, raw); this.last = now;
    this.frames++; if (now - this.fpsAt >= 1000) { this.fps = this.frames; this.frames = 0; this.fpsAt = now; }
    this.update(dt, Math.min(1, Math.max(0, raw))); this.draw();
    this.raf = requestAnimationFrame(this.loop);
  };

  private update(dt: number, wallDt = dt) {
    const sp = this.params.speed, sw = this.params.swirl;
    this.t += dt; this.tickerOffset += dt * 18 * Math.max(0.3, sp);
    const g = this.geom(), f = this.formed(), t = this.t;
    if (this.mouthDecay) this.mouth = Math.max(0, this.mouth - dt * 5);
    this.wall += wallDt;
    if (this.figureOn) this.stepFigure(dt);
    const breathe = Math.sin(t * 1.6) * 0.012 + this.mouth * 0.03;
    if (this.layer?.lost) this.attachLayer(null);
    if (this.layer) return; // hạt chạy trên GPU
    let bi = 0;
    for (const p of this.ps) {
      if (p.body && f > 0 && !this.figureOn && bi < this.cloud.length) {
        const [nx, ny] = this.cloud[bi++];
        // Tay phải giơ chỉ khi có hướng chỉ (alert / dẫn đường): kéo các điểm vai phải ra ngoài.
        const arm = this.pointDir !== 0 && nx > 0.3 && ny > 0.2 && ny < 0.38 ? this.pointDir * 0.45 : 0;
        const tx = g.cx + (nx * (1 + breathe) + arm) * g.bodyScale + Math.sin(t * 0.7 + p.seed) * 2.2 * sw;
        const ty = g.bodyCy + ny * g.bodyScale * (1 + breathe) + Math.cos(t * 0.9 + p.seed) * 2.2 * sw;
        // Đuôi xoáy: điểm thấp nhất của thân trôi xuống miệng thông phong.
        const tail = ny > 0.5 ? (ny - 0.5) / 0.32 : 0;
        const ttx = tx + (g.cx - tx) * tail * 0.9 + Math.sin(t * 2 + ny * 9) * 10 * tail, tty = ty + (g.mouthY - ty) * tail * 0.6;
        const k = (this.state === "summoning" || this.state === "returning" ? 3.2 : 6) * dt;
        const gx = g.cx + (ttx - g.cx) * f, gy = g.mouthY + (tty - g.mouthY) * f;
        p.x += (gx - p.x) * Math.min(1, k); p.y += (gy - p.y) * Math.min(1, k);
        p.life = 0.5; continue;
      }
      // Khói tự do: bay lên từ miệng thông phong, xoáy theo trường sin (độ xoáy = turbulence).
      p.life += dt / p.max;
      if (p.life >= 1 || p.y < -20) { const keep = this.figureOn && p.body; Object.assign(p, this.spawn(g.cx, g.mouthY)); if (keep) p.body = true; continue; } // T-229: giữ vai hạt thân để tắt cờ thì về đám mây
      const ang = Math.sin(p.x * 0.012 + t * 0.6 * sp) * Math.cos(p.y * 0.01 - t * 0.4 * sp) * Math.PI * sw;
      p.vx += Math.cos(ang) * 6 * dt * sw; p.vy += (Math.sin(ang) * 3 - 16) * dt;
      p.vx *= 0.985; p.vy *= 0.985;
      p.x += p.vx * sp * 60 * dt * 0.5; p.y += p.vy * sp * 60 * dt * 0.5;
    }
  }

  private draw() {
    const c = this.ctx, { W, H } = this, g = this.geom(), P = this.params, t = this.t, f = this.formed();
    const shot = shotOf({ state: this.state, age: t - this.stateAt, t, ritual: this.ritual, pointer: this.pointer, reduced: this.reduced });
    this.applyCamera(shot, g);
    c.clearRect(0, 0, W, H);
    const hue = this.state === "bullish" ? Math.max(P.hue, 120) : this.state === "bearish" ? Math.min(P.hue, 16) : P.hue;
    this.drawPedestal(g, t);
    this.drawRays(g, t, hue);
    // Hạt khói (cộng sáng). Có lớp WebGL thì GPU vẽ hạt ở canvas phía dưới, cảnh 2D chỉ vẽ đèn / mặt / chữ.
    c.globalCompositeOperation = "lighter";
    const spr = this.layer ? null : this.sprite(this.state === "thinking" ? 238 : hue, P.grey);
    if (this.layer) this.layer.render({ t, cx: g.cx, mouthY: g.mouthY, baseY: g.baseY, lampH: g.lampH, bodyScale: g.bodyScale, bodyCy: g.bodyCy, formed: this.figureOn ? 0 : f, hue: this.state === "thinking" ? 238 : hue, grey: P.grey, speed: P.speed, swirl: P.swirl, breathe: Math.sin(t * 1.6) * 0.012 + this.mouth * 0.03, pointDir: this.pointDir, shot, oil: this.oil, flame: this.flame, pointer: this.pointer,
      lens: this.reduced || f < 0.9 ? 0 : Math.max(0, Math.min(1, (3 - (t - this.pointerAt)) / 0.6)) });
    else for (const p of this.ps) {
      if (p.body && this.figureOn) continue; // T-229: hạt thân không vẽ khi có nhân vật
      const body = p.body && f > 0;
      const a = body ? 0.55 * f + 0.05 : Math.sin(Math.PI * Math.min(1, p.life)) * 0.45;
      if (a <= 0.01) continue;
      const sz = body ? 7 : 6 + p.life * 22;
      c.globalAlpha = a * (P.grey ? 0.5 : 1);
      c.drawImage(spr!, p.x - sz / 2, p.y - sz / 2, sz, sz);
    }
    if (this.figureOn) this.drawFigure(g, f, hue, t);
    else if (f > 0.6) this.drawFace(g, f, hue);
    if (f > 0.6 && this.tier === "C") this.drawTierRing(g, f, t);
    if (this.state === "thinking") this.drawOrb(g, t);
    c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
    this.drawTicker(g, "back");
    this.drawLamp(g, t, hue, !this.layer?.lamp3d);
    if (shot.flash > 0.01) this.drawFlash(g, shot.flash);
    this.drawTicker(g, "front");
    this.drawScanlines(t);
  }

  /** Scanline hologram 2–3 px trôi dọc ~40 px/s, độ mờ 6–10%; offline dày hơn (đặc tả mục 10, trạng thái offline). */
  private drawScanlines(t: number) {
    const c = this.ctx, off = this.state === "offline", gap = off ? 4 : 3, h = off ? 2 : 1;
    const shift = this.reduced ? 0 : (t * 40) % gap;
    c.fillStyle = `rgba(255,255,255,${off ? 0.07 : 0.035})`;
    for (let y = -gap + shift; y < this.H; y += gap) c.fillRect(0, y, this.W, h);
  }

  private drawPedestal(g: ReturnType<GenieScene["geom"]>, t: number) {
    const c = this.ctx, rx0 = g.s * 0.42, ry0 = rx0 * 0.2;
    c.save(); c.translate(g.cx, g.baseY);
    for (let i = 0; i < 5; i++) {
      const rx = rx0 * (1 - i * 0.14), ry = ry0 * (1 - i * 0.14), period = 6 + i * 6;
      c.strokeStyle = `rgba(242,245,247,${0.1 + i * 0.03})`; c.lineWidth = i === 0 ? 1.4 : 1;
      c.setLineDash(i % 2 ? [3, 9] : [18, 6]); c.lineDashOffset = ((t / period) * 200 * (i % 2 ? -1 : 1)) % 200;
      c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, TAU); c.stroke();
    }
    c.setLineDash([]);
    const gr = c.createRadialGradient(0, 0, 0, 0, 0, rx0);
    gr.addColorStop(0, "rgba(242,245,247,0.16)"); gr.addColorStop(1, "rgba(242,245,247,0)");
    c.fillStyle = gr; c.beginPath(); c.ellipse(0, 0, rx0, ry0, 0, 0, TAU); c.fill();
    c.restore();
  }

  private drawRays(g: ReturnType<GenieScene["geom"]>, t: number, hue: number) {
    const c = this.ctx, n = 32, rx = g.s * 0.36;
    c.save(); c.globalCompositeOperation = "lighter";
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, x = g.cx + Math.cos(a) * rx * 0.92, y = g.baseY + Math.sin(a) * rx * 0.18;
      const h = (40 + 120 * (0.5 + 0.5 * Math.sin(t * (1 + (i % 5) * 0.3) + i))) * Math.min(1.6, this.params.count / 1400) * (this.reduced ? 0.6 : 1);
      const gr = c.createLinearGradient(x, y, x, y - h);
      gr.addColorStop(0, `hsla(${hue},70%,70%,${Math.sin(a) > 0 ? 0.22 : 0.08})`); gr.addColorStop(1, `hsla(${hue},70%,70%,0)`);
      c.strokeStyle = gr; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - h); c.stroke();
    }
    c.restore();
  }

  private applyCamera(s: Shot, g: ReturnType<GenieScene["geom"]>) {
    const el = this.camEl; if (!el) return;
    const key = `${s.zoom.toFixed(4)}|${s.panX.toFixed(1)}|${s.panY.toFixed(1)}|${Math.round(g.cx)}|${Math.round(g.mouthY)}`;
    if (key === this.camKey) return; this.camKey = key;
    el.style.transformOrigin = `${Math.round(g.cx)}px ${Math.round(g.mouthY)}px`; // máy quay xoay quanh miệng thông phong
    el.style.transform = s.zoom === 1 && s.panX === 0 && s.panY === 0 ? "" : `translate3d(${s.panX.toFixed(1)}px,${s.panY.toFixed(1)}px,0) scale(${s.zoom.toFixed(4)})`;
  }

  /** Chớp sáng nhỏ ở miệng thông phong khi khói bị hút về đèn (hồi 6). */
  private drawFlash(g: ReturnType<GenieScene["geom"]>, k: number) {
    const c = this.ctx, r = g.lampH * 0.5;
    c.save(); c.globalCompositeOperation = "lighter"; c.globalAlpha = k;
    const gr = c.createRadialGradient(g.cx, g.mouthY, 0, g.cx, g.mouthY, r);
    gr.addColorStop(0, "rgba(255,248,230,0.95)"); gr.addColorStop(0.3, "rgba(255,220,160,0.4)"); gr.addColorStop(1, "rgba(255,220,160,0)");
    c.fillStyle = gr; c.fillRect(g.cx - r, g.mouthY - r, r * 2, r * 2); c.restore();
  }

  private drawLamp(g: ReturnType<GenieScene["geom"]>, t: number, hue: number, body = true) {
    const c = this.ctx, k = g.lampH, x = g.cx, b = g.baseY;
    const brass = (a: number) => `rgba(214,178,110,${a})`;
    c.save();
    if (body) {
    // Chân đèn
    c.fillStyle = "rgba(26,30,36,0.9)"; c.strokeStyle = brass(0.55); c.lineWidth = 1.2;
    c.beginPath(); c.ellipse(x, b - k * 0.02, k * 0.26, k * 0.05, 0, 0, TAU); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(x - k * 0.08, b - k * 0.04); c.quadraticCurveTo(x - k * 0.05, b - k * 0.12, x - k * 0.06, b - k * 0.16);
    c.lineTo(x + k * 0.06, b - k * 0.16); c.quadraticCurveTo(x + k * 0.05, b - k * 0.12, x + k * 0.08, b - k * 0.04); c.closePath(); c.fill(); c.stroke();
    // Bầu dầu thuỷ tinh — mực dầu = tỷ trọng tiền mặt HL (R9, chỉ mô tả)
    const by = b - k * 0.3, brx = k * 0.22, bry = k * 0.14;
    c.save(); c.beginPath(); c.ellipse(x, by, brx, bry, 0, 0, TAU); c.clip();
    c.fillStyle = "rgba(242,245,247,0.05)"; c.fillRect(x - brx, by - bry, brx * 2, bry * 2);
    const oy = by + bry - bry * 2 * this.oil;
    const og = c.createLinearGradient(0, oy, 0, by + bry); og.addColorStop(0, brass(0.55)); og.addColorStop(1, brass(0.25));
    c.fillStyle = og; c.fillRect(x - brx, oy + Math.sin(t * 1.2) * 1.2, brx * 2, by + bry - oy);
    c.restore();
    c.strokeStyle = "rgba(242,245,247,0.55)"; c.lineWidth = 1.2; c.beginPath(); c.ellipse(x, by, brx, bry, 0, 0, TAU); c.stroke();
    c.strokeStyle = "rgba(255,255,255,0.35)"; c.beginPath(); c.ellipse(x - brx * 0.35, by - bry * 0.35, brx * 0.3, bry * 0.25, -0.5, Math.PI * 1.1, Math.PI * 1.7); c.stroke();
    // Cổ đèn + núm vặn bấc
    c.fillStyle = "rgba(40,36,30,0.95)"; c.strokeStyle = brass(0.8);
    c.beginPath(); c.rect(x - k * 0.09, b - k * 0.5, k * 0.18, k * 0.07); c.fill(); c.stroke();
    }
    // Núm vặn bấc (cả hai chế độ).
    c.fillStyle = "rgba(40,36,30,0.95)"; c.strokeStyle = brass(0.8); c.lineWidth = 1.2;
    c.beginPath(); c.arc(x + k * 0.13, b - k * 0.465, k * 0.025, 0, TAU); c.fill(); c.stroke();
    const top = g.mouthY, neck = b - k * 0.5, mid = (top + neck) / 2 + k * 0.05, w0 = k * 0.07, w1 = k * 0.16, w2 = k * 0.055;
    if (body) {
    // Thông phong (bóng đèn thuỷ tinh): cổ hẹp, phình giữa, miệng hẹp
    const glass = () => { c.beginPath(); c.moveTo(x - w0, neck); c.bezierCurveTo(x - w1 * 1.25, mid + k * 0.08, x - w1 * 0.9, mid - k * 0.12, x - w2, top); c.lineTo(x + w2, top); c.bezierCurveTo(x + w1 * 0.9, mid - k * 0.12, x + w1 * 1.25, mid + k * 0.08, x + w0, neck); c.closePath(); };
    glass(); const gg = c.createLinearGradient(x - w1, 0, x + w1, 0); gg.addColorStop(0, "rgba(242,245,247,0.16)"); gg.addColorStop(0.5, "rgba(242,245,247,0.03)"); gg.addColorStop(1, "rgba(242,245,247,0.12)");
    c.fillStyle = gg; c.fill(); c.strokeStyle = "rgba(242,245,247,0.6)"; c.lineWidth = 1.1; c.stroke();
    }
    // Ngọn lửa — màu theo khói, độ cao theo nghi thức phiên
    const fl = this.flame * (1 + (this.reduced ? 0 : Math.sin(t * 9) * 0.05 + Math.sin(t * 23) * 0.03));
    const fh = k * 0.16 * fl, fy = neck - k * 0.01;
    c.globalCompositeOperation = "lighter";
    const fg = c.createRadialGradient(x, fy - fh * 0.35, 0, x, fy - fh * 0.35, fh);
    fg.addColorStop(0, "rgba(255,250,235,0.95)"); fg.addColorStop(0.35, `hsla(${hue},90%,62%,0.75)`); fg.addColorStop(1, `hsla(${hue},90%,50%,0)`);
    c.fillStyle = fg; c.beginPath(); c.moveTo(x, fy - fh); c.quadraticCurveTo(x + fh * 0.32, fy - fh * 0.3, x, fy); c.quadraticCurveTo(x - fh * 0.32, fy - fh * 0.3, x, fy - fh); c.fill();
    const halo = c.createRadialGradient(x, fy - fh * 0.4, 0, x, fy - fh * 0.4, k * 0.4);
    halo.addColorStop(0, `hsla(${hue},80%,60%,${0.18 * fl})`); halo.addColorStop(1, `hsla(${hue},80%,60%,0)`);
    c.fillStyle = halo; c.fillRect(x - k * 0.4, fy - k * 0.8, k * 0.8, k * 0.8);
    c.restore();
  }

  /** Ngọc trạng thái trên trán (đặc tả mục 9) — màu theo ngữ nghĩa chuẩn kính; cảnh báo nhấp nháy ≤ 2 lần/giây. */
  private gemColor(): string | null {
    switch (this.state) {
      case "bullish": return "53,224,140";
      case "bearish": return "255,107,90";
      case "alert": return Math.floor(this.t * 4) % 2 === 0 ? "255,181,71" : null;
      case "thinking": return "122,123,255";
      case "offline": return "150,150,150";
      default: return "242,245,247";
    }
  }

  /**
   * T-229 F3: nhân vật trong khung của đám mây hạt cũ (đỉnh lửa ≈ bodyCy − 0,87·bodyScale như đỉnh đầu đám mây, eo ≈ bodyCy + 0,6·bodyScale) + đuôi khói eo → miệng thông phong.
   * Hiện ra: từ miệng đèn lên, lớn dần theo formed. F3 dùng giọng diễn Đi ngang; ba giọng theo thị trường ở F4.
   */
  /** T-229 F4: một bước giọng diễn + mức ngủ. Ngủ lên theo dốc sleepLevel (1,5 s), tỉnh trong ~0,6 s (dụi mắt). */
  private stepFigure(dt: number) {
    this.figStyle = stepStyle(this.figStyle, FIGURE_STYLES[this.figTarget], dt, this.reduced);
    // Trạng thái nghỉ: idle, hoặc granting (bảng có điều ước thì đứng ở granting sau lời chào, không về idle).
    const rest = this.state === "idle" || this.state === "granting";
    const idle = rest ? this.wall - this.restAt : 0;
    const goal = sleepLevel(this.closed, idle);
    this.sleepV = this.reduced || goal >= this.sleepV ? goal : Math.max(goal, this.sleepV - dt / 0.6);
  }

  private drawFigure(g: ReturnType<GenieScene["geom"]>, f: number, hue: number, t0: number) {
    // Giảm chuyển động: nhân vật đứng yên hẳn (đuôi khói, lửa tóc, chớp mắt, đốm, sao, tia, "z" dùng một mốc thời gian cố định).
    // Vẫn đổi dáng theo trạng thái và nhìn theo con trỏ (đó là phản hồi tương tác, không phải chuyển động tự chạy).
    const t = this.reduced ? 1 : t0;
    const link = this.flightReveal; // F5: có đường bay thì dáng đã thành hình, độ đậm theo mức hạ cánh
    if (link == null ? f <= 0.02 : link <= 0.01) return;
    const c = this.ctx, P = this.params, k = link == null ? f * f * (3 - 2 * f) : 1, vis = link == null ? Math.min(1, k * 1.4) : link, lv = link ?? 1, S = g.bodyScale * (0.55 + 0.45 * k);
    const x = g.cx, y = g.mouthY + (g.bodyCy + 0.52 * g.bodyScale - g.mouthY) * k, waistY = y + 0.08 * S;
    const spr = this.sprite(hue, P.grey);
    c.save(); c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 70; i++) {
      const r1 = Math.sin(i * 127.1) * 43758.5453, r = r1 - Math.floor(r1), s = (r + t * (0.25 + 0.2 * r)) % 1;
      const px = x + Math.sin(s * 9 - t * 3 + i) * S * 0.08 * s, py = g.mouthY + (waistY - g.mouthY) * s, z = 5 + S * 0.25 * s;
      c.globalAlpha = 0.18 * k * lv * (1 - 0.5 * s) * (P.grey ? 0.5 : 1); c.drawImage(spr, px - z / 2, py - z / 2, z, z);
    }
    c.restore();
    const q = this.quality, st: FigureStyle = { ...this.figStyle, rays: q === "high" ? this.figStyle.rays : 0, rim: q === "low" ? 0 : this.figStyle.rim, vignette: q === "low" ? 0 : this.figStyle.vignette };
    const pose = poseOf(this.state, st, { t, mouth: this.mouth, point: this.pointDir, sleep: this.sleepV, reduced: this.reduced });
    const ptrLive = t0 - this.pointerAt < 3, lookX = ptrLive ? this.pointer.x : Math.sin(t * 0.5) * 0.4 * (this.reduced ? 0 : 1);
    // Cảnh đang ở chế độ cộng sáng của hạt khói: nhân vật vẽ thường để da/mắt không bị cộng thành trắng.
    c.save(); c.globalCompositeOperation = "source-over"; c.translate(x, y - pose.hop * S * 0.09); c.rotate(pose.tilt); c.scale(S * pose.sx, S * pose.sy);
    const look = { tint: { hue, grey: P.grey }, t, lookX, lookY: ptrLive ? this.pointer.y * 0.6 + pose.lookY : pose.lookY, alpha: vis };
    drawFigureBack(c, st, look); drawPosedFigure(c, pose, st, look); drawFigureFront(c, pose, st, look);
    c.restore();
    if (st.vignette > 0.01) { // góc tối (giọng C): tối dần ra mép cảnh, giữa sáng
      const { W, H } = this, r = Math.hypot(W, H) / 2, gr = c.createRadialGradient(x, y, r * 0.25, W / 2, H / 2, r);
      gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, `rgba(0,0,0,${(0.55 * st.vignette * k * lv).toFixed(3)})`);
      c.save(); c.globalCompositeOperation = "source-over"; c.globalAlpha = 1; c.fillStyle = gr; c.fillRect(0, 0, W, H); c.restore();
    }
  }

  private drawFace(g: ReturnType<GenieScene["geom"]>, f: number, hue: number) {
    const c = this.ctx, hy = g.bodyCy - 0.6 * g.bodyScale, ex = 0.075 * g.bodyScale, r = Math.max(2.2, g.bodyScale * 0.022);
    const gem = this.gemColor();
    if (gem) {
      const gy = hy - g.bodyScale * 0.13, gr0 = c.createRadialGradient(g.cx, gy, 0, g.cx, gy, r * 4);
      gr0.addColorStop(0, `rgba(${gem},0.95)`); gr0.addColorStop(1, `rgba(${gem},0)`);
      c.globalAlpha = f; c.fillStyle = gr0; c.beginPath(); c.arc(g.cx, gy, r * 4, 0, TAU); c.fill();
    }
    const blink = (this.t % 4.6) < 0.12 ? 0.15 : 1;
    for (const sgn of [-1, 1]) {
      const x = g.cx + sgn * ex, y = hy;
      c.globalAlpha = 0.9 * f;
      const gr = c.createRadialGradient(x, y, 0, x, y, r * 3); gr.addColorStop(0, `hsla(${hue},90%,85%,0.9)`); gr.addColorStop(1, `hsla(${hue},90%,70%,0)`);
      c.fillStyle = gr; c.beginPath(); c.ellipse(x, y, r * 3, r * 3 * blink, 0, 0, TAU); c.fill();
      c.globalCompositeOperation = "source-over"; c.fillStyle = "rgba(10,12,16,0.9)";
      c.beginPath(); c.ellipse(x + this.pointer.x * r * 0.9, y + this.pointer.y * r * 0.6, r * 0.6, r * 0.6 * blink, 0, 0, TAU); c.fill();
      c.globalCompositeOperation = "lighter";
    }
    // Khẩu hình phát sáng: mở theo nhịp từng từ (DA4).
    if (this.mouth > 0.04) {
      const my = hy + g.bodyScale * 0.13, mw = g.bodyScale * 0.055, mh = Math.max(1, g.bodyScale * 0.028 * this.mouth);
      c.globalAlpha = 0.85 * f * Math.min(1, this.mouth * 1.5); c.fillStyle = `hsla(${hue},90%,82%,0.9)`;
      c.beginPath(); c.ellipse(g.cx, my, mw, mh, 0, 0, TAU); c.fill();
    }
  }

  /** Vòng sáng bậc C (Gemini đã kiểm chứng số): hai vành elip nghiêng quay ngược nhau quanh thân. Chỉ là nhãn mức trả lời, không phải tín hiệu. */
  private drawTierRing(g: ReturnType<GenieScene["geom"]>, f: number, t: number) {
    const c = this.ctx, rx = g.bodyScale * 0.78, ry = rx * 0.2, cy = g.bodyCy + g.bodyScale * 0.08, spin = this.reduced ? 0 : t;
    c.save(); c.globalCompositeOperation = "lighter"; c.lineCap = "round";
    for (const [k, dir, a] of [[1, 1, 0.55], [0.86, -1, 0.32]] as const) {
      c.globalAlpha = a * f; c.strokeStyle = "rgb(122,123,255)"; c.lineWidth = k === 1 ? 1.6 : 1;
      c.setLineDash([g.bodyScale * 0.18, g.bodyScale * 0.07]); c.lineDashOffset = dir * spin * 40;
      c.beginPath(); c.ellipse(g.cx, cy, rx * k, ry * k, -0.12 * dir, 0, TAU); c.stroke();
    }
    c.restore();
  }

  private drawOrb(g: ReturnType<GenieScene["geom"]>, t: number) {
    const c = this.ctx, ox = g.cx + g.bodyScale * 0.55, oy = g.bodyCy + g.bodyScale * 0.2, r = g.bodyScale * 0.12;
    const spr = this.sprite(238, false);
    for (let i = 0; i < 40; i++) {
      const a = t * 2.4 + (i / 40) * TAU, rr = r * (0.6 + 0.4 * Math.sin(i * 1.7 + t));
      c.globalAlpha = 0.5; c.drawImage(spr, ox + Math.cos(a) * rr - 5, oy + Math.sin(a) * rr * 0.7 - 5, 10, 10);
    }
  }

  private drawTicker(g: ReturnType<GenieScene["geom"]>, half: "back" | "front") {
    if (!this.ticker.length) return;
    const c = this.ctx, rx = g.s * 0.47, ry = rx * 0.22, n = this.ticker.length;
    c.save(); c.font = "600 12px 'Be Vietnam Pro', Inter, system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    const items = this.ticker.map((it, i) => {
      const a = ((i / n) * TAU + this.tickerOffset / 180) % TAU;
      return { it, a, depth: Math.sin(a) };
    }).sort((p, q) => p.depth - q.depth);
    for (const { it, a, depth } of items) {
      if ((half === "back") !== (depth < 0)) continue;
      const x = g.cx + Math.cos(a) * rx, y = g.baseY + 6 + Math.sin(a) * ry;
      let alpha = 0.25 + 0.75 * ((depth + 1) / 2);
      // Đèn 3D nằm ở lớp WebGL bên dưới: chữ nửa sau đi ngang sau bầu đèn thì gần như khuất (đúng chiều sâu).
      if (half === "back" && this.layer?.lamp3d && Math.abs(x - g.cx) < g.lampH * 0.3) alpha *= 0.12;
      const col = it.tone === "up" ? "53,224,140" : it.tone === "down" ? "255,107,90" : it.tone === "flat" ? "242,209,75" : "242,245,247";
      c.globalAlpha = alpha; c.fillStyle = `rgb(${col})`;
      c.save(); c.translate(x, y); c.scale(0.8 + 0.25 * ((depth + 1) / 2), 0.8 + 0.25 * ((depth + 1) / 2)); c.fillText(it.text, 0, 0); c.restore();
    }
    c.restore();
  }
}
