// C3 (17/12/2026, kế hoạch "Ngôi sao trong bảng giá Danh mục của tôi", phương án C): SỐ NỀN cho ngôi sao phát sáng.
// Chỉ chạy khi FEATURE_WATCHLIST_PULSE bật. Tắt (mặc định): không job, route /api/market/watchlist/baseline trả 404, Gateway y như main.
//   - Job buildWatchlistCurves (16:25 ngày GD): dựng đường cong KL trong phiên F(m) THEO SÀN từ nến phút các phiên ĐÃ ĐÓNG của một mẫu
//     mã thanh khoản nhất mỗi sàn (intradayVolumeCurve.js: trung vị từng mã rồi trung vị theo sàn). Ghi KV watchlist:curves.
//   - Route GET /api/market/watchlist/baseline?symbols=FPT,HPG (tối đa 60 mã, đúng trần một danh mục): mỗi mã trả KL TB20 và ATR14% tính
//     từ nến ngày các phiên ĐÃ ĐÓNG, kèm F(m) của sàn mã đó. Lưu đệm tới hết ngày (số nền không đổi trong phiên).
// Đây là số nền tĩnh trong ngày; lực / độ bền tính ở trình duyệt (C5). Không phải tín hiệu mua bán.

import { buildVolumeCurve, groupCurve, CURVE_GRID } from "../strategies/intradayVolumeCurve.js";
import { exchangeOf, SESSION_MINUTES } from "../strategies/sepa/intraday.js";
import { canonicalSymbol, isIndexSymbol, isValidSymbol } from "../normalizer.js";
import { ValidationError } from "../errors.js";
import { lastCompletedSessionDate } from "../calendar.js";
import { tradingDatesBack } from "../scanner/scannerJobs.js";
import { featureGate } from "../featureFlags.js";

export const BASELINE_MAX_SYMBOLS = 60;
export const WATCHLIST_CURVES_KV = "watchlist:curves";
export const WATCHLIST_CURVES_SCHEDULE = [{ name: "buildWatchlistCurves", at: "16:25", tradingDayOnly: true }];
export const BASELINE_CFG = Object.freeze({
  curveSessions: 20,     // số phiên nến phút mỗi mã mẫu (đủ trung vị, nhẹ tải SSI hơn 120 phiên)
  samplePerExchange: 10, // số mã thanh khoản nhất mỗi sàn
  curveMinDays: 5,
  curveMinTickers: 3,
  dailySessions: 40,     // nến ngày tải về để có đủ 20 phiên KL và 15 phiên ATR kể cả khi thiếu vài phiên
  avgVolN: 20,
  atrN: 14,
});
const EXCHANGES = ["HOSE", "HNX", "UPCOM"];
/** Cùng quy tắc mã của Danh mục (userWatchlists.js): chữ cái đầu, 3–6 ký tự. */
const TICKER_RE = /^[A-Z][A-Z0-9]{2,5}$/;
const DAY_MS = 24 * 60 * 60_000;

/** Đọc ?symbols= -> mã hợp lệ (chữ hoa, bỏ trùng, giữ thứ tự) + mã sai. Rỗng hoặc quá 60 mã -> ValidationError (400). */
export function parseBaselineSymbols(raw) {
  const parts = String(raw ?? "").split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
  const symbols = [], invalid = [];
  for (const p of parts) {
    const s = canonicalSymbol(p);
    if (TICKER_RE.test(s) && isValidSymbol(s) && !isIndexSymbol(s)) { if (!symbols.includes(s)) symbols.push(s); } else invalid.push(p);
  }
  if (!symbols.length) throw new ValidationError("Cần ít nhất một mã cổ phiếu (?symbols=FPT,HPG).");
  if (symbols.length > BASELINE_MAX_SYMBOLS) throw new ValidationError(`Tối đa ${BASELINE_MAX_SYMBOLS} mã mỗi lần (nhận ${symbols.length}).`);
  return { symbols, invalid };
}

const day = (b) => String(b?.date ?? "").slice(0, 10);

/**
 * Hàm thuần: KL TB20 và ATR14% (Wilder, theo % giá đóng cửa phiên cuối) từ nến ngày, CHỈ phiên có ngày ≤ `closedThrough`.
 * Thiếu phiên thì trường đó null (không đoán).
 */
