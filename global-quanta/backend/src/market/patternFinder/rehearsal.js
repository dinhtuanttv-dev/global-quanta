// PF-02 "Diễn tập phiên mai": với từng giá đóng cửa có thể xảy ra ở phiên kế, luật mẫu nào sẽ đạt. Hàm thuần, mọi giá tính bằng đồng.
// p là khả năng XUẤT HIỆN MẪU (theo 120 lợi suất ngày gần nhất của chính mã), không phải khả năng có lãi. Không sửa luật của catalog.js.
import { catalog, detect, median20, SPECIFIC } from "./catalog.js";
import { scheduledOpen } from "./sessions.js";
import { tickSize, VN_EXEC } from "../elite/executionVN.js";

export const NEXT_VERSION = "pf-next-1";
/** Hai mẫu nến cần giá mở cửa của phiên chưa tới nên không diễn tập được. */
export const nextRules = catalog.filter((r) => r.id !== "low" && r.id !== "high");
export const MIN_RUN = 121, MAX_BARS = 259, RETURNS = 120, MIN_P = 0.05, BACK_SESSIONS = 10;
const DAY = 86_400_000;
const iso = (t) => new Date(t).toISOString().slice(0, 10);

export function nextSession(asOf, open = null) {
  const from = Date.parse(asOf);
  // scheduledOpen chỉ dựng lịch nghỉ tới năm của ngày truyền vào: truyền ngày xa hơn để qua được giao thừa.
  const isOpen = open ?? scheduledOpen(iso(from + 15 * DAY));
  for (let k = 1; k <= 30; k++) if (isOpen(iso(from + k * DAY))) return iso(from + k * DAY);
  throw new Error("Không tìm được phiên kế tiếp");
}

/** Đoạn nến liền mạch (không hụt phiên) tính ngược từ nến cuối. */
export function cleanRun({ bars, pos }, max = MAX_BARS) {
  let run = 1;
  while (run < bars.length && run < max && pos.get(bars.at(-run).date) - pos.get(bars.at(-run - 1).date) === 1) run++;
  return bars.slice(-run);
}

/** Làm tròn tới bước giá của CHÍNH mức giá đó. dir: -1 xuống, 0 gần nhất, 1 lên. */
export function roundTick(price, exchange, dir = 0) {
  const step = tickSize(price + (dir < 0 ? 1e-6 : -1e-6), exchange), q = price / step;
  return (dir < 0 ? Math.floor(q + 1e-9) : dir > 0 ? Math.ceil(q - 1e-9) : Math.round(q)) * step;
}

export function gridOf({ ref, exchange, floor, ceil }) {
  const limit = VN_EXEC.limits[exchange];
  const lo = floor > 0 ? floor : roundTick(ref * (1 - limit), exchange, 1), hi = ceil > 0 ? ceil : roundTick(ref * (1 + limit), exchange, -1);
  const levels = [];
  for (let p = lo; p <= hi + 1e-9; p += tickSize(p, exchange)) levels.push(Math.round(p));
  return { floor: lo, ceil: hi, levels };
}

/** Trọng số mỗi mức: giá tham chiếu × (1 + lợi suất đã có), kẹp trong sàn và trần, cộng vào mức gần nhất. */
export function weightsOf(closes, ref, grid) {
  const from = Math.max(1, closes.length - RETURNS), weights = new Array(grid.levels.length).fill(0), n = closes.length - from;
  for (let i = from; i < closes.length; i++) {
    const p = Math.min(grid.ceil, Math.max(grid.floor, ref * (closes[i] / closes[i - 1])));
    let lo = 0, hi = grid.levels.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (grid.levels[mid] < p) lo = mid + 1; else hi = mid; }
    if (lo > 0 && p - grid.levels[lo - 1] < grid.levels[lo] - p) lo--;
    weights[lo] += 1 / n;
  }
  return weights;
}

