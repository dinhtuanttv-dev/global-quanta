// T-093 — đối chiếu sách "Giao dịch như một phù thủy chứng khoán" (Minervini, bản Việt) với nến NGÀY ĐÃ ĐÓNG, độc lập engine mtf3.
// Mọi hàm: thuần, O(n), chỉ dùng bars[0..t] (không nhìn trước). Tham số "mô tả bổ sung" được ghi rõ trong ghi chú.
// Trang in dẫn theo bản quét: Ch.5 trang in thật = in+3, Ch.10 = in+6 (xem docs/reviews/T-092 §1.2).
import type { OhlcvBar } from "../ta-command-center/types";
import { aggregate } from "../quant-core/mtf3/series";
import { normalizeVenue, venueLimitPct, type Venue } from "../price-action/market";
import type {
  BookTemplateItem, BookTemplateResult, ClimaxFlags, ClimaxPoint, ExchangePeriodLite, RatioRow, RelativeStrength,
  Transition12Item, Transition12Result, VnMarketFlags,
} from "./types";

type Bar = Pick<OhlcvBar, "date" | "open" | "high" | "low" | "close" | "volume">;

/** Trung bình đơn giản `len` nến kết thúc tại chỉ số `end` (gồm `end`); null nếu thiếu nến. */
function smaAt(bars: readonly Bar[], end: number, len: number): number | null {
  if (end < len - 1 || end >= bars.length) return null;
  let s = 0;
  for (let i = end - len + 1; i <= end; i++) s += bars[i].close;
  return s / len;
}
function volAvgBefore(bars: readonly Bar[], i: number, len: number): number | null {
  // TB khối lượng `len` phiên ĐỨNG TRƯỚC i (không gồm i) — chống tự bao gồm.
  if (i < 20) return null;
  const from = Math.max(0, i - len);
  let s = 0, n = 0;
  for (let k = from; k < i; k++) { s += bars[k].volume; n++; }
  return n >= 20 && s > 0 ? s / n : null;
}

export const BOOK = { windowBars: 252, minBars52: 120, slope1m: 20, slope5m: 100, template: { aboveLow: 1.3, nearHigh: 0.75 } } as const;

