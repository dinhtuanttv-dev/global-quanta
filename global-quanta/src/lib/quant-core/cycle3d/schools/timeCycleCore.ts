// @gq/quant-core · cycle3d v1.3 — mô hình CHU KỲ THỜI GIAN (MÔ TẢ, chưa kiểm định; H-ENS-3 quyết định có hiện cửa sổ hay không).
// Chỉ dùng dữ liệu đến thanh hiện tại (nhân quả): lọc thông cao 2 cực + làm mượt kiểu Ehlers,
// tìm chu kỳ trội bằng DFT có cửa sổ Hann trên đoạn gần nhất, góc pha từ khớp sin tại thanh cuối.
// Quy ước góc pha: 0° = đáy, 180° = đỉnh.

import type { CanonicalState } from "../../phaseCore/canonical";

export interface TimeCycleParams {
  minPeriod: number;   // chu kỳ ngắn nhất xét (thanh)
  maxPeriod: number;   // chu kỳ dài nhất xét (thanh)
  windowMult: number;  // độ dài cửa sổ DFT = windowMult × maxPeriod
  minStrength: number; // dưới ngưỡng này → KHÔNG RÕ
  minCv: number;       // độ bất định chu kỳ tối thiểu khi tính cửa sổ đáy
}

export const TIME_CYCLE_W1: TimeCycleParams = { minPeriod: 10, maxPeriod: 60, windowMult: 2, minStrength: 0.55, minCv: 0.1 };
export const TIME_CYCLE_D1: TimeCycleParams = { minPeriod: 8, maxPeriod: 50, windowMult: 2, minStrength: 0.55, minCv: 0.1 };

export interface TimeCycleBar {
  index: number;
  period: number | null;      // chu kỳ trội (thanh)
  strength: number;           // tỷ lệ công suất tại chu kỳ trội / tổng dải, 0..1
  phaseDeg: number | null;    // 0 = đáy, 180 = đỉnh
  x: number | null;           // phaseDeg / 360
  y: number | null;           // cos vị trí trong chu kỳ: −1 đáy, +1 đỉnh
  z: number;                  // = strength
  state: CanonicalState;
  nextTrough: { fromIndex: number; toIndex: number } | null; // cửa sổ đáy kế tiếp (chỉ số thanh)
}

const TAU = Math.PI * 2;

export function highPass(x: number[], period: number): number[] {
  const w = (0.707 * TAU) / period;
  const a = (Math.cos(w) + Math.sin(w) - 1) / Math.cos(w);
  const out = new Array<number>(x.length).fill(0);
  for (let i = 2; i < x.length; i++) {
    out[i] = (1 - a / 2) ** 2 * (x[i] - 2 * x[i - 1] + x[i - 2]) + 2 * (1 - a) * out[i - 1] - (1 - a) ** 2 * out[i - 2];
  }
  return out;
}

export function superSmoother(x: number[], period: number): number[] {
  const a1 = Math.exp((-1.414 * Math.PI) / period);
  const c2 = 2 * a1 * Math.cos((1.414 * Math.PI) / period);
  const c3 = -a1 * a1;
  const c1 = 1 - c2 - c3;
  const out = new Array<number>(x.length).fill(0);
  for (let i = 2; i < x.length; i++) out[i] = (c1 * (x[i] + x[i - 1])) / 2 + c2 * out[i - 1] + c3 * out[i - 2];
  return out;
}

/**
 * Bảng tra cho DFT (12/12/2026, hiệu năng): cửa sổ Hann và cos/sin(ωt) chỉ phụ thuộc vị trí trong cửa sổ, không phụ thuộc thanh i,
 * nên tính MỘT lần cho mỗi bộ tham số thay vì ~3 triệu lần gọi hàm lượng giác mỗi mã. Cùng biểu thức, cùng thứ tự cộng -> kết quả trùng
 * từng bit với cách tính cũ (test "bảng tra trùng từng bit"). Không đổi công thức hay tham số.
 */
