// DA3 — Phần điện ảnh của lớp WebGL (cùng chunk với glSmoke): đèn dầu 3D (kính fresnel giả, đồng thau, dầu có mặt thoáng gợn sóng,
// mực dầu = tỷ trọng tiền mặt Elite HL), tia sáng từ miệng thông phong + hạt phim, bụi sáng có độ sâu trường ảnh trôi parallax.
// Ánh sáng lấy từ shot của Director (bảng màu theo nghi thức phiên). Shader tự viết (K6).
import {
  BufferAttribute, BufferGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, LatheGeometry, Mesh, OrthographicCamera,
  PlaneGeometry, Points, Scene, ShaderMaterial, Vector2, Vector3, CustomBlending, AddEquation, OneFactor, SrcAlphaFactor,
  type IUniform, type WebGLRenderer,
} from "three";
import type { SmokeFrame } from "./scene";

const ADD = { blending: CustomBlending, blendEquation: AddEquation, blendSrc: SrcAlphaFactor, blendDst: OneFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneFactor } as const;
const ADD_PM = { ...ADD, blendSrc: OneFactor } as const;

// ── Hình học đèn (đơn vị = chiều cao đèn k, gốc ở đáy, y hướng lên) — khớp từng tỷ lệ với đèn Canvas 2D ──
export const BULB = { cy: 0.3, rx: 0.22, ry: 0.14 } as const;
export const OIL_SCALE = 0.94;

/** Cao độ mặt dầu trong bầu (đơn vị k) theo tỷ trọng tiền mặt 0..1 (kẹp 0,04..1 như GenieScene.setOil). */
export function oilLevel(cash: number): number {
  const o = Math.max(0.04, Math.min(1, cash)), ry = BULB.ry * OIL_SCALE;
  return BULB.cy - ry + 2 * ry * o;
}
/** Bán kính mặt thoáng dầu tại cao độ y (trong elip bầu thu nhỏ). */
export function oilRadius(y: number): number {
  const rx = BULB.rx * OIL_SCALE, ry = BULB.ry * OIL_SCALE, d = (y - BULB.cy) / ry;
  return Math.abs(d) >= 1 ? 0 : rx * Math.sqrt(1 - d * d);
}
/** Mặt cắt thông phong: cổ 0,5k (bán kính 0,07) phình rồi thu về miệng 1,0k (0,055) — cùng đường Bézier với bản 2D. */
export function chimneyProfile(n = 24): [number, number][] {
  const w0 = 0.07, w1 = 0.16, w2 = 0.055, neck = 0.5, top = 1.0, mid = (neck + top) / 2 - 0.05;
  const P = [[w0, neck], [w1 * 1.25, mid - 0.08], [w1 * 0.9, mid + 0.12], [w2, top]];
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = (1 - t) ** 3, b = 3 * (1 - t) ** 2 * t, c = 3 * (1 - t) * t * t, d = t ** 3;
    out.push([a * P[0][0] + b * P[1][0] + c * P[2][0] + d * P[3][0], a * P[0][1] + b * P[1][1] + c * P[2][1] + d * P[3][1]]);
  }
  return out;
}
function ellipseProfile(cy: number, rx: number, ry: number, n = 20): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const th = -Math.PI / 2 + (i / n) * Math.PI; out.push([Math.max(0.001, rx * Math.cos(th)), cy + ry * Math.sin(th)]); }
  return out;
}
const lathe = (pts: [number, number][], seg = 40) => new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), seg);