/** 8 tiêu chí Trend Template (sách tr. 101–102). #8 RS (IBD ≥ 70) không có dữ liệu → luôn null. */
export function bookTrendTemplate(bars: readonly Bar[]): BookTemplateResult {
  const n = bars.length, t = n - 1;
  const win = Math.min(BOOK.windowBars, n);
  const partialWindow = n >= BOOK.minBars52 && n < BOOK.windowBars;
  let hi = -Infinity, lo = Infinity;
  for (let i = Math.max(0, n - win); i < n; i++) { hi = Math.max(hi, bars[i].high); lo = Math.min(lo, bars[i].low); }
  const c = n ? bars[t].close : NaN;
  const s50 = smaAt(bars, t, 50), s150 = smaAt(bars, t, 150), s200 = smaAt(bars, t, 200);
  const s200p = smaAt(bars, t - BOOK.slope1m, 200), s200q = smaAt(bars, t - BOOK.slope5m, 200);
  const has52 = n >= BOOK.minBars52 && Number.isFinite(hi) && Number.isFinite(lo) && lo > 0;
  const cmp = (cond: boolean, ready: boolean): boolean | null => (ready ? cond : null);
  const items: BookTemplateItem[] = [
    { key: "t1", label: "Giá > MA150 và MA200", ok: cmp(c > (s150 ?? Infinity) && c > (s200 ?? Infinity), s150 != null && s200 != null), note: "Sách tr. 102 · SMA150 (30 tuần) và SMA200 (40 tuần), tính trên nến ngày." },
    { key: "t2", label: "MA150 > MA200", ok: cmp((s150 ?? 0) > (s200 ?? Infinity), s150 != null && s200 != null), note: "Sách tr. 102." },
    { key: "t3", label: "MA200 dốc lên ≥ 1 tháng", ok: cmp((s200 ?? 0) > (s200p ?? Infinity), s200 != null && s200p != null), note: "Sách tr. 102: ít nhất 1 tháng, nhiều trường hợp 4–5 tháng. Đo mốc 1 tháng (20 phiên); mốc 5 tháng (100 phiên) hiện ở dòng phụ." },
    { key: "t4", label: "MA50 > MA150 và MA200", ok: cmp((s50 ?? 0) > (s150 ?? Infinity) && (s50 ?? 0) > (s200 ?? Infinity), s50 != null && s150 != null && s200 != null), note: "Sách tr. 102 · SMA50 (10 tuần)." },
    { key: "t5", label: "Giá > MA50", ok: cmp(c > (s50 ?? Infinity), s50 != null), note: "Sách tr. 102." },
    { key: "t6", label: "Cao hơn đáy 52 tuần ≥ 30%", ok: cmp(c >= BOOK.template.aboveLow * lo, has52), note: "Sách tr. 102: close ≥ 1,30 × đáy 52 tuần." + (partialWindow ? ` Tạm tính trên ${n} phiên (< 252).` : ""), partialWindow },
    { key: "t7", label: "Cách đỉnh 52 tuần không quá 25%", ok: cmp(c >= BOOK.template.nearHigh * hi, has52), note: "close ≥ 0,75 × đỉnh 52 tuần. Lưu ý: bản dịch Việt tr. 102 in 'ít nhất là 25%' — nghĩa gốc là 'trong vòng 25%'." + (partialWindow ? ` Tạm tính trên ${n} phiên (< 252).` : ""), partialWindow },
    { key: "t8", label: "Xếp hạng RS (IBD) ≥ 70", ok: null, note: "Chưa đo — không có xếp hạng RS 0–99 toàn thị trường. Xem dòng 'sức mạnh tương đối so VN-Index' (mô tả, không thay thế)." },
  ];
  const price = items.slice(0, 7);
  return {
    items,
    pricePassed: price.filter((x) => x.ok === true).length,
    priceEvaluated: price.filter((x) => x.ok !== null).length,
    slope5mPct: s200 != null && s200q != null && s200q > 0 ? (s200 / s200q - 1) * 100 : null,
    slope1mPct: s200 != null && s200p != null && s200p > 0 ? (s200 / s200p - 1) * 100 : null,
    windowBars: win,
    partialWindow,
  };
}