export function dailyBaseline(bars, { closedThrough, avgVolN = BASELINE_CFG.avgVolN, atrN = BASELINE_CFG.atrN } = {}) {
  const rows = (bars ?? [])
    .filter((b) => day(b) && (!closedThrough || day(b) <= closedThrough) && Number(b.close) > 0)
    .sort((a, b) => day(a).localeCompare(day(b)));
  const last = rows.at(-1) ?? null;
  const vols = rows.slice(-avgVolN).map((b) => Number(b.volume)).filter((v) => Number.isFinite(v) && v >= 0);
  const avgVol20 = vols.length >= avgVolN ? Math.round(vols.reduce((a, v) => a + v, 0) / vols.length) : null;
  let atr = null;
  if (rows.length >= atrN + 1) {
    const tr = [];
    for (let i = 1; i < rows.length; i++) {
      const h = Number(rows[i].high), l = Number(rows[i].low), pc = Number(rows[i - 1].close);
      tr.push(Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc)));
    }
    atr = tr.slice(0, atrN).reduce((a, v) => a + v, 0) / atrN;
    for (let i = atrN; i < tr.length; i++) atr = (atr * (atrN - 1) + tr[i]) / atrN;
  }
  const atr14Pct = atr != null && last ? Math.round((atr / Number(last.close)) * 1e4) / 100 : null;
  return { asOf: last ? day(last) : null, sessions: rows.length, avgVol20, atr14Pct };
}

/** Mẫu mã dựng đường cong: N mã có giá trị khớp lớn nhất mỗi sàn trong phiên market_daily cuối. */
export function pickCurveSample(rows, perExchange = BASELINE_CFG.samplePerExchange) {
  const by = Object.fromEntries(EXCHANGES.map((e) => [e, []]));
  for (const r of rows ?? []) {
    const ex = exchangeOf(r?.exchange);
    const s = canonicalSymbol(r?.symbol);
    if (!r?.exchange || !by[ex] || !isValidSymbol(s) || isIndexSymbol(s) || !(Number(r.value) > 0)) continue;
    by[ex].push({ symbol: s, value: Number(r.value) });
  }
  return Object.fromEntries(EXCHANGES.map((e) => [e, by[e].sort((a, b) => b.value - a.value).slice(0, perExchange).map((x) => x.symbol)]));
}

/**
 * Hàm thuần: F(m) theo sàn từ nến phút của các mã mẫu, CHỈ phiên có ngày ≤ `closedThrough` (phiên hôm nay đang mở bị bỏ).
 * @param {{ exchange: string, bars: object[] }[]} perTicker
 * @returns {{ HOSE: Curve|null, HNX: Curve|null, UPCOM: Curve|null }}  Curve = { exchange, tickers, f: number[] } (lưới 5 phút, F cuối = 1)
 */
export function exchangeCurves(perTicker, { closedThrough, minDays = BASELINE_CFG.curveMinDays, minTickers = BASELINE_CFG.curveMinTickers } = {}) {
  const curves = [];
  for (const t of perTicker ?? []) {
    const ex = exchangeOf(t?.exchange);
    const bars = (t?.bars ?? []).filter((b) => day(b) && (!closedThrough || day(b) <= closedThrough));
    const c = buildVolumeCurve(bars, ex, { minDays });
    if (c) curves.push(c);
  }
  return Object.fromEntries(EXCHANGES.map((e) => [e, groupCurve(curves, e, minTickers)]));
}

/**
 * Dịch vụ số nền. Chỉ tạo khi FEATURE_WATCHLIST_PULSE bật (runtime.js).
 * Nến phút lấy qua provider SSI FC (getIntradayRange); nến ngày qua store.getBars.
 */
