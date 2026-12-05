// IA2 (05/12/2026, docs/intraday-alerts/00 §3–4): engine cảnh báo trong phiên chạy TRÊN GATEWAY, độc lập trình duyệt.
//   • Trigger dựng lại khi bản quét của bộ lọc đổi (generatedAt / dataAsOf) — giữ trong RAM vài trăm dòng gọn.
//   • Vòng 60 giây chỉ khi có sàn đang khớp (đồng hồ TỪNG SÀN: HNX PLO / UPCoM tới 15:00, bỏ nghỉ trưa); gộp mã trùng, lấy giá theo lô ≤ 200, lô lỗi không làm hỏng lượt.
//   • Mọi kiểm tra IA0 dùng chung với SEPA (quoteContext): đồng hồ theo sàn, giờ của quote, quote cũ, GDKHQ, trần, bản quét quá hạn.
//   • Chỉ ghi LẦN CHUYỂN vào trạng thái cảnh báo; khoá "ngày|trigger|trạng thái" chống trùng (cả sau khởi động lại).
//   • Sự kiện chỉ ghi khi sàn của mã đang khớp và quote thuộc hôm nay. Lời báo trung tính — không phải khuyến nghị mua / bán.
import { quoteContext, sessionContext } from "../sepaIntraday.js";
import { strategyKvKey } from "../technicalFilters.js";
import { ALERT_STATES, SOURCE_VI, TRIGGER_VERSION, baseBreakoutTriggers, camslimTriggers, evaluateTrigger, sepaTriggers } from "./triggers.js";

export const INTRADAY_ENGINE_VERSION = "ia2-engine-2";
/** Lỗi tải TB50 / sự kiện quyền: thử lại sau 10 phút thay vì giữ cả ngày (T-015 #9). */
export const RETRY_MS = 10 * 60_000;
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
    try {
      const q = await service.getQuotes(part);
      const got = q?.quotes ?? q ?? {};
      Object.assign(quotes, got);
      // Nguồn chỉ trả một phần lô (service ghi `missing`, không ném lỗi) -> vẫn tính là thiếu (T-015 #11).
      for (const s of part) if (!got[s] || (q?.missing ?? []).includes(s)) missing.push(s);
    } catch { missing.push(...part); }
  }
  return { quotes, missing: [...new Set(missing)] };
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
  let changed = false;
  // Mốc "từ lúc" theo (setup, trạng thái) — lập chỉ mục một lần thay vì tìm tuyến tính từng trigger (T-015 #12).
  const sinceOf = new Map();
  for (const x of day.events) { const k = `${x.setup ?? x.id}|${x.state}`; if (!sinceOf.has(k)) sinceOf.set(k, x.at); }
  for (const t of triggers) {
    const doc = docs[t.source];
    if (!ctxOf.has(t.source)) ctxOf.set(t.source, sessionContext(now, doc?.dataAsOf ?? null));
    const ctx = ctxOf.get(t.source);
    // Setup = trigger + mức của bản quét: bản quét đổi giữa phiên (pivot mới) là setup mới, không dùng lại khoá / mốc cũ (T-015 #6).
    const setup = `${t.id}@${t.level}`;
    const head = { id: t.id, setup, symbol: t.symbol, source: t.source, sourceLabel: SOURCE_VI[t.source], kind: t.kind, label: t.label, scanLevel: t.level, scanBuyZoneTop: t.buyZoneTop, scanStop: t.stop, meta: t.meta, scanDate: t.scanDate };
    if (ctx.scanMode === "STALE") { rows.push({ ...head, state: null, reason: "SCAN_STALE" }); continue; }
    const c = quoteContext({ q: quotes?.[t.symbol], exchangeHint: t.exchange ?? null, missing: missingSet.has(t.symbol), ctx, prevClose: Number(t.prevClose), events: corpEvents.get(t.symbol) });
    if (c.reason) { rows.push({ ...head, state: null, reason: c.reason, quoteTime: c.quoteTime ?? null }); continue; }
    const e = evaluateTrigger(t, c);
    if (!e) continue;
    // Chỉ ghi khi sàn của mã ĐANG KHỚP (không tính nghỉ trưa — T-015 #1), quote của hôm nay và KHÔNG cũ (quote cũ không chiếm khoá — T-015 #2).
    const exLive = c.quoteToday && MATCHING.has(ctx.phases[c.exchange]) && !c.staleQuote;
    const row = { ...head, ...e, exchange: c.exchange, phase: ctx.phases[c.exchange], price: c.price, totalVolume: c.totalVolume || 0, quoteTime: c.quoteTime, staleQuote: c.staleQuote, corpAction: c.corpAction, since: null };
    if (exLive) {
      const seen = Object.prototype.hasOwnProperty.call(day.states, setup);
      const prev = seen ? day.states[setup] : null;
      if (prev !== e.state) { day.states[setup] = e.state; changed = true; }
      const key = `${ctx.today}|${setup}|${e.state}`;
      if (e.state !== prev && ALERT_STATES.has(e.state) && !day.fired[key]) {
        day.fired[key] = true;
        const ev = {
          at: now.toISOString(), date: ctx.today, key, id: t.id, setup, symbol: t.symbol, source: t.source, kind: t.kind, state: e.state, label: e.label, title: t.label,
          // Lần quan sát đầu của setup trong ngày đã ở trạng thái cảnh báo (Gateway vừa bật / bản quét mới) — không phải lúc vượt thật (T-012).
          firstObserved: !seen,
          price: c.price, level: e.level, distPct: e.distPct, projRatio: e.projRatio, volumeMet: e.volumeMet, reliable: e.reliable, ceilingFlag: e.ceilingFlag,
          quoteTime: c.quoteTime, exchange: c.exchange, confirms: t.meta?.golden?.confirms ?? [], risk: Boolean(t.meta?.risk),
        };
        day.events.push(ev);
        events.push(ev);
        changed = true;
        sinceOf.set(`${setup}|${e.state}`, ev.at);
      }
    }
    row.since = sinceOf.get(`${setup}|${e.state}`) ?? null;
    rows.push(row);
  }
  return { rows, events, changed };
}

