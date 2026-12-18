// IA2 (05/12/2026, docs/intraday-alerts/00 §3–4): engine cảnh báo trong phiên chạy TRÊN GATEWAY, độc lập trình duyệt.
//   • Trigger dựng lại khi bản quét của bộ lọc đổi (generatedAt / dataAsOf) — giữ trong RAM vài trăm dòng gọn.
//   • Vòng 60 giây chỉ khi có sàn đang khớp (đồng hồ TỪNG SÀN: HNX PLO / UPCoM tới 15:00, bỏ nghỉ trưa); gộp mã trùng, lấy giá theo lô ≤ 200, lô lỗi không làm hỏng lượt.
//   • Mọi kiểm tra IA0 dùng chung với SEPA (quoteContext): đồng hồ theo sàn, giờ của quote, quote cũ, GDKHQ, trần, bản quét quá hạn.
//   • Chỉ ghi LẦN CHUYỂN vào trạng thái cảnh báo; khoá "ngày|trigger|trạng thái" chống trùng (cả sau khởi động lại).
//   • Sự kiện chỉ ghi khi sàn của mã đang khớp và quote thuộc hôm nay. Lời báo trung tính — không phải khuyến nghị mua / bán.
import { LIVE_PHASES } from "../sepa/intraday.js";
import { quoteContext, sessionContext } from "../sepaIntraday.js";
import { strategyKvKey } from "../technicalFilters.js";
import { ALERT_STATES, SOURCE_VI, TRIGGER_VERSION, baseBreakoutTriggers, camslimTriggers, evaluateTrigger, sepaTriggers } from "./triggers.js";
import { trackJob } from "../../loopLag.js";

export const INTRADAY_ENGINE_VERSION = "ia2-engine-1";
export const QUOTE_BATCH = 200;
const DOC_IDS = ["sepa", "camslim", "base-breakout", "convergence"];
const MATCHING = new Set(["ATO", "LO", "ATC", "PLO"]);
/** Có sàn nào đang khớp lệnh (không tính nghỉ trưa) — calendar.expectsLiveTicks chỉ theo HOSE nên bỏ sót HNX / UPCoM sau 14:45. */
export function anyExchangeMatching(now) {
  return Object.values(sessionContext(now, null).phases).some((p) => MATCHING.has(p));
}

export async function quotesInBatches(service, symbols, size = QUOTE_BATCH) {
  const quotes = {}, missing = [];
  for (let i = 0; i < symbols.length; i += size) {
    const part = symbols.slice(i, i + size);
    try { const q = await service.getQuotes(part); Object.assign(quotes, q?.quotes ?? q); }
    catch { missing.push(...part); }
  }
  return { quotes, missing };
}

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
/** TB50 KL từ chuỗi giá (50 nến cuối, ≤ ngày bản quét). */
export function vol50From(bars, scanDate) {
  const upTo = (bars ?? []).filter((b) => !scanDate || b.date <= scanDate);
  const v = mean(upTo.slice(-50).map((b) => Number(b.volume)).filter((x) => Number.isFinite(x)));
  return upTo.length >= 50 && v > 0 ? v : null;
}

/** Sàn từng mã từ danh sách Siêu Quét (KV scanner:universe) — quote REST và bản quét không có trường sàn. */
export const exchangeMapOf = (universe) => new Map((universe?.tickers ?? []).filter((x) => x?.ticker && x.exchange).map((x) => [x.ticker, x.exchange]));

/** Dựng toàn bộ trigger từ các bản quét. `vol50` = Map<mã, TB50> cho CAN SLIM; `docs.universe` cho sàn của mã. */
export function buildTriggers(docs, vol50 = new Map()) {
  const ex = exchangeMapOf(docs.universe);
  const has = (id, pred = () => true) => new Set((docs[id]?.results ?? []).filter(pred).map((r) => r.ticker));
  const cs = has("camslim"), bb = has("base-breakout"), cv = has("convergence", (r) => r.side === "buy");
  const confirmsOf = (s) => [cs.has(s) && "camslim", bb.has(s) && "base-breakout", cv.has(s) && "convergence"].filter(Boolean);
  return [
    ...(docs.sepa ? sepaTriggers(docs.sepa, confirmsOf) : []),
    ...(docs.camslim ? camslimTriggers(docs.camslim, (s) => vol50.get(s) ?? null) : []),
    ...(docs["base-breakout"] ? baseBreakoutTriggers(docs["base-breakout"]) : []),
  ].map((t) => ({ ...t, exchange: ex.get(t.symbol) ?? null }));
}

