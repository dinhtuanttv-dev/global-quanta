import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2];
if (!root) throw new Error('Cách chạy: node verify.mjs <thư-mục>');

const START = '20130101';
const SIGNAL_START = '20140101';
const END = '20201231';
const MIN_VALUE = 5_000_000_000;
const MIN_HISTORY = 252;
const FEE = 0.003;
const K = [5, 10, 10, 15];
const EMA_LENGTHS = [21, 50, 80, 100];

function readRows(path) {
  const text = readFileSync(path, 'utf8').replace(/^\uFEFF/, '').trim();
  if (!text) return [];

  try {
    const rows = JSON.parse(text);
    if (!Array.isArray(rows)) throw new TypeError(path);
    if (rows.length && !Array.isArray(rows[0]) && typeof rows[0] !== 'object') {
      return [rows];
    }
    return rows;
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return text.split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line));
  }
}

function dateKey(value) {
  return String(value).slice(0, 10).replaceAll('-', '');
}

function positive(value) {
  return Number.isFinite(value) && value > 0;
}

const calendar = [...new Set(
  readRows(join(root, 'pit-ohlc', 'VNINDEX.json'))
    .map(row => dateKey(row[0]))
    .filter(date => date >= START && date <= END)
)].sort();

const N = calendar.length;
const dayIndex = new Map(calendar.map((date, i) => [date, i]));
const daily = Array.from({ length: N }, () => []);
const pxDir = join(root, 'pit-ohlc', 'px');
const rawDir = join(root, 'pa-ohlcv', 'raw');

const results = {};
for (let g = 0; g < 4; g++) {
  for (const type of ['A', 'B']) {
    results[`G${g + 1}-${type}`] = { n: 0, ret20: 0, d: 0 };
  }
}