const LAMP_VERT = /* glsl */ `
varying vec3 vN; varying vec2 vObj; varying vec3 vPos;
void main() { vN = normalize(normalMatrix * normal); vObj = position.xy; vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// Kính: viền fresnel + vệt phản chiếu dọc, nhuốm ánh sáng nghi thức.
const GLASS_FRAG = /* glsl */ `
uniform vec3 uLight; uniform float uKey; varying vec3 vN;
void main() {
  float fr = pow(1.0 - abs(vN.z), 2.2);
  float streak = smoothstep(-0.78, -0.62, vN.x) * (1.0 - smoothstep(-0.5, -0.36, vN.x));
  float a = 0.035 + 0.5 * fr + 0.28 * streak;
  vec3 c = mix(vec3(0.95, 0.97, 1.0), uLight, 0.35) * (0.7 + 0.3 * uKey);
  gl_FragColor = vec4(c, a);
}`;
// Đồng thau: khuếch tán một nguồn sáng chính (màu nghi thức) + viền.
const BRASS_FRAG = /* glsl */ `
uniform vec3 uLight; uniform float uKey; varying vec3 vN;
void main() {
  vec3 L = normalize(vec3(-0.45, 0.6, 0.65));
  float d = max(dot(vN, L), 0.0), rim = pow(1.0 - abs(vN.z), 3.0);
  vec3 brass = vec3(0.84, 0.70, 0.43);
  vec3 c = brass * (0.16 + 0.7 * d * uKey) * mix(vec3(1.0), uLight, 0.5) + rim * 0.35 * uLight;
  gl_FragColor = vec4(c, 1.0);
}`;
// Dầu: phần vỏ dưới mặt thoáng (cắt theo cao độ, có gợn), ánh hổ phách từ ngọn lửa.
const OIL_FRAG = /* glsl */ `
uniform float uLevel, uT, uFlame; varying vec3 vN; varying vec2 vObj;
void main() {
  if (vObj.y > uLevel + 0.004 * sin(vObj.x * 60.0 + uT * 2.0)) discard;
  float fr = pow(1.0 - abs(vN.z), 1.6);
  vec3 c = vec3(0.86, 0.6, 0.22) * (0.35 + 0.45 * fr + 0.2 * uFlame);
  gl_FragColor = vec4(c, 0.55 + 0.3 * fr);
}`;
// Mặt thoáng: vòng gợn đồng tâm chậm.
const SURF_FRAG = /* glsl */ `
uniform float uT, uFlame; varying vec3 vPos;
void main() {
  float r = length(vPos.xz); // đĩa đơn vị, đã co theo bán kính mặt thoáng
  float ring = 0.5 + 0.5 * sin(r * 18.0 - uT * 2.4);
  vec3 c = vec3(0.95, 0.74, 0.36) * (0.45 + 0.25 * ring + 0.2 * uFlame);
  gl_FragColor = vec4(c, 0.7);
}`;

// Tia sáng + hạt phim (một lượt toàn màn hình, cộng sáng).
const QUAD_VERT = /* glsl */ `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FX_FRAG = /* glsl */ `
uniform vec2 uMouth, uRes; uniform float uDpr, uT, uRays, uGrain, uFlash; uniform vec3 uLight;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr; // toạ độ CSS px, y xuống
  vec2 d = px - uMouth; float len = length(d);
  float ang = atan(d.x, -d.y); // 0 = thẳng lên
  float beams = pow(0.5 + 0.5 * sin(ang * 13.0 + sin(uT * 0.3) * 2.0), 6.0) * 0.6 + pow(0.5 + 0.5 * sin(ang * 7.0 - uT * 0.2 + 1.3), 8.0) * 0.4;
  float cone = 1.0 - smoothstep(0.25, 1.25, abs(ang));
  float fall = exp(-len / (uRes.y * 0.42)) * smoothstep(4.0, 40.0, len);
  float ray = beams * cone * fall * uRays * 0.2 + exp(-len / 60.0) * uFlash * 0.5;
  float g = max(hash(floor(gl_FragCoord.xy) + floor(uT * 24.0)) - 0.5, 0.0) * uGrain;
  gl_FragColor = vec4(uLight * ray + vec3(g), ray + g);
}`;

