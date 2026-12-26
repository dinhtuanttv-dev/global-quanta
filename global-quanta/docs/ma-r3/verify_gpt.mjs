import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const [root, option, ...extra] = process.argv.slice(2);
if (!root || root.startsWith('--') || (option !== undefined && option !== '--no-sha') || extra.length) {
  throw new Error('node verify.mjs <thư-mục-gq-research> [--no-sha]');
}

const START = '2013-01-01';
const END = '2020-12-31';
const FEE = 0.003;
const STEP = 20;
const MIN_SIZE = 60;

const pxDir = join(root, 'pit-ohlc', 'px');
const rawDir = join(root, 'pa-ohlcv', 'raw');
const filesIn = dir => readdirSync(dir).filter(f => f.endsWith('.json')).sort();
const pxFiles = filesIn(pxDir);
const rawFiles = filesIn(rawDir);

// Mục 2 chỉ ghi đầu và cuối SHA. Giả định SHA-256 gộp theo thứ tự tên
// tệp tăng dần, mỗi tệp đóng góp tên (UTF-8) rồi đến nguyên văn các byte.
function verify(dir, files, head, tail) {
  const hash = createHash('sha256');
  for (const name of files) {
    hash.update(name).update(readFileSync(join(dir, name)));
  }
  const digest = hash.digest('hex');
  if (!digest.startsWith(head) || !digest.endsWith(tail)) {
    throw new Error('SHA-256 gộp không khớp cho ' + dir + ' (' + digest + ')');
  }
}

if (option !== '--no-sha') {
  verify(pxDir, pxFiles, '40aa6096', '1462');
  verify(rawDir, rawFiles, '72ec9022', '9bbe');
}

function readArray(file) {
  const data = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  if (!Array.isArray(data)) {
    throw new Error('Cần một mảng JSON trong ' + file);
  }
  return data;
}

const dates = [...new Set(
  readArray(join(root, 'pit-ohlc', 'VNINDEX.json'))
    .map(row => row[0])
    .filter(d => d >= START && d <= END)
)].sort();

const days = dates.length;
const index = new Map(dates.map((date, i) => [date, i]));
const delisted = new Set(
  readArray(join(root, 'pit-2026-11-12', 'stocks.json'))
    .filter(s => String(s.status).toLowerCase() === 'delisted')
    .map(s => s.code)
);
const rawNames = new Set(rawFiles);

function align(file) {
  const rows = new Array(days);
  for (const row of readArray(file)) {
    const t = index.get(row[0]);
    if (t !== undefined) rows[t] = row;
  }
  return rows;
}

const positive = x => Number.isFinite(+x) && +x > 0;

function traded(r) {
  return r && positive(r[1]) && positive(r[2]) &&
    positive(r[3]) && positive(r[4]) && positive(r[7]);
}

const BUY = 1;
const SELL = 2;

function allowed(exchange, px, raw, prev) {
  let mask = BUY | SELL;
  const open = +px[1];

  if (exchange === 'UPCOM') {
    if (!raw || !positive(px[5])) return mask;
    const nominal = open * +px[5] / +px[4];
    if (positive(raw[6]) && nominal >= +raw[6] * (1 - 1e-12)) {
      mask &= ~BUY;
    }
    if (positive(raw[7]) && nominal <= +raw[7] * (1 + 1e-12)) {
      mask &= ~SELL;
    }
  } else if (prev > 0) {
    const limit = exchange === 'HNX' ? 0.095 :
      exchange === 'HOSE' || exchange === 'HSX' ? 0.065 : Infinity;
    const change = open / prev - 1;
    if (change >= limit - 1e-12) mask &= ~BUY;
    if (change <= -limit + 1e-12) mask &= ~SELL;
  }

  return mask;
}