/**
 * @param loadVol50  async (symbols, scanDate) => Map<mã, TB50> (chuỗi giá điều chỉnh của Gateway)
 * @param eventLog   createIntradayEventLog(...)
 */
export function createIntradayEngine({ store, service, corporateActions, loadVol50 = async () => new Map(), eventLog, now = () => new Date(), log = console }) {
  let cache = { key: null, triggers: [], docs: {}, retryAt: null };
  let snapshot = null;
  let inflight = null, timer = null, prunedFor = null, pendingSave = false;
  const corpCache = { date: null, map: new Map(), failedAt: new Map() };

  async function loadDocs() {
    const docs = {};
    for (const id of DOC_IDS) docs[id] = (await store.getKv(strategyKvKey(id)).catch(() => null))?.value ?? null;
    docs.universe = (await store.getKv("scanner:universe").catch(() => null))?.value ?? null;
    return docs;
  }

  async function triggersFor(docs) {
    // Danh sách sàn: scanner ghi builtAt (T-015 #8) — sửa sàn mà giữ nguyên số mã vẫn dựng lại trigger.
    const key = [...DOC_IDS.map((id) => `${id}:${docs[id]?.generatedAt ?? docs[id]?.dataAsOf ?? "-"}`), `universe:${docs.universe?.builtAt ?? docs.universe?.generatedAt ?? docs.universe?.tickers?.length ?? "-"}`].join("|");
    if (key === cache.key && !(cache.retryAt && now().getTime() >= cache.retryAt)) return cache;
    const csSymbols = (docs.camslim?.results ?? []).filter((r) => r.status === "SETUP" || r.status === "FORMING").map((r) => r.ticker);
    let vol50 = new Map(), failed = false;
    if (csSymbols.length) { try { vol50 = await loadVol50(csSymbols, docs.camslim?.dataAsOf ?? null); } catch (e) { failed = true; log.warn?.(`[intraday] TB50 CAN SLIM lỗi: ${e.message}`); } }
    const short = failed || csSymbols.some((s) => !vol50.has(s));
    cache = { key, docs, triggers: buildTriggers(docs, vol50), retryAt: short ? now().getTime() + RETRY_MS : null };
    return cache;
  }

  async function corpFor(symbols, today) {
    if (corpCache.date !== today) { corpCache.date = today; corpCache.map = new Map(); corpCache.failedAt = new Map(); }
    const t = now().getTime();
    // Lỗi / thiếu sự kiện quyền: thử lại sau RETRY_MS (nguồn phục hồi giữa phiên — T-015 #9), gộp lượt tải dự phòng.
    const need = symbols.filter((s) => !corpCache.map.has(s) || (corpCache.failedAt.has(s) && t - corpCache.failedAt.get(s) >= RETRY_MS));
    if (need.length > 1) await corporateActions.prefetch?.(need).catch(() => {});
    await Promise.all(need.map(async (s) => {
      try {
        const r = await corporateActions.get(s);
        corpCache.map.set(s, r?.events ?? null);
        if (r && r.covered !== false) corpCache.failedAt.delete(s); else corpCache.failedAt.set(s, t); // covered=false -> thử lại sau
      } catch { corpCache.map.set(s, null); corpCache.failedAt.set(s, t); }
    }));
    return corpCache.map;
  }

  /** Một lượt. Đang có lượt chạy -> trả CHÍNH lượt đó (GET chờ kết quả thay vì nhận ảnh rỗng — T-015 #10). */
  function tick(opts = {}) {
    if (inflight) return inflight;
    inflight = runTick(opts).finally(() => { inflight = null; });
    return inflight;
  }

  async function runTick({ force = false } = {}) {
    const t = now();
    if (!force && !anyExchangeMatching(t)) return { skipped: "closed" };
    const t0 = Date.now();
    {
      const { docs, triggers } = await triggersFor(await loadDocs());
      const symbols = [...new Set(triggers.map((x) => x.symbol))];
      const { quotes, missing } = symbols.length ? await quotesInBatches(service, symbols) : { quotes: {}, missing: [] };
      const ctx = sessionContext(t, docs.sepa?.dataAsOf ?? null);
      const corpEvents = corporateActions ? await corpFor(symbols, ctx.today) : new Map();
      const day = eventLog.load(ctx.today);
      const { rows, events, changed } = evaluateRound({ triggers, docs, quotes, missing, corpEvents, day, now: t });
      // Ghi lỗi -> giữ cờ chờ ghi, thử lại ở lượt sau (T-015 #5).
      if (changed || pendingSave) {
        try { eventLog.save(day); pendingSave = false; } catch (e) { pendingSave = true; log.warn?.(`[intraday] ghi sổ lỗi (thử lại lượt sau): ${e.message}`); }
      }
      if (prunedFor !== ctx.today) { prunedFor = ctx.today; try { eventLog.prune(ctx.today); } catch { /* bỏ qua */ } } // mỗi ngày 1 lần, kể cả sau khởi động lại
      snapshot = {
        version: INTRADAY_ENGINE_VERSION, triggerVersion: TRIGGER_VERSION, asOf: t.toISOString(), date: ctx.today, phases: ctx.phases, live: ctx.live,
        scans: Object.fromEntries(DOC_IDS.map((id) => [id, docs[id]?.dataAsOf ?? null])),
        triggers: triggers.length, symbols: symbols.length, missing, rows, tookMs: Date.now() - t0, persistent: eventLog.persistent,
      };
      return { checked: triggers.length, symbols: symbols.length, events: events.length, tookMs: snapshot.tookMs, pendingSave };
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
    start(intervalMs = 60_000) { if (!timer) { timer = setInterval(() => void tick().catch((e) => log.warn?.(`[intraday] ${e.message}`)), intervalMs); timer.unref?.(); } },
    stop() { if (timer) { clearInterval(timer); timer = null; } },
  };
}