/**
 * Một lượt đánh giá — HÀM THUẦN với dữ liệu đã nạp (test được không cần Gateway).
 * @returns {{ rows, events }} rows = trạng thái hiện tại từng trigger; events = sự kiện MỚI (đã ghi vào `day`).
 */
export function evaluateRound({ triggers, docs, quotes, missing = [], corpEvents = new Map(), day, now }) {
  const missingSet = new Set(missing);
  const ctxOf = new Map();
  const rows = [], events = [];
  for (const t of triggers) {
    const doc = docs[t.source];
    if (!ctxOf.has(t.source)) ctxOf.set(t.source, sessionContext(now, doc?.dataAsOf ?? null));
    const ctx = ctxOf.get(t.source);
    const head = { id: t.id, symbol: t.symbol, source: t.source, sourceLabel: SOURCE_VI[t.source], kind: t.kind, label: t.label, scanLevel: t.level, buyZoneTop: t.buyZoneTop, stop: t.stop, meta: t.meta, scanDate: t.scanDate };
    if (ctx.scanMode === "STALE") { rows.push({ ...head, state: null, reason: "SCAN_STALE" }); continue; }
    const c = quoteContext({ q: quotes?.[t.symbol], exchangeHint: t.exchange ?? null, missing: missingSet.has(t.symbol), ctx, prevClose: Number(t.prevClose), events: corpEvents.get(t.symbol) });
    if (c.reason) { rows.push({ ...head, state: null, reason: c.reason, quoteTime: c.quoteTime ?? null }); continue; }
    const e = evaluateTrigger(t, c);
    if (!e) continue;
    const exLive = c.quoteToday && LIVE_PHASES.includes(ctx.phases[c.exchange]);
    const row = { ...head, ...e, exchange: c.exchange, phase: ctx.phases[c.exchange], price: c.price, totalVolume: c.totalVolume || 0, quoteTime: c.quoteTime, staleQuote: c.staleQuote, corpAction: c.corpAction, since: null };
    if (exLive) {
      const prev = day.states[t.id] ?? null;
      day.states[t.id] = e.state;
      const key = `${ctx.today}|${t.id}|${e.state}`;
      if (e.state !== prev && ALERT_STATES.has(e.state) && !day.fired[key]) {
        day.fired[key] = true;
        const ev = {
          at: now.toISOString(), date: ctx.today, key, id: t.id, symbol: t.symbol, source: t.source, kind: t.kind, state: e.state, label: e.label, title: t.label,
          price: c.price, level: e.level, distPct: e.distPct, projRatio: e.projRatio, volumeMet: e.volumeMet, reliable: e.reliable, ceilingFlag: e.ceilingFlag,
          quoteTime: c.quoteTime, exchange: c.exchange, confirms: t.meta?.golden?.confirms ?? [], risk: Boolean(t.meta?.risk),
        };
        day.events.push(ev);
        events.push(ev);
      }
    }
    const first = day.events.find((x) => x.id === t.id && x.state === e.state);
    row.since = first?.at ?? null;
    rows.push(row);
  }
  return { rows, events };
}

/**
 * @param loadVol50  async (symbols, scanDate) => Map<mã, TB50> (chuỗi giá điều chỉnh của Gateway)
 * @param eventLog   createIntradayEventLog(...)
 */
