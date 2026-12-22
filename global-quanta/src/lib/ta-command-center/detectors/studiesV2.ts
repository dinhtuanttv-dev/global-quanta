// T-150 (Chart Pro C6, cờ taStudiesV2) — 10 chỉ báo bổ sung theo công thức + tham số mặc định của chỉ báo dựng sẵn TradingView.
// Tệp MỚI: không sửa công thức chỉ báo cũ. Mọi giá trị tại nến t chỉ dùng bars[0..t] — riêng Fractals: điểm tại t chỉ XÁC NHẬN
// sau `n` nến (như TradingView vẽ lùi về nến đỉnh / đáy), ghi rõ ở nhãn.
//   Keltner (20, 2, ATR 10, EMA) · Donchian (20) · VWAP (neo phiên / tuần / tháng / năm, hlc3) · ROC (9) · TRIX (18, trên log giá)
//   Aroon (14) · A/D (Tích luỹ / Phân phối) · Pivot chuẩn (P, R1–R3, S1–S3 của kỳ trước) · Hồi quy tuyến tính LSMA (25) · Fractals Williams (2)
// EMA khởi tạo bằng SMA (cùng quy ước toàn dự án, VD MACD) — TradingView khởi tạo bằng giá trị đầu: lệch chỉ trong vài kỳ khởi động.
import type { OhlcvBar } from "../types";
import { ema } from "./movingAverages";
import { atr } from "./extraIndicators";

type S = (number | null)[];
const nul = (n: number): S => new Array(n).fill(null);

/** EMA trên chuỗi có null ở đầu (null tới khi đủ `n` giá trị liên tiếp, khởi tạo SMA). Gặp null giữa chuỗi: dừng tại đó
 *  (các giá trị TRƯỚC giữ nguyên, sau đó null) — không để một nến lỗi xoá cả lịch sử. */
function emaOf(xs: S, n: number): S {
  const out = nul(xs.length);
  const start = xs.findIndex((v) => v != null);
  if (start < 0) return out;
  let end = xs.indexOf(null, start);
  if (end < 0) end = xs.length;
  const e = ema(xs.slice(start, end) as number[], n);
  e.forEach((v, i) => { out[start + i] = v; });
  return out;
}

/** Keltner (TradingView mặc định): giữa = EMA(close, n); biên = giữa ± mult · ATR(atrLen) (ATR làm mượt RMA như ATR của chart). */
export function keltner(bars: OhlcvBar[], n = 20, mult = 2, atrLen = 10) {
  const mid = ema(bars.map((b) => b.close), n), a = atr(bars, atrLen);
  const upper = mid.map((m, i) => (m == null || a[i] == null ? null : m + mult * (a[i] as number)));
  const lower = mid.map((m, i) => (m == null || a[i] == null ? null : m - mult * (a[i] as number)));
  return { upper, mid, lower };
}

/** Donchian: biên trên = cao nhất n nến, biên dưới = thấp nhất n nến, giữa = trung bình hai biên. */
export function donchian(bars: OhlcvBar[], n = 20) {
  const upper = nul(bars.length), lower = nul(bars.length), mid = nul(bars.length);
  for (let i = n - 1; i < bars.length; i++) {
    let h = -Infinity, l = Infinity;
    for (let j = i - n + 1; j <= i; j++) { h = Math.max(h, bars[j].high); l = Math.min(l, bars[j].low); }
    upper[i] = h; lower[i] = l; mid[i] = (h + l) / 2;
  }
  return { upper, mid, lower };
}

export type Anchor = "D" | "W" | "M" | "Y";
/** Khoá kỳ của một nến (ngày "YYYY-MM-DD" hoặc ISO có giờ): ngày / tuần (thứ Hai) / tháng / năm. */
export function periodKey(date: string, a: Anchor): string {
  // Chuỗi có múi giờ (VD "…T02:15:00Z") -> quy về ngày giờ VN (UTC+7) trước khi cắt; chuỗi không múi giờ đã là giờ VN.
  const d = date.length > 10 && /(Z|[+-]\d\d:?\d\d)$/.test(date) ? new Date(Date.parse(date) + 7 * 3_600_000).toISOString().slice(0, 10) : date.slice(0, 10);
  if (a === "D") return d;
  if (a === "M") return d.slice(0, 7);
  if (a === "Y") return d.slice(0, 4);
  const t = new Date(`${d}T00:00:00Z`), w = t.getUTCDay();
  t.setUTCDate(t.getUTCDate() + (w === 0 ? -6 : 1 - w));
  return t.toISOString().slice(0, 10);
}

/** VWAP neo kỳ: Σ(hlc3 · KL) / ΣKL, đặt lại đầu mỗi kỳ. Kỳ chưa có KL -> null. */
export function vwapAnchored(bars: OhlcvBar[], a: Anchor): S {
  const out = nul(bars.length);
  let key = "", pv = 0, v = 0;
  bars.forEach((b, i) => {
    const k = periodKey(b.date, a);
    if (k !== key) { key = k; pv = 0; v = 0; }
    pv += ((b.high + b.low + b.close) / 3) * b.volume; v += b.volume;
    out[i] = v > 0 ? pv / v : null;
  });
  return out;
}

/** ROC: 100 · (close − close[n]) / close[n]. */
export function roc(bars: OhlcvBar[], n = 9): S {
  return bars.map((b, i) => (i < n || !(bars[i - n].close !== 0) ? null : (100 * (b.close - bars[i - n].close)) / bars[i - n].close));
}

