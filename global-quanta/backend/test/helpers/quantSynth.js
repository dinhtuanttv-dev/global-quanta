import fs from "node:fs";
import path from "node:path";
// Dữ liệu giả lập cho test RISK-r1 / ANOM-r1 (không mạng): GARCH(1,1) seed cố định, lịch ngày làm việc, nến có OHLC + GTGD.
export function lcg(seed) { let x = seed >>> 0; return () => { x = (x * 1664525 + 1013904223) >>> 0; return (x + 0.5) / 2 ** 32; }; }
export function gauss(u) { return () => { const a = u(), b = u(); return Math.sqrt(-2 * Math.log(a)) * Math.cos(2 * Math.PI * b); }; }

/** n ngày làm việc từ 2021-12-01. */
export function businessDays(n, start = "2021-12-01") {
  const out = []; let t = Date.parse(`${start}T00:00:00Z`);
  while (out.length < n) { const d = new Date(t); const w = d.getUTCDay(); if (w !== 0 && w !== 6) out.push(d.toISOString().slice(0, 10)); t += 86_400_000; }
  return out;
}

/**
 * Chuỗi nến GARCH(1,1): σ²_t = ω + α r²_{t−1} + β σ²_{t−1}. Trả { bars, sigma2 } (sigma2[i] = phương sai có điều kiện của r_i).
 * value: GTGD mỗi phiên (đồng), mặc định 5 tỷ nhân nhiễu.
 */
export function garchBars(dates, { seed = 1, omega = 2e-6, alpha = 0.08, beta = 0.9, p0 = 20, value = 5e9, drift = 0 } = {}) {
  const u = lcg(seed), z = gauss(u);
  let s2 = omega / (1 - alpha - beta), rPrev = 0, close = p0;
  const bars = [], sigma2 = [];
  for (let i = 0; i < dates.length; i++) {
    if (i) s2 = omega + alpha * rPrev * rPrev + beta * s2;
    const r = i ? drift + Math.sqrt(s2) * z() : 0;
    const open = close;
    close = close * Math.exp(r);
    const hl = Math.abs(z()) * Math.sqrt(s2) * 0.8;
    const high = Math.max(open, close) * Math.exp(hl / 2), low = Math.min(open, close) * Math.exp(-hl / 2);
    bars.push({ date: dates[i], open, high, low, close, value: value * (0.6 + 0.8 * u()), volume: Math.round(1e5 * (0.6 + 0.8 * u())) });
    sigma2.push(s2); rPrev = r;
  }
  return { bars, sigma2 };
}

/** Một universe giả: bench + k mã GARCH khác seed. */
export function synthUniverse({ n = 420, k = 8, seed = 11, value = 5e9 } = {}) {
  const dates = businessDays(n);
  const benchBars = garchBars(dates, { seed, omega: 1e-6, p0: 1000, value: 1e13 }).bars;
  const seriesOf = new Map();
  for (let j = 0; j < k; j++) seriesOf.set(`M${String(j).padStart(2, "0")}`, garchBars(dates, { seed: seed * 100 + j, omega: (1 + j) * 1e-6, drift: j % 2 ? -0.002 : 0, value }).bars);
  return { dates, benchBars, seriesOf };
}

/** Ghi dữ liệu giả theo đúng bố cục của pha fetch. */
export function writeSynthData(dir, opts) {
  const U = synthUniverse(opts);
  fs.mkdirSync(path.join(dir, "bars"), { recursive: true });
  fs.writeFileSync(path.join(dir, "universe.json"), JSON.stringify([...U.seriesOf.keys()].map((ticker) => ({ ticker, exchange: "HOSE" }))));
  fs.writeFileSync(path.join(dir, "taxonomy.json"), "{}");
  fs.writeFileSync(path.join(dir, "bars", "VNINDEX.json"), JSON.stringify({ priceBasis: "ADJUSTED_CUMULATIVE", bars: U.benchBars }));
  for (const [t, bars] of U.seriesOf) fs.writeFileSync(path.join(dir, "bars", `${t}.json`), JSON.stringify({ priceBasis: "ADJUSTED_CUMULATIVE", bars }));
  return U;
}

