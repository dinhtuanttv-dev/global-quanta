// Elliott Pro v4 · EW0: bộ sinh sóng giả CÓ ĐÁP ÁN (docs/elliott-pro-v4/02 §3).
//   Dựng đệ quy theo bậc: xung lực 5 sóng (1,3,5 đẩy; 2,4 điều chỉnh) hoặc điều chỉnh zigzag (A đẩy, B điều chỉnh, C đẩy) /
//   flat (A, B điều chỉnh; C đẩy) với tỉ lệ Fibonacci rút ngẫu nhiên TRONG vùng hợp luật. Lá = chặng giá 2–5 nến, nhiễu chỉ
//   nằm GIỮA hai đầu chặng (kẹp trong biên) nên mọi pivot đáp án đúng là cực trị cục bộ. Hạt giống cố định -> tái lập được.
import type { ElliottCandle } from "../elliottGet.js";
import type { Degree, GoldFrame, GoldPivot, Token } from "./gold";

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SynthOptions {
  seed: number;
  /** Độ lệch chuẩn nhiễu mỗi nến (tỉ lệ giá), VD 0,005 / 0,01 / 0,02. */
  noise: number;
  /** Số bậc lồng (≥ 2). Mặc định 3: primary -> intermediate -> minor. */
  depth?: number;
  leafBars?: [number, number];
}

export interface SynthSeries { candles: ElliottCandle[]; gold: GoldFrame; seed: number; noise: number }

type Kind = "motive" | "zigzag" | "flat";
interface Seg { from: number; to: number; bars: number }
interface Lbl { leafEnd: number; degree: Degree; label: Token }

const DEG_BY_DEPTH: Degree[] = ["minuette", "minor", "intermediate", "primary", "cycle"];

export function generateSynthetic(opts: SynthOptions): SynthSeries {
  const rnd = mulberry32(opts.seed);
  const U = (a: number, b: number) => a + (b - a) * rnd();
  const depth = Math.max(2, Math.min(4, opts.depth ?? 3));
  const [lb0, lb1] = opts.leafBars ?? [2, 5];
  const leaves: Seg[] = [];
  const labels: Lbl[] = [];

  /** Dựng cấu trúc kind từ giá p0 tới p1 ở bậc depth; trả về số lá đã thêm. */
  function build(kind: Kind, d: number, p0: number, p1: number) {
    if (d === 0) { leaves.push({ from: p0, to: p1, bars: lb0 + Math.floor(rnd() * (lb1 - lb0 + 1)) }); return; }
    let pts: number[], kinds: Kind[], toks: Token[];
    const corr = (): Kind => (rnd() < 0.6 ? "zigzag" : "flat");
    if (kind === "motive") {
      const w1 = 1, w2 = U(0.382, 0.618) * w1, w3 = U(1.5, 2.618) * w1, w4 = U(0.236, 0.382) * w3, w5 = Math.max(U(0.618, 1.1) * w1, w4 * 1.15); // không cho sóng 5 cụt: đáp án luôn là cực trị
      const unit = (p1 - p0) / (w1 - w2 + w3 - w4 + w5);
      const s = [w1, -w2, w3, -w4, w5].map((x) => x * unit);
      pts = [p0]; for (const x of s) pts.push(pts[pts.length - 1] + x);
      kinds = ["motive", corr(), "motive", corr(), "motive"]; toks = ["1", "2", "3", "4", "5"];
    } else if (kind === "zigzag") {
      const A = 1, B = U(0.382, 0.786) * A, C = U(0.8, 1.382) * A;
      const unit = (p1 - p0) / (A - B + C);
      pts = [p0, p0 + A * unit, p0 + (A - B) * unit, p1];
      kinds = ["motive", corr(), "motive"]; toks = ["A", "B", "C"];
    } else {
      const A = 1, B = U(0.85, 1.0) * A, C = U(1.0, 1.272) * A;
      const unit = (p1 - p0) / (A - B + C);
      pts = [p0, p0 + A * unit, p0 + (A - B) * unit, p1];
      kinds = ["zigzag", "zigzag", "motive"]; toks = ["A", "B", "C"];
    }
    for (let k = 0; k < kinds.length; k++) {
      build(kinds[k], d - 1, pts[k], pts[k + 1]);
      labels.push({ leafEnd: leaves.length - 1, degree: DEG_BY_DEPTH[d], label: toks[k] });
    }
  }

  // Một chu kỳ đầy đủ ở bậc lớn nhất: xung lực tăng rồi điều chỉnh giảm 38–62%.
  const start = 100, top = start * U(2.0, 3.0);
  build("motive", depth, start, top);
  const corrKind: Kind = rnd() < 0.6 ? "zigzag" : "flat";
  build(corrKind, depth, top, top - (top - start) * U(0.382, 0.618));

  // Lá -> nến. Nhiễu kẹp trong biên chặng; nến cuối chặng chạm đúng giá đầu mút.
  const candles: ElliottCandle[] = [];
  const day = new Date(Date.UTC(2000, 0, 3));
  const nextDate = () => { do day.setUTCDate(day.getUTCDate() + 1); while ([0, 6].includes(day.getUTCDay())); return day.toISOString().slice(0, 10); };
  const leafEndIdx: number[] = [];
  let prevClose = leaves[0].from;
  const gauss = () => { const u = Math.max(1e-9, rnd()), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  candles.push({ time: nextDate(), open: prevClose, high: prevClose, low: prevClose, close: prevClose, volume: 1000 });
  for (const s of leaves) {
    const lo = Math.min(s.from, s.to), hi = Math.max(s.from, s.to);
    for (let b = 1; b <= s.bars; b++) {
      const last = b === s.bars;
      const lin = s.from + ((s.to - s.from) * b) / s.bars;
      const close = last ? s.to : Math.min(hi, Math.max(lo, lin + gauss() * opts.noise * lin));
      const wig = () => Math.abs(gauss()) * opts.noise * 0.5 * close;
      let high = Math.min(hi, Math.max(prevClose, close) + wig()), low = Math.max(lo, Math.min(prevClose, close) - wig());
      if (last) { if (s.to >= s.from) high = s.to; else low = s.to; }
      candles.push({ time: nextDate(), open: prevClose, high, low, close, volume: 1000 });
      prevClose = close;
    }
    leafEndIdx.push(candles.length - 1);
  }

  // Nhãn -> pivot (một pivot có thể mang nhiều bậc). Pivot gốc (nến 0) mang nhãn "0" ở bậc lớn nhất.
  const byIdx = new Map<number, GoldPivot>();
  const piv = (i: number, up: boolean) => {
    if (!byIdx.has(i)) byIdx.set(i, { date: candles[i].time, price: up ? candles[i].high : candles[i].low, type: up ? "H" : "L", labels: [] });
    return byIdx.get(i)!;
  };
  piv(0, false).labels.push({ degree: DEG_BY_DEPTH[depth], label: "0", confidence: "high" });
  for (const l of labels) {
    const i = leafEndIdx[l.leafEnd];
    const s = leaves[l.leafEnd];
    piv(i, s.to > s.from).labels.push({ degree: l.degree, label: l.label, confidence: "high" });
  }
  const pivots = [...byIdx.entries()].sort((a, b) => a[0] - b[0]).map(([, p]) => p);
  return {
    candles, seed: opts.seed, noise: opts.noise,
    gold: { tf: "D", from: candles[0].time, inSampleUntil: candles[candles.length - 1].time, pivots, inProgress: [], alternates: [] },
  };
}