/** Quyền rơi vào (asOf, phiên kế]. Cùng công thức điều chỉnh lùi của adjustOhlcSeries. */
export function entitlement(events, asOf, session, close) {
  let cash = 0, ratio = 0, ex = false;
  for (const e of events ?? []) if (e.exDate > asOf && e.exDate <= session) { cash += e.cash; ratio += e.ratio; ex = true; }
  if (ex && cash >= close * 0.5) return { skip: "CASH" };
  return { cash, ratio, ex, f: ex ? (close - cash) / (close * (1 + ratio)) : 1 };
}

const skipOf = (skip) => ({ skip });
/** Độ lệch chuẩn lợi suất 20 phiên: để xếp mã đối chứng. */
const volatility = (bars) => {
  const r = bars.slice(-21).map((b, i, a) => (i ? b.close / a[i - 1].close - 1 : 0)).slice(1), m = r.reduce((s, x) => s + x, 0) / (r.length || 1);
  return Math.sqrt(r.reduce((s, x) => s + (x - m) ** 2, 0) / (r.length || 1));
};

/**
 * Một mã. ctx: { asOf, session, actions: Map mã -> sự kiện, rights: Set mã có quyền mua, limits: Map mã -> dòng trần/sàn chính thức của phiên kế,
 * daily: Map mã -> { close, value, volume } giá danh nghĩa phiên chốt }.
 */
export function rehearseSymbol(item, ctx) {
  const { asOf, session } = ctx, { symbol, bars } = item;
  if (bars.at(-1).date !== asOf) return skipOf("NO_BAR");
  const clean = cleanRun(item);
  if (clean.length < MIN_RUN) return skipOf(bars.length < MIN_RUN ? "NEW_LISTING" : "SHORT");
  const exchange = item.exchangeAt?.(session) ?? item.exchange;
  if (!VN_EXEC.limits[exchange]) return skipOf("EXCHANGE");
  if (ctx.rights?.has(symbol)) return skipOf("RIGHTS");
  // Không có dữ liệu quyền thì không được ngầm coi là không có quyền.
  if (ctx.rightsUnknown?.has(symbol)) return skipOf("NO_EVENTS");
  if (!ctx.actions?.has(symbol)) return skipOf("NO_EVENTS");
  const close = clean.at(-1).close, day = ctx.daily?.get(symbol);
  // Lưới bước giá chỉ đúng trên giá thật. Rào này bắt nến dự phòng / nguồn khác lệch giá danh nghĩa, không bắt lịch sử sai hệ số.
  if (!day || !(day.close > 0) || Math.abs(close - day.close) > tickSize(day.close, exchange)) return skipOf("BASIS");
  const right = entitlement(ctx.actions.get(symbol), asOf, session, day.close);
  if (right.skip) return skipOf(right.skip);

  const official = ctx.limits?.get(symbol);
  let ref, refBasis;
  if (official?.refPrice > 0) [ref, refBasis] = [official.refPrice, "OFFICIAL"];
  else {
    const average = day.volume > 0 && day.value > 0 ? day.value / day.volume : null;
    const useAverage = exchange === "UPCOM" && average != null && average >= clean.at(-1).low * 0.999 && average <= clean.at(-1).high * 1.001;
    ref = roundTick(((useAverage ? average : day.close) - right.cash) / (1 + right.ratio), exchange);
    refBasis = useAverage ? "AVERAGE" : "CLOSE";
  }
  const grid = gridOf({ ref, exchange, floor: official?.floor, ceil: official?.ceiling });
  if (!grid.levels.length) return skipOf("BASIS");
  const adjusted = right.f === 1 ? clean : clean.map((b) => ({ ...b, open: b.open * right.f, high: b.high * right.f, low: b.low * right.f, close: b.close * right.f }));
  const weights = weightsOf(adjusted.map((b) => b.close), ref, grid);
  // Một mảng dùng lại cho mọi mức: chỉ nến cuối (phiên giả định) đổi. detect chỉ đọc.
  const series = adjusted.slice(-(MAX_BARS)), value20 = median20(clean), rows = [], lost = [];
  series.push(null);
  for (const rule of nextRules) {
    if (clean.length < rule.n) continue;
    const today = detect(rule, clean);
    let back = false;
    if (!today) for (let k = 1; k <= BACK_SESSIONS && !back; k++) back = clean.length - k >= rule.n && !!detect(rule, clean.slice(0, -k));
    if (back) lost.push(rule.id);
    const runs = [];
    // Cốc tay cầm dài ngắn khác nhau theo giá: lấy độ dài ở mức có trọng số lớn nhất.
    let open = null, span = rule.n, best = -1;
    for (let i = 0; i < grid.levels.length; i++) {
      const p = grid.levels[i];
      series[series.length - 1] = { date: session, open: p, high: p, low: p, close: p, volume: 0, value: 0 };
      const hit = detect(rule, series);
      if (!hit) { open = null; continue; }
      if (weights[i] > best) [best, span] = [weights[i], hit.n ?? rule.n];
      if (!open) runs.push((open = { from: p, to: p, p: 0 }));
      open.to = p;
      open.p += weights[i];
    }
    const total = runs.reduce((s, r) => s + r.p, 0);
    if (total < MIN_P - 1e-9) continue;
    const round = (v) => Math.round(v * 1000) / 1000;
    rows.push({
      symbol, name: item.name ?? "", exchange, rule: rule.id, ruleName: rule.name, bear: rule.bear,
      start: series.at(-Math.min(Math.max(span, 2), series.length)).date, kind: today ? "KEEP" : "NEW",
      close: day.close, ref, refBasis, floor: grid.floor, ceil: grid.ceil,
      p: round(total), runs: runs.map((r) => ({ from: r.from, to: r.to, p: round(r.p) })),
      value20, back: !today && back, ex: right.ex ? { cash: right.cash, ratio: right.ratio } : null,
    });
  }
  return { rows, lost, value20 };
}