function load(name) {
  const px = align(join(pxDir, name));
  const count = px.filter(traded).length;
  if (count < 252) return null;

  const raw = rawNames.has(name) ? align(join(rawDir, name)) : [];
  const code = name.slice(0, -5);

  // t là chỉ số lịch. e bắt đầu từ 1 và chỉ tăng khi mã có khớp.
  const session = new Int32Array(days);
  const open = new Float64Array(days);
  const mask = new Uint8Array(days);
  const close = new Float64Array(count + 1);
  const value = new Float64Array(count + 1);
  const atr = new Float64Array(count + 1);

  let e = 0;
  let seed = 0;
  let last = -1;
  let exchange = '';

  for (let t = 0; t < days; t++) {
    const r = px[t];
    if (raw[t]?.[10]) exchange = String(raw[t][10]).trim().toUpperCase();

    if (traded(r)) {
      const prev = close[e];
      e++;
      last = t;

      open[t] = +r[1];
      close[e] = +r[4];
      value[e] = r[6] == null ? NaN : +r[6];
      mask[t] = allowed(exchange, r, raw[t], prev);

      const hi = Math.max(open[t], +r[2], +r[3], close[e]);
      const lo = Math.min(open[t], +r[2], +r[3], close[e]);
      const tr = e === 1 ? hi - lo : Math.max(hi, prev) - Math.min(lo, prev);

      if (e <= 14) {
        seed += tr;
        if (e === 14) atr[e] = seed / 14;
      } else {
        atr[e] = (13 * atr[e - 1] + tr) / 14;
      }
    }

    session[t] = e;
  }

  const liquidation = delisted.has(code) ? last + 1 : Infinity;
  return { code, session, open, mask, close, value, atr, liquidation };
}

const stocks = [];
for (const file of pxFiles) {
  const stock = load(file);
  if (stock) stocks.push(stock);
}

function factors(stock, t) {
  const { open, session, close, value, atr } = stock;
  const e = session[t];
  if (!open[t] || e < 252 || !(atr[e] > 0)) return null;

  const window = new Float64Array(60);
  for (let j = 0; j < 60; j++) {
    const d = t - j;
    window[j] = open[d] ? value[session[d]] : 0;
    if (!Number.isFinite(window[j])) return null;
  }

  window.sort();
  if (window[29] + window[30] < 10_000_000_000) return null;

  let sum = 0;
  let total = 0;
  let signed = 0;
  const gap = [];

  for (let n = 1; n <= 200; n++) {
    const i = e + 1 - n;
    sum += close[i];

    if (n % 50 === 0) {
      gap.push((close[e] - sum / n) / atr[e]);
    }

    if (n <= 126) {
      total += value[i];
      signed += Math.sign(close[i] - close[i - 1]) * value[i];
    }
  }

  if (!(total > 0)) return null;

  const v = (gap[0] + gap[1]) / 2;
  const d = (gap[2] + gap[3]) / 2;
  const k = signed / total;
  const mom = Math.log(close[e - 21] / close[e - 126]);

  if (![v, d, k, mom].every(Number.isFinite)) return null;
  return { stock, v, d, k, mom };
}

// Hạng bắt đầu từ 0. Chia cho N - 1 sau khi cộng để bảo toàn hoà điểm.
function ranks(values) {
  const order = values.map((_, i) => i).sort((a, b) => values[a] - values[b]);
  const result = new Float64Array(order.length);

  let i = 0;
  while (i < order.length) {
    let j = i + 1;
    while (j < order.length && values[order[j]] === values[order[i]]) j++;
    const mid = (i + j - 1) / 2;
    while (i < j) result[order[i++]] = mid;
  }

  return result;
}

function basket(t) {
  const rows = [];
  for (const stock of stocks) {
    const row = factors(stock, t);
    if (row) rows.push(row);
  }

  if (rows.length < MIN_SIZE) return null;

  const v = ranks(rows.map(r => r.v));
  const d = ranks(rows.map(r => r.d));
  const k = ranks(rows.map(r => r.k));

  rows.forEach((r, i) => {
    r.S0 = (v[i] + d[i] + k[i]) / (3 * (rows.length - 1));
  });

  return rows;
}

function mark(stock, t) {
  return stock.open[t] || stock.close[stock.session[t]];
}

function label(stock, t) {
  const exit = t + STEP + 1;
  for (let i = t + 1; i < exit; i++) {
    if (stock.open[i]) return mark(stock, exit) / stock.open[i] - 1;
  }
  return 0;
}

function ic(rows, t) {
  const x = ranks(rows.map(r => r.S0));
  const y = ranks(rows.map(r => label(r.stock, t)));
  const mid = (rows.length - 1) / 2;

  let xx = 0;
  let yy = 0;
  let xy = 0;

  for (let i = 0; i < rows.length; i++) {
    const a = x[i] - mid;
    const b = y[i] - mid;
    xx += a * a;
    yy += b * b;
    xy += a * b;
  }

  return xx && yy ? xy / Math.sqrt(xx * yy) : NaN;
}