// Bụi sáng: hạt gần (depth -> 1) to, mờ nét, nhạt; hạt xa nhỏ, rõ. Trôi chậm, lệch theo con trỏ tỷ lệ độ sâu.
const DUST_VERT = /* glsl */ `
attribute vec3 aSeed; uniform vec2 uRes, uPtr; uniform float uT, uPx; varying float vDepth;
void main() {
  float z = aSeed.z; vDepth = z;
  float x = fract(aSeed.x + uT * 0.004 * (0.3 + z)) * uRes.x + uPtr.x * z * 18.0;
  float y = fract(aSeed.y - uT * 0.006 * (0.3 + z)) * uRes.y + uPtr.y * z * 12.0;
  gl_PointSize = mix(2.0, 26.0, z * z) * uPx;
  gl_Position = vec4(x / uRes.x * 2.0 - 1.0, 1.0 - y / uRes.y * 2.0, 0.0, 1.0);
}`;
const DUST_FRAG = /* glsl */ `
uniform vec3 uLight; uniform float uDust; varying float vDepth;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard;
  float soft = mix(0.15, 0.95, vDepth); // độ nhoè = độ sâu trường ảnh
  float a = (1.0 - smoothstep(1.0 - soft, 1.0, d)) * mix(0.5, 0.07, vDepth) * uDust;
  gl_FragColor = vec4(uLight, a);
}`;

type U = Record<string, IUniform>;

export class CineFx {
  private lampScene = new Scene(); private lampCam = new OrthographicCamera(0, 1, 0, -1, -4000, 4000);
  private lamp = new Group();
  private fxScene = new Scene(); private dustScene = new Scene(); private cam = new OrthographicCamera();
  private lampU: U = { uLight: { value: new Vector3(1, 0.85, 0.6) }, uKey: { value: 1 }, uLevel: { value: 0.2 }, uT: { value: 0 }, uFlame: { value: 1 } };
  private fxU: U = { uMouth: { value: new Vector2() }, uRes: { value: new Vector2(1, 1) }, uDpr: { value: 1 }, uT: { value: 0 }, uRays: { value: 0 }, uGrain: { value: 0 }, uFlash: { value: 0 }, uLight: { value: new Vector3(1, 0.85, 0.6) } };
  private dustU: U = { uRes: { value: new Vector2(1, 1) }, uPtr: { value: new Vector2() }, uT: { value: 0 }, uPx: { value: 1 }, uLight: { value: new Vector3(1, 0.85, 0.6) }, uDust: { value: 0 } };
  private surface: Mesh;
  private disposables: { dispose(): void }[] = [];
  private W = 1; private H = 1;