interface DftTables { win: number; hann: Float64Array; cos: Float64Array[]; sin: Float64Array[] }
const TABLES = new Map<string, DftTables>();
function dftTables(p: TimeCycleParams): DftTables {
  const win = Math.round(p.windowMult * p.maxPeriod), key = `${win}|${p.minPeriod}|${p.maxPeriod}`;
  const hit = TABLES.get(key);
  if (hit) return hit;
  const hann = new Float64Array(win), cos: Float64Array[] = [], sin: Float64Array[] = [];
  for (let m = 0; m < win; m++) hann[m] = 0.5 - 0.5 * Math.cos((TAU * (m + 0.5)) / win);
  for (let P = p.minPeriod; P <= p.maxPeriod; P++) {
    const w = TAU / P, c = new Float64Array(win), s = new Float64Array(win);
    for (let m = 0; m < win; m++) { const t = m - (win - 1); c[m] = Math.cos(w * t); s[m] = Math.sin(w * t); }
    cos.push(c); sin.push(s);
  }
  const tb = { win, hann, cos, sin };
  TABLES.set(key, tb);
  return tb;
}

/** Phân tích một thanh, chỉ dùng filt[0..i]. */
function analyzeAt(filt: number[], i: number, p: TimeCycleParams, periodHist: number[]): TimeCycleBar {
  const tb = dftTables(p), win = tb.win;
  const empty: TimeCycleBar = { index: i, period: null, strength: 0, phaseDeg: null, x: null, y: null, z: 0, state: "KHONG_RO", nextTrough: null };
  const warm = win + p.maxPeriod; // bỏ đoạn khởi động của bộ lọc
  if (i < warm) return empty;
  const start = i - win + 1;
  let best = -1, bestP = 0, total = 0, bestA = 0, bestB = 0;
  const powers: number[] = [];
  for (let P = p.minPeriod; P <= p.maxPeriod; P++) {
    const cs = tb.cos[P - p.minPeriod], sn = tb.sin[P - p.minPeriod];
    let re = 0, im = 0;
    for (let m = 0; m < win; m++) { // m = k − start; t = k − i = m − (win − 1), t = 0 tại thanh cuối
      const hf = tb.hann[m] * filt[start + m];
      re += hf * cs[m];
      im += hf * sn[m];
    }
    const pw = re * re + im * im;
    powers.push(pw);
    total += pw;
    if (pw > best) { best = pw; bestP = P; bestA = re; bestB = im; }
  }
  if (total <= 0) return empty;
  // độ mạnh = phần công suất trong dải ±15% quanh chu kỳ trội
  let band = 0;
  for (let P = p.minPeriod; P <= p.maxPeriod; P++) if (Math.abs(P - bestP) <= 0.15 * bestP) band += powers[P - p.minPeriod];
  const strength = band / total;
  periodHist.push(bestP);
  // s(t) ≈ a cos(ωt) + b sin(ωt) = R cos(ωt − θ); tại t = 0, ψ0 = −θ (ψ = 0 là đỉnh)
  const theta = Math.atan2(bestB, bestA);
  // bù độ trễ pha của hai bộ lọc tại tần số trội (đáp ứng tần số tính giải tích)
  const psi0 = -theta - filterPhase(TAU / bestP, p);
  let phase = (psi0 + Math.PI) % TAU; if (phase < 0) phase += TAU;
  const phaseDeg = (phase * 360) / TAU;
  const state: CanonicalState = strength < p.minStrength ? "KHONG_RO" : stateFromPhase(phaseDeg);
  let nextTrough: TimeCycleBar["nextTrough"] = null;
  if (state !== "KHONG_RO") {
    const recent = periodHist.slice(-Math.max(3, Math.round((3 * bestP) / 1)));
    const mean = recent.reduce((s, v) => s + v, 0) / recent.length;
    const sd = Math.sqrt(recent.reduce((s, v) => s + (v - mean) ** 2, 0) / recent.length);
    const cv = Math.max(p.minCv, sd / mean);
    const ahead = bestP * (1 - phaseDeg / 360);
    const half = bestP * cv;
    nextTrough = { fromIndex: Math.max(i + 1, Math.round(i + ahead - half)), toIndex: Math.round(i + ahead + half) };
  }
  return { index: i, period: bestP, strength, phaseDeg, x: phaseDeg / 360, y: Math.cos(psi0), z: strength, state, nextTrough };
}

