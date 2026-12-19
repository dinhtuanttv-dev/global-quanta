// T-066 PR3: chuỗi giả lập CÓ ĐÁP ÁN cho bộ đối chiếu Pring. Đáp án (điểm neo, đường cổ, nến phá vỡ) được viết TRƯỚC khi gọi engine;
// KHÔNG dùng engine để sinh đáp án. Nhiễu có seed cố định. Mô tả, chưa kiểm định.
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Ngày giao dịch liên tiếp (bỏ T7, CN), bắt đầu từ `start`. */
export function tradingDates(n, start = "2020-01-02") {
  const out = []; const d = new Date(`${start}T00:00:00Z`);
  while (out.length < n) { const w = d.getUTCDay(); if (w !== 0 && w !== 6) out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
  return out;
}
/**
 * Đường giá đi qua các neo [{ i, p }] (nội suy tuyến tính trên log giá) + nhiễu ±noise; dựng OHLCV hợp lệ.
 * `closeAt` ghi đè giá đóng cửa tại các chỉ số cho trước (để nến phá vỡ / nến trong biên rõ ràng, không phụ thuộc nhiễu).
 */
export function buildBars(anchors, n, { seed = 1, noise = 0.0025, range = 0.006, closeAt = {}, volBreakout = null } = {}) {
  const R = rng(seed), dates = tradingDates(n), closes = new Array(n);
  const A = [...anchors].sort((x, y) => x.i - y.i);
  for (let i = 0; i < n; i++) {
    let k = 0; while (k + 1 < A.length && A[k + 1].i <= i) k++;
    const a = A[k], b = A[Math.min(k + 1, A.length - 1)];
    const f = b.i === a.i ? 0 : Math.min(1, Math.max(0, (i - a.i) / (b.i - a.i)));
    const lp = Math.log(a.p) + (Math.log(b.p) - Math.log(a.p)) * f;
    closes[i] = Math.exp(lp) * (1 + (R() * 2 - 1) * noise);
  }
  for (const [i, v] of Object.entries(closeAt)) closes[Number(i)] = v;
  return closes.map((c, i) => {
    const o = i ? closes[i - 1] : c, hi = Math.max(o, c) * (1 + R() * range), lo = Math.min(o, c) * (1 - R() * range);
    return { date: dates[i], open: o, high: hi, low: lo, close: c, volume: volBreakout && i in volBreakout ? volBreakout[i] : 1_000_000 };
  });
}
/** Lật log-giá (đỉnh <-> đáy): p' = K / p. Giữ nguyên mọi tỷ lệ. */
export const flip = (bars, K = 1e5) => bars.map((b) => ({ ...b, open: K / b.open, close: K / b.close, high: K / b.low, low: K / b.high }));
