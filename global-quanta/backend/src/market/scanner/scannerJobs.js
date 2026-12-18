// Job vận hành Siêu Quét AI trên Gateway:
//   syncMarketDaily   15:20 ngày giao dịch — dữ liệu ngày toàn thị trường (+ phát hiện sự kiện quyền)
//   scanUniverse      15:40 ngày giao dịch — quét toàn universe, lưu kết quả
//   buildUniverse     Chủ nhật           — top N theo GT khớp bình quân 20 phiên
//   refreshFundamentals Thứ Bảy          — BCTC VCI lưu đệm (mã quá 7 ngày)
//   backfillMarketDaily (admin / 02:00) — nạp lịch sử, chạy tiếp được nếu bị ngắt

import { fetchMarketDay } from "./marketDaily.js";
import { fetchVndirectMarketDay } from "../providers/vndirectClose.js";
import {
  universeConfig, rankByLiquidity, buildUniverse, fetchTradingViewSectors, fetchProjectASectors,
  mergeSectors, DIVIDEND_STOCKS, extendedTierConfig, tradedSessions, buildExtendedTier,
} from "./universe.js";
import { EXCHANGE_TRANSITIONS, exchangeOnDate, movedSymbols, vnToday } from "../exchangeOf.js";
import { fetchQuarterlyIncome, fetchQuarterlyBalance } from "./vciFinancials.js";
import { adjustedScanBars, runScan, scoreCustom, sortScannerItems, SCANNER_ENGINE, topForeignNetBuy } from "./scanEngine.js";
import { readFeatureFlags } from "../featureFlags.js";
import { validateIntentStates } from "./ifeValidation.js";
import { classify, MANUAL } from "./taxonomy.js";
import { isTradingDay, lastCompletedSessionDate } from "../calendar.js";
import { addDays, fetchJson, mapLimit, sleep } from "../util.js";
import { notifyOps } from "../alerts.js";

export const KV = {
  ifeValidation: "ife:validation",
  latest: "scanner:latest",
  universe: "scanner:universe",
  // Mã đã chuyển sàn theo lịch (mã -> { from, to, effective }), dựng một lần từ phiên cuối trước ngày hiệu lực. Giữ vĩnh viễn.
  exchangeMoved: "exchange:moved",
  // T-044 (FEATURE_UNIVERSE_TIERS): bậc Mở rộng + lịch sử thành phần danh sách theo từng lần dựng (point-in-time cho nghiên cứu).
  universeExt: "scanner:universe:ext",
  universeHistory: "scanner:universe:history",
  emptyDates: "scanner:empty-dates",
  // Phân ngành 2 cấp cho mọi mã (kể cả ngoài universe) — dùng cho bộ lọc và danh mục tự chọn.
  taxonomy: "scanner:taxonomy",
  // Bối cảnh universe của lần quét gần nhất (phân phối FA/RS, trạng thái VN-Index) để chấm điểm mã ngoài universe.
  context: "scanner:context",
};

const projectABase = () => (process.env.LEGACY_MARKET_API_BASE || "https://tuan-quant-scanner-psi.vercel.app").replace(/\/+$/, "");
const ADJ_EPSILON = 0.0005;
const HISTORY_SESSIONS = 260; // ~1 năm như bản gốc (Yahoo "1y"), đủ MA200 + RS 64 phiên
const FA_QUARTERS = 20; // 5 năm: Siêu Quét dùng 6 quý gần nhất, CAN SLIM (A) cần 12 quý

// Lịch chuyển sàn: định nghĩa ở exchangeOf.js (dùng chung cho sàn hiện tại, sàn lịch sử và kiểm thiếu dữ liệu).
export { EXCHANGE_TRANSITIONS };
const THIN_MIN = 100, THIN_RATIO = 0.8;

/**
 * Sàn bị coi là thiếu dữ liệu ở phiên `date`: sàn có ≥ 100 mã ở phiên trước mà phiên này nhận < 80%.
 * Mã có mặt hôm nay ở sàn KHÁC phiên trước (đổi sàn) được tính kỳ vọng cho sàn mới, không phải sàn cũ.
 * Sàn nguồn của một đợt chuyển sàn đang trong cửa sổ thì miễn kiểm.
 * @param {{symbol:string, exchange:string}[]} prevRows phiên trước trong kho
 * @param {{symbol:string, exchange:string}[]} todayRows phiên này (đã gộp nguồn dự phòng)
 */
