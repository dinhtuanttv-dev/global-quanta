// RISK-r1 G0-b — dựng đặc trưng và nhãn (hàm thuần, docs/quant-models/01_PREREG_RISK-r1.md §2–3). Không đọc mạng, không ghi đĩa.
// Dùng chung cho kiểm định trên PC (scripts/risk-r1-validate.mjs) và cho dự báo mỗi phiên trên Gateway (quant/riskService.js).
//   - Đặc trưng tại ngày t chỉ dùng nến của mã và của VN-Index tới hết ngày t.
//   - Nhãn tại t chỉ dùng 20 phiên t+1..t+20 của chính mã.
//   - Universe theo thời điểm: research/universeAt.js (chỉ dùng phiên TRƯỚC t) + mã phải có nến đúng ngày t.
import { classifyRegime } from "../research/regime.js";
import { universeAt } from "../research/universeAt.js";
import { FEATURES, RISK } from "./riskDefs.js";

const fin = Number.isFinite;
const LN4 = 4 * Math.log(2);

/** Chuẩn hoá nến: bỏ nến partial / giá ≤ 0 / ngày lặp, sắp theo ngày. */
export function cleanBars(bars) {
  const out = [];
  for (const b of [...(bars ?? [])].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))) {
    if (!b || b.partial || !fin(b.close) || b.close <= 0 || typeof b.date !== "string") continue;
    if (out.length && out.at(-1).date === b.date) { out[out.length - 1] = b; continue; }
    out.push(b);
  }
  return out;
}

/** Mảng phụ của một chuỗi nến: lợi suất log, số hạng Parkinson, GTGD. Tổng theo cửa sổ tính trực tiếp (không cộng dồn từ đầu chuỗi),
 *  để số tại t không phụ thuộc chuỗi bắt đầu từ đâu và không lệch vì sai số làm tròn của phần khác. */
export function prepareSeries(bars) {
  const xs = cleanBars(bars), n = xs.length;
  const close = new Float64Array(n), r = new Float64Array(n), pk = new Float64Array(n), val = new Float64Array(n);
  const dates = new Array(n);
  for (let i = 0; i < n; i++) {
    const b = xs[i];
    dates[i] = b.date; close[i] = b.close;
    r[i] = i ? Math.log(b.close / xs[i - 1].close) : 0;
    pk[i] = fin(b.high) && fin(b.low) && b.low > 0 && b.high > b.low ? Math.log(b.high / b.low) ** 2 / LN4 : r[i] * r[i];
    val[i] = fin(b.value) && b.value >= 0 ? b.value : 0;
  }
  return { bars: xs, dates, close, r, pk, val, n, values: xs.map((b) => (fin(b.value) ? b.value : NaN)) };
}

const sumSq = (a, lo, hi) => { let s = 0; for (let i = lo; i <= hi; i++) s += a[i] * a[i]; return s; };
const sum = (a, lo, hi) => { let s = 0; for (let i = lo; i <= hi; i++) s += a[i]; return s; };
/** RV_k tại chỉ số e: sqrt(trung bình r² của k phiên e−k+1..e). Cần e ≥ k. */
export const rvAt = (s, e, k) => Math.sqrt(sumSq(s.r, e - k + 1, e) / k);
/** Biên độ Parkinson k phiên tại e. */
export const pkAt = (s, e, k) => Math.sqrt(sum(s.pk, e - k + 1, e) / k);
const meanVal = (s, e, k) => sum(s.val, e - k + 1, e) / k;
const lnF = (x) => Math.log(Math.max(x, RISK.rvFloor));

/** Phương sai EWMA (RiskMetrics) theo từng phiên: σ²_k = trung bình r² 22 phiên đầu tại chỉ số k = 22, rồi đệ quy. NaN trước đó. */
export function ewmaSeries(s, { lambda = RISK.ewmaLambda, init = RISK.ewmaInit } = {}) {
  const out = new Float64Array(s.n).fill(NaN);
  if (s.n <= init) return out;
  let v = sumSq(s.r, 1, init) / init;
  out[init] = v;
  for (let i = init + 1; i < s.n; i++) { v = lambda * v + (1 - lambda) * s.r[i] * s.r[i]; out[i] = v; }
  return out;
}

/** Nhãn chế độ VN-Index theo từng phiên (UPTREND / DOWNTREND / SIDEWAY), null khi chưa đủ 60 phiên. */
export function regimeSeries(bench) {
  const { maShort, maLong, slopeLag } = RISK.regime;
  const c = bench.close, n = bench.n, out = new Array(n).fill(null);
  const ma = (e, k) => sum(c, e - k + 1, e) / k;
  for (let e = maLong - 1 + slopeLag; e < n; e++) out[e] = classifyRegime(c[e], ma(e, maShort), ma(e, maLong), ma(e - slopeLag, maLong));
  return out;
}