export function createWatchlistBaselineService({ service, now = Date.now, log = console, cfg = BASELINE_CFG }) {
  const store = service.store;
  const closedDate = () => lastCompletedSessionDate(new Date(now()));

  async function buildCurves() {
    const closed = closedDate();
    const provider = service.router?.providers?.ssiFcV2;
    if (!provider?.isConfigured?.() || typeof provider.getIntradayRange !== "function") throw new Error("Chưa cấu hình SSI FC Data cho nến phút.");
    const last = (await store.getMarketDailyDates()).filter((d) => d <= closed).at(-1);
    if (!last) throw new Error("market_daily chưa có phiên nào.");
    const sample = pickCurveSample(await store.getMarketDailyByDate(last), cfg.samplePerExchange);
    const from = tradingDatesBack(closed, cfg.curveSessions)[0];
    const perTicker = [], errors = [];
    for (const [exchange, symbols] of Object.entries(sample)) {
      for (const symbol of symbols) {
        // Tuần tự từng mã để không dồn tải SSI; dựng xong đường cong của mã thì bỏ nến phút (giữ heap thấp).
        try {
          const bars = (await provider.getIntradayRange(symbol, from, closed)).filter((x) => day(x) && day(x) <= closed);
          const c = buildVolumeCurve(bars, exchange, { minDays: cfg.curveMinDays });
          if (c) perTicker.push(c);
        } catch (e) { errors.push(`${symbol}: ${String(e?.message ?? e).slice(0, 80)}`); }
      }
    }
    const curves = Object.fromEntries(EXCHANGES.map((e) => [e, groupCurve(perTicker, e, cfg.curveMinTickers)]));
    const doc = { asOf: closed, grid: CURVE_GRID, sessions: cfg.curveSessions, sessionMinutes: SESSION_MINUTES, curves, sample, errors: errors.slice(0, 20), builtAt: new Date(now()).toISOString() };
    await store.setKv(WATCHLIST_CURVES_KV, doc);
    if (errors.length) log.warn?.(`[watchlist-baseline] ${errors.length} mã lỗi khi dựng đường cong`);
    return { asOf: closed, tickers: perTicker.length, errors: errors.length };
  }

  const latestCurves = async () => (await store.getKv(WATCHLIST_CURVES_KV).catch(() => null))?.value ?? null;

  /** Số nền cho danh sách mã đã kiểm (parseBaselineSymbols). */
  async function baseline(symbols) {
    const closed = closedDate();
    const ttl = Math.max(60_000, Math.min(DAY_MS, Date.parse(`${closed}T00:00:00+07:00`) + 2 * DAY_MS - now())); // tới hết ngày sau phiên đóng
    const from = tradingDatesBack(closed, cfg.dailySessions)[0];
    const exMap = await service.cache.wrap(`wl-baseline:ex:${closed}`, ttl, async () => {
      const last = (await store.getMarketDailyDates()).filter((d) => d <= closed).at(-1);
      return last ? Object.fromEntries((await store.getMarketDailyByDate(last)).filter((r) => r?.symbol && r.exchange).map((r) => [r.symbol, exchangeOf(r.exchange)])) : {};
    });
    const out = {};
    for (const s of symbols) {
      const b = await service.cache.wrap(`wl-baseline:${s}:${closed}`, ttl, async () => dailyBaseline(await store.getBars(s, from, closed), { closedThrough: closed, avgVolN: cfg.avgVolN, atrN: cfg.atrN })).catch(() => null);
      out[s] = { exchange: exMap[s] ?? null, ...(b ?? { asOf: null, sessions: 0, avgVol20: null, atr14Pct: null }) };
    }
    let doc = await latestCurves();
    if (!doc && jobs.buildWatchlistCurves) {
      // Chưa có bản (Gateway vừa bật cờ): dựng một lần ở nền (khoá 10 phút), không bắt người dùng chờ.
      void service.cache.wrap("wl-curves:build", 10 * 60_000, () => jobs.buildWatchlistCurves()).catch(() => null);
    }
    return {
      asOf: closed,
      grid: CURVE_GRID,
      sessionMinutes: SESSION_MINUTES,
      curvesAsOf: doc?.asOf ?? null,
      curves: doc?.curves ?? { HOSE: null, HNX: null, UPCOM: null },
      symbols: out,
      note: "Số nền từ các phiên đã đóng: KL TB20, ATR14% và tỉ phần KL thường có theo phút F(m) của sàn. Không phải khuyến nghị mua bán.",
    };
  }

  const jobs = { buildWatchlistCurves: buildCurves };
  return { jobs, latestCurves, baseline };
}

/**
 * Xử lý route (tách khỏi Express để test): cờ tắt -> 404 disabled; sai / quá 60 mã -> 400; ngược lại 200 kèm số nền.
 * @returns {Promise<{ status: number, body: object, cacheControl?: string }>}
 */
export async function handleBaselineRequest({ features, baselineService, query }) {
  const gate = featureGate(features, "watchlistPulse");
  if (gate) return gate;
  if (!baselineService) return { status: 503, body: { error: "Số nền danh mục chưa sẵn sàng trên Gateway." } };
  let parsed;
  try { parsed = parseBaselineSymbols(query?.symbols); } catch (e) { return { status: 400, body: { error: e.message } }; }
  const body = await baselineService.baseline(parsed.symbols);
  return { status: 200, body: { ...body, invalid: parsed.invalid }, cacheControl: "private, max-age=300" };
}
