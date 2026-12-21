// DA2 — Lớp khói WebGL (three.js, chunk riêng, chỉ tải khi mở sân khấu). Toàn bộ chuyển động hạt tính trên GPU,
// không cập nhật CPU từng hạt: khói tự do bay lên từ miệng thông phong theo trường xoáy "curl" của một hàm thế tự viết
// (K6: không chép shader ngoài), hạt thân tụ dần thành dáng AI Thần đèn từ đuôi lên đầu theo mức thành hình. Bloom nửa độ phân giải
// (2 lượt mờ tách trục) cộng lên trên. Mọi màu / tốc độ / độ xoáy vẫn đến từ SmokeParams (dữ liệu thật) qua GenieScene.
import {
  BufferAttribute, BufferGeometry, CustomBlending, AddEquation, OneFactor, SrcAlphaFactor, HalfFloatType, LinearFilter,
  CanvasTexture, Mesh, OrthographicCamera, PlaneGeometry, Points, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
  type IUniform,
} from "three";
import { bodyCloud, type ParticleLayer, type SmokeFrame } from "./scene";
import { CineFx } from "./glCine";
import { glyphSet, layoutGlyphs } from "../core/digits";

/** Số hạt GPU theo số hạt 2D (GPU gánh gấp 3, trần 8.000 để máy yếu vẫn ≥ 50 FPS). */
export function glCount(count2d: number): number { return Math.max(300, Math.min(8000, Math.round(count2d * 3))); }

/**
 * DA6: độ sáng hạt thân theo MẬT ĐỘ trên diện tích (số hạt thân / bodyScale²) để thân không cháy trắng ở màn nhỏ và không
 * thưa tối ở bậc thấp / giảm hoạt ảnh. Hiệu chỉnh: 1920 px bậc cao (≈ 4.836 hạt thân, bodyScale ≈ 155) giữ 0,6 như DA2–DA5.
 */
export function bodyAlpha(nBody: number, bodyScale: number): number {
  const k = (0.6 * 4836) / (155 * 155);
  return Math.max(0.12, Math.min(1, (k * bodyScale * bodyScale) / Math.max(1, nBody)));
}

/** DA6: khói tự do đặc lại khi cảnh thấp (đường bay ngắn) -> giảm sáng theo diện tích cảnh. */
export function freeAlpha(bodyScale: number): number { const r = bodyScale / 155; return Math.max(0.3, Math.min(1, r * r)); }
/** DA6: cỡ hạt thân (px) — ít hạt / thân to thì hạt to hơn để thân không thưa; 5 px ở 1920 bậc cao. */
export function bodySize(nBody: number, bodyScale: number): number {
  return 5 * Math.max(0.8, Math.min(2.2, Math.sqrt(4836 / Math.max(1, nBody)) * (bodyScale / 155)));
}

/** hsl (độ, %, %) -> rgb 0..1 — thuần, để test. */
export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const S = s / 100, L = l / 100, k = (n: number) => (n + h / 30) % 12, a = S * Math.min(L, 1 - L);
  const f = (n: number) => L - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)];
}

const ADD = { blending: CustomBlending, blendEquation: AddEquation, blendSrc: SrcAlphaFactor, blendDst: OneFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneFactor } as const;
/** Cộng ảnh đã nhân alpha sẵn (bộ đệm bloom). */
const ADD_PM = { ...ADD, blendSrc: OneFactor } as const;