export function thinExchanges(prevRows, todayRows, date, transitions = EXCHANGE_TRANSITIONS, moved = null) {
  const now = new Map(todayRows.map((r) => [r.symbol, r.exchange]));
  // Từ ngày hiệu lực tới hết cửa sổ: nhóm mã đã chuyển (exchange:moved) phải có mặt ở sàn đích — phiên tạm ngừng 24–25/12 khiến
  // phiên trước không còn nhóm này nên kiểm theo sàn không bắt được phiên 28/12 thiếu cả nhóm.
  const movedThin = [];
  for (const t of transitions) {
    const list = moved?.[t.effective]?.symbols ?? [];
    if (date < t.effective || date > t.graceTo || list.length < THIN_MIN) continue;
    const present = list.filter((s) => now.has(s)).length;
    if (present < list.length * THIN_RATIO) movedThin.push(t.to);
  }
  const expected = {}, accepted = {};
  for (const r of prevRows) { const ex = now.get(r.symbol) ?? r.exchange; expected[ex] = (expected[ex] ?? 0) + 1; }
  for (const r of todayRows) accepted[r.exchange] = (accepted[r.exchange] ?? 0) + 1;
  const exempt = new Set(transitions.filter((t) => date >= t.haltFrom && date <= t.graceTo).map((t) => t.from));
  const thin = Object.entries(expected).filter(([ex, n]) => !exempt.has(ex) && n >= THIN_MIN && (accepted[ex] ?? 0) < n * THIN_RATIO).map(([ex]) => ex);
  return [...new Set([...thin, ...movedThin])].sort();
}

/** Các ngày giao dịch (theo lịch) lùi từ `end`, tối đa `count` ngày. */
export function tradingDatesBack(end, count) {
  const out = [];
  let d = end;
  for (let i = 0; out.length < count && i < count * 3; i++) {
    if (isTradingDay(new Date(`${d}T05:00:00Z`))) out.push(d);
    d = addDays(d, -1);
  }
  return out.reverse();
}