/** Quét một nhóm mã trong chỉ mục của worker. */
export function rehearseBatch(index, ctx, symbols) {
  const rows = [], controls = [], skipped = {};
  let scanned = 0;
  for (const symbol of symbols) {
    const item = index.stocks.get(symbol);
    const out = item ? rehearseSymbol(item, ctx) : skipOf("NO_BAR");
    if (out.skip) { skipped[out.skip] = (skipped[out.skip] ?? 0) + 1; continue; }
    scanned++;
    rows.push(...out.rows);
    if (out.lost.length) controls.push({ symbol, rules: out.lost, vol: volatility(item.bars) });
  }
  return { rows, controls, skipped, scanned };
}

/** Chạy lại luật trên giá thật của phiên đã đóng (dùng để chấm sổ). Khoá "mã|luật"; mã hụt phiên đó thì không có khoá. */
export function detectOn(index, { session, items }) {
  const out = new Map();
  for (const { symbol, rule: id } of items) {
    const item = index.stocks.get(symbol), rule = nextRules.find((r) => r.id === id);
    if (!item || !rule) continue;
    const end = item.bars.findIndex((b) => b.date === session);
    if (end < 0) continue;
    out.set(`${symbol}|${id}`, !!detect(rule, cleanRun({ bars: item.bars.slice(0, end + 1), pos: item.pos })));
  }
  return out;
}

/** Khi hiển thị: mẫu chung nhường mẫu cụ thể có khả năng không thấp hơn, dù NEW hay KEEP (catalog phiên sau cũng ẩn mẫu chung). Sổ chấm giữ bản thô. */
export function preferSpecific(rows) {
  const by = new Map(rows.map((r) => [`${r.symbol}|${r.rule}`, r]));
  return rows.filter((r) => !SPECIFIC[r.rule]?.some((k) => by.get(`${r.symbol}|${k}`)?.p >= r.p));
}