const weekKeyOf = (date: string): string => {
  // khoá tuần ISO-like theo thứ Hai (cùng cách chia kỳ của mtf3/series.ts: nến gộp mang ngày phiên cuối kỳ)
  const d = new Date(`${date}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
};

/** 6 tiêu chí chuyển Giai đoạn 1 → 2 (sách tr. 90–92). #4–#6 là DIỄN GIẢI của dự án (ghi rõ trong note). Chỉ tuần ĐÃ ĐÓNG (bỏ tuần chứa phiên cuối). */
export function bookTransition12(bars: readonly Bar[]): Transition12Result {
  const n = bars.length;
  const none = (note: string): Transition12Item[] => (["g1", "g2", "g3", "g4", "g5", "g6"] as const).map((key, i) => ({ key, ok: null, label: TRANSITION_LABELS[i], note }));
  if (n < 60) return { items: none("Chưa đủ dữ liệu (cần ≥ 60 phiên, tốt nhất ≥ 220)."), passed: 0, evaluated: 0, escaped25: null, weeks: 0 };
  const lastKey = weekKeyOf(bars[n - 1].date);
  const weekly = aggregate(bars.map((b) => ({ ...b })), "W").filter((w) => weekKeyOf(w.date) < lastKey);
  const t = n - 1, c = bars[t].close;
  const s150 = smaAt(bars, t, 150), s200 = smaAt(bars, t, 200), s200p = smaAt(bars, t - BOOK.slope1m, 200);
  const W = weekly.length;
  const last = weekly.slice(-26);
  const ready = last.length >= 26;
  const g4 = (() => {
    if (!ready) return null;
    const a = last.slice(0, 13), b = last.slice(13);
    const hiA = Math.max(...a.map((x) => x.high)), hiB = Math.max(...b.map((x) => x.high));
    const loA = Math.min(...a.map((x) => x.low)), loB = Math.min(...b.map((x) => x.low));
    return hiB > hiA && loB > loA;
  })();
  let upVol = 0, upN = 0, dnVol = 0, dnN = 0, upHeavy = 0, dnHeavy = 0;
  if (ready) {
    const base = weekly.slice(-36);
    for (let i = base.length - 26; i < base.length; i++) {
      if (i < 1) continue;
      const prev = base[i - 1], w = base[i];
      const avg10 = base.slice(Math.max(0, i - 10), i).reduce((s, x) => s + x.volume, 0) / Math.max(1, Math.min(10, i));
      const up = w.close > prev.close;
      if (up) { upVol += w.volume; upN++; } else { dnVol += w.volume; dnN++; }
      if (w.volume > avg10) { if (up) upHeavy++; else dnHeavy++; }
    }
  }
  let hi = -Infinity, lo = Infinity;
  for (let i = Math.max(0, n - 252); i < n; i++) { hi = Math.max(hi, bars[i].high); lo = Math.min(lo, bars[i].low); }
  const escaped25 = n >= BOOK.minBars52 && lo > 0 ? c >= 1.25 * lo : null;
  const items: Transition12Item[] = [
    { key: "g1", label: TRANSITION_LABELS[0], ok: s150 != null && s200 != null ? c > s150 && c > s200 : null, note: "Sách tr. 90–91." },
    { key: "g2", label: TRANSITION_LABELS[1], ok: s150 != null && s200 != null ? s150 > s200 : null, note: "Sách tr. 91." },
    { key: "g3", label: TRANSITION_LABELS[2], ok: s200 != null && s200p != null ? s200 > s200p : null, note: "Sách tr. 91 · đo mốc 1 tháng (20 phiên)." },
    { key: "g4", label: TRANSITION_LABELS[3], ok: g4, note: "Sách tr. 91. Diễn giải của dự án: 13 tuần gần nhất có đỉnh VÀ đáy cao hơn 13 tuần trước đó." },
    { key: "g5", label: TRANSITION_LABELS[4], ok: ready && upN && dnN ? upVol / upN > dnVol / dnN : null, note: "Sách tr. 92. Diễn giải của dự án: KL TB tuần tăng giá > KL TB tuần giảm giá trong 26 tuần đã đóng." },
    { key: "g6", label: TRANSITION_LABELS[5], ok: ready ? upHeavy > dnHeavy : null, note: "Sách tr. 92. Diễn giải của dự án: số tuần KL vượt TB 10 tuần mà là tuần tăng > số tuần như vậy mà là tuần giảm (26 tuần đã đóng)." },
  ];
  return { items, passed: items.filter((x) => x.ok === true).length, evaluated: items.filter((x) => x.ok !== null).length, escaped25, weeks: W };
}
const TRANSITION_LABELS = [
  "Giá > MA150 và MA200", "MA150 > MA200", "MA200 dốc lên", "Đỉnh và đáy cao dần (13 tuần)",
  "Tuần tăng KL lớn hơn tuần giảm", "Nhiều tuần tăng KL lớn hơn tuần giảm KL lớn",
] as const;

const retOf = (a: number, b: number) => (a > 0 ? b / a - 1 : 0);

/** Cờ mô tả kể từ đầu GĐ2 hiện tại (sách tr. 114 và tr. 265). KHÔNG gộp AND "giảm mạnh nhất" với "KL lớn nhất" (T-092 §1.2). */
export function bookClimaxFlags(bars: readonly Bar[], s2From: string | null): ClimaxFlags | null {
  if (!s2From || bars.length < 2) return null;
  const startIdx = bars.findIndex((b) => b.date >= s2From);
  if (startIdx < 0) return null;
  let maxDay: ClimaxPoint | null = null;
  const highVolDown: ClimaxPoint[] = [], bigDemand: ClimaxPoint[] = [];
  for (let i = Math.max(1, startIdx); i < bars.length; i++) {
    const r = retOf(bars[i - 1].close, bars[i].close), va = volAvgBefore(bars, i, 50);
    const vr = va ? bars[i].volume / va : null;
    const pt: ClimaxPoint = { date: bars[i].date, ret: r, volRatio: vr };
    if (!maxDay || r < maxDay.ret) maxDay = pt;
    if (r <= -0.02 && vr != null && vr >= 2) highVolDown.push(pt);
    if (r >= 0.02 && vr != null && vr >= 3) bigDemand.push(pt);
  }
  const lastKey = weekKeyOf(bars[bars.length - 1].date);
  const weekly = aggregate(bars.slice(startIdx > 0 ? startIdx - 1 : 0).map((b) => ({ ...b })), "W").filter((w) => weekKeyOf(w.date) < lastKey);
  let maxWeek: ClimaxPoint | null = null;
  for (let i = 1; i < weekly.length; i++) {
    const r = retOf(weekly[i - 1].close, weekly[i].close);
    if (!maxWeek || r < maxWeek.ret) maxWeek = { date: weekly[i].date, ret: r, volRatio: null };
  }
  return { maxDownDay: maxDay, maxDownWeek: maxWeek, highVolDown: highVolDown.slice(-5), bigDemand: bigDemand.slice(-5), since: bars[startIdx].date };
}

export const VCP_ENGINE_RATIO = 0.75; // bases.ts BASE.vcpRatio
export const VCP_BOOK_RATIO = 0.55;   // tham số MÔ TẢ bổ sung cho "~một nửa, lệch vài %" (sách tr. 244) — không phải hằng số sách

/** So tỉ lệ co thắt của từng nhịp với ngưỡng engine (≤0,75) và ngưỡng mô tả ~nửa (≤0,55). */
export function bookRatioCompare(contractions: readonly { depthPct: number }[]): RatioRow[] {
  return contractions.map((c, i) => {
    const prev = i > 0 ? contractions[i - 1].depthPct : null;
    const ratio = prev != null && prev > 0 ? c.depthPct / prev : null;
    return {
      label: `T${i + 1}`, depthPct: c.depthPct, ratioToPrev: ratio,
      meetsEngine: ratio == null ? null : ratio <= VCP_ENGINE_RATIO,
      meetsBookHalf: ratio == null ? null : ratio <= VCP_BOOK_RATIO,
    };
  });
}

/** Sức mạnh tương đối so VN-Index (MÔ TẢ; KHÔNG phải xếp hạng RS 0–99 của IBD). Căn theo NGÀY chung. Chỉ số → null. */
export function vnRelativeStrength(bars: readonly Bar[], bench: readonly Bar[] | null | undefined, isIndex: boolean): RelativeStrength | null {
  if (isIndex || !bench || !bench.length || !bars.length) return null;
  const bm = new Map<string, number>();
  for (const b of bench) if (b.close > 0) bm.set(b.date, b.close);
  const pairs: { d: string; s: number; b: number }[] = [];
  for (const x of bars) { const b = bm.get(x.date); if (b != null && x.close > 0) pairs.push({ d: x.date, s: x.close, b }); }
  const m = pairs.length;
  const periods = [63, 126, 252].map((k) => {
    if (m <= k) return { sessions: k, stock: null, bench: null, diff: null };
    const a = pairs[m - 1], z = pairs[m - 1 - k];
    const s = (a.s / z.s - 1) * 100, b = (a.b / z.b - 1) * 100;
    return { sessions: k, stock: s, bench: b, diff: s - b };
  });
  let above: boolean | null = null;
  if (m >= 50 + 49) {
    const ratio = pairs.map((p) => p.s / p.b);
    const ma = ratio.slice(-50).reduce((s, x) => s + x, 0) / 50;
    above = ratio[m - 1] > ma;
  }
  return { periods, commonBars: m, rsAboveMa50: above, note: "So lợi suất với VN-Index theo ngày chung. Đây KHÔNG phải xếp hạng RS 0–99 của IBD (tiêu chí #8 vẫn 'chưa đo')." };
}

/** Cờ riêng thị trường Việt Nam: biên độ, nến trần/sàn (ước lượng theo prevClose), thanh khoản, lỗ tối đa 2 phiên kịch sàn, đổi sàn. */
export function vnMarketFlags(
  bars: readonly Bar[], venue: Venue | null,
  window: { from: string | null; to: string | null } = { from: null, to: null },
  exchangeHistory: readonly ExchangePeriodLite[] = [],
): VnMarketFlags {
  const limit = venue ? venueLimitPct(venue) : null;
  const warnings: string[] = [];
  const from = window.from ?? (bars.length > 60 ? bars[bars.length - 60].date : bars[0]?.date ?? null);
  const to = window.to ?? bars[bars.length - 1]?.date ?? null;
  // Mã đổi sàn giữa chuỗi: nến của giai đoạn nào xét theo biên độ của sàn lúc đó.
  const periods = [...exchangeHistory].sort((a, b) => a.from.localeCompare(b.from));
  const limitOfDay = (date: string): number | null => {
    const p = periods.filter((x) => x.from <= date.slice(0, 10)).at(-1), v = p ? normalizeVenue(p.exchange) : null;
    return v ? venueLimitPct(v) : limit;
  };
  let hits = 0, count = 0;
  if (limit != null) {
    for (let i = 1; i < bars.length; i++) {
      const b = bars[i];
      if (from && b.date < from) continue;
      if (to && b.date > to) continue;
      count++;
      const lim = limitOfDay(b.date) ?? limit;
      const r = bars[i - 1].close > 0 ? b.close / bars[i - 1].close - 1 : 0;
      // Chỉ tính khi |r| nằm quanh biên độ (±0,2% dưới, +1% trên): lớn hơn hẳn biên độ là nhảy giá do điều chỉnh / phiên đặc biệt, không phải nến trần/sàn.
      if (Math.abs(r) >= lim - 0.002 && Math.abs(r) <= lim + 0.01 && (b.close === b.high || b.close === b.low)) hits++;
    }
  }
  const tail = bars.slice(-20);
  const avgValue20 = tail.length >= 20 ? tail.reduce((s, b) => s + b.close * b.volume, 0) / tail.length : null;
  const lowLiquidity = avgValue20 != null && avgValue20 < 5e9;
  const maxTwo = limit != null ? -(1 - Math.pow(1 - limit, 2)) * 100 : null;
  let crossed = false;
  if (exchangeHistory.length > 1 && from && to) {
    const inWindow = new Set<string>();
    periods.forEach((p, i) => { const end = periods[i + 1]?.from ?? "9999-12-31"; if (p.from <= to && end > from) inWindow.add(p.exchange); });
    crossed = inWindow.size > 1;
  }
  if (venue === "UPCOM") warnings.push("Sàn UPCoM (biên ±15%): rủi ro trượt giá / nhảy giá lớn, thanh khoản thường mỏng.");
  if (lowLiquidity) warnings.push("Thanh khoản thấp (GTGD trung bình 20 phiên < 5 tỷ đồng): nền, co thắt và 'phá vỡ' dễ là nhiễu.");
  if (hits > 0) warnings.push(`Có ${hits} phiên nghi trần/sàn trong cửa sổ nền (ước lượng theo giá đóng cửa phiên trước): ATR và độ co thắt có thể bị méo.`);
  if (crossed) warnings.push("Chuỗi đi qua ngày đổi sàn: biên độ giá thay đổi giữa các giai đoạn.");
  return {
    venue, limitPct: limit, limitHitBars: hits, limitWindow: { from, to, bars: count }, avgValue20, lowLiquidity,
    maxTwoDayLimitLossPct: maxTwo, crossedExchangeChange: crossed, warnings,
  };
}

