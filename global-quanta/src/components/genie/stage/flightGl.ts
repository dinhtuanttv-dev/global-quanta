// T-222 — lớp hạt WebGL của đường bay (WebGL thô ~6 KB, KHÔNG kéo three.js vào lúc mở bảng). Shader là bản sao của particleAt (core/flight.ts):
// mọi vị trí tính trên GPU từ tiến độ R, CPU chỉ gửi vài số mỗi khung. Hạt vẽ thành vệt nét cọ theo hướng bay (ý video mẫu).
import { FLIGHT, type FlightGeom, type Shades } from "../core/flight";

/** Đích của hạt: 8 số / hạt = x, y, thứ tự quét, seed, r, g, b, cỡ. */
export const STRIDE = 8;

const glf = (n: number) => (Number.isInteger(n) ? `${n}.0` : String(n));
export const VERT = `
attribute vec4 aT; attribute vec4 aC;
uniform vec2 uRes, uL, uC, uH; uniform float uR, uDpr, uTime; uniform vec3 uDeep, uMain, uLight;
varying vec4 vCol; varying vec2 vDir; varying float vLong;
const float TAU = 6.2831853;
vec3 at(float R) {
  float u = clamp((R - ${glf(1 - FLIGHT.dur - FLIGHT.fade)} * aT.z) / ${glf(FLIGHT.dur)}, 0.0, 1.0), e = u * u * (3.0 - 2.0 * u), s = sin(3.14159265 * u);
  vec2 l = (uL - uC) / uH, t = (aT.xy - uC) / uH;
  float aL = atan(l.y, l.x), d = mod(atan(t.y, t.x) - aL, TAU);
  if (aT.w > ${glf(FLIGHT.extra)}) d += TAU;
  float a = aL + d * u * (2.0 - u), r = mix(length(l), length(t), e) + s * (0.16 * sin(aT.w * 40.0) + 0.06);
  return vec3(uC + vec2(cos(a), sin(a)) * r * uH, u);
}
void main() {
  vec3 p = at(uR), q = at(uR - 0.012);
  float age = clamp((uR - ${glf(1 - FLIGHT.dur - FLIGHT.fade)} * aT.z - ${glf(FLIGHT.dur)}) / ${glf(FLIGHT.fade)}, 0.0, 1.0), s = sin(3.14159265 * p.z);
  vec2 v = p.xy - q.xy; float len = length(v), w = aC.w * (1.0 + 0.5 * s);
  float size = clamp(w + len * 1.1, 2.0, 46.0);
  vDir = len > 0.4 ? v / len : vec2(1.0, 0.0); vLong = size / w;
  float a = smoothstep(0.0, 0.08, p.z) * (1.0 - age) * (0.55 + 0.45 * s) * (0.75 + 0.25 * sin(uTime * 7.0 + aT.w * 90.0));
  // Vừa rời đèn: sắc sáng của lửa; vào xoáy: sắc chính xen sắc đậm và vài hạt sáng, cùng màu Thần đèn; về đích: đúng màu của chỗ sắp đáp.
  float pick = fract(aT.w * 7.0); vec3 swirl = pick > 0.8 ? uLight : mix(uDeep, uMain, smoothstep(0.0, 0.5, pick));
  vCol = vec4(mix(mix(uLight, swirl, smoothstep(0.05, 0.4, p.z)), aC.rgb, smoothstep(0.7, 1.0, p.z)), a / sqrt(max(1.0, vLong * 0.6)));
  gl_PointSize = size * uDpr;
  gl_Position = vec4(p.x / uRes.x * 2.0 - 1.0, 1.0 - p.y / uRes.y * 2.0, 0.0, 1.0);
}`;
export const FRAG = `
precision mediump float;
varying vec4 vCol; varying vec2 vDir; varying float vLong;
void main() {
  vec2 c = (gl_PointCoord - 0.5) * 2.0;
  float along = dot(c, vDir), across = dot(c, vec2(-vDir.y, vDir.x)) * vLong;
  float d = along * along + across * across; if (d > 1.0) discard;
  float a = vCol.a * (1.0 - d) * (1.0 - d * 0.4);
  gl_FragColor = vec4(vCol.rgb * a, a * 0.35);
}`;

/** Một canvas WebGL vẽ toàn bộ hạt trong một lệnh. Dựng lỗi (không WebGL, shader hỏng) -> ném lỗi để lớp gọi chuyển sang hạt 2D. */
export class FlightGl {
  private gl: WebGLRenderingContext; private prog: WebGLProgram; private buf: WebGLBuffer | null; private u: Record<string, WebGLUniformLocation | null> = {};
  private n = 0; lost = false;

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl", { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true }) as WebGLRenderingContext | null;
    if (!gl) throw new Error("WebGL không khả dụng");
    this.gl = gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type); if (!s) throw new Error("WebGL shader");
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "WebGL shader");
      return s;
    };
    const prog = gl.createProgram(); if (!prog) throw new Error("WebGL program");
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "WebGL link");
    this.prog = prog; gl.useProgram(prog);
    for (const k of ["uRes", "uL", "uC", "uH", "uR", "uDpr", "uTime", "uDeep", "uMain", "uLight"]) this.u[k] = gl.getUniformLocation(prog, k);
    this.buf = gl.createBuffer();
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
    canvas.addEventListener("webglcontextlost", this.onLost);
  }
  private onLost = (e: Event) => { e.preventDefault(); this.lost = true; };

  setTargets(data: Float32Array) {
    const gl = this.gl; this.n = data.length / STRIDE;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    ["aT", "aC"].forEach((name, i) => { const loc = gl.getAttribLocation(this.prog, name); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, STRIDE * 4, i * 16); });
  }
  /** share < 1: vẽ bớt hạt (máy tụt khung hình). Thứ tự hạt đã xáo nên bỏ đuôi là bỏ đều. */
  draw(g: FlightGeom, R: number, t: number, W: number, H: number, dpr: number, share: number, shades: Shades) {
    const gl = this.gl, u = this.u; if (this.lost) return;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.clear(gl.COLOR_BUFFER_BIT);
    if (!this.n || R <= 0 || R >= 1) return;
    gl.uniform2f(u.uRes, W, H); gl.uniform2f(u.uL, g.lamp.x, g.lamp.y); gl.uniform2f(u.uC, g.center.x, g.center.y); gl.uniform2f(u.uH, g.half.x, g.half.y);
    gl.uniform1f(u.uR, R); gl.uniform1f(u.uDpr, dpr); gl.uniform1f(u.uTime, t % 60);
    gl.uniform3f(u.uDeep, ...shades.deep); gl.uniform3f(u.uMain, ...shades.main); gl.uniform3f(u.uLight, ...shades.light);
    gl.drawArrays(gl.POINTS, 0, Math.floor(this.n * share));
  }
  dispose() {
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    this.gl.deleteBuffer(this.buf); this.gl.deleteProgram(this.prog); this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