/** Vectơ đặc trưng (thứ tự FEATURES) của mã tại chỉ số e của chính nó, VN-Index tại chỉ số be. null khi thiếu dữ liệu. */
export function featureVector(s, e, bench, be, regime) {
  if (e < RISK.minHistory - 1 || be < 22 || !regime) return null;
  const m5 = meanVal(s, e, RISK.valueShort), m60 = meanVal(s, e, RISK.valueLong);
  if (!(m60 > 0) || !(m5 > 0)) return null;
  const x = [lnF(rvAt(s, e, 1)), lnF(rvAt(s, e, 5)), lnF(rvAt(s, e, 22)), lnF(pkAt(s, e, 5)), lnF(pkAt(s, e, 22)), lnF(rvAt(bench, be, 22)), Math.log(m5 / m60),
    regime === "UPTREND" ? 1 : 0, regime === "DOWNTREND" ? 1 : 0];
  return x.every(fin) ? x : null;
}

/** Nhãn tại e: dùng đúng 20 phiên e+1..e+20 của mã. null khi chưa đủ hoặc phiên thứ 20 rơi quá c + 25 phiên lịch. */
export function labelAt(s, e, calOf, c) {
  const H = RISK.horizon, end = e + H;
  if (end >= s.n) return null;
  const ce = calOf.get(s.dates[end]);
  if (ce == null || ce - c > RISK.maxLabelSpan) return null;
  let minClose = Infinity;
  for (let i = e + 1; i <= end; i++) if (s.close[i] < minClose) minClose = s.close[i];
  const rv20f = Math.sqrt(sumSq(s.r, e + 1, end) / H);
  return { rv20f, lnRv20f: lnF(rv20f), d: minClose / s.close[e] - 1 <= RISK.drawdown ? 1 : 0, endC: ce, endDate: s.dates[end] };
}

/**
 * Dựng bảng mẫu (ngày × mã). Mỗi mẫu: { c, date, ticker, x (9 cột), rv22, ewma (phương sai), regime, y | null }.
 * y = { rv20f, lnRv20f, d, endC, endDate } khi nhãn đủ; mẫu chưa đủ nhãn vẫn có (dùng cho dự báo hôm nay).
 * @param {{ benchBars: object[], seriesOf: Map<string, object[]> }} input
 * @param {{ fromDate?: string, toDate?: string, tickers?: string[] }} opt  giới hạn ngày dự báo (lọc sau khi tính, không đổi đặc trưng)
 */
export function buildPanel({ benchBars, seriesOf }, { fromDate = null, toDate = null } = {}) {
  const bench = prepareSeries(benchBars);
  const cal = bench.dates, calOf = new Map(cal.map((d, i) => [d, i]));
  const regime = regimeSeries(bench);
  const tickers = [...seriesOf.keys()].sort();
  const S = new Map(), E = new Map(), univSeries = new Map();
  for (const t of tickers) {
    const s = prepareSeries(seriesOf.get(t));
    if (!s.n) continue;
    S.set(t, s); E.set(t, ewmaSeries(s));
    univSeries.set(t, { dates: s.dates, values: s.values });
  }
  const listings = [...S.keys()].map((code) => ({ code }));
  const pos = new Map([...S].map(([t, s]) => [t, new Map(s.dates.map((d, i) => [d, i]))]));
  const samples = [];
  for (let c = 0; c < cal.length; c++) {
    const date = cal[c];
    if ((fromDate && date < fromDate) || (toDate && date > toDate) || !regime[c]) continue;
    const members = universeAt(date, { listings, series: univSeries }, RISK.universe);
    for (const { code } of members) {
      const s = S.get(code), e = pos.get(code).get(date);
      if (e == null) continue; // không có nến đúng ngày t
      const x = featureVector(s, e, bench, c, regime[c]);
      if (!x) continue;
      const ew = E.get(code)[e];
      if (!fin(ew)) continue;
      const rv22 = rvAt(s, e, 22);
      samples.push({ c, date, ticker: code, x, rv22, ewma: ew, regime: regime[c], y: labelAt(s, e, calOf, c) });
    }
  }
  samples.sort((a, b) => a.c - b.c || (a.ticker < b.ticker ? -1 : a.ticker > b.ticker ? 1 : 0));
  return { calendar: cal, calOf, regime, samples, tickers: S.size, features: FEATURES };
}