function select(rows, key, holdings) {
  if (key === 'universe') return new Set(rows.map(r => r.stock));

  const sorted = rows.slice().sort((a, b) =>
    b[key] - a[key] ||
    (a.stock.code < b.stock.code ? -1 : a.stock.code > b.stock.code ? 1 : 0)
  );

  const size = Math.floor(rows.length / 5);
  const keep = Math.floor(2 * rows.length / 5);
  const chosen = new Set();

  for (let i = 0; i < keep && chosen.size < size; i++) {
    const s = sorted[i].stock;
    if (holdings.has(s)) chosen.add(s);
  }

  for (const { stock } of sorted) {
    if (chosen.size === size) break;
    chosen.add(stock);
  }

  return chosen;
}

function book() {
  return {
    cash: 1,
    holdings: new Map(),
    pending: new Map(),
    nav: 1,
    active: false,
  };
}

function nav(b, t) {
  let amount = b.cash;
  for (const [s, qty] of b.holdings) {
    amount += qty * mark(s, t);
  }
  return amount;
}

function sell(b, s, qty, price) {
  b.cash += qty * price * (1 - FEE);
  const left = b.holdings.get(s) - qty;
  if (left > 0) b.holdings.set(s, left);
  else b.holdings.delete(s);
  b.pending.delete(s);
}

function advance(b, t, rows, key) {
  for (const [s, qty] of b.holdings) {
    if (s.liquidation === t) sell(b, s, qty, mark(s, t));
  }

  let chosen;
  let target;

  if (rows) {
    b.active = true;
    b.pending.clear();
    chosen = select(rows, key, b.holdings);
    target = nav(b, t) / chosen.size;

    for (const [s, qty] of b.holdings) {
      const desired = chosen.has(s) ? target / mark(s, t) : 0;
      if (qty > desired) b.pending.set(s, qty - desired);
    }
  }

  // Giữ nguyên số cổ phiếu cần bán nếu chưa khớp.
  for (const [s, qty] of b.pending) {
    if (s.mask[t] & SELL) sell(b, s, qty, s.open[t]);
  }

  if (chosen) {
    const buys = [];
    let cost = 0;

    for (const s of chosen) {
      if (!(s.mask[t] & BUY)) continue;
      const held = b.holdings.get(s) ?? 0;
      const amount = target - held * s.open[t];

      if (amount > 0) {
        buys.push([s, held, amount]);
        cost += amount * (1 + FEE);
      }
    }

    if (cost > 0) {
      const scale = Math.min(1, Math.max(0, b.cash) / cost);
      if (scale > 0) {
        for (const [s, held, amount] of buys) {
          b.holdings.set(s, held + scale * amount / s.open[t]);
        }
        b.cash = Math.max(0, b.cash - scale * cost);
      }
    }
  }

  const before = b.nav;
  b.nav = nav(b, t);
  return b.nav / before - 1;
}

function mean(a) {
  return a.length ? a.reduce((sum, x) => sum + x, 0) / a.length : null;
}

let t0 = 251;
let first = null;
while (t0 < days && !(first = basket(t0))) t0++;
if (!first) throw new Error('Không có phiên đủ 60 mã');

const periods = [];
const decisions = new Map();

for (let base = t0; base < days; base += STEP) {
  const group = [];

  for (let j = 0; j < 4; j++) {
    const t = base + 5 * j;
    if (t >= days) break;

    const rows = t === t0 ? first : basket(t);
    if (!rows) continue;

    decisions.set(t + 1, { j, rows });

    if (t + 21 < days) {
      const corr = ic(rows, t);
      if (Number.isFinite(corr)) group.push(corr);
    }
  }

  if (group.length === 4) periods.push(mean(group));
}

function simulate(key) {
  const books = Array.from({ length: 4 }, book);
  const blocks = [];
  const origin = t0 + 1;

  let factor = 1;
  let ready = false;

  for (let t = origin; t < days; t++) {
    const trade = decisions.get(t);
    let daily = 0;

    for (let j = 0; j < 4; j++) {
      daily += advance(books[j], t, trade?.j === j ? trade.rows : null, key) / 4;
    }

    // Khối (a, a + 20] giữa hai NAV sau giao dịch ở giá mở của sổ 0.
    if (ready) factor *= 1 + daily;

    if ((t - origin) % STEP === 0 && books.every(b => b.active)) {
      if (ready) blocks.push(factor - 1);
      ready = true;
      factor = 1;
    }
  }

  return blocks;
}

const S0 = simulate('S0');
const mom = simulate('mom');
const universe = simulate('universe');

console.log(JSON.stringify({
  firstSignal: dates[t0],
  periods: periods.length,
  icMean: mean(periods),
  blocks: S0.length,
  S0: mean(S0),
  mom: mean(mom),
  universe: mean(universe),
}));