export function resize(a: number[], n = 96) {
  return Array.from({ length: n }, (_, i) => {
    const t = ((a.length - 1) * i) / (n - 1),
      j = Math.floor(t);
    return a[j] + (t - j) * (a[Math.min(j + 1, a.length - 1)] - a[j]);
  });
}
export function smooth(a: number[], amount: number) {
  return a.map((v, i) => (i === 0 || i === a.length - 1 ? v : v + ((a[i - 1] + a[i + 1] - 2 * v) * amount) / 200));
}
export function stroke(base: number[], x: number, y: number, last?: number) {
  const a = base.slice(),
    i = last ?? x;
  for (let k = Math.min(x, i); k <= Math.max(x, i); k++)
    a[k] = i === x ? y : base[i] + ((y - base[i]) * (k - i)) / (x - i);
  return a;
}
export function line(a: number[], w = 400, h = 200) {
  return a.map((v, i) => ((w * i) / (a.length - 1)).toFixed(2) + "," + ((1 - v) * h).toFixed(2)).join(" ");
}
export function norm(a: number[]) {
  const lo = Math.min(...a),
    d = Math.max(...a) - lo;
  return a.map((v) => (d ? (v - lo) / d : 0.5));
}
// Local RGB segmentation. Always require visual verification, even on high contrast images.
export function extract(
  { width: w, height: h, data }: Pick<ImageData, "width" | "height" | "data">,
  candle: boolean,
  swap: boolean,
  channel: number,
) {
  const points: { x: number; y: number }[] = [];
  let run: { x: number; lo: number; hi: number; up: boolean }[] = [];
  const flush = () => {
    if (!run.length) return;
    const core = run.length >= 3 ? run.filter((_, i) => i !== Math.floor(run.length / 2)) : run;
    const mid = run[Math.floor(run.length / 2)];
    const edge = core.map((p) => (mid.up !== swap ? p.lo : p.hi)).sort((a, b) => a - b);
    points.push({ x: mid.x, y: edge[Math.floor(edge.length / 2)] });
    run = [];
  };
  for (let x = 0; x < w; x++) {
    let best = 0,
      lo = 0,
      end = 0,
      up = false,
      prev = -1,
      start = 0,
      prevY = points[points.length - 1]?.y;
    for (let y = 0; y < h; y++) {
      const k = (y * w + x) * 4,
        r = data[k],
        g = data[k + 1],
        b = data[k + 2],
        color = g > r + 28 && g >= b - 15 ? 1 : r > g + 28 && r > b + 15 ? 2 : b > r + 30 && b > g + 12 ? 3 : 0;
      if (!color || data[k + 3] < 128 || (candle ? color === 3 : channel && color !== channel)) {
        prev = -1;
        continue;
      }
      if (prev !== color) start = y;
      prev = color;
      const quality = candle ? y - start + 1 : 1 / (1 + Math.abs((prevY ?? h / 2) - y));
      if (quality > best) {
        best = quality;
        lo = start;
        end = y;
        up = color === 1;
      }
    }
    if (!candle) {
      if (best) points.push({ x, y: end });
      continue;
    }
    if (!best || (run.length && run[0].up !== up)) flush();
    if (best) run.push({ x, lo, hi: end, up });
  }
  flush();
  if (points.length < 5 || points[points.length - 1].x - points[0].x < w * 0.55)
    throw Error("Thiếu đường giá. Khoanh sát vùng giá, đổi kiểu hoặc vẽ tay.");
  const path = points.map((p) => 1 - p.y / h);
  if (Math.max(...path) - Math.min(...path) < 0.025) throw Error("Biên độ ảnh quá nhỏ");
  let j = 1;
  const series = Array.from({ length: 96 }, (_, i) => {
    const x = points[0].x + (i * (points[points.length - 1].x - points[0].x)) / 95;
    while (j < points.length - 1 && points[j].x < x) j++;
    const a = points[j - 1],
      b = points[j];
    return path[j - 1] + ((path[j] - path[j - 1]) * (x - a.x)) / (b.x - a.x);
  });
  return { points, series, gaps: points.filter((p, i) => i && p.x - points[i - 1].x > w * 0.12).length };
}
