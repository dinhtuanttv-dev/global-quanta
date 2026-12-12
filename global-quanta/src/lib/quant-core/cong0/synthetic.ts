// @gq/quant-core · Cổng 0 v0.4 — dữ liệu TỔNG HỢP có hạt giống, dùng cho kiểm thử và chạy thử công cụ Cổng 1.
// KHÔNG phải dữ liệu thị trường: mọi kết quả trên chuỗi này chỉ chứng minh mã chạy đúng logic, không nói gì về giá trị tín hiệu.
import type { Cong0Bar } from "./types";

/** mulberry32: bộ sinh số giả ngẫu nhiên có hạt giống (tái lập AC-10). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function gaussian(rnd: () => number): number {
  const u = Math.max(1e-12, rnd()), v = rnd();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Các phiên giao dịch (T2–T6) từ ngày bắt đầu. */
export function sessions(start: string, n: number): string[] {
  const out: string[] = [];
  const d = new Date(`${start}T00:00:00Z`);
  while (out.length < n) {
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export interface Regime { days: number; drift: number; vol?: number }
/** Chu kỳ chuẩn: tích lũy → tăng → phân phối → giảm, lặp lại. drift theo tỷ lệ mỗi phiên. */
export const CANONICAL_CYCLE: Regime[] = [
  { days: 80, drift: 0 }, { days: 160, drift: 0.004 }, { days: 80, drift: 0 }, { days: 160, drift: -0.004 },
];

export interface SynthOptions { seed?: number; start?: string; price0?: number; regimes?: Regime[]; repeat?: number; vol?: number; volume?: number; exchange?: "HOSE" | "HNX" | "UPCOM"; limitPct?: number }

/**
 * Chuỗi D1 tổng hợp theo các chế độ xu hướng. Có giá danh nghĩa = giá điều chỉnh, giá tham chiếu = đóng cửa phiên trước,
 * biến động mỗi phiên bị chặn trong biên độ sàn (phiên chạm biên độ là phiên kẹt trần / sàn thật sự).
 */
export function synthBars(o: SynthOptions = {}): Cong0Bar[] {
  const rnd = mulberry32(o.seed ?? 7);
  const regimes: Regime[] = [];
  for (let r = 0; r < (o.repeat ?? 3); r++) regimes.push(...(o.regimes ?? CANONICAL_CYCLE));
  const n = regimes.reduce((a, r) => a + r.days, 0);
  const dates = sessions(o.start ?? "2019-01-02", n);
  const lim = o.limitPct ?? 0.07, baseVol = o.vol ?? 0.012;
  const bars: Cong0Bar[] = [];
  let prev = o.price0 ?? 30000, i = 0;
  for (const r of regimes) {
    for (let k = 0; k < r.days; k++, i++) {
      const vol = r.vol ?? baseVol;
      let ret = r.drift + vol * gaussian(rnd);
      ret = Math.max(-lim, Math.min(lim, ret));
      const close = Math.round(prev * (1 + ret) / 10) * 10;
      const open = Math.round(prev * (1 + vol * 0.3 * gaussian(rnd)) / 10) * 10;
      const tran = prev * (1 + lim), san = prev * (1 - lim);
      const high = Math.min(tran, Math.max(open, close) * (1 + Math.abs(vol * 0.5 * gaussian(rnd))));
      const low = Math.max(san, Math.min(open, close) * (1 - Math.abs(vol * 0.5 * gaussian(rnd))));
      const hi = Math.max(high, open, close), lo = Math.min(low, open, close);
      bars.push({
        date: dates[i], open, high: hi, low: lo, close, volume: Math.round((o.volume ?? 1_000_000) * (0.5 + rnd())),
        closeNominal: close, highNominal: hi, lowNominal: lo, refPrice: prev, status: "binh_thuong",
      });
      prev = close;
    }
  }
  return bars;
}
