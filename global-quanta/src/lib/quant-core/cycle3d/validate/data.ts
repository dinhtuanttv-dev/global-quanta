// @gq/quant-core · cycle3d v1.3 · kiểm định — đọc dữ liệu (thuần, không đụng tệp). Khuôn của backend/scripts/mtf3-fetch.mjs:
//   { ticker, status, bars: [[date, o, h, l, c, closeNominal, volume, value]] }, giá NGHÌN ĐỒNG (VNDirect adOpen…adClose).
// Cổng 0 tính thanh khoản theo VND (ADV_MIN 10 tỷ, PRICE_MIN 5.000 đ), nên giá được nhân 1.000 khi đọc. Tỷ lệ giá không đổi.
import type { Cong0Bar } from "../../cong0/types";
import { PERIODS } from "../../validation/periods";

export interface FetchedFile { ticker?: string; status?: string; bars: unknown[] }
export interface LoadOpts { priceScale?: number; to?: string | null }

const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : NaN);

/** Mảng [date, o, h, l, c, closeNominal, volume, value] hoặc đối tượng {date, open, …} -> Cong0Bar, tăng dần, bỏ nến hỏng, cắt ở `to`. */
export function toBars(file: FetchedFile, o: LoadOpts = {}): Cong0Bar[] {
  const k = o.priceScale ?? 1000, to = o.to ?? null;
  const out: Cong0Bar[] = [];
  for (const r of file.bars ?? []) {
    let b: Cong0Bar | null = null;
    if (Array.isArray(r)) {
      const [d, op, hi, lo, cl, cn, vol] = r as unknown[];
      const close = num(cl) * k;
      b = { date: String(d).slice(0, 10), open: (num(op) > 0 ? num(op) : num(cl)) * k, high: num(hi) * k, low: num(lo) * k, close, volume: num(vol) > 0 ? num(vol) : 0 };
      if (num(cn) > 0) b.closeNominal = num(cn) * k;
    } else if (r && typeof r === "object") {
      const x = r as Record<string, unknown>;
      b = { date: String(x.date).slice(0, 10), open: num(x.open) * k, high: num(x.high) * k, low: num(x.low) * k, close: num(x.close) * k, volume: num(x.volume) > 0 ? num(x.volume) : 0 };
      if (num(x.closeNominal) > 0) b.closeNominal = num(x.closeNominal) * k;
    }
    if (!b || !/^\d{4}-\d{2}-\d{2}$/.test(b.date) || !(b.close > 0 && b.high > 0 && b.low > 0 && b.open > 0) || b.high < b.low) continue;
    if (to && b.date > to) continue;
    out.push(b);
  }
  out.sort((a, b) => a.date.localeCompare(b.date));
  return out.filter((b, i) => i === 0 || b.date !== out[i - 1].date);
}

/** Mốc cắt dữ liệu theo giai đoạn: dev -> 2020-12-31; descriptive -> 2024-12-31; lock -> không cắt. */
export const cutoffOf = (period: "dev" | "descriptive" | "lock"): string | null =>
  period === "dev" ? PERIODS.dev.to : period === "descriptive" ? PERIODS.descriptive.to : null;

/** Khoảng ngày của sự kiện được tính cho từng giai đoạn (dữ liệu trước đó chỉ để khởi động chỉ báo). */
export const eventRangeOf = (period: "dev" | "descriptive" | "lock"): { from: string; to: string | null } =>
  period === "dev" ? { from: "2013-01-01", to: PERIODS.dev.to } : period === "descriptive" ? { from: PERIODS.descriptive.from, to: PERIODS.descriptive.to } : { from: PERIODS.lock.from, to: null };