/** arg H(e^{jω}) của chuỗi lọc thông cao (maxPeriod) rồi làm mượt (minPeriod). */
export function filterPhase(w: number, p: TimeCycleParams): number {
  const cx = (re: number, im: number) => ({ re, im });
  const mul = (a: { re: number; im: number }, b: { re: number; im: number }) => cx(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
  const zinv = cx(Math.cos(w), -Math.sin(w));
  const zinv2 = mul(zinv, zinv);
  const wc = (0.707 * TAU) / p.maxPeriod;
  const a = (Math.cos(wc) + Math.sin(wc) - 1) / Math.cos(wc);
  const one = cx(1, 0);
  const omz = cx(1 - zinv.re, -zinv.im);
  const numHp = mul(omz, omz);
  const denHp = cx(1 - 2 * (1 - a) * zinv.re + (1 - a) ** 2 * zinv2.re, -2 * (1 - a) * zinv.im + (1 - a) ** 2 * zinv2.im);
  const a1 = Math.exp((-1.414 * Math.PI) / p.minPeriod);
  const c2 = 2 * a1 * Math.cos((1.414 * Math.PI) / p.minPeriod), c3 = -a1 * a1;
  const numSs = cx(one.re + zinv.re, zinv.im);
  const denSs = cx(1 - c2 * zinv.re - c3 * zinv2.re, -c2 * zinv.im - c3 * zinv2.im);
  const arg = (z: { re: number; im: number }) => Math.atan2(z.im, z.re);
  return arg(numHp) - arg(denHp) + arg(numSs) - arg(denSs);
}

export function stateFromPhase(deg: number): CanonicalState {
  if (deg >= 315 || deg < 45) return "TICH_LUY";
  if (deg < 135) return "TANG";
  if (deg < 225) return "PHAN_PHOI";
  return "GIAM";
}

/** Tính cho toàn chuỗi; kết quả tại i chỉ phụ thuộc close[0..i]. */
export function timeCycleSeries(close: number[], p: TimeCycleParams = TIME_CYCLE_W1): TimeCycleBar[] {
  const lx = close.map((c) => Math.log(c));
  const filt = superSmoother(highPass(lx, p.maxPeriod), p.minPeriod);
  const hist: number[] = [];
  return close.map((_, i) => analyzeAt(filt, i, p, hist));
}

/**
 * Chỉ nến cuối (cho job quét hằng ngày). Bộ lọc vẫn chạy trên toàn chuỗi (rẻ); phổ chỉ tính ở 3 × maxPeriod nến cuối, đủ cho lịch sử
 * chu kỳ mà cửa sổ đáy cần (slice(−3P), P ≤ maxPeriod). Kết quả trùng phần tử cuối của timeCycleSeries (có test).
 */
export function timeCycleLast(close: number[], p: TimeCycleParams = TIME_CYCLE_W1): TimeCycleBar | null {
  if (!close.length) return null;
  const lx = close.map((c) => Math.log(c));
  const filt = superSmoother(highPass(lx, p.maxPeriod), p.minPeriod);
  const hist: number[] = [];
  const from = Math.max(0, close.length - 3 * p.maxPeriod - 1);
  let last: TimeCycleBar | null = null;
  for (let i = from; i < close.length; i++) last = analyzeAt(filt, i, p, hist);
  return last;
}
