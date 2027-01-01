// Selection happens before this module sees future bars. Missing observations never count as losses.
export function excessReturns(bench, end, after, ret) {
  const first = bench.get(end),
    last = bench.get(after);
  return first > 0 && last > 0 && Number.isFinite(first) && Number.isFinite(last) ? ret - (last / first - 1) : null;
}
const HORIZONS = [5, 10, 20, 60];
export const FAN_DAYS = 20;
export const FAN_MIN = 8;
/** Phân vị p·(n+1) (Weibull): mẫu nhỏ không bị kéo hẹp như phân vị nội suy (n−1). `a` đã sắp tăng. */
export function quantile(a, p) {
  const t = Math.min(a.length, Math.max(1, p * (a.length + 1))) - 1,
    j = Math.floor(t);
  return a[j] + (a[Math.min(j + 1, a.length - 1)] - a[j]) * (t - j);
}
/** Độ biến động ngày (log) của 60 phiên liền mạch kết thúc ở i; null khi thiếu hoặc đứt chuỗi. */
export function dailyVol(prices, i, dates, pos, n = 60) {
  if (i < n || pos.get(dates[i].date) - pos.get(dates[i - n].date) !== n) return null;
  let s = 0,
    ss = 0;
  for (let k = i - n + 1; k <= i; k++) {
    const r = Math.log(prices[k] / prices[k - 1]);
    s += r;
    ss += r * r;
  }
  const v = Math.sqrt(Math.max(0, ss / n - (s / n) ** 2));
  return v > 1e-5 ? v : null;
}
/** Tỷ lệ thắng VNINDEX của các mẫu khớp. Thiếu dữ liệu không bị tính là thua. */
export function beatStats(cards) {
  const beatVniRate = {},
    sampleSize = {};
  for (const h of HORIZONS) {
    const usable = cards.map((x) => x["excess" + h]).filter(Number.isFinite);
    beatVniRate[h] = usable.length ? usable.filter((x) => x > 0).length / usable.length : null;
    sampleSize[h] = usable.length;
  }
  return { beatVniRate, sampleSize };
}
/** Mốc so sánh: một ngày bất kỳ của một mã bất kỳ trong 252 phiên gần nhất thắng VNINDEX bao nhiêu phần. */
export function baseBeat({ stocks, bench, calendar }) {
  const win = HORIZONS.map(() => 0),
    all = HORIZONS.map(() => 0),
    first = Math.max(0, calendar.length - 252),
    index = calendar.map((d) => bench.get(d));
  for (const { prices, bars, pos } of stocks.values())
    for (let i = bars.length - 1; i >= 0; i--) {
      const t = pos.get(bars[i].date);
      if (t < first) break;
      HORIZONS.forEach((h, j) => {
        if (i + h >= bars.length || pos.get(bars[i + h].date) !== t + h || !(index[t] > 0) || !(index[t + h] > 0)) return;
        all[j]++;
        if (prices[i + h] / prices[i] > index[t + h] / index[t]) win[j]++;
      });
    }
  return Object.fromEntries(HORIZONS.map((h, j) => [h, all[j] ? win[j] / all[j] : null]));
}
/** Đường giá 20 phiên sau mẫu, tính bằng số lần độ biến động ngày lúc mẫu kết thúc. null khi chưa đủ 20 phiên liền. */
export function scaledPath(item, i) {
  const { bars, prices, pos } = item;
  if (i + FAN_DAYS >= bars.length || pos.get(bars[i + FAN_DAYS].date) !== pos.get(bars[i].date) + FAN_DAYS) return null;
  const vol = dailyVol(prices, i, bars, pos);
  return vol && Array.from({ length: FAN_DAYS }, (_, k) => Math.log(prices[i + k + 1] / prices[i]) / vol);
}
/** Dải phân vị theo đơn vị biến động. Nhân với biến động của mã đích để ra dải của mã đó. */
export function fanUnits(paths) {
  const q = { p25: [], p50: [], p75: [] };
  for (let k = 0; k < FAN_DAYS; k++) {
    const a = paths.map((x) => x[k]).sort((x, y) => x - y);
    q.p25.push(quantile(a, 0.25));
    q.p50.push(quantile(a, 0.5));
    q.p75.push(quantile(a, 0.75));
  }
  return q;
}
/** Mặt bằng: mọi mã, cứ 5 phiên lấy một mốc, trong cùng khoảng thời gian với các mẫu. */
export function baseUnits({ stocks, calendar }) {
  const first = Math.max(0, calendar.length - 252),
    paths = [];
  for (const item of stocks.values())
    for (let i = item.bars.length - 1 - FAN_DAYS; i >= 60; i--) {
      const t = item.pos.get(item.bars[i].date);
      if (t < first) break;
      if (t % 5) continue;
      const path = scaledPath(item, i);
      if (path) paths.push(path);
    }
  return paths.length >= 100 ? fanUnits(paths) : null;
}
/**
 * Dải của một mã: phân vị mẫu tương tự co về mặt bằng với trọng số n/(n+60), nhân biến động hiện tại của mã.
 * Hệ số 60 chọn trên 2014–2019: dải chỉ dùng mẫu tương tự có sai số lớn hơn mặt bằng 7–14%; co về mặt bằng thì ngang mặt bằng.
 */
export const FAN_SHRINK = 60;
export function fanFor(own, vol, count, periods, base) {
  const w = count / (count + FAN_SHRINK),
    mix = (k) => own[k].map((x, i) => w * x + (1 - w) * base[k][i]),
    units = { p25: mix("p25"), p50: mix("p50"), p75: mix("p75") };
  const at = (a) => a.map((x) => Math.round((Math.exp(x * vol) - 1) * 1e5) / 1e5);
  return {
    horizons: Array.from({ length: FAN_DAYS }, (_, k) => k + 1),
    p25: at(units.p25),
    p50: at(units.p50),
    p75: at(units.p75),
    count,
    periods,
    base: { p25: at(base.p25)[FAN_DAYS - 1], p50: at(base.p50)[FAN_DAYS - 1], p75: at(base.p75)[FAN_DAYS - 1] },
  };
}
export function microFlags(a, patternLength = a.length) {
  const b = a.at(-1),
    flags = [],
    span = (x) => x.high - x.low,
    prior = a.slice(0, -1);
  if (
    b.close > Math.max(...a.slice(-patternLength, -1).map((x) => x.high)) &&
    b.high - Math.max(b.open, b.close) > 0.5 * span(b)
  )
    flags.push("UPPER_WICK");
  // Daily OHLCV is a proxy only: no trade timestamp or auction attribution.
  const recent = prior.slice(-3),
    base = prior.slice(-23, -3);
  if (
    base.length === 20 &&
    [...base, ...recent].every((x) => Number.isFinite(x.volume) && x.volume > 0 && !x.missingVolume)
  ) {
    const mean = (rows, fn) => rows.reduce((s, x) => s + fn(x), 0) / rows.length;
    if (
      b.close > b.open &&
      span(b) > 2 * mean(base, span) &&
      mean(recent, (x) => x.volume) < 0.65 * mean(base, (x) => x.volume)
    )
      flags.push("THIN_SPIKE");
  }
  return flags;
}