function lowerBound(a, x) {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (a[mid] < x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function upperBound(a, x) {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (a[mid] <= x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function median60(values) {
  const medians = new Float64Array(N);
  const sorted = [];

  for (let t = 0; t < N; t++) {
    if (t >= 60) {
      const old = values[t - 60];
      sorted.splice(lowerBound(sorted, old), 1);
    }

    const x = values[t];
    sorted.splice(lowerBound(sorted, x), 0, x);

    if (t >= 59) {
      medians[t] = (sorted[29] + sorted[30]) / 2;
    }
  }

  return medians;
}

function ema(bars, length) {
  const out = new Float64Array(bars.length);
  out.fill(NaN);
  if (bars.length < length) return out;

  let sum = 0;
  for (let i = 0; i < length; i++) sum += bars[i].c;

  const alpha = 2 / (length + 1);
  out[length - 1] = sum / length;

  for (let i = length; i < bars.length; i++) {
    out[i] = out[i - 1] + alpha * (bars[i].c - out[i - 1]);
  }

  return out;
}

function sma200(bars) {
  const out = new Float64Array(bars.length);
  out.fill(NaN);

  let sum = 0;
  for (let i = 0; i < bars.length; i++) {
    sum += bars[i].c;
    if (i >= 200) sum -= bars[i - 200].c;
    if (i >= 199) out[i] = sum / 200;
  }

  return out;
}

function atr14(bars) {
  const out = new Float64Array(bars.length);
  out.fill(NaN);

  let sum = 0;
  for (let i = 0; i < bars.length; i++) {
    const { o, h, l, c } = bars[i];
    const high = Math.max(o, h, l, c);
    const low = Math.min(o, h, l, c);
    const tr = i === 0
      ? high - low
      : Math.max(
          high - low,
          Math.abs(high - bars[i - 1].c),
          Math.abs(low - bars[i - 1].c)
        );

    if (i < 14) {
      sum += tr;
      if (i === 13) out[i] = sum / 14;
    } else {
      out[i] = (13 * out[i - 1] + tr) / 14;
    }
  }

  return out;
}

function boundaries(bars) {
  const [e21, e50, e80, e100] = EMA_LENGTHS.map(length => ema(bars, length));
  const s200 = sma200(bars);
  const top = new Float64Array(bars.length);
  const bottom = new Float64Array(bars.length);

  for (let i = 0; i < bars.length; i++) {
    top[i] = Math.max(e80[i], e100[i]);
    bottom[i] = Math.min(e80[i], e100[i]);
  }

  return [
    { u: e21, b: e21 },
    { u: e50, b: e50 },
    { u: top, b: bottom },
    { u: s200, b: s200 }
  ];
}

function atLeast(x, y) {
  return x >= y || y - x <= 8 * Number.EPSILON * Math.max(Math.abs(x), Math.abs(y));
}

function tradingFlags(bar, previousClose, raw) {
  if (!raw) return { buy: false, sell: false };

  const exchange = String(raw[10] ?? '').trim().toUpperCase();

  if (exchange === 'HOSE' || exchange === 'HSX' || exchange === 'HNX') {
    if (!positive(previousClose)) return { buy: false, sell: false };

    const limit = exchange === 'HNX' ? 0.095 : 0.065;
    return {
      buy: !atLeast(bar.o, previousClose * (1 + limit)),
      sell: !atLeast(previousClose * (1 - limit), bar.o)
    };
  }

  if (exchange === 'UPCOM' || exchange === 'HNXUPCOM') {
    const ceiling = Number(raw[6]);
    const floor = Number(raw[7]);
    if (!positive(bar.close)) return { buy: false, sell: false };

    const originalOpen = bar.o * bar.close / bar.c;
    return {
      buy: positive(ceiling) && !atLeast(originalOpen, ceiling),
      sell: positive(floor) && !atLeast(floor, originalOpen)
    };
  }

  return { buy: false, sell: false };
}

function tradeReturns(bars, rawByDay) {
  const buyOpen = new Float64Array(N);
  const sellOpen = new Float64Array(N);
  const returns = new Float64Array(N);
  returns.fill(NaN);

  for (let i = 0; i < bars.length; i++) {
    const bar = bars[i];
    const flags = tradingFlags(bar, bars[i - 1]?.c, rawByDay.get(bar.t));

    if (flags.buy) buyOpen[bar.t] = bar.o;
    if (flags.sell) sellOpen[bar.t] = bar.o;
  }

  // Nếu không còn phiên bán được, dùng giá đóng cuối cùng của mã.
  let exitPrice = bars[bars.length - 1].c;
  for (let t = N - 1; t >= 0; t--) {
    if (sellOpen[t] > 0) exitPrice = sellOpen[t];
    sellOpen[t] = exitPrice;
  }

  for (let t = 0; t + 61 < N; t++) {
    const entry = t + 1;
    if (buyOpen[entry] > 0) {
      returns[t] = sellOpen[entry + 20] * (1 - FEE)
        / (buyOpen[entry] * (1 + FEE)) - 1;
    }
  }

  return returns;
}

function isTouch(i, bars, u, atr, liquidity) {
  if (i < MIN_HISTORY) return false;

  const t = bars[i].t;
  if (t < 60 || liquidity[t - 1] < MIN_VALUE) return false;

  const previousUpper = u[i - 1];
  const threshold = previousUpper * 1.005;

  if (bars[i].l > threshold || bars[i - 1].c <= threshold) return false;

  let above = 0;
  let high = -Infinity;

  for (let j = i - 20; j < i; j++) {
    if (bars[j].c > u[j]) above++;
    high = Math.max(high, bars[j].h);
  }

  return above >= 16 && high >= previousUpper + 1.5 * atr[i - 1];
}

function isConsolidation(i, bars, u, a) {
  let high = -Infinity;
  let low = Infinity;

  for (let j = i - 4; j <= i; j++) {
    if (bars[j].c < u[j] * 0.995) return false;
    high = Math.max(high, bars[j].h);
    low = Math.min(low, bars[j].l);
  }

  return high - low <= 2.5 * a;
}

function scanGroup(g, bars, zone, atr, liquidity, signals, excluded) {
  const { u, b } = zone;
  const mask = 1 << g;

  let episode = null;
  let lastEnd = -Infinity;
  let lastStartDay = -Infinity;

  for (let i = 0; i < bars.length; i++) {
    const bar = bars[i];

    if (
      episode === null &&
      i - 20 > lastEnd &&
      isTouch(i, bars, u, atr, liquidity)
    ) {
      episode = { start: i, a: atr[i - 1], recovery: -1 };
      lastStartDay = bar.t;
    }

    // Mười phiên lịch gồm ngày tín hiệu và chín phiên ngay trước.
    // Đợt vẫn chiếm phiên mà nó kết thúc.
    if (episode !== null || bar.t - lastStartDay < 10) {
      excluded[i] |= mask;
    }

    if (episode === null) continue;

    let end = false;

    if (!atLeast(bar.l, b[i - 1] * 0.95)) {
      end = true;
    } else if (episode.recovery < 0) {
      if (bar.c > u[i]) {
        episode.recovery = i;
        signals[i] |= 1 << (2 * g);
      } else if (i >= episode.start + K[g] - 1) {
        end = true;
      }
    } else {
      const elapsed = i - episode.recovery;

      if (elapsed >= 4 && isConsolidation(i, bars, u, episode.a)) {
        signals[i] |= 1 << (2 * g + 1);
        end = true;
      } else if (elapsed >= 14) {
        end = true;
      }
    }

    if (end) {
      lastEnd = i;
      episode = null;
    }
  }
}

function collectStock(file) {
  const code = file.slice(0, -5);
  const byDay = new Map();

  for (const row of readRows(join(pxDir, file))) {
    const t = dayIndex.get(dateKey(row[0]));
    if (t === undefined) continue;

    const o = Number(row[1]);
    const h = Number(row[2]);
    const l = Number(row[3]);
    const c = Number(row[4]);
    const close = Number(row[5]);
    const value = Number(row[6]);
    const volume = Number(row[7]);

    if (![o, h, l, c, volume].every(positive)) continue;

    byDay.set(t, {
      t, o, h, l, c, close,
      value: positive(value) ? value : 0
    });
  }

  const bars = [...byDay.values()].sort((a, b) => a.t - b.t);
  if (bars.length < MIN_HISTORY) return;

  const values = new Float64Array(N);
  for (const bar of bars) values[bar.t] = bar.value;

  const liquidity = median60(values);
  const atr = atr14(bars);
  const zones = boundaries(bars);
  const signals = new Uint8Array(bars.length);
  const excluded = new Uint8Array(bars.length);

  for (let g = 0; g < 4; g++) {
    scanGroup(g, bars, zones[g], atr, liquidity, signals, excluded);
  }

  const rawByDay = new Map();
  const rawPath = join(rawDir, file);

  if (existsSync(rawPath)) {
    for (const row of readRows(rawPath)) {
      const t = dayIndex.get(dateKey(row[0]));
      if (t !== undefined) rawByDay.set(t, row);
    }
  }

  const returns = tradeReturns(bars, rawByDay);

  for (let i = MIN_HISTORY - 1; i < bars.length; i++) {
    const { t, c } = bars[i];
    if (calendar[t] < SIGNAL_START || t + 61 >= N) continue;

    const eligible = liquidity[t] >= MIN_VALUE;
    if (!eligible && signals[i] === 0) continue;

    daily[t].push({
      code,
      eligible,
      signals: signals[i],
      excluded: excluded[i],
      ret20: returns[t],
      momentum: c / bars[i - 120].c - 1,
      volatility: atr[i] / c,
      liquidity: liquidity[t],
      ranks: [0, 0, 0]
    });
  }
}

function assignRanks(rows, universe) {
  const fields = ['momentum', 'volatility', 'liquidity'];
  const n = universe.length;

  // Hạng phần trăm từ 0 đến 1, đồng hạng lấy trung bình.
  for (let k = 0; k < fields.length; k++) {
    const field = fields[k];
    const sorted = universe.map(row => row[field]).sort((a, b) => a - b);

    for (const row of rows) {
      const x = row[field];
      const left = lowerBound(sorted, x);
      const right = upperBound(sorted, x);
      const midrank = right > left ? (left + right - 1) / 2 : left;

      row.ranks[k] = n <= 1
        ? 0.5
        : Math.max(0, Math.min(1, midrank / (n - 1)));
    }
  }
}

function matchedReturn(event, universe, g) {
  const mask = 1 << g;
  const candidates = [];

  for (const control of universe) {
    if (control === event || (control.excluded & mask) !== 0) continue;

    const x = Math.abs(event.ranks[0] - control.ranks[0]);
    const y = Math.abs(event.ranks[1] - control.ranks[1]);
    const z = Math.abs(event.ranks[2] - control.ranks[2]);

    if (x > 0.25 + 1e-14 || y > 0.25 + 1e-14 || z > 0.25 + 1e-14) {
      continue;
    }

    candidates.push({
      control,
      distance: x + y + z
    });
  }

  // Khoảng cách Euclid, phá hoà theo mã.
  candidates.sort((a, b) => {
    const diff = a.distance - b.distance;
    if (diff !== 0) return diff;
    return a.control.code < b.control.code ? -1
      : a.control.code > b.control.code ? 1 : 0;
  });

  // Chọn trước khi xét khả năng khớp lệnh, không bù bằng mã thứ sáu.
  let sum = 0;
  let count = 0;

  for (let i = 0; i < Math.min(5, candidates.length); i++) {
    const ret = candidates[i].control.ret20;
    if (!Number.isFinite(ret)) continue;
    sum += ret;
    count++;
  }

  return count >= 3 ? sum / count : NaN;
}

// Lấy toàn bộ mã có lịch sử giá, không lọc theo trạng thái niêm yết hiện tại.
const files = readdirSync(pxDir, { withFileTypes: true })
  .filter(entry => entry.isFile() && entry.name.endsWith('.json'))
  .map(entry => entry.name)
  .sort();

for (const file of files) collectStock(file);

for (const rows of daily) {
  const events = rows.filter(row => row.signals !== 0 && Number.isFinite(row.ret20));
  if (events.length === 0) continue;

  const universe = rows.filter(row => row.eligible);
  if (universe.length < 3) continue;

  assignRanks(rows, universe);

  for (const event of events) {
    for (let g = 0; g < 4; g++) {
      const bits = (event.signals >>> (2 * g)) & 3;
      if (!bits) continue;

      const benchmark = matchedReturn(event, universe, g);
      if (!Number.isFinite(benchmark)) continue;

      for (let k = 0; k < 2; k++) {
        if (!(bits & (1 << k))) continue;

        const result = results[`G${g + 1}-${k === 0 ? 'A' : 'B'}`];
        result.n++;
        result.ret20 += event.ret20;
        result.d += event.ret20 - benchmark;
      }
    }
  }
}

for (const result of Object.values(results)) {
  result.ret20 = result.n ? result.ret20 / result.n : null;
  result.d = result.n ? result.d / result.n : null;
}

process.stdout.write(JSON.stringify(results) + '\n');