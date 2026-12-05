// IA1 (05/12/2026, docs/intraday-alerts/00 §2 lỗi #1): KL dự phóng theo ĐƯỜNG CONG TRONG PHIÊN thay cho ngoại suy tuyến tính.
// Phiên VN có KL hình chữ U (ATO / đầu phiên và ATC lớn) -> KL × 255 / phút báo "đạt" quá sớm lúc 9:15 và báo yếu trước ATC.
// Đường cong F(m) = trung vị qua N phiên đã đóng của (KL lũy kế tới phút giao dịch m / KL cả phiên), lưới 5 phút, đơn điệu tăng, F(cuối) = 1.
// Dự phóng = KL hiện tại / F(m). Chỉ dùng phiên ĐÃ ĐÓNG trước hôm nay (không nhìn trước). Hàm thuần.

import { SESSION_MINUTES, minutesElapsedAt } from "./sepa/intraday.js";

export const CURVE_GRID = 5;
export const CURVE_MIN_DAYS = 5;
/** Dưới tỉ phần này (rất sớm trong phiên) dự phóng không đáng tin. */
export const CURVE_MIN_FRACTION = 0.05;

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
const minuteOf = (iso) => { const m = String(iso).match(/T(\d{2}):(\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const gridOf = (exchange) => Array.from({ length: Math.floor(SESSION_MINUTES[exchange] / CURVE_GRID) + 1 }, (_, k) => Math.min(k * CURVE_GRID, SESSION_MINUTES[exchange]));

/** Tỉ phần KL lũy kế của MỘT phiên trên lưới (nến tại phút giao dịch e được tính cho mọi mốc ≥ e — ATO 9:15 có ở mốc 15). */
export function dayFractions(bars, exchange) {
  const grid = gridOf(exchange);
  const pts = [];
  let total = 0;
  for (const b of bars) {
    const v = Number(b.volume), t = minuteOf(b.date);
    if (!(v > 0) || t == null) continue;
    pts.push([minutesElapsedAt(exchange, t), v]);
    total += v;
  }
  if (!(total > 0) || pts.length < 10) return null;
  pts.sort((a, b) => a[0] - b[0]);
  const out = [];
  let k = 0, cum = 0;
  for (const g of grid) { while (k < pts.length && pts[k][0] <= g) cum += pts[k++][1]; out.push(cum / total); }
  out[out.length - 1] = 1;
  return out;
}

/**
 * Đường cong của một mã từ nến phút nhiều phiên (chỉ phiên có ngày < `before`).
 * @returns {{ exchange, days, f: number[] } | null}
 */
export function buildVolumeCurve(bars, exchange, { before = null, minDays = CURVE_MIN_DAYS } = {}) {
  const byDay = new Map();
  for (const b of bars ?? []) {
    const d = String(b.date).slice(0, 10);
    if (before && d >= before) continue;
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d).push(b);
  }
  const days = [...byDay.values()].map((x) => dayFractions(x, exchange)).filter(Boolean);
  if (days.length < minDays) return null;
  return { exchange, days: days.length, f: monotone(days[0].map((_, i) => median(days.map((d) => d[i])))) };
}

/** Đường cong chung của sàn = trung vị các đường cong mã cùng sàn (dùng cho mã thiếu nến phút). */
export function groupCurve(curves, exchange, minTickers = 3) {
  const list = curves.filter((c) => c?.exchange === exchange);
  if (list.length < minTickers) return null;
  return { exchange, days: null, tickers: list.length, f: monotone(list[0].f.map((_, i) => median(list.map((c) => c.f[i])))) };
}

function monotone(f) {
  const out = [];
  let m = 0;
  for (const x of f) { m = Math.max(m, Math.min(1, x ?? 0)); out.push(Math.round(m * 1e4) / 1e4); }
  out[out.length - 1] = 1;
  return out;
}

/** F(m) nội suy tuyến tính trên lưới. */
export function fractionAt(curve, minutes) {
  if (!curve?.f?.length) return null;
  const end = SESSION_MINUTES[curve.exchange];
  const m = Math.max(0, Math.min(end, minutes));
  const i = Math.min(Math.floor(m / CURVE_GRID), curve.f.length - 1);
  const g0 = i * CURVE_GRID, g1 = Math.min(g0 + CURVE_GRID, end);
  const f0 = curve.f[i], f1 = curve.f[Math.min(i + 1, curve.f.length - 1)];
  return g1 > g0 ? f0 + ((f1 - f0) * (m - g0)) / (g1 - g0) : f0;
}
