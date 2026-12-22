// Bộ não AI Thần đèn — Hội đồng phương pháp, M6: thành viên Ichimoku (ichimoku-std-1, FEATURE_BRAIN_COUNCIL). Không gọi AI.
// Tham số chuẩn của Hosoda: Tenkan 9, Kijun 26, Senkou B 52, dời mây 26 phiên. Chỉ dùng phiên đã đóng cửa.
// Mây "hôm nay" là Senkou A/B tính từ 26 phiên trước. Giá đóng cửa trên cả hai đường mây → TANG; dưới cả hai → GIAM; trong mây → KHONG_RO.
// Mức đổi ý: Kijun (TANG: sai nếu đóng cửa dưới Kijun; GIAM: sai nếu trên). Chưa kiểm định, chưa đối chiếu trang sách: nhãn ghi rõ.
import { reading } from "./methods.js";

export const ICHIMOKU_VERSION = "ichimoku-std-1";
export const ICHIMOKU_RULES = Object.freeze({ tenkan: 9, kijun: 26, senkouB: 52, shift: 26 });
/** Số phiên tối thiểu: Senkou B (52) tính tại phiên cách hiện tại 26 phiên. */
export const ICHIMOKU_MIN_BARS = ICHIMOKU_RULES.senkouB + ICHIMOKU_RULES.shift;

const fin = (x) => typeof x === "number" && Number.isFinite(x);
const r2 = (x) => Math.round(x * 100) / 100;
function mid(xs, end, n) {
  if (end + 1 < n) return null;
  let hi = -Infinity, lo = Infinity;
  for (let i = end - n + 1; i <= end; i++) { hi = Math.max(hi, xs[i].high); lo = Math.min(lo, xs[i].low); }
  return (hi + lo) / 2;
}

/** Thanh hợp lệ: đã đóng cửa, đủ cao/thấp/đóng, xếp theo ngày. */
export function cleanBars(bars) {
  return (bars ?? []).filter((b) => b && !b.partial && typeof b.date === "string" && fin(b.high) && fin(b.low) && fin(b.close) && b.close > 0 && b.high >= b.low)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Các đường Ichimoku tại phiên cuối. Thiếu dữ liệu → null. */
export function ichimokuAt(bars, rules = ICHIMOKU_RULES) {
  const xs = cleanBars(bars), i = xs.length - 1;
  if (xs.length < rules.senkouB + rules.shift) return null;
  const tenkan = mid(xs, i, rules.tenkan), kijun = mid(xs, i, rules.kijun);
  const j = i - rules.shift; // mây hôm nay được vẽ từ phiên j
  const spanA = (mid(xs, j, rules.tenkan) + mid(xs, j, rules.kijun)) / 2, spanB = mid(xs, j, rules.senkouB);
  return { date: xs[i].date.slice(0, 10), close: xs[i].close, tenkan, kijun, spanA, spanB, cloudTop: Math.max(spanA, spanB), cloudBottom: Math.min(spanA, spanB) };
}

/** Nhận định Hội đồng từ chuỗi giá ngày. */
export function ichimokuReading(bars, rules = ICHIMOKU_RULES) {
  const k = ichimokuAt(bars, rules);
  if (!k) return null;
  const above = k.close > k.cloudTop, below = k.close < k.cloudBottom;
  const state = above ? "TANG" : below ? "GIAM" : "KHONG_RO";
  const tk = k.tenkan > k.kijun ? "Tenkan trên Kijun" : k.tenkan < k.kijun ? "Tenkan dưới Kijun" : "Tenkan bằng Kijun";
  const pos = above ? "giá trên mây" : below ? "giá dưới mây" : "giá trong mây";
  return reading("ichimoku", { frame: "D", state, date: k.date, labelVi: `${pos}, ${tk}`,
    invalidation: state === "KHONG_RO" ? null : r2(k.kijun),
    basisVi: `Đóng cửa ${r2(k.close)}; mây ${r2(k.cloudBottom)}–${r2(k.cloudTop)}; Kijun ${r2(k.kijun)} (9/26/52, dời 26).`,
    terms: ["mây", "kumo", above || below ? "kijun" : "tenkan"] });
}

/** Phiên ngày của sàn Việt Nam đã đóng cửa chưa (sau 15:00 giờ Việt Nam, hoặc ngày đã qua). */
export function vnDayClosed(date, now = Date.now()) {
  const vn = new Date(now + 7 * 3600_000), today = vn.toISOString().slice(0, 10);
  return String(date).slice(0, 10) < today || (String(date).slice(0, 10) === today && vn.getUTCHours() >= 15);
}

/** Thành viên đọc thêm cho createCouncilService({ readers: [...] }). series(t) → { bars }. Phiên cuối chưa đóng cửa bị bỏ. */
export function ichimokuReader(series, { isClosed = (d) => vnDayClosed(d) } = {}) {
  return async (t) => {
    const xs = cleanBars((await series(t))?.bars);
    if (xs.length && !isClosed(xs.at(-1).date)) xs.pop();
    return ichimokuReading(xs);
  };
}