export function createScannerJobs(service, { now = Date.now, fetchDay = fetchMarketDay, fallbackDay = fetchDay === fetchMarketDay ? fetchVndirectMarketDay : null, fetchImpl = globalThis.fetch, pauseMs = 300, corporateActions = null, tiers = () => readFeatureFlags().universeTiers } = {}) {
  const store = service.store;
  const dailyWrites = new Map();

  async function emptyDates() {
    return new Set((await store.getKv(KV.emptyDates))?.value ?? []);
  }

  /** Đồng bộ một phiên; nếu phiên trước đã có trong kho thì đối chiếu giá điều chỉnh để phát hiện sự kiện quyền. */
  function syncDay(date, options) {
    if (!dailyWrites.has(date)) dailyWrites.set(date, writeDay(date, options).finally(() => dailyWrites.delete(date)));
    return dailyWrites.get(date);
  }

  async function writeDay(date, { detectAdjustments = true } = {}) {
    let today;
    try { today = await fetchDay(date); }
    catch (error) {
      if (!fallbackDay || !detectAdjustments) throw error;
      today = { rows: [], requests: 0, error: error.message };
    }
    const rows = today.rows.filter((row) => row.date === date);
    const observation = { date, requests: today.requests, receivedValidRows: rows.length, coverage: today.coverage ?? null };
    if (!rows.length && (!detectAdjustments || !fallbackDay)) return { ...observation, rows: 0, empty: true, awaitingData: detectAdjustments };

    let adjusted = 0;
    let requests = today.requests;
    if (detectAdjustments) {
      const dates = (await store.getMarketDailyDates()).filter((d) => d < date);
      const prevDate = dates.at(-1);
      if (prevDate) {
        const stored = new Map((await store.getMarketDailyByDate(prevDate)).map((r) => [r.symbol, r]));
        const expectedByExchange = {};
        const acceptedByExchange = {};
        for (const row of stored.values()) expectedByExchange[row.exchange] = (expectedByExchange[row.exchange] ?? 0) + 1;
        for (const row of rows) acceptedByExchange[row.exchange] = (acceptedByExchange[row.exchange] ?? 0) + 1;
        // Chuyển sàn (HNX -> HOSE 28/12/2026): mã đổi sàn tính cho sàn mới, sàn nguồn miễn kiểm trong cửa sổ — xem thinExchanges.
        const movedDoc = (await store.getKv(KV.exchangeMoved).catch(() => null))?.value ?? null;
        const thin = () => thinExchanges([...stored.values()], rows, date, EXCHANGE_TRANSITIONS, movedDoc);
        if (fallbackDay && (!rows.length || thin().length)) {
          const symbols = new Set(rows.map((r) => r.symbol));
          for (const extra of await fallbackDay(date)) {
            if (extra.date !== date || symbols.has(extra.symbol)) continue;
            rows.push(extra);
            symbols.add(extra.symbol);
            acceptedByExchange[extra.exchange] = (acceptedByExchange[extra.exchange] ?? 0) + 1;
            observation.vndirectRows = (observation.vndirectRows ?? 0) + 1;
          }
        }
        const thinNow = thin();
        if (thinNow.length) return { ...observation, rows: 0, awaitingData: true, expectedByExchange, acceptedByExchange, thinExchanges: thinNow };
        let prevFresh;
        try { prevFresh = await fetchDay(prevDate); }
        catch (error) { if (!observation.vndirectRows) throw error; }
        if (observation.vndirectRows && !prevFresh?.rows.some((r) => r.date === prevDate)) {
          const prior = await fallbackDay(prevDate);
          const current = new Map(rows.map((r) => [r.symbol, r]));
          // Confirm cross-provider adjustments against both nominal closes and exchange reference prices.
          const comparable = prior.filter((r) => stored.has(r.symbol) && current.has(r.symbol));
          if (!comparable.length || comparable.length < stored.size * .8 || comparable.some((r) => {
            const old = stored.get(r.symbol), factor = r.closeAdj / old.closeAdj;
            return old.close !== r.close || !Number.isFinite(factor) || factor <= 0 ||
              (Math.abs(factor - 1) > ADJ_EPSILON && Math.abs(current.get(r.symbol).refPrice / old.close - factor) > .005);
          })) return { ...observation, rows: 0, awaitingData: true, reason: "previous_adjustment_basis_pending" };
          prevFresh = { rows: comparable, requests: 0 };
        }
        requests += prevFresh.requests;
        for (const fresh of prevFresh.rows) {
          const old = fresh.date === prevDate ? stored.get(fresh.symbol) : null;
          if (!old?.closeAdj || !fresh.closeAdj) continue;
          const factor = fresh.closeAdj / old.closeAdj;
          if (Math.abs(factor - 1) > ADJ_EPSILON) {
            await store.applyAdjustment(fresh.symbol, prevDate, factor);
            adjusted++;
          }
        }
      }
    }
    if (!rows.length) return { ...observation, rows: 0, empty: true, awaitingData: detectAdjustments };
    await store.upsertMarketDaily(rows);
    if (observation.vndirectRows) await store.setKv("local:market-source:" + date, "SSI / VNDirect");
    return { ...observation, rows: rows.length, requests, adjustedSymbols: adjusted };
  }

  /** SSI có lúc công bố khối ngoại sau giờ job chạy, kho lưu 0 cho cả phiên. Lấy lại, chỉ ghi các trường khối ngoại. */
  async function repairForeign({ sessions = 30, except = null } = {}) {
    const dates = (await store.getMarketDailyDates()).slice(-sessions);
    const repaired = [];
    for (const date of dates) {
      if (date === except) continue;
      const rows = await store.getMarketDailyByDate(date);
      if (rows.length < 50 || rows.some((r) => r.foreignBuyVal || r.foreignSellVal)) continue;
      const fresh = new Map((await fetchDay(date)).rows.map((r) => [r.symbol, r]));
      if (![...fresh.values()].some((r) => r.foreignBuyVal || r.foreignSellVal)) continue;
      await store.upsertMarketDaily(rows.map((r) => {
        const f = fresh.get(r.symbol);
        return f ? { ...r, foreignBuyVol: f.foreignBuyVol, foreignSellVol: f.foreignSellVol, foreignBuyVal: f.foreignBuyVal, foreignSellVal: f.foreignSellVal } : r;
      }));
      repaired.push(date);
    }
    return { checked: dates.length, repaired };
  }

  /**
   * Phân ngành 2 cấp cho mọi mã: nhãn tiếng Việt tuyển chọn (Project A / cổ tức) ưu tiên, rồi TradingView
   * industry, rồi sector. Lưu KV để bộ lọc và danh mục tự chọn dùng (kể cả mã ngoài universe).
   */
  async function saveTaxonomy({ projectA, tradingView, extraSymbols = [] }) {
    const legacy = mergeSectors({ scanner: projectA.scannerSectors, universe: projectA.universeSectors });
    const previous = (await store.getKv(KV.taxonomy))?.value ?? {};
    const previousMap = previous.map ?? {};
    const symbolsAll = new Set([...tradingView.sectors.keys(), ...tradingView.industries.keys(), ...legacy.keys(), ...extraSymbols, ...Object.keys(previousMap)]);
    const taxonomy = new Map();
    for (const symbol of symbolsAll) {
      const tvIndustry = tradingView.industries.get(symbol) ?? null, tvSector = tradingView.sectors.get(symbol) ?? null;
      // TradingView lỗi lần này -> giữ phân ngành cũ thay vì rơi về "Khác".
      if (!tvIndustry && !tvSector && !legacy.get(symbol) && !MANUAL[symbol] && previousMap[symbol]) {
        taxonomy.set(symbol, { group: previousMap[symbol][0], industry: previousMap[symbol][1] });
        continue;
      }
      taxonomy.set(symbol, classify({ legacy: legacy.get(symbol) ?? null, tvIndustry, tvSector, symbol }));
    }
    await store.setKv(KV.taxonomy, {
      updatedAt: new Date(now()).toISOString(),
      map: Object.fromEntries([...taxonomy].map(([sym, t]) => [sym, [t.group, t.industry]])),
      names: { ...(previous.names ?? {}), ...Object.fromEntries(tradingView.names) },
    });
    return taxonomy;
  }

  async function fetchSectorSources() {
    const [pa, tv] = await Promise.allSettled([fetchProjectASectors(projectABase(), fetchImpl), fetchTradingViewSectors(fetchImpl)]);
    return {
      pa, tv,
      projectA: pa.status === "fulfilled" ? pa.value : { scannerSectors: new Map(), universeSectors: new Map(), universeTickers: [] },
      tradingView: tv.status === "fulfilled" ? tv.value : { sectors: new Map(), names: new Map(), industries: new Map() },
    };
  }

  /**
   * Bậc Mở rộng: cùng công thức, cùng bối cảnh (phân phối FA/RS, trạng thái VN-Index, sự kiện) của lần quét danh sách chính -> điểm
   * so sánh được, danh sách chính không đổi. Chấm theo lô 25 mã, nhường vòng lặp sự kiện giữa các lô.
   */
  /** Dựng + lưu bậc Mở rộng và một dòng lịch sử thành phần (core + ext) cho lần dựng này. */
  async function saveExtendedTier({ ranked, rows, dates, core, builtAt, sectors = new Map(), names = new Map(), taxonomy = new Map() }) {
    const ec = extendedTierConfig();
    const ext = buildExtendedTier({ ranked, core: new Set(core.map((t) => t.ticker)), traded: tradedSessions(rows), ...ec, sectors, names, taxonomy });
    await store.setKv(KV.universeExt, { builtAt, criteria: { ...ec, sessions: dates.length, from: dates[0], to: dates.at(-1) }, tickers: ext });
    const hist = (await store.getKv(KV.universeHistory))?.value?.entries ?? [];
    const entry = { builtAt, from: dates[0], to: dates.at(-1), core: core.map((t) => t.ticker), ext: ext.map((t) => t.ticker) };
    await store.setKv(KV.universeHistory, { entries: [...hist.filter((e) => e.to !== entry.to), entry].slice(-260) });
    return ext;
  }

  async function scoreExtended({ core, dates, context, foreignNetBuySet, at = now() }) {
    const extDoc = (await store.getKv(KV.universeExt))?.value;
    const list = (extDoc?.tickers ?? []).filter((u) => !core.has(u.ticker));
    if (!list.length) return { size: 0, builtAt: extDoc?.builtAt ?? null, items: [], skipped: [] };
    const rows = await store.getMarketDailyRange({ from: dates[0], to: dates.at(-1), symbols: list.map((u) => u.ticker) });
    const bars = new Map();
    for (const r of rows) { if (!bars.has(r.symbol)) bars.set(r.symbol, []); bars.get(r.symbol).push(r); }
    if (corporateActions) {
      await corporateActions.prefetch?.(list.map((u) => u.ticker)).catch(() => {});
      for (const u of list) {
        const b = bars.get(u.ticker);
        if (!b?.length) continue;
        const ca = await corporateActions.get(u.ticker).catch(() => null);
        if (ca?.covered) bars.set(u.ticker, adjustedScanBars(b, ca.events).bars);
      }
    }
    const fundamentals = await store.getFundamentals(list.map((u) => u.ticker));
    const items = [], skipped = [];
    for (let i = 0; i < list.length; i += 25) {
      const r = scoreCustom({ tickers: list.slice(i, i + 25), barsByTicker: bars, fundamentals, context, foreignNetBuySet, now: new Date(at) });
      items.push(...r.items.map((it) => ({ ...it, tier: "ext" })));
      skipped.push(...r.skipped);
      await new Promise((res) => setImmediate(res));
    }
    return { size: list.length, builtAt: extDoc.builtAt, items: sortScannerItems(items), skipped };
  }

  const jobs = {
    repairForeign,
    /**
     * Chỉ làm mới phân ngành (không đổi danh sách universe): cập nhật KV phân ngành và gắn ngành /
     * nhóm ngành cho các mã trong universe hiện tại. Chạy trước scanUniverse để bảng có ngành mới.
     */
    async refreshTaxonomy() {
      const { projectA, tradingView, tv } = await fetchSectorSources();
      if (tv.status !== "fulfilled") throw new Error(`Không tải được TradingView: ${tv.reason?.message ?? tv.reason}`);
      const doc = (await store.getKv(KV.universe))?.value;
      const taxonomy = await saveTaxonomy({ projectA, tradingView, extraSymbols: doc?.tickers?.map((t) => t.ticker) ?? [] });
      if (doc?.tickers?.length) {
        doc.tickers = doc.tickers.map((t) => ({ ...t, industry: taxonomy.get(t.ticker)?.industry ?? "Khác", sectorGroup: taxonomy.get(t.ticker)?.group ?? "Khác" }));
        await store.setKv(KV.universe, doc);
      }
      const groups = {};
      for (const t of doc?.tickers ?? []) groups[t.sectorGroup] = (groups[t.sectorGroup] ?? 0) + 1;
      return { symbols: taxonomy.size, universe: doc?.tickers?.length ?? 0, groups };
    },

    async syncMarketDaily() {
      const date = lastCompletedSessionDate(new Date(now()));
      return syncDay(date);
    },

    /** Nạp lịch sử HISTORY_SESSIONS phiên; bỏ qua phiên đã có; tối đa `maxDays` phiên mỗi lần chạy. */
    async backfillMarketDaily({ sessions = HISTORY_SESSIONS, maxDays = Number(process.env.SCANNER_BACKFILL_MAX_DAYS) || 300 } = {}) {
      const end = lastCompletedSessionDate(new Date(now()));
      const have = new Set(await store.getMarketDailyDates());
      const empty = await emptyDates();
      const todo = tradingDatesBack(end, sessions).filter((d) => !have.has(d) && !empty.has(d)).reverse();
      let done = 0, requests = 0, rows = 0;
      const newlyEmpty = [];
      for (const date of todo.slice(0, maxDays)) {
        const r = await syncDay(date, { detectAdjustments: false });
        requests += r.requests;
        rows += r.rows;
        if (r.empty) newlyEmpty.push(date); else done++;
        if (pauseMs) await sleep(pauseMs);
      }
      if (newlyEmpty.length) await store.setKv(KV.emptyDates, [...empty, ...newlyEmpty].sort());
      return { pending: Math.max(0, todo.length - maxDays), sessionsLoaded: done, emptyDates: newlyEmpty, rows, requests };
    },

    /**
     * Chuyển sàn theo lịch (HNX -> HOSE 28/12/2026): danh sách Siêu Quét chỉ dựng lại Chủ nhật nên từ ngày hiệu lực sửa trường sàn
     * của mã còn ghi sàn nguồn (mọi nơi đọc scanner:universe nhận sàn đúng ngay phiên đầu), và lưu danh sách mã đã chuyển
     * (phiên cuối trước ngày hiệu lực) cho biên độ trần/sàn của nến cũ. Chạy lại không đổi gì.
     */
    async applyExchangeTransitions({ date = vnToday(now()) } = {}) {
      const out = { date, universeFixed: 0, moved: null };
      for (const t of EXCHANGE_TRANSITIONS) {
        if (date < t.haltFrom) continue;
        if (date > t.graceTo) continue;
        // Dựng lại trong cả cửa sổ (phiên nguồn có thể được bù muộn): hợp với danh sách đã lưu, không bao giờ bớt.
        const saved = (await store.getKv(KV.exchangeMoved))?.value ?? null;
        const before = (await store.getMarketDailyDates()).filter((d) => d < t.haltFrom).at(-1);
        if (!before) continue;
        const rows = await store.getMarketDailyByDate(before);
        const moved = movedSymbols(new Map(rows.filter((r) => r?.symbol).map((r) => [r.symbol, r.exchange])), [t]);
        const prev = saved?.[t.effective]?.symbols ?? [];
        const all = [...new Set([...prev, ...moved.keys()])].sort();
        if (all.length && (all.length !== prev.length || saved[t.effective].sourceDate !== before)) {
          await store.setKv(KV.exchangeMoved, { ...(saved ?? {}), [t.effective]: { from: t.from, to: t.to, sourceDate: before, symbols: all } });
        }
        out.moved = all.length;
      }
      const doc = (await store.getKv(KV.universe))?.value;
      if (doc?.tickers?.length) {
        const last = doc.criteria?.to ?? null;
        // Phiên đã có từ ngày hiệu lực là sự thật (mã HNX không chuyển vẫn ghi HNX): ưu tiên sàn của phiên đó.
        const lastDay = (await store.getMarketDailyDates().catch(() => [])).at(-1);
        const actual = new Map();
        if (lastDay && EXCHANGE_TRANSITIONS.some((t) => lastDay >= t.effective)) {
          for (const r of await store.getMarketDailyByDate(lastDay).catch(() => [])) if (r?.symbol && r.exchange) actual.set(r.symbol, r.exchange);
        }
        let fixed = 0;
        const tickers = doc.tickers.map((u) => {
          const ex = actual.get(u.ticker) ?? exchangeOnDate(u.exchange, last, date);
          if (ex === u.exchange) return u;
          fixed++;
          return { ...u, exchange: ex };
        });
        if (fixed) await store.setKv(KV.universe, { ...doc, tickers, exchangeFixedAt: new Date(now()).toISOString() });
        out.universeFixed = fixed;
      }
      return out;
    },

    /**
     * Bù bậc Mở rộng cho lần quét đã có (bật cờ / triển khai giữa tuần): chưa có danh sách mở rộng thì dựng từ 20 phiên gần nhất
     * (danh sách chính giữ nguyên), nạp BCTC còn thiếu của mã mở rộng, chấm theo bối cảnh đã lưu của lần quét đó. Cờ tắt: không làm gì.
     */
    async extendScan() {
      if (!tiers()) return { skipped: "FLAG_OFF" };
      const latest = (await store.getKv(KV.latest))?.value;
      const ctx = (await store.getKv(KV.context))?.value;
      const coreDoc = (await store.getKv(KV.universe))?.value;
      if (!latest || !ctx || ctx.dataAsOf !== latest.dataAsOf || !coreDoc?.tickers?.length) return { skipped: "NO_SCAN" };
      if (latest.extended?.items?.length && !latest.extended.error) return { skipped: "DONE", size: latest.extended.size };
      let extDoc = (await store.getKv(KV.universeExt))?.value;
      // Bản mở rộng cũ hơn danh sách chính (dừng giữa lần dựng Chủ nhật) -> dựng lại theo danh sách chính hiện tại.
      if (!extDoc?.tickers?.length || (coreDoc.builtAt && extDoc.builtAt && extDoc.builtAt < coreDoc.builtAt)) {
        const { sessions } = universeConfig();
        const d20 = (await store.getMarketDailyDates()).filter((d) => d <= latest.dataAsOf).slice(-sessions);
        if (d20.length < sessions) return { skipped: "NO_DAILY" };
        const rows = await store.getMarketDailyRange({ from: d20[0], to: d20.at(-1) });
        const tax = (await store.getKv(KV.taxonomy))?.value ?? {};
        const taxonomy = new Map(Object.entries(tax.map ?? {}).map(([s, v]) => [s, { group: v?.[0], industry: v?.[1] }]));
        await saveExtendedTier({ ranked: rankByLiquidity(rows, d20.length), rows, dates: d20, core: coreDoc.tickers, builtAt: new Date(now()).toISOString(), sectors: new Map([...taxonomy].map(([s, v]) => [s, v.industry ?? "Khac"])), names: new Map(Object.entries(tax.names ?? {})), taxonomy });
        extDoc = (await store.getKv(KV.universeExt))?.value;
      }
      const fa = await jobs.refreshFundamentals({ only: new Set((extDoc?.tickers ?? []).map((u) => u.ticker)) }).catch(() => null);
      const dates = (await store.getMarketDailyDates()).filter((d) => d <= latest.dataAsOf).slice(-HISTORY_SESSIONS);
      const foreignNetBuySet = topForeignNetBuy(await store.getMarketDailyByDate(latest.dataAsOf));
      // Trạng thái sự kiện tính tại thời điểm của lần quét (không phải lúc chạy bù) -> cùng điểm sự kiện với bảng.
      const at = Date.parse(ctx.computedAt ?? latest.generatedAt);
      const extended = await scoreExtended({ core: new Set(coreDoc.tickers.map((u) => u.ticker)), dates, context: ctx, foreignNetBuySet, at: Number.isFinite(at) ? at : now() });
      const cur = (await store.getKv(KV.latest))?.value;
      if (cur?.generatedAt !== latest.generatedAt) return { skipped: "RESCANNED" }; // lần quét mới đã ghi trong lúc chấm
      await store.setKv(KV.latest, { ...cur, extended });
      return { size: extended.size, scored: extended.items.length, skippedBars: extended.skipped.length, fundamentals: fa };
    },

    async buildUniverse() {
      const { size, minValue, sessions } = universeConfig();
      const dates = (await store.getMarketDailyDates()).slice(-sessions);
      if (dates.length < sessions) throw new Error(`Cần ${sessions} phiên dữ liệu ngày, mới có ${dates.length}. Chạy backfillMarketDaily trước.`);
      const rows = await store.getMarketDailyRange({ from: dates[0], to: dates.at(-1) });
      const ranked = rankByLiquidity(rows, dates.length);

      const { pa, tv, projectA, tradingView } = await fetchSectorSources();
      const previous = (await store.getKv(KV.universe))?.value;
      const pinned = [...new Set([...DIVIDEND_STOCKS.map(([t]) => t), ...projectA.universeTickers, ...(projectA.universeTickers.length ? [] : previous?.pinned ?? [])])];
      const sectors = mergeSectors({ tradingView: tradingView.sectors, scanner: projectA.scannerSectors, universe: projectA.universeSectors });

      const taxonomy = await saveTaxonomy({ projectA, tradingView, extraSymbols: ranked.map((r) => r.symbol) });
      const tickers = buildUniverse({ ranked, pinned, sectors, names: tradingView.names, taxonomy, size, minValue });
      const value = {
        builtAt: new Date(now()).toISOString(),
        criteria: { size, minAvgValue: minValue, sessions, from: dates[0], to: dates.at(-1) },
        pinned,
        sectorSources: { projectA: pa.status === "fulfilled", tradingView: tv.status === "fulfilled" },
        tickers,
      };
      await store.setKv(KV.universe, value);
      await jobs.applyExchangeTransitions().catch(() => null);
      let extCount;
      if (tiers()) {
        const ext = await saveExtendedTier({ ranked, rows, dates, core: tickers, builtAt: value.builtAt, sectors, names: tradingView.names, taxonomy });
        extCount = ext.length;
        // Mã mới vào bậc Mở rộng chưa có BCTC: nạp ngay (không chờ thứ Bảy) để lần quét thứ Hai có FA.
        const have = await store.getFundamentals(ext.map((t) => t.ticker));
        const missing = new Set(ext.map((t) => t.ticker).filter((t) => !have.get(t)));
        if (missing.size) await jobs.refreshFundamentals({ only: missing }).catch(() => null);
      }
      return {
        ...(extCount !== undefined ? { ext: extCount } : {}),
        total: tickers.length,
        byLiquidity: tickers.filter((t) => !t.pinned || t.avgValue20 >= minValue).length,
        pinnedOnly: tickers.filter((t) => t.pinned && t.avgValue20 < minValue).length,
        cutoff: ranked[Math.min(size, ranked.length) - 1]?.avgValue ?? null,
        sectorSources: value.sectorSources,
      };
    },

    async refreshFundamentals({ maxAgeDays = 7, limit = Number(process.env.SCANNER_FA_MAX_PER_RUN) || 400, only = null } = {}) {
      const universe = (await store.getKv(KV.universe))?.value?.tickers ?? [];
      const core = universe.map((u) => u.ticker);
      // Bậc Mở rộng: sau danh sách chính, làm mới thưa hơn (30 ngày) để lõi luôn xoay đủ vòng 7 ngày.
      const extList = tiers() ? ((await store.getKv(KV.universeExt))?.value?.tickers ?? []).map((u) => u.ticker).filter((t) => !core.includes(t)) : [];
      const tickers = [...core, ...extList];
      const existing = await store.getFundamentals(tickers);
      const cutoff = now() - maxAgeDays * 86_400_000;
      const extCutoff = now() - Math.max(maxAgeDays, 30) * 86_400_000;
      const extSet = new Set(extList);
      // CAN SLIM (bộ lọc TA) cần ≥ 12 quý cho yếu tố A -> bản lưu cũ chỉ có 6 quý cũng tải lại.
      // Siêu Quét v2 cần `kind` (mẫu BCTC ngân hàng / bảo hiểm / chứng khoán) -> bản lưu trước 22/10/2026 cũng tải lại.
      const due = tickers.filter((t) => !only || only.has(t)).filter((t) => !existing.get(t) || Date.parse(existing.get(t).fetchedAt) < (extSet.has(t) ? extCutoff : cutoff) || (existing.get(t).income?.quarters?.length ?? 0) < 12
        || (existing.get(t).income?.available && existing.get(t).income.quarters?.[0]?.kind === undefined)).slice(0, limit);
      let ok = 0, failed = 0;
      const results = await mapLimit(due, 2, async (ticker) => {
        const [income, balance] = await Promise.all([fetchQuarterlyIncome(ticker, fetchImpl), fetchQuarterlyBalance(ticker, fetchImpl)]);
        if (pauseMs) await sleep(pauseMs);
        // VCI lỗi: KHÔNG lưu bản ghi rỗng (nếu lưu, mã bị coi là "vừa tải" và 7 ngày sau mới thử lại);
        // giữ bản cũ nếu có.
        if (!income.available && !balance.available) { failed++; return null; }
        ok++;
        return { ticker, income: { ...income, quarters: income.quarters.slice(0, FA_QUARTERS) }, balance: { ...balance, quarters: balance.quarters.slice(0, FA_QUARTERS) } };
      });
      const entries = results.filter(Boolean);
      if (entries.length) await store.upsertFundamentals(entries);
      return { due: due.length, ok, failed, remaining: tickers.filter((t) => !existing.get(t)).length - entries.length };
    },

    /** Kiểm chứng trạng thái ý đồ IFE trên toàn universe (dữ liệu ngày), lưu kết quả để UI hiển thị. */
    async ifeValidate() {
      const universe = (await store.getKv(KV.universe))?.value?.tickers ?? [];
      if (!universe.length) throw new Error("Chưa có universe. Chạy buildUniverse trước.");
      const dates = (await store.getMarketDailyDates()).slice(-HISTORY_SESSIONS);
      const rows = await store.getMarketDailyRange({ from: dates[0], to: dates.at(-1), symbols: universe.map((u) => u.ticker) });
      const bySymbol = new Map();
      for (const r of rows) {
        if (!bySymbol.has(r.symbol)) bySymbol.set(r.symbol, []);
        bySymbol.get(r.symbol).push(r);
      }
      const result = { generatedAt: new Date(now()).toISOString(), ...validateIntentStates(bySymbol) };
      await store.setKv(KV.ifeValidation, result);
      return { samples: result.samples, validated: result.states.filter((s) => s.validated).map((s) => s.id) };
    },

    async scanUniverse() {
      await jobs.applyExchangeTransitions().catch(() => null);
      const universeDoc = (await store.getKv(KV.universe))?.value;
      if (!universeDoc?.tickers?.length) throw new Error("Chưa có universe. Chạy buildUniverse trước.");
      const universe = universeDoc.tickers;
      const dates = (await store.getMarketDailyDates()).slice(-HISTORY_SESSIONS);
      if (!dates.length) throw new Error("Chưa có dữ liệu ngày. Chạy backfillMarketDaily trước.");
      const rows = await store.getMarketDailyRange({ from: dates[0], to: dates.at(-1), symbols: universe.map((u) => u.ticker) });
      const barsByTicker = new Map();
      for (const r of rows) {
        if (!barsByTicker.has(r.symbol)) barsByTicker.set(r.symbol, []);
        barsByTicker.get(r.symbol).push(r);
      }
      // Q3: điều chỉnh cộng dồn theo sự kiện quyền (Project A, dự phòng VNDirect). Không có nguồn sự kiện -> giữ giá điều chỉnh
      // của SSI như trước và ghi rõ cơ sở giá trong meta.
      const priceBasis = { ADJUSTED_CUMULATIVE: 0, SSI_LATEST_EVENT_ADJUSTED: 0 };
      if (corporateActions) {
        await corporateActions.prefetch?.(universe.map((u) => u.ticker)).catch(() => {});
        for (const u of universe) {
          const list = barsByTicker.get(u.ticker);
          if (!list?.length) continue;
          const ca = await corporateActions.get(u.ticker).catch(() => null);
          if (!ca?.covered) { priceBasis.SSI_LATEST_EVENT_ADJUSTED++; continue; }
          barsByTicker.set(u.ticker, adjustedScanBars(list, ca.events).bars);
          priceBasis.ADJUSTED_CUMULATIVE++;
        }
      } else priceBasis.SSI_LATEST_EVENT_ADJUSTED = barsByTicker.size;
      const fundamentals = await store.getFundamentals(universe.map((u) => u.ticker));
      const index = await service.getOhlcv({ symbol: "VNINDEX", limit: 250 });
      // Nến chỉ số lỗi (giá = 0 nhưng có khối lượng — VN-Index phiên 13/11/2026) làm trạng thái VN-Index sai (RSI ≈ 4,7, "Downtrend"): bỏ.
      const indexBars = index.bars.filter((b) => !b.partial && b.close > 0 && b.high > 0 && b.low > 0);

      let events = [];
      let eventsOk = true;
      try {
        const headers = process.env.INTERNAL_HISTORICAL_API_BYPASS_SECRET ? { "x-vercel-protection-bypass": process.env.INTERNAL_HISTORICAL_API_BYPASS_SECRET } : {};
        events = (await fetchJson(`${projectABase()}/api/sieu-quet-ai/events`, { headers, fetchImpl, timeoutMs: 20_000 }))?.events ?? [];
      } catch (error) {
        eventsOk = false;
        console.warn(`[scanner] Không đọc được sự kiện từ Project A: ${error.message}`);
      }
      const latestRows = await store.getMarketDailyByDate(dates.at(-1));
      const foreignNetBuySet = topForeignNetBuy(latestRows);

      const result = runScan({ universe, barsByTicker, fundamentals, indexBars, events, foreignNetBuySet, eventsAvailable: eventsOk, now: new Date(now()) });
      const doc = {
        generatedAt: new Date(now()).toISOString(),
        dataAsOf: dates.at(-1),
        source: "SSI",
        engine: SCANNER_ENGINE,
        indexState: result.indexState,
        items: result.items,
        totalCount: result.items.length,
        meta: {
          universeSize: universe.length,
          universeBuiltAt: universeDoc.builtAt,
          skipped: result.skipped,
          fundamentalsCoverage: fundamentals.size,
          eventsLoaded: eventsOk ? events.length : null,
          priceBasis,
          indexSource: index.provenance?.source ?? null,
        },
      };
      if (tiers()) doc.extended = await scoreExtended({ core: new Set(universe.map((u) => u.ticker)), dates, context: result.context, foreignNetBuySet }).catch((e) => ({ error: String(e?.message ?? e), items: [], skipped: [] }));
      await store.setKv(KV.latest, doc);
      // Bối cảnh để chấm điểm mã ngoài universe (danh mục tự chọn) bằng cùng phân phối, cùng phiên.
      await store.setKv(KV.context, { generatedAt: doc.generatedAt, dataAsOf: doc.dataAsOf, ...result.context });
      if (result.skipped.length > universe.length * 0.2) {
        void notifyOps("scanner:skipped", `Siêu Quét bỏ qua ${result.skipped.length}/${universe.length} mã vì thiếu dữ liệu.`);
      }
      return { scanned: result.items.length, skipped: result.skipped.length, dataAsOf: doc.dataAsOf, eventsLoaded: doc.meta.eventsLoaded };
    },
  };

  return jobs;
}

/** Lịch chạy các job Siêu Quét (bổ sung vào scheduler). */
export const SCANNER_SCHEDULE = [
  { name: "syncMarketDaily", at: "15:05", tradingDayOnly: true, followUp: "sessionCatchUp" },
  { name: "repairForeign", at: "18:05", tradingDayOnly: true },
  { name: "scanUniverse", at: "15:40", tradingDayOnly: true, followUp: "publishEliteDecision" },
  { name: "ifeValidate", at: "15:50", tradingDayOnly: true },
  { name: "refreshFundamentals", at: "09:00", weekdays: [6] },
  { name: "buildUniverse", at: "20:00", weekdays: [0] },
  { name: "applyExchangeTransitions", at: "06:00", tradingDayOnly: false },
  // Bù bậc Mở rộng nếu lần quét thiếu (khởi động bị hoãn trong phiên yên tĩnh); đã có thì trả DONE ngay.
  { name: "extendScan", at: "16:30", tradingDayOnly: false },
  { name: "backfillMarketDaily", at: "02:30", tradingDayOnly: false },
];

