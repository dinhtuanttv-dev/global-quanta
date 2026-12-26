// T-246: job và dữ liệu của sổ EMA-3 (FEATURE_EMA3_LEDGER, mặc định TẮT). Chỉ đọc kho; ghi KV ema3:*. Mỗi ngày ghi MỘT lần, không ghi bù.
import { createScreenerSeries } from "../strategies/screenerSeries.js";
import { toStock, buildDay, scoreDay, summarize, EMA3_ENGINE, MAX_WAIT } from "./emaLedger.js";
import { RULES, RULES_HASH } from "./emaRules.js";

export const EMA3_INDEX_KV = "ema3:index";
export const EMA3_EV_PREFIX = "ema3:ev:";
export const EMA3_OUT_PREFIX = "ema3:out:";
export const EMA3_SCHEDULE = [{ name: "ema3Ledger", at: "16:25", tradingDayOnly: true }];
export const EMA3_LABEL = "Mô tả, chưa kiểm định";
const MIN_STOCKS = 50;
const MIN_FRESH = 0.8;

export function createEma3Ledger({ store, corporateActions, seriesSource = createScreenerSeries({ store, corporateActions }), now = Date.now }) {
  const read = async (key) => (await store.getKv(key))?.value ?? null;
  const index = async () => (await read(EMA3_INDEX_KV)) ?? { events: [], scored: [] };

  // Nạp riêng cho ngày `asOf` (không dùng bộ đệm chung của bộ lọc: bộ đệm có thể giữ nến còn thiếu qua các lần thử lại).
  async function load(asOf, extra) {
    const universe = (await read("scanner:universe"))?.tickers ?? [];
    const inUniverse = new Set(universe.map((x) => x.ticker));
    // mã đã chốt trong sổ nhưng đã rời rổ vẫn phải nạp để chấm
    const gone = [...extra].filter(([code]) => !inUniverse.has(code)).map(([ticker, exchange]) => ({ ticker, exchange }));
    const symbols = [...universe, ...gone].map((x) => x.ticker);
    await corporateActions?.prefetch?.(symbols)?.catch(() => {});
    const loadSeries = await seriesSource.prepare(symbols, { asOf });
    const bench = (await loadSeries.index()).filter((b) => b.close > 0 && !b.partial);
    const dates = bench.map((b) => b.date), cal = new Map(dates.map((d, i) => [d, i]));
    const stocks = [], others = [], failed = new Set();
    for (const { ticker, exchange } of [...universe, ...gone]) {
      try {
        const got = await loadSeries(ticker);
        const bars = (got?.bars ?? []).filter((b) => b.open > 0 && b.high > 0 && b.low > 0 && b.close > 0 && b.volume > 0);
        if (bars.length) (inUniverse.has(ticker) ? stocks : others).push(Object.assign(toStock(ticker, bars, cal, exchange), { basis: got.priceBasis ?? null }));
      } catch { failed.add(ticker); }
    }
    const market = (await store.getMarketDailyDates?.()) ?? [];
    return { dates, cal, index: bench.map((b) => b.close), stocks, others, failed, total: universe.length, market: market.filter((d) => d <= asOf) };
  }

  const symbolsOf = (doc) => [...doc.events.map((e) => [e.symbol, e.exchange]), ...doc.events.flatMap((e) => e.controls.map((c) => [c, null])), ...(doc.peers ?? []).map((c) => [c, null])];

  async function score(idx, data, pending) {
    const scored = [], all = [...data.stocks, ...data.others];
    for (const [d, doc] of pending) {
      if (!(await read(EMA3_OUT_PREFIX + d))) {
        const age = data.dates.length - 1 - data.dates.indexOf(d);
        if (symbolsOf(doc).some(([c]) => data.failed.has(c))) continue; // lỗi tải là tạm thời, không chốt
        if (age < MAX_WAIT && data.market.some((x) => x > d && !data.cal.has(x))) continue; // lịch VN-Index còn thiếu phiên
        const out = scoreDay(doc, { dates: data.dates, stocks: all });
        if (!out) continue;
        await store.setKv(EMA3_OUT_PREFIX + d, { ...out, scoredAt: new Date(now()).toISOString() });
      }
      idx.scored = [...idx.scored, d].sort();
      scored.push(d);
    }
    if (scored.length) await store.setKv(EMA3_INDEX_KV, idx);
    return scored.length;
  }

  // Chỉ ghi phiên của chính hôm nay (giờ VN, sau 15:00): không ghi bù.
  async function record(idx, data, today, clock) {
    const date = data.dates.at(-1);
    if (date !== today || clock < "15:00") throw new Error(`EMA3: chưa có phiên đóng cửa của ${today} (mới nhất ${date ?? "?"}), không ghi.`);
    const listed = async () => { if (!idx.events.includes(date)) { idx.events = [...idx.events, date].sort(); await store.setKv(EMA3_INDEX_KV, idx); } };
    if (await read(EMA3_EV_PREFIX + date)) { await listed(); return null; }
    // ghi một lần nên không ghi khi nến của phiên còn thiếu ở nhiều mã hoặc lịch còn hổng
    const d0 = data.dates.length - 1, fresh = data.stocks.filter((s) => s.own[d0] >= 0).length;
    if (data.stocks.length < MIN_STOCKS || fresh < MIN_FRESH * data.total) throw new Error(`EMA3: phiên ${date} mới có ${fresh}/${data.total} mã, chưa ghi.`);
    const gap = data.market.slice(-30).filter((x) => !data.cal.has(x));
    if (gap.length) throw new Error(`EMA3: VN-Index thiếu phiên ${gap.join(", ")}, chưa ghi.`);
    // gộp trùng: mã đã ghi trong 20 phiên trước đó
    const seen = new Set(), from = data.dates.length - 21;
    for (const d of idx.events.filter((x) => x !== date && data.dates.indexOf(x) >= from)) for (const e of (await read(EMA3_EV_PREFIX + d))?.events ?? []) seen.add(e.symbol);
    const doc = { ...buildDay({ dates: data.dates, index: data.index, stocks: data.stocks, date, seen }), rulesHash: RULES_HASH, generatedAt: new Date(now()).toISOString() };
    await listed(); // chỉ mục trước, tài liệu sau: đứt giữa chừng thì lần chạy lại vẫn ghi được
    await store.setKv(EMA3_EV_PREFIX + date, doc);
    return doc.events.length;
  }

  async function run() {
    const vn = new Date(now() + 7 * 3_600_000).toISOString(), today = vn.slice(0, 10);
    const idx = await index();
    const pending = [], extra = new Map();
    for (const d of idx.events.filter((x) => !idx.scored.includes(x))) {
      const doc = await read(EMA3_EV_PREFIX + d);
      if (!doc) continue;
      pending.push([d, doc]);
      for (const [code, exchange] of symbolsOf(doc)) if (!extra.get(code)) extra.set(code, exchange);
    }
    const data = await load(today, extra);
    const scored = await score(idx, data, pending); // chấm trước: phiên mới lỗi cũng không chặn chấm
    const added = await record(idx, data, today, vn.slice(11, 16));
    return { date: today, added, scored, stocks: data.stocks.length };
  }

  async function report() {
    const idx = await index(), ev = [], out = [];
    for (const d of idx.events) { const x = await read(EMA3_EV_PREFIX + d); if (x) ev.push(x); }
    for (const d of idx.scored) { const x = await read(EMA3_OUT_PREFIX + d); if (x) out.push(x); }
    const last = ev.at(-1);
    return {
      engine: EMA3_ENGINE, label: EMA3_LABEL, rulesHash: RULES_HASH, hashOk: ev.every((x) => x.rulesHash === RULES_HASH),
      rules: RULES.map(({ id, name, text }) => ({ id, name, text })), days: ev.length, first: ev[0]?.date ?? null, last: last?.date ?? null, scoredDays: out.length,
      latest: last ? last.events.map(({ controls, ...e }) => e) : [], summary: summarize(ev, out),
    };
  }

  return { jobs: { ema3Ledger: () => run() }, report };
}
