// Bộ lọc kỹ thuật độc lập của tab TA VN-Index (CAMSLIM Cup & Handle, Base Breakout, Hợp lưu, SEPA, Mô hình giá Pring) — Screener Engine v2 / S1.
//
// Dữ liệu (S1):
//   - Chuỗi giá ĐIỀU CHỈNH CỘNG DỒN ~3 năm, cùng cơ sở giá với /api/market/ta-series, đọc kho, không gọi SSI
//     (screenerSeries.js). market_daily chỉ có từ 2025-09 và close_adj chỉ phản ánh đợt quyền gần nhất của SSI.
//   - Ngưỡng theo VND: giá ≥ 5.000đ, GTGD bình quân 20 phiên ≥ 1,5 tỷ (áp chung trước khi chạy chiến lược; 24/12/2026 hạ từ 5 tỷ
//     theo quyết định của chủ dự án — T-219. Bằng chứng lịch sử vẫn đo ở mốc đã khoá 5 tỷ, xem EVIDENCE_MIN_AVG_VALUE;
//     các ngưỡng giá/thanh khoản trong preset gốc của chiến lược tính theo đơn vị khác nên đặt về 0).
//   - Quét một lần sau ATC (job scanStrategies) và lưu KV `strategies:<id>`; API đọc KV.

import { mapLimit } from "../util.js";
import { readFeatureFlags } from "../featureFlags.js";

import { CS_ENGINE, buildCsEvidence, buildRsTable, marketContextM, scanCanSlimV2 } from "./canSlimV2.js";
import { buildEvidence, marketContext, scanBaseBreakoutV2 } from "./baseBreakoutV2.js";
import { CONVERGENCE_EVIDENCE_KV, CONVERGENCE_VERSION, convergenceEvidenceFresh, scanConvergenceV2 } from "./convergenceV2.js";
import { SEPA_ENGINE, scanSepa } from "./sepaScan.js";
import { PATTERN_EVIDENCE, PATTERNS_ENGINE, scanPatternUniverse } from "./patternScan.js";
import { IHS_ENGINE, prepareIhs, scanIhs } from "./ihsV1.js";

export const STRATEGY_IDS = Object.freeze(["camslim", "base-breakout", "convergence", "sepa", "patterns"]);
/** Vai đầu vai ngược (IH3): chỉ quét khi công tắc FEATURE_IHS bật — tắt thì danh sách bộ lọc y như main. */
export const IHS_STRATEGY_ID = "ihs";
const ALL_STRATEGY_IDS = Object.freeze([...STRATEGY_IDS, IHS_STRATEGY_ID]);
/** Danh sách bộ lọc theo công tắc (job quét 15:45 + route quét lại). */
export function strategyIdsFor(features) {
  return features?.ihs ? ALL_STRATEGY_IDS : STRATEGY_IDS;
}
/** Số phiên tối thiểu: MA200 + đỉnh 250 phiên của CAMSLIM. */
export const STRATEGY_MIN_BARS = 260;
export const STRATEGY_RANGE = "3y";
export const strategyKvKey = (strategy) => `strategies:${strategy}`;
/** Phiên bản engine của từng bộ lọc — bản lưu KV khác phiên bản (vừa deploy) thì quét lại. */
export const STRATEGY_ENGINE = Object.freeze({ camslim: CS_ENGINE, "base-breakout": "screener-v2/S6", convergence: CONVERGENCE_VERSION, sepa: SEPA_ENGINE, patterns: PATTERNS_ENGINE, ihs: IHS_ENGINE });

const DISCLAIMER = "Bộ lọc kỹ thuật để tham khảo, không phải khuyến nghị đầu tư.";
const LIQUIDITY_SESSIONS = 20;

/** Ngưỡng QUÉT mặc định: GTGD TB20 ≥ 1,5 tỷ (T-219, 24/12/2026; trước đó 5 tỷ). */
export const SCAN_MIN_AVG_VALUE = 1_500_000_000;
/**
 * Ngưỡng của BẰNG CHỨNG lịch sử (Base Breakout S2, CAN SLIM CH-r1 / CH-r2, Hợp lưu v2): giữ 5 tỷ như lúc đăng ký trước.
 * Không đi theo ngưỡng quét: đổi tập mã của một kiểm định đã khoá thì phải là bản đăng ký mới.
 */