/** TRIX (TradingView): 10000 · thay đổi một kỳ của EMA(EMA(EMA(log close, n), n), n). */
export function trix(bars: OhlcvBar[], n = 18): S {
  const e3 = emaOf(emaOf(emaOf(bars.map((b) => (b.close > 0 ? Math.log(b.close) : null)), n), n), n);
  return e3.map((v, i) => (i === 0 || v == null || e3[i - 1] == null ? null : 10000 * (v - (e3[i - 1] as number))));
}

/** Aroon (TradingView): lên = 100 · (n − số nến kể từ đỉnh cao nhất trong n+1 nến) / n; xuống tương tự với đáy. Hoà: lấy nến gần nhất. */
export function aroon(bars: OhlcvBar[], n = 14) {
  const up = nul(bars.length), down = nul(bars.length);
  for (let i = n; i < bars.length; i++) {
    let hi = i, lo = i;
    for (let j = i; j >= i - n; j--) { if (bars[j].high > bars[hi].high) hi = j; if (bars[j].low < bars[lo].low) lo = j; }
    up[i] = (100 * (n - (i - hi))) / n; down[i] = (100 * (n - (i - lo))) / n;
  }
  return { up, down };
}

/** A/D (Tích luỹ / Phân phối): cộng dồn ((C − L) − (H − C)) / (H − L) · KL; nến H = L đóng góp 0. */
export function accDist(bars: OhlcvBar[]): number[] {
  let s = 0;
  return bars.map((b) => { const r = b.high - b.low; s += r > 0 ? (((b.close - b.low) - (b.high - b.close)) / r) * b.volume : 0; return s; });
}

/** Pivot chuẩn (Floor) từ H / L / C của KỲ TRƯỚC: P = (H+L+C)/3; R1 = 2P−L; S1 = 2P−H; R2 = P+(H−L); S2 = P−(H−L); R3 = H+2(P−L); S3 = L−2(H−P).
 *  Kỳ đầu tiên (chưa có kỳ trước) -> null. Để đường bậc thang không nối dọc giữa hai kỳ: nến CUỐI của một kỳ có ≥ 2 nến để null
 *  (chỉ xét ngày của nến sau, không dùng giá tương lai). Kỳ một nến (VD neo Phiên trên khung ngày) vẫn có giá trị ở mọi nến. */
export function pivotStandard(bars: OhlcvBar[], a: Anchor) {
  const keys = ["p", "r1", "r2", "r3", "s1", "s2", "s3"] as const;
  const out = Object.fromEntries(keys.map((k) => [k, nul(bars.length)])) as Record<(typeof keys)[number], S>;
  let key = "", cur: { h: number; l: number; c: number } | null = null, lv: Record<(typeof keys)[number], number> | null = null;
  bars.forEach((b, i) => {
    const k = periodKey(b.date, a);
    const first = k !== key;
    if (first) {
      if (cur) {
        const { h, l, c } = cur, p = (h + l + c) / 3;
        lv = { p, r1: 2 * p - l, s1: 2 * p - h, r2: p + (h - l), s2: p - (h - l), r3: h + 2 * (p - l), s3: l - 2 * (h - p) };
      }
      key = k; cur = { h: b.high, l: b.low, c: b.close };
    } else if (cur) { cur.h = Math.max(cur.h, b.high); cur.l = Math.min(cur.l, b.low); cur.c = b.close; }
    if (lv) for (const x of keys) out[x][i] = lv[x];
  });
  for (let i = 1; i < bars.length - 1; i++) {
    const k = periodKey(bars[i].date, a);
    if (k !== periodKey(bars[i + 1].date, a) && k === periodKey(bars[i - 1].date, a)) for (const x of keys) out[x][i] = null;
  }
  return out;
}

/** Hồi quy tuyến tính (TradingView ta.linreg(close, n, 0) = LSMA): giá trị đường bình phương nhỏ nhất của n nến tại nến cuối. */
export function linreg(bars: OhlcvBar[], n = 25): S {
  const out = nul(bars.length), sx = ((n - 1) * n) / 2, sxx = ((n - 1) * n * (2 * n - 1)) / 6, den = n * sxx - sx * sx;
  // Tổng trượt O(n): khi cửa sổ dịch 1 nến, Σy mới = Σy − y_ra + y_vào; Σjy mới = Σjy − (Σy cũ − y_ra) + (n−1)·y_vào.
  let sy = 0, sxy = 0;
  for (let i = 0; i < bars.length; i++) {
    const y = bars[i].close;
    if (i < n) { sy += y; sxy += i * y; } else { const yo = bars[i - n].close; sxy = sxy - (sy - yo) + (n - 1) * y; sy = sy - yo + y; }
    if (i >= n - 1) { const b = (n * sxy - sx * sy) / den, a = (sy - b * sx) / n; out[i] = a + b * (n - 1); }
  }
  return out;
}

/** Fractals Williams (n = 2): đỉnh fractal tại i nếu high[i] > high của n nến mỗi bên; đáy tương tự với low. Giá trị = giá đỉnh / đáy, còn lại null. */
export function fractals(bars: OhlcvBar[], n = 2) {
  const up = nul(bars.length), down = nul(bars.length);
  for (let i = n; i < bars.length - n; i++) {
    let isUp = true, isDn = true;
    for (let k = 1; k <= n; k++) {
      if (!(bars[i].high > bars[i - k].high && bars[i].high > bars[i + k].high)) isUp = false;
      if (!(bars[i].low < bars[i - k].low && bars[i].low < bars[i + k].low)) isDn = false;
    }
    if (isUp) up[i] = bars[i].high;
    if (isDn) down[i] = bars[i].low;
  }
  return { up, down };
}