export function createIntradayEngine({ store, service, corporateActions, loadVol50 = async () => new Map(), eventLog, now = () => new Date(), log = console }) {
  let cache = { key: null, triggers: [], docs: {} };
  let snapshot = null;
  let running = false, timer = null, prunedFor = null;
  const corpCache = { date: null, map: new Map() };

  async function loadDocs() {
    const docs = {};
    for (const id of DOC_IDS) docs[id] = (await store.getKv(strategyKvKey(id)).catch(() => null))?.value ?? null;
    docs.universe = (await store.getKv("scanner:universe").catch(() => null))?.value ?? null;
    return docs;
  }

  async function triggersFor(docs) {
    const key = [...DOC_IDS.map((id) => `${id}:${docs[id]?.generatedAt ?? docs[id]?.dataAsOf ?? "-"}`), `universe:${docs.universe?.generatedAt ?? docs.universe?.tickers?.length ?? "-"}`].join("|");
    if (key === cache.key) return cache;
    const csSymbols = (docs.camslim?.results ?? []).filter((r) => r.status === "SETUP" || r.status === "FORMING").map((r) => r.ticker);
    let vol50 = new Map();
    if (csSymbols.length) { try { vol50 = await loadVol50(csSymbols, docs.camslim?.dataAsOf ?? null); } catch (e) { log.warn?.(`[intraday] TB50 CAN SLIM lỗi: ${e.message}`); } }
    cache = { key, docs, triggers: buildTriggers(docs, vol50) };
    return cache;
  }

  async function corpFor(symbols, today) {
    if (corpCache.date !== today) { corpCache.date = today; corpCache.map = new Map(); }
    const need = symbols.filter((s) => !corpCache.map.has(s));
    await Promise.all(need.map(async (s) => {
      try { corpCache.map.set(s, (await corporateActions.get(s)).events); } catch { corpCache.map.set(s, null); }
    }));
    return corpCache.map;
  }

  async function tick({ force = false } = {}) {
    const t = now();
    if (running) return { skipped: "running" };
    if (!force && !anyExchangeMatching(t)) return { skipped: "closed" };
    running = true;
    const t0 = Date.now();
    try {
      const { docs, triggers } = await triggersFor(await loadDocs());
      const symbols = [...new Set(triggers.map((x) => x.symbol))];
      const { quotes, missing } = symbols.length ? await quotesInBatches(service, symbols) : { quotes: {}, missing: [] };
      const ctx = sessionContext(t, docs.sepa?.dataAsOf ?? null);
      const corpEvents = corporateActions ? await corpFor(symbols, ctx.today) : new Map();
      const day = eventLog.load(ctx.today);
      const before = JSON.stringify(day.states);
      const { rows, events } = evaluateRound({ triggers, docs, quotes, missing, corpEvents, day, now: t });
      if (events.length || JSON.stringify(day.states) !== before) {
        try { eventLog.save(day); } catch (e) { log.warn?.(`[intraday] ghi sổ lỗi: ${e.message}`); }
      }
      if (prunedFor !== ctx.today) { prunedFor = ctx.today; try { eventLog.prune(ctx.today); } catch { /* bỏ qua */ } } // mỗi ngày 1 lần, kể cả sau khởi động lại
      snapshot = {
        version: INTRADAY_ENGINE_VERSION, triggerVersion: TRIGGER_VERSION, asOf: t.toISOString(), date: ctx.today, phases: ctx.phases, live: ctx.live,
        scans: Object.fromEntries(DOC_IDS.map((id) => [id, docs[id]?.dataAsOf ?? null])),
        triggers: triggers.length, symbols: symbols.length, missing, rows, tookMs: Date.now() - t0, persistent: eventLog.persistent,
      };
      return { checked: triggers.length, symbols: symbols.length, events: events.length, tookMs: snapshot.tookMs };
    } finally {
      running = false;
    }
  }

  /** Bản chụp + sự kiện sau mốc `since` (ISO) của ngày `date` (mặc định hôm nay) — lọc theo bộ lọc nguồn. */
  function read({ source = null, since = null, date = null } = {}) {
    const d = date ?? snapshot?.date ?? sessionContext(now(), null).today;
    const day = eventLog.peek(d);
    const okSource = (x) => !source || x.source === source;
    const events = day.events.filter((e) => okSource(e) && (!since || e.at > since));
    return { ...(snapshot ?? { version: INTRADAY_ENGINE_VERSION, rows: [] }), rows: (snapshot?.rows ?? []).filter(okSource), events, eventsDate: d };
  }

  return {
    tick, read,
    snapshotAge: () => (snapshot ? now().getTime() - Date.parse(snapshot.asOf) : Infinity),
    start(intervalMs = 60_000) { if (!timer) { timer = setInterval(() => void trackJob("loop:intraday", tick).catch((e) => log.warn?.(`[intraday] ${e.message}`)), intervalMs); timer.unref?.(); } },
    stop() { if (timer) { clearInterval(timer); timer = null; } },
  };
}