  constructor(private r: WebGLRenderer, dustCount = 140) {
    const mat = (frag: string, extra: Partial<ConstructorParameters<typeof ShaderMaterial>[0]> = {}) => {
      const m = new ShaderMaterial({ uniforms: this.lampU, vertexShader: LAMP_VERT, fragmentShader: frag, transparent: true, depthTest: false, depthWrite: false, ...extra });
      this.disposables.push(m); return m;
    };
    const add = (g: BufferGeometry, m: ShaderMaterial, order: number, y = 0) => { const me = new Mesh(g, m); me.position.y = y; me.renderOrder = order; me.frustumCulled = false; this.lamp.add(me); this.disposables.push(g); return me; };
    const brass = mat(BRASS_FRAG, { transparent: false }), glass = mat(GLASS_FRAG, { side: DoubleSide }), oil = mat(OIL_FRAG, { side: DoubleSide }), surf = mat(SURF_FRAG, { side: DoubleSide });
    add(lathe([[0.001, 0], [0.26, 0], [0.27, 0.015], [0.26, 0.035], [0.09, 0.045], [0.065, 0.1], [0.06, 0.16], [0.1, 0.17], [0.001, 0.17]]), brass, 1);
    add(lathe(ellipseProfile(BULB.cy, BULB.rx * OIL_SCALE, BULB.ry * OIL_SCALE)), oil, 2);
    const sg = new CircleGeometry(1, 40); sg.rotateX(-Math.PI / 2);
    this.surface = add(sg, surf, 3);
    add(lathe(ellipseProfile(BULB.cy, BULB.rx, BULB.ry)), glass, 4);
    add(new CylinderGeometry(0.09, 0.09, 0.07, 32), brass, 5, 0.465);
    add(lathe(chimneyProfile()), glass, 6);
    this.lamp.rotation.x = 0.18; // nghiêng nhẹ về phía máy quay: thấy mặt thoáng dầu
    this.lampScene.add(this.lamp);

    const quad = new PlaneGeometry(2, 2); this.disposables.push(quad);
    const fxMat = new ShaderMaterial({ uniforms: this.fxU, vertexShader: QUAD_VERT, fragmentShader: FX_FRAG, transparent: true, depthTest: false, depthWrite: false, ...ADD_PM });
    const fx = new Mesh(quad, fxMat); fx.frustumCulled = false; this.fxScene.add(fx); this.disposables.push(fxMat);

    const dg = new BufferGeometry(), seed = new Float32Array(dustCount * 3), pos = new Float32Array(dustCount * 3);
    let s = 987654; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < dustCount; i++) { seed[i * 3] = rnd(); seed[i * 3 + 1] = rnd(); seed[i * 3 + 2] = Math.pow(rnd(), 1.6); }
    dg.setAttribute("position", new BufferAttribute(pos, 3)); dg.setAttribute("aSeed", new BufferAttribute(seed, 3));
    const dm = new ShaderMaterial({ uniforms: this.dustU, vertexShader: DUST_VERT, fragmentShader: DUST_FRAG, transparent: true, depthTest: false, depthWrite: false, ...ADD });
    const dust = new Points(dg, dm); dust.frustumCulled = false; this.dustScene.add(dust); this.disposables.push(dg, dm);
  }

  resize(W: number, H: number, dpr: number) {
    this.W = W; this.H = H;
    Object.assign(this.lampCam, { left: 0, right: W, top: 0, bottom: -H }); this.lampCam.updateProjectionMatrix();
    (this.fxU.uRes.value as Vector2).set(W, H); this.fxU.uDpr.value = dpr;
    (this.dustU.uRes.value as Vector2).set(W, H); this.dustU.uPx.value = dpr;
  }

  private setLight(f: SmokeFrame) {
    const [r, g, b] = f.shot.light.rgb;
    for (const u of [this.lampU, this.fxU, this.dustU]) (u.uLight.value as Vector3).set(r, g, b);
    this.lampU.uKey.value = f.shot.light.key;
  }

  /** Đèn 3D — vẽ trước khói. */
  renderLamp(f: SmokeFrame) {
    this.setLight(f);
    const k = f.lampH, lvl = oilLevel(f.oil);
    this.lamp.position.set(f.cx, -f.baseY, 0); this.lamp.scale.setScalar(k);
    this.lampU.uLevel.value = lvl; this.lampU.uT.value = f.t; this.lampU.uFlame.value = f.flame;
    const rad = oilRadius(lvl);
    this.surface.visible = rad > 0.005; this.surface.position.y = lvl; this.surface.scale.set(rad, 1, rad);
    this.r.render(this.lampScene, this.lampCam);
  }

  /** Bụi sáng (sau đèn, trước khói). */
  renderDust(f: SmokeFrame) {
    if (f.shot.dust <= 0.01) return;
    this.dustU.uT.value = f.t; this.dustU.uDust.value = f.shot.dust;
    (this.dustU.uPtr.value as Vector2).set(f.pointer.x, f.pointer.y);
    this.r.render(this.dustScene, this.cam);
  }

  /** Tia sáng + chớp + hạt phim (sau cùng). */
  renderFx(f: SmokeFrame) {
    const s = f.shot; if (s.rays <= 0.01 && s.grain <= 0.001 && s.flash <= 0.01) return;
    (this.fxU.uMouth.value as Vector2).set(f.cx, f.mouthY);
    this.fxU.uT.value = f.t; this.fxU.uRays.value = s.rays * s.light.key; this.fxU.uGrain.value = s.grain; this.fxU.uFlash.value = s.flash;
    this.r.render(this.fxScene, this.cam);
  }

  dispose() { for (const d of this.disposables) d.dispose(); this.disposables = []; }
  get size() { return { W: this.W, H: this.H }; }
}