export const EVIDENCE_MIN_AVG_VALUE = 5_000_000_000;

export function screenerCriteria(env = process.env) {
  const num = (v, d) => (v !== "" && v != null && Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : d);
  return {
    minPrice: num(env.SCREENER_MIN_PRICE, 5_000),
    minAvgValue20: num(env.SCREENER_MIN_AVG_VALUE, SCAN_MIN_AVG_VALUE),
    evidenceMinAvgValue20: EVIDENCE_MIN_AVG_VALUE,
    range: STRATEGY_RANGE,
    priceBasis: "ADJUSTED_CUMULATIVE",
  };
}


function failure(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

/**
 * Cổng giá + thanh khoản theo VND. Giá phiên cuối của chuỗi điều chỉnh lùi = giá danh nghĩa;
 * GTGD ưu tiên `value` (VND danh nghĩa của sàn), thiếu thì close × volume.
 */
export function liquidityGate(bars, criteria) {
  const last = bars.at(-1);
  const tail = bars.slice(-LIQUIDITY_SESSIONS);
  const values = tail.map((b) => (Number(b.value) > 0 ? Number(b.value) : Number(b.close) * Number(b.volume))).filter(Number.isFinite);
  const avgValue20 = values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
  const price = Number(last?.close) || 0;
  const reason = price < criteria.minPrice ? "LOW_PRICE" : avgValue20 < criteria.minAvgValue20 ? "ILLIQUID" : null;
  return { ok: !reason, reason, price, avgValue20: Math.round(avgValue20) };
}

/** Ngày dữ liệu chung = ngày cuối phổ biến nhất (mã tạm ngừng giao dịch có ngày cuối cũ hơn). */
function commonLastDate(seriesList) {
  const count = new Map();
  for (const s of seriesList) {
    const d = s.bars.at(-1)?.date;
    if (d) count.set(d, (count.get(d) ?? 0) + 1);
  }
  let best = null;
  for (const [d, n] of count) if (!best || n > best[1] || (n === best[1] && d > best[0])) best = [d, n];
  return best?.[0] ?? null;
}

function runStrategy(strategy, bars, ctx) {
  if (strategy === "camslim") {
    const r = scanCanSlimV2(bars, ctx.canslim);
    // CH1: mã v2 không nhận nhưng v1 nhận -> chỉ ghi v1Signals (tín hiệu Elite), không vào danh sách kết quả.
    if (!r.status) return r.v1Status ? { v1Only: r.v1Status } : null;
    return {
      status: r.status, statusLabel: r.statusLabel, grade: r.grade, date: r.date, metrics: r.metrics, components: r.components, plan: r.plan,
      pattern: r.pattern, handle: r.handle, fundamentals: r.fundamentals, v1Status: r.v1Status ?? null,
    };
  }
  if (strategy === "convergence") return scanConvergenceV2(bars, { indexBars: ctx.indexBars, avgValue20: ctx.gate?.avgValue20 });
  const r = scanBaseBreakoutV2(bars, ctx.market);
  return r.status ? { status: r.status, grade: r.grade, date: r.date, metrics: r.metrics, checks: r.checks, components: r.components, plan: r.plan, base: r.base } : null;
}

// CAN SLIM v2: phá vỡ → chờ phá vỡ → sau phá vỡ → vượt pivot thiếu KL → đang hình thành → quá vùng mua / mục tiêu / thất bại.
const CS_RANK = { BREAKOUT: 0, SETUP: 1, POST_BREAKOUT: 2, WEAK_BREAKOUT: 3, FORMING: 4, EXTENDED: 5, TARGET: 6, FAILED: 7 };
function compareResults(strategy, a, b) {
  if (strategy === "camslim") return (CS_RANK[a.status] ?? 9) - (CS_RANK[b.status] ?? 9) || b.metrics.score - a.metrics.score;
  if (strategy === "convergence") return Number(b.status === "READY") - Number(a.status === "READY") || Number(b.side === "buy") - Number(a.side === "buy") || b.metrics.score - a.metrics.score;
  return Number(b.status === "BREAKOUT") - Number(a.status === "BREAKOUT") || b.metrics.score - a.metrics.score;
}

/**
 * Chạy các bộ lọc trên universe với MỘT lần tải dữ liệu.
 * @param service       { store }
 * @param seriesSource  { prepare(symbols) => Promise<loadSeries> } — trong runtime là screenerSeries (chỉ đọc kho)
 * @param loadSeries    hoặc truyền thẳng (symbol) => Promise<{ bars, priceBasis }>
 * @returns {Record<strategy, doc>}
 */
export async function runTechnicalFilters(service, { seriesSource, loadSeries, strategies = STRATEGY_IDS, concurrency = 6, criteria = screenerCriteria(), withEvidence = true, now = Date.now, filtersD1 = readFeatureFlags().filtersD1 } = {}) {
  for (const s of strategies) if (!ALL_STRATEGY_IDS.includes(s)) throw failure(404, `Chiến lược không hợp lệ: ${s}.`);
  if (typeof loadSeries !== "function" && typeof seriesSource?.prepare !== "function") throw failure(503, "Chưa cấu hình nguồn chuỗi giá điều chỉnh.");

  const universe = (await service.store.getKv("scanner:universe"))?.value?.tickers ?? [];
  if (!universe.length) throw failure(503, "Chưa có universe để quét (hãy chạy buildUniverse).");
  loadSeries ??= await seriesSource.prepare(universe.map((item) => item.ticker));

  const skipped = [];
  const loaded = (await mapLimit(universe, concurrency, async (item) => {
    try {
      const series = await loadSeries(item.ticker);
      const bars = (series?.bars ?? []).filter((b) => !b.partial && b.open > 0 && b.high > 0 && b.low > 0 && b.close > 0)
        .map((b) => ({ ...b, high: Math.max(b.high, b.open, b.close), low: Math.min(b.low, b.open, b.close) }));
      return { item, bars, priceBasis: series?.priceBasis ?? "UNKNOWN" };
    } catch (error) {
      skipped.push({ ticker: item.ticker, reason: "LOAD_FAILED", message: error instanceof Error ? error.message : String(error) });
      return null;
    }
  })).filter(Boolean);

  const dataAsOf = commonLastDate(loaded);
  let indexBars = [];
  try { if (typeof loadSeries.index === "function") indexBars = await loadSeries.index(); } catch { /* thiếu VN-Index -> M = null */ }
  const market = marketContext(indexBars);
  // CAN SLIM: BCTC quý (kho market_fundamentals, VCI), RS O'Neil + sức mạnh ngành theo ngày trên toàn universe, M có ngày phân phối.
  let canslim = null, faMap = null;
  if (strategies.includes("camslim") || strategies.includes("sepa")) {
    faMap = typeof service.store.getFundamentals === "function" ? await service.store.getFundamentals(loaded.map((s) => s.item.ticker)) : new Map();
    // P3 (FW-v1): hợp nhất VCI với kho KQKD VNDirect + ngày công bố thật (CafeF / VNDirect) — lỗi kho hợp nhất -> giữ VCI như cũ.
    if (service.fundWarehouse) { try { faMap = service.fundWarehouse.mergeMap(loaded.map((s) => s.item.ticker), faMap, { filtersD1 }); } catch (error) { console.warn(`[fw] hợp nhất lỗi: ${error.message}`); } }
  }
  if (strategies.includes("camslim")) {
    const rsTable = buildRsTable(new Map(loaded.filter((s) => s.bars.length >= 253).map((s) => [s.item.ticker, { bars: s.bars, sector: s.item.sector }])));
    canslim = { faMap, rsTable, market: marketContextM(indexBars), indexBars, ...(filtersD1 ? { beyondZone: true } : {}) };
  }
  if (!dataAsOf) throw failure(503, "Chưa tải được chuỗi giá của mã nào trong universe.");

  const eligible = [];
  const priceBasis = {};
  for (const s of loaded) {
    const { item, bars } = s;
    priceBasis[s.priceBasis] = (priceBasis[s.priceBasis] ?? 0) + 1;
    if (bars.length < STRATEGY_MIN_BARS) { skipped.push({ ticker: item.ticker, reason: "INSUFFICIENT_BARS", bars: bars.length }); continue; }
    if (bars.at(-1).date !== dataAsOf) { skipped.push({ ticker: item.ticker, reason: "STALE", lastDate: bars.at(-1).date }); continue; }
    const gate = liquidityGate(bars, criteria);
    if (!gate.ok) { skipped.push({ ticker: item.ticker, reason: gate.reason, price: gate.price, avgValue20: gate.avgValue20 }); continue; }
    eligible.push({ ...s, gate });
  }

  const generatedAt = new Date(now()).toISOString();
  const out = {};
  for (const strategy of strategies) {
    if (strategy === "sepa") {
      // SEPA chạy trên CẢ universe một lần (RS phân vị, sức khỏe thị trường, tỷ lệ đạt Trend Template) — xem sepaScan.js.
      const sp = scanSepa({ loaded, eligible, indexBars, faMap, dataAsOf });
      out.sepa = {
        strategy, engine: STRATEGY_ENGINE.sepa, ...(withEvidence ? { evidence: sp.evidence } : {}),
        market: { indexAsOf: market.lastDate, up: market.marketUp(dataAsOf), rule: "VN-Index đóng cửa trên EMA21", ribbon: market.ribbon?.(dataAsOf) ?? null, sepa: sp.sepaMarket },
        lists: sp.lists, sectors: sp.sectors, equityRef: sp.equityRef, risk: sp.risk,
        fundamentalsCoverage: { withData: [...faMap.values()].filter((f) => f?.income?.quarters?.length).length, withInventory: [...faMap.values()].filter((f) => f?.balance?.quarters?.some((q) => q.inventory != null)).length },
        generatedAt, dataAsOf, source: "SSI Market Gateway · giá điều chỉnh cộng dồn · BCTC VCI", criteria, priceBasis,
        universeCount: universe.length, scannedCount: eligible.length - sp.errors.length, resultCount: sp.results.length,
        results: sp.results,
        skipped: [...skipped, ...sp.errors.map((e) => ({ ...e, reason: "INVALID_DATA" }))].sort((a, b) => a.ticker.localeCompare(b.ticker)),
        disclaimer: DISCLAIMER,
      };
      continue;
    }
    if (strategy === "patterns") {
      // Pattern Scanner v2 (Pring) — khung ngày + tuần, chỉ bản tóm tắt; chi tiết qua /strategies/patterns/:symbol (patternScan.js).
      const pt = scanPatternUniverse({ eligible });
      out.patterns = {
        strategy, engine: STRATEGY_ENGINE.patterns, ...(withEvidence ? { evidence: PATTERN_EVIDENCE } : {}),
        market: { indexAsOf: market.lastDate, up: market.marketUp(dataAsOf), rule: "VN-Index đóng cửa trên EMA21", ribbon: market.ribbon?.(dataAsOf) ?? null },
        timeframes: ["D", "W"], counts: pt.counts,
        generatedAt, dataAsOf, source: "SSI Market Gateway · giá điều chỉnh cộng dồn", criteria, priceBasis,
        universeCount: universe.length, scannedCount: eligible.length - pt.errors.length, resultCount: pt.results.length,
        results: pt.results,
        skipped: [...skipped, ...pt.errors].sort((a, b) => a.ticker.localeCompare(b.ticker)),
        disclaimer: DISCLAIMER,
      };
      continue;
    }
    if (strategy === IHS_STRATEGY_ID) {
      out.ihs = ihsDoc({ eligible, indexBars, market, dataAsOf, generatedAt, criteria, priceBasis, universeCount: universe.length, skipped, withEvidence });
      continue;
    }
    const results = [];
    const errors = [];
    const v1Signals = {};
    for (const { item, bars, gate, priceBasis: basis } of eligible) {
      try {
        const r = runStrategy(strategy, bars, { market, indexBars, gate, canslim: canslim && { symbol: item.ticker, fa: canslim.faMap.get(item.ticker), rsTable: canslim.rsTable, market: canslim.market, indexBars: canslim.indexBars } });
        if (r?.v1Status) v1Signals[item.ticker] = r.v1Status;
        if (r?.v1Only) v1Signals[item.ticker] = r.v1Only;
        else if (r) {
          results.push({
            ticker: item.ticker, name: item.name ?? null, sector: item.sector ?? null, ...r,
            liquidity: { price: gate.price, avgValue20: gate.avgValue20 }, priceBasis: basis, bars: bars.length,
          });
        }
      } catch (error) {
        errors.push({ ticker: item.ticker, reason: "INVALID_DATA", message: error instanceof Error ? error.message : String(error) });
      }
    }
    results.sort((a, b) => compareResults(strategy, a, b));
    // Bằng chứng lịch sử (S2: Base Breakout) — mọi mã đã tải, cổng thanh khoản áp TẠI từng thời điểm (tránh thiên lệch sống sót).
    // Hợp lưu v2: bằng chứng tính ở job đêm (≈4 phút) và đọc từ KV — không tính trong request.
    const evidence = !withEvidence ? null : strategy === "convergence"
      ? await storedConvergenceEvidence(service.store, now())
      : strategy === "base-breakout"
      ? buildEvidence(loaded.map((s) => s.bars), { minAvgValue20: EVIDENCE_MIN_AVG_VALUE, ctx: market })
      : buildCsEvidence(loaded.map((s) => ({ symbol: s.item.ticker, bars: s.bars, fa: canslim.faMap.get(s.item.ticker) })), { rsTable: canslim.rsTable, market: canslim.market, indexBars: canslim.indexBars, minAvgValue20: EVIDENCE_MIN_AVG_VALUE });
    out[strategy] = {
      strategy,
      engine: STRATEGY_ENGINE[strategy],
      ...(evidence ? { evidence } : {}),
      // CH-r2: bằng chứng RIÊNG của bậc Mở rộng (chỉ lệnh từ cốc không đạt đáy chữ U chuẩn) — không trộn vào CH-r1.
      ...(evidence && strategy === "camslim" ? { evidenceExtended: buildCsEvidence(loaded.map((s) => ({ symbol: s.item.ticker, bars: s.bars, fa: canslim.faMap.get(s.item.ticker) })), { rsTable: canslim.rsTable, market: canslim.market, indexBars: canslim.indexBars, minAvgValue20: EVIDENCE_MIN_AVG_VALUE, cupTier: "extended" }) } : {}),
      market: {
        indexAsOf: market.lastDate, up: market.marketUp(dataAsOf), rule: "VN-Index đóng cửa trên EMA21", ribbon: market.ribbon?.(dataAsOf) ?? null,
        ...(strategy === "camslim" ? { distributionDays: canslim.market.distributionDays(dataAsOf) } : {}),
      },
      // CH1: trạng thái v1 (BREAKOUT / SETUP) theo mã — nguồn của tín hiệu Elite camslim_cup cho tới khi CH-r1 ĐẠT.
      ...(strategy === "camslim" ? { v1Signals, statusCounts: results.reduce((a, r) => ({ ...a, [r.status]: (a[r.status] ?? 0) + 1 }), {}), tierCounts: results.reduce((a, r) => { const k = r.pattern?.cup?.tier ?? "oneil"; return { ...a, [k]: (a[k] ?? 0) + 1 }; }, {}) } : {}),
      ...(strategy === "camslim" ? { fundamentalsCoverage: { withData: [...canslim.faMap.values()].filter((f) => f?.income?.quarters?.length).length, with12Quarters: [...canslim.faMap.values()].filter((f) => (f?.income?.quarters?.length ?? 0) >= 12).length } } : {}),
      generatedAt,
      dataAsOf,
      source: "SSI Market Gateway · giá điều chỉnh cộng dồn",
      criteria,
      priceBasis,
      universeCount: universe.length,
      scannedCount: eligible.length - errors.length,
      resultCount: results.length,
      results,
      skipped: [...skipped, ...errors].sort((a, b) => a.ticker.localeCompare(b.ticker)),
      disclaimer: DISCLAIMER,
    };
  }
  return out;
}

// Vai đầu vai ngược (IH3): thứ tự hiển thị giống CAN SLIM — phá vỡ → chờ phá vỡ → sau phá vỡ → vượt đường cổ chưa qua 3% → …
const IHS_RANK = { BREAKOUT: 0, SETUP: 1, POST_BREAKOUT: 2, WEAK_BREAKOUT: 3, FORMING: 4, EXTENDED: 5, TARGET: 6, FAILED: 7 };
export const IHS_EVIDENCE = Object.freeze({
  label: "Mô tả, chưa kiểm định",
  reason: "IHS-r1 KHÔNG ĐẠT bộ kiểm tra 2022–2024 (16/12/2026, docs/ihs/06): danh mục theo lịch không dương, không hơn mua ngẫu nhiên có ý nghĩa. Chỉ mô tả vĩnh viễn; không vào sổ tín hiệu, không vào Điểm Elite.",
});

/** Quét IHS trên các mã đã qua cổng giá / thanh khoản (cổng này thay G7 của đặc tả khi quét trực tiếp). */
export function ihsDoc({ eligible, indexBars = [], market, dataAsOf, generatedAt, criteria, priceBasis, universeCount, skipped = [], withEvidence = true }) {
  const results = [];
  const errors = [];
  for (const { item, bars, gate, priceBasis: basis } of eligible) {
    try {
      const S = prepareIhs(bars, indexBars);
      const r = scanIhs(S, S.n - 1);
      if (!r) continue;
      const g = r.ihs;
      results.push({
        ticker: item.ticker, name: item.name ?? null, sector: item.sector ?? null,
        status: r.status, statusLabel: g.statusLabel, date: S.date[S.n - 1], kind: g.kind, variant: g.variant,
        metrics: { score: g.std ?? 0, std: g.std, close: S.C[S.n - 1], neck: g.neck, trigger: g.trigger, headDepthPct: g.headDepthPct, patternBars: g.patternBars, volRatio: g.breakout?.volRatio ?? null },
        ihs: g,
        liquidity: { price: gate.price, avgValue20: gate.avgValue20 }, priceBasis: basis, bars: bars.length,
      });
    } catch (error) {
      errors.push({ ticker: item.ticker, reason: "INVALID_DATA", message: error instanceof Error ? error.message : String(error) });
    }
  }
  results.sort((a, b) => (IHS_RANK[a.status] ?? 9) - (IHS_RANK[b.status] ?? 9) || (b.metrics.std ?? 0) - (a.metrics.std ?? 0) || a.ticker.localeCompare(b.ticker));
  return {
    strategy: IHS_STRATEGY_ID, engine: IHS_ENGINE, ...(withEvidence ? { evidence: IHS_EVIDENCE } : {}),
    market: market ? { indexAsOf: market.lastDate, up: market.marketUp(dataAsOf), rule: "VN-Index đóng cửa trên EMA21", ribbon: market.ribbon?.(dataAsOf) ?? null } : null,
    statusCounts: results.reduce((a, r) => ({ ...a, [r.status]: (a[r.status] ?? 0) + 1 }), {}),
    kindCounts: results.reduce((a, r) => ({ ...a, [r.kind]: (a[r.kind] ?? 0) + 1 }), {}),
    generatedAt, dataAsOf, source: "SSI Market Gateway · giá điều chỉnh cộng dồn", criteria, priceBasis,
    universeCount, scannedCount: eligible.length - errors.length, resultCount: results.length,
    results,
    skipped: [...skipped, ...errors].sort((a, b) => a.ticker.localeCompare(b.ticker)),
    disclaimer: DISCLAIMER,
  };
}

async function storedConvergenceEvidence(store, nowMs) {
  const stored = (await store.getKv(CONVERGENCE_EVIDENCE_KV))?.value ?? null;
  if (convergenceEvidenceFresh(stored, nowMs)) return { ...stored.evidence, computedAt: stored.computedAt };
  return { label: "PENDING", reason: "Bằng chứng lịch sử đang chờ job đêm tính (≈4 phút; tính lại khi đổi engine hoặc sau 7 ngày).", all: { n: 0 } };
}

export async function runTechnicalFilter(service, strategy, options = {}) {
  if (!ALL_STRATEGY_IDS.includes(strategy)) throw failure(404, `Chiến lược không hợp lệ: ${strategy}.`);
  return (await runTechnicalFilters(service, { ...options, strategies: [strategy] }))[strategy];
}