// Hàm thế ψ(x, y, t) là tổng sóng sin; trường vận tốc = (∂ψ/∂y, −∂ψ/∂x) nên không phân kỳ: khói cuộn mà không tụ cục.
const VERT = /* glsl */ `
attribute vec3 aSeed; // seed 0..1, tuổi thọ (giây), pha 0..1
attribute vec3 aGlyph; // DA5: chỉ số ký tự (−1 = không), tâm ô chữ (toạ độ thân chuẩn hoá)
uniform float uLens, uLensR, uGlyphOn, uBodyK, uFreeK, uBodySize;
uniform vec2 uPtrPx;
varying float vGlyph, vLens;
uniform float uNorm, uClock, uT, uCx, uMouthY, uScale, uBodyCy, uFormed, uSwirl, uBreathe, uPoint, uPx, uRise;
uniform vec2 uRes;
varying float vA;
vec2 curl(vec2 p, float t) {
  float a1 = 1.7 * p.x + t, b1 = 1.3 * p.y - 0.7 * t, c = 1.3 * p.x + 2.9 * p.y - 1.1 * t;
  float dx = 1.7 * cos(a1) * cos(b1) + 0.65 * cos(c);
  float dy = -1.3 * sin(a1) * sin(b1) + 1.45 * cos(c);
  return vec2(dy, -dx) / 3.2;
}
void main() {
  float seed = aSeed.x, life = fract(uClock / aSeed.y + aSeed.z);
  // Khói tự do: đi lên, lệch nhẹ, cuộn theo curl hai bước.
  // Loang rộng dần theo tuổi (khói thật nở ra khi bay lên), lệch trái/phải theo seed.
  vec2 base = vec2(uCx + (seed - 0.5) * (8.0 + life * uScale * 1.1) + sin(life * 5.0 + seed * 40.0) * life * uScale * 0.22 * uSwirl,
                   uMouthY - life * uRise * (0.65 + 0.35 * seed));
  vec2 p = base + curl(base * 0.006, uClock * 0.15) * uScale * 0.4 * uSwirl * life;
  p += curl(p * 0.006 + 3.1, uClock * 0.15) * uScale * 0.22 * uSwirl * life;
  // Độ sáng chuẩn hoá theo mật độ hạt GPU (uNorm ≈ số hạt 2D / số hạt GPU) để cộng sáng không cháy trắng;
  // khi thân đã thành hình, khói tự do lùi lại làm nền (đầu AI Thần đèn không bị cột khói che).
  float freeA = sin(3.14159 * life) * 0.45 * uNorm * uFreeK * (1.0 - 0.6 * uFormed), freeS = 6.0 + life * 26.0;
  vA = freeA;
  float size = freeS;
  vGlyph = -1.0; vLens = 0.0;
  if (position.z > 0.5 && uFormed > 0.0) {
    vec2 n = position.xy;
    float arm = (uPoint != 0.0 && n.x > 0.3 && n.y > 0.2 && n.y < 0.38) ? uPoint * 0.45 : 0.0;
    vec2 tgt = vec2(uCx + (n.x * (1.0 + uBreathe) + arm) * uScale + sin(uT * 0.7 + seed * 1000.0) * 2.2 * uSwirl,
                    uBodyCy + n.y * uScale * (1.0 + uBreathe) + cos(uT * 0.9 + seed * 1000.0) * 2.2 * uSwirl);
    float tail = n.y > 0.5 ? (n.y - 0.5) / 0.32 : 0.0;
    tgt = vec2(tgt.x + (uCx - tgt.x) * tail * 0.9 + sin(uT * 2.0 + n.y * 9.0) * 10.0 * tail, tgt.y + (uMouthY - tgt.y) * tail * 0.6);
    // Thành hình từ đuôi lên đầu: đầu (y −0,86) chậm nhất.
    float order = 1.0 - (n.y + 0.86) / 1.66;
    float fi = smoothstep(0.0, 1.0, clamp(uFormed * 1.6 - order * 0.6, 0.0, 1.0));
    p = mix(p, tgt, fi);
    vA = mix(freeA, (0.55 * uFormed + 0.05) * uBodyK, fi);
    size = mix(freeS, uBodySize, fi);
    // DA5 khói chữ số: trong kính lúp quanh con trỏ, hạt chữ xếp vào ô và hiện ký tự thật; hạt khác lùi lại cho dễ đọc.
    if (uLens > 0.0 && uGlyphOn > 0.5) {
      float k = uLens * fi * (1.0 - smoothstep(uLensR * 0.55, uLensR, distance(p, uPtrPx)));
      if (aGlyph.x >= 0.0) {
        vec2 cellP = vec2(uCx + aGlyph.y * uScale, uBodyCy + aGlyph.z * uScale);
        p = mix(p, cellP, k); size = mix(size, max(9.0, uScale * 0.075), k); vA = mix(vA, 0.95, k);
        vGlyph = aGlyph.x; vLens = k;
      } else vA *= 1.0 - 0.8 * k;
    }
  }
  gl_PointSize = size * uPx;
  gl_Position = vec4(p.x / uRes.x * 2.0 - 1.0, 1.0 - p.y / uRes.y * 2.0, 0.0, 1.0);
}`;
const FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uAlpha, uCols; uniform sampler2D tAtlas;
varying float vA, vGlyph, vLens;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float g = d > 1.0 ? 0.0 : exp(-d * d * 3.6) * (1.0 - d);
  vec3 col = uColor;
  if (vGlyph >= 0.0 && vLens > 0.01) {
    float cx = mod(vGlyph, uCols), cy = floor(vGlyph / uCols);
    float ga = texture2D(tAtlas, vec2((cx + gl_PointCoord.x) / uCols, 1.0 - (cy + gl_PointCoord.y) / uCols)).a;
    g = mix(g, ga, vLens); col = mix(uColor, vec3(1.0, 0.97, 0.9), vLens * 0.6);
  }
  if (g <= 0.002) discard;
  gl_FragColor = vec4(col, g * vA * uAlpha);
}`;
const QUAD_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
// Mờ Gauss 9 điểm theo một trục (trọng số chuẩn hoá tự tính).
const BLUR_FRAG = /* glsl */ `
uniform sampler2D tMap; uniform vec2 uDir; varying vec2 vUv;
void main() {
  vec4 s = texture2D(tMap, vUv) * 0.227;
  s += (texture2D(tMap, vUv + uDir * 1.385) + texture2D(tMap, vUv - uDir * 1.385)) * 0.316;
  s += (texture2D(tMap, vUv + uDir * 3.231) + texture2D(tMap, vUv - uDir * 3.231)) * 0.070;
  gl_FragColor = s;
}`;
const COMP_FRAG = /* glsl */ `
uniform sampler2D tMap; uniform float uGain; varying vec2 vUv;
void main() { vec4 c = texture2D(tMap, vUv) * uGain; gl_FragColor = vec4(c.rgb, min(1.0, c.a)); }`;

type U = Record<string, IUniform>;

export class GlSmoke implements ParticleLayer {
  private r: WebGLRenderer;
  private scene = new Scene(); private quadScene = new Scene(); private cam = new OrthographicCamera();
  private geo = new BufferGeometry(); private mat: ShaderMaterial; private pts: Points;
  private quad: Mesh; private blurMat: ShaderMaterial; private compMat: ShaderMaterial;
  private rtA: WebGLRenderTarget | null = null; private rtB: WebGLRenderTarget | null = null;
  private W = 1; private H = 1; private dpr = 1; private n = 0;
  private clock = 0; private lastT = -1;
  private bloom = true;
  private cine: CineFx;
  private cloud: [number, number][] = []; private nBody = 1; private glyphText = ""; private atlas: CanvasTexture | null = null;
  lost = false;
  /** DA3: đèn 3D do lớp này vẽ -> cảnh 2D chỉ vẽ lửa + núm. */
  readonly lamp3d = true;

  constructor(private canvas: HTMLCanvasElement, opts: { bloom?: boolean } = {}) {
    this.r = new WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "high-performance" });
    this.r.setClearColor(0x000000, 0); this.r.autoClear = false;
    this.bloom = opts.bloom ?? true;
    const u: U = {
      uNorm: { value: 1 / 3 }, uClock: { value: 0 }, uT: { value: 0 }, uCx: { value: 0 }, uMouthY: { value: 0 }, uScale: { value: 1 }, uBodyCy: { value: 0 },
      uFormed: { value: 0 }, uSwirl: { value: 1 }, uBreathe: { value: 0 }, uPoint: { value: 0 }, uPx: { value: 1 }, uRise: { value: 100 },
      uRes: { value: new Vector2(1, 1) }, uColor: { value: new Vector3(1, 0.8, 0.4) }, uAlpha: { value: 1 },
      uBodyK: { value: 0.6 }, uFreeK: { value: 1 }, uBodySize: { value: 5 }, uLens: { value: 0 }, uLensR: { value: 120 }, uGlyphOn: { value: 0 }, uPtrPx: { value: new Vector2(-9999, -9999) }, uCols: { value: 1 }, tAtlas: { value: null },
    };
    this.mat = new ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false, ...ADD });
    this.pts = new Points(this.geo, this.mat); this.pts.frustumCulled = false; this.scene.add(this.pts);
    this.blurMat = new ShaderMaterial({ uniforms: { tMap: { value: null }, uDir: { value: new Vector2() } }, vertexShader: QUAD_VERT, fragmentShader: BLUR_FRAG, depthTest: false, depthWrite: false });
    this.compMat = new ShaderMaterial({ uniforms: { tMap: { value: null }, uGain: { value: 0.85 } }, vertexShader: QUAD_VERT, fragmentShader: COMP_FRAG, transparent: true, depthTest: false, depthWrite: false, ...ADD_PM });
    this.quad = new Mesh(new PlaneGeometry(2, 2), this.blurMat); this.quad.frustumCulled = false; this.quadScene.add(this.quad);
    this.cine = new CineFx(this.r);
    canvas.addEventListener("webglcontextlost", this.onLost);
  }

  private onLost = (e: Event) => { e.preventDefault(); this.lost = true; };

  setBloom(on: boolean) { this.bloom = on; if (!on) this.freeTargets(); else this.allocTargets(); }

  setCount(count2d: number) {
    const n = glCount(count2d); this.mat.uniforms.uNorm.value = count2d / n; if (n === this.n) return; this.n = n;
    const cloud = bodyCloud(Math.round(n * 0.62)); this.cloud = cloud; this.nBody = cloud.length;
    const pos = new Float32Array(n * 3), seed = new Float32Array(n * 3);
    let s = 1234567; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) {
      const c = cloud[i];
      if (c) { pos[i * 3] = c[0]; pos[i * 3 + 1] = c[1]; pos[i * 3 + 2] = 1; }
      seed[i * 3] = rnd(); seed[i * 3 + 1] = 2.2 + rnd() * 2.3; seed[i * 3 + 2] = rnd();
    }
    this.geo.setAttribute("position", new BufferAttribute(pos, 3));
    this.geo.setAttribute("aSeed", new BufferAttribute(seed, 3));
    this.geo.setDrawRange(0, n);
    this.applyGlyphs();
  }

  /** DA5: chuỗi chữ số thật cho thân khói (rỗng = tắt). */
  setGlyphText(text: string) { if (text === this.glyphText) return; this.glyphText = text; this.applyGlyphs(); }

  private applyGlyphs() {
    const n = this.n, attr = new Float32Array(Math.max(1, n) * 3).fill(-1);
    const slots = this.glyphText ? layoutGlyphs(this.cloud, this.glyphText) : [];
    for (const sl of slots) { attr[sl.index * 3] = sl.glyph; attr[sl.index * 3 + 1] = sl.cell[0]; attr[sl.index * 3 + 2] = sl.cell[1]; }
    this.geo.setAttribute("aGlyph", new BufferAttribute(attr, 3));
    const set = glyphSet(this.glyphText), u = this.mat.uniforms;
    this.atlas?.dispose(); this.atlas = null; u.uGlyphOn.value = 0;
    if (!slots.length || !set.length) return;
    const cols = Math.ceil(Math.sqrt(set.length)), cell = 48, cv = document.createElement("canvas");
    cv.width = cv.height = cols * cell;
    const c = cv.getContext("2d"); if (!c) return;
    c.fillStyle = "#fff"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = `700 ${Math.round(cell * 0.78)}px "Be Vietnam Pro", Inter, system-ui, sans-serif`;
    set.forEach((ch, i) => c.fillText(ch, (i % cols + 0.5) * cell, (Math.floor(i / cols) + 0.54) * cell));
    this.atlas = new CanvasTexture(cv); u.tAtlas.value = this.atlas; u.uCols.value = cols; u.uGlyphOn.value = 1;
  }

  resize(W: number, H: number, dpr: number) {
    this.W = W; this.H = H; this.dpr = dpr;
    this.r.setPixelRatio(dpr); this.r.setSize(W, H, false);
    this.cine.resize(W, H, dpr);
    (this.mat.uniforms.uRes.value as Vector2).set(W, H);
    if (this.bloom) this.allocTargets();
  }

  private allocTargets() {
    const w = Math.max(1, Math.round((this.W * this.dpr) / 2)), h = Math.max(1, Math.round((this.H * this.dpr) / 2));
    if (this.rtA && this.rtA.width === w && this.rtA.height === h) return;
    this.freeTargets();
    const o = { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false };
    this.rtA = new WebGLRenderTarget(w, h, o); this.rtB = new WebGLRenderTarget(w, h, o);
  }
  private freeTargets() { this.rtA?.dispose(); this.rtB?.dispose(); this.rtA = this.rtB = null; }

  render(f: SmokeFrame) {
    if (this.lost) return;
    const dt = this.lastT < 0 ? 0 : Math.max(0, Math.min(0.1, f.t - this.lastT)); this.lastT = f.t;
    this.clock += dt * Math.max(0.15, f.speed); // đồng hồ riêng theo tốc độ khói -> đổi tốc độ không giật
    const u = this.mat.uniforms;
    u.uClock.value = this.clock; u.uT.value = f.t; u.uCx.value = f.cx; u.uMouthY.value = f.mouthY; u.uScale.value = f.bodyScale;
    u.uBodyCy.value = f.bodyCy; u.uFormed.value = f.formed; u.uSwirl.value = f.swirl; u.uBreathe.value = f.breathe;
    u.uPoint.value = f.pointDir; u.uRise.value = f.mouthY + 20;
    u.uBodyK.value = bodyAlpha(this.nBody, f.bodyScale);
    u.uFreeK.value = freeAlpha(f.bodyScale); u.uBodySize.value = bodySize(this.nBody, f.bodyScale);
    u.uLens.value = f.lens; u.uLensR.value = Math.max(90, f.bodyScale * 0.7);
    (u.uPtrPx.value as Vector2).set((f.pointer.x + 1) / 2 * this.W, (f.pointer.y + 1) / 2 * this.H);
    const [r, g, b] = f.grey ? [0.7, 0.7, 0.7] : hslToRgb(f.hue, 85, 62);
    (u.uColor.value as Vector3).set(r, g, b); u.uAlpha.value = f.grey ? 0.5 : 1;
    const R = this.r;
    R.setRenderTarget(null); R.clear();
    // Thứ tự lớp: đèn 3D -> bụi sáng -> bloom khói -> khói -> tia sáng + hạt phim (hạt phim / tia tắt ở bậc thấp).
    this.cine.renderLamp(f);
    this.cine.renderDust(f);
    if (this.bloom && this.rtA && this.rtB) {
      // 1) hạt vào bộ đệm nửa độ phân giải; 2) mờ ngang A->B; 3) mờ dọc B->A; 4) cộng A lên màn hình.
      u.uPx.value = this.dpr / 2;
      R.setRenderTarget(this.rtA); R.clear(); R.render(this.scene, this.cam);
      this.quad.material = this.blurMat;
      this.blurMat.uniforms.tMap.value = this.rtA.texture; (this.blurMat.uniforms.uDir.value as Vector2).set(1.6 / this.rtA.width, 0);
      R.setRenderTarget(this.rtB); R.clear(); R.render(this.quadScene, this.cam);
      this.blurMat.uniforms.tMap.value = this.rtB.texture; (this.blurMat.uniforms.uDir.value as Vector2).set(0, 1.6 / this.rtA.height);
      R.setRenderTarget(this.rtA); R.clear(); R.render(this.quadScene, this.cam);
      this.quad.material = this.compMat; this.compMat.uniforms.tMap.value = this.rtA.texture;
      R.setRenderTarget(null); R.render(this.quadScene, this.cam);
    }
    u.uPx.value = this.dpr;
    R.setRenderTarget(null); R.render(this.scene, this.cam);
    if (this.bloom) this.cine.renderFx(f);
  }

  /** Giải phóng GPU khi đóng sân khấu (K3). */
  dispose() {
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    this.cine.dispose(); this.atlas?.dispose(); this.freeTargets(); this.geo.dispose(); this.mat.dispose(); this.blurMat.dispose(); this.compMat.dispose(); this.quad.geometry.dispose();
    this.r.dispose(); try { this.r.forceContextLoss(); } catch { /* bỏ qua */ }
  }
}
