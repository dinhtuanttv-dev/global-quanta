// FILE SINH TỰ ĐỘNG — KHÔNG SỬA TAY. Nguồn: backend/qms-src (quant-macro-scanner 484bf38), 18 route. Tạo lại: node backend/scripts/bundle-qms-routes.mjs (từ global-quanta).
import { createRequire as __qmsCreateRequire } from "node:module"; const require = __qmsCreateRequire(import.meta.url);

// backend/qms-src/_shim/next-server.js
var NextResponse = class _NextResponse extends Response {
  static json(body, init) {
    return Object.setPrototypeOf(Response.json(body, init), _NextResponse.prototype);
  }
  static redirect(url, status = 307) {
    return Object.setPrototypeOf(Response.redirect(String(url), status), _NextResponse.prototype);
  }
  static next() {
    return new _NextResponse(null, { status: 200 });
  }
};

// backend/qms-src/lib/domestic-events/domestic-events-data.ts
var DOMESTIC_EVENTS = [
  {
    id: "ftse-russell-upgrade-2026",
    tag: "NANG_HANG_THI_TRUONG",
    title: "FTSE Russell nang hang Viet Nam len Thi truong moi noi thu cap",
    stages: [
      { label: "Dua vao watchlist (2018)", date: "2018-09-01" },
      { label: "Xac nhan nang hang", date: "2026-04-07" },
      { label: "Danh gia bo sung (thang 3)", date: "2026-03-01" },
      { label: "Chinh thuc hieu luc", date: "2026-09-21" }
    ],
    activeStageIndex: 3,
    effectiveDate: "2026-09-21",
    sourceUrl: "https://www.lseg.com/en/media-centre/press-releases/ftse-russell/2026/ftse-russell-announces-results-march-2026-semi-annual-country-classification-review-equities-fixed-income",
    sourceName: "LSEG (cong ty me FTSE Russell) - Thong cao bao chi chinh thuc",
    note: "Du bao dong von thu dong ~1.5 ty USD, chia lam 4 dot tu 9/2026 den 9/2027. Danh sach ma co phieu cu the duoc dua vao chi so se do chinh FTSE Russell cong bo gan ngay hieu luc - KHONG du doan truoc de tranh sai lech."
  }
];
function getDomesticEventsWithCountdown(now = /* @__PURE__ */ new Date()) {
  return DOMESTIC_EVENTS.map((ev) => {
    const effective = /* @__PURE__ */ new Date(ev.effectiveDate + "T00:00:00Z");
    const daysUntil = Math.round((effective.getTime() - now.getTime()) / (1e3 * 60 * 60 * 24));
    return { ...ev, daysUntil, isPast: daysUntil < 0 };
  });
}

// backend/qms-src/app/api/catalysts/domestic-events/route.ts
async function GET() {
  try {
    const events = getDomesticEventsWithCountdown();
    return NextResponse.json({ events });
  } catch (err) {
    console.error("[api/catalysts/domestic-events] Loi:", err);
    return NextResponse.json({ error: "Khong doc duoc su kien trong nuoc." }, { status: 500 });
  }
}

// backend/qms-src/lib/market-data/ssi-gateway-adapter.ts
var MARKET_GATEWAY_URL = (process.env.MARKET_GATEWAY_URL || "https://gateway-production-1da0.up.railway.app").replace(/\/+$/, "");
async function fetchSsiNominalHistory(ticker, years = 5, { timeoutMs = 45e3, fetchImpl = fetch } = {}) {
  const url = `${MARKET_GATEWAY_URL}/api/market/ohlcv/nominal-history?ticker=${encodeURIComponent(ticker)}&years=${years}`;
  try {
    const res = await fetchImpl(url, { cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
    const body = await res.json().catch(() => null);
    if (!res.ok) return { success: false, data: null, referenceAdjustments: [], error: `Gateway HTTP ${res.status}: ${body?.error ?? "kh\xF4ng r\xF5"}` };
    const data = (Array.isArray(body?.bars) ? body.bars : []).filter((b) => typeof b?.date === "string" && typeof b?.close === "number" && b.close > 0).map((b) => ({ date: b.date, close: b.close, ref: b.ref ?? null, volume: b.volume ?? null }));
    const referenceAdjustments = (Array.isArray(body?.referenceAdjustments) ? body.referenceAdjustments : []).filter((e) => typeof e?.date === "string" && typeof e?.factor === "number").map((e) => ({ date: e.date, factor: e.factor }));
    return {
      success: data.length > 0,
      data,
      referenceAdjustments,
      source: body?.provenance?.source ?? null,
      refresh: body?.provenance?.refresh ?? null,
      error: data.length ? void 0 : "Gateway tr\u1EA3 chu\u1ED7i r\u1ED7ng"
    };
  } catch (e) {
    return { success: false, data: null, referenceAdjustments: [], error: e instanceof Error ? e.message : String(e) };
  }
}

// backend/qms-src/lib/http/cdnCache.ts
function withCdnCache(handler, seconds, staleSeconds = 86400) {
  return async (...args) => {
    const res = await handler(...args);
    try {
      if (res.ok && !res.headers.get("Cache-Control")?.includes("s-maxage") && !res.headers.has("Vercel-CDN-Cache-Control")) {
        res.headers.set("Vercel-CDN-Cache-Control", `public, s-maxage=${seconds}, stale-while-revalidate=${staleSeconds}`);
      }
    } catch {
    }
    return res;
  };
}

// backend/qms-src/app/api/catalysts/latest/route.ts
async function getUncached() {
  try {
    const res = await fetch(`${MARKET_GATEWAY_URL}/api/catalysts/latest`, { cache: "no-store", signal: AbortSignal.timeout(15e3) });
    return NextResponse.json(await res.json(), { status: res.status });
  } catch (err) {
    console.error("[api/catalysts/latest] Gateway loi:", err);
    return NextResponse.json({ error: "Dich vu du lieu tam thoi gian doan - vui long thu lai sau it phut.", transient: true }, { status: 503 });
  }
}
var GET2 = withCdnCache(getUncached, 900);

// backend/qms-src/lib/cotuc/store/gateway-store.ts
var CotucStoreError = class extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
    this.name = "CotucStoreError";
  }
};
var TIMEOUT_MS = 2e4;
var storeBase = () => (process.env.COTUC_STORE_URL || MARKET_GATEWAY_URL).replace(/\/+$/, "");
function headers() {
  const secret = process.env.CRON_SECRET;
  if (!secret) throw new CotucStoreError("Thi\u1EBFu CRON_SECRET \u0111\u1EC3 truy c\u1EADp kho C\u1ED5 t\u1EE9c tr\xEAn Gateway.", null);
  return { authorization: `Bearer ${secret}`, accept: "application/json" };
}
async function call(path, init = {}) {
  let res;
  try {
    res = await fetch(`${storeBase()}/api/cotuc-store${path}`, { ...init, headers: { ...headers(), ...init.headers ?? {} }, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    throw new CotucStoreError(`Kho C\u1ED5 t\u1EE9c (Gateway) kh\xF4ng ph\u1EA3n h\u1ED3i: ${e instanceof Error ? e.message : String(e)}`, null);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) throw new CotucStoreError(`Kho C\u1ED5 t\u1EE9c (Gateway) ${res.status}: ${body?.error ?? "ph\u1EA3n h\u1ED3i r\u1ED7ng"}`, res.status);
  return body;
}
async function storeList(table, opts = {}) {
  const q = new URLSearchParams();
  if (opts.tickers) {
    if (!opts.tickers.length) return [];
    q.set("tickers", opts.tickers.join(","));
  }
  if (opts.keys) {
    if (!opts.keys.length) return [];
    q.set("keys", opts.keys.join(","));
  }
  if (opts.fields?.length) q.set("fields", opts.fields.join(","));
  const qs = q.toString();
  const body = await call(`/${table}${qs ? `?${qs}` : ""}`);
  return body.rows;
}
var asDate = (v) => v == null ? null : v instanceof Date ? v : new Date(String(v));
function withDates(row, cols) {
  const out = { ...row };
  for (const c of cols) if (c in out) out[c] = asDate(out[c]);
  return out;
}
function cotucErrorCode(e) {
  const msg = e instanceof Error ? `${e.message} ${String(e.cause ?? "")}` : String(e);
  if (e instanceof CotucStoreError || e?.name === "CotucStoreError") return "STORE_UNAVAILABLE";
  if (/53000|exceeded the quota/i.test(msg)) return "DB_QUOTA";
  return "INTERNAL";
}

// backend/qms-src/lib/cotuc/timing-v3/seasonality/seasonality-read.ts
var TICKER_RE = /^[A-Z0-9]{3,10}$/;
function parseTickerQuarter(req, needQuarter) {
  const { searchParams } = new URL(req.url);
  const ticker = (searchParams.get("ticker") ?? "").trim().toUpperCase();
  if (!TICKER_RE.test(ticker)) return NextResponse.json({ error: "M\xE3 kh\xF4ng h\u1EE3p l\u1EC7." }, { status: 400 });
  if (!needQuarter) return { ticker, quarter: null };
  const q = Number(searchParams.get("quarter"));
  if (![1, 2, 3, 4].includes(q)) return NextResponse.json({ error: "Qu\xFD ph\u1EA3i l\xE0 1..4." }, { status: 400 });
  return { ticker, quarter: q };
}
async function readCache(ticker) {
  const [row] = await storeList("season", { tickers: [ticker] });
  return row ? withDates(row, ["collectedAt", "finalizedAt"]) : null;
}
var notFound = (detail) => NextResponse.json({ error: "Ch\u01B0a c\xF3 d\u1EEF li\u1EC7u m\xF9a v\u1EE5 KQKD.", detail }, { status: 404 });
var CACHE_HEADERS = { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600" };

// backend/qms-src/app/api/cotuc/annual-earnings-calendar/route.ts
async function getUncached2(req) {
  const p = parseTickerQuarter(req, false);
  if (p instanceof NextResponse) return p;
  try {
    const row = await readCache(p.ticker);
    if (!row?.calendar) return notFound(row ? "M\xE3 \u0111\xE3 thu th\u1EADp nh\u01B0ng ch\u01B0a ch\u1EA1y pha finalize." : "M\xE3 ch\u01B0a c\xF3 trong danh m\u1EE5c qu\xE9t m\xF9a v\u1EE5.");
    return NextResponse.json(row.calendar, { headers: CACHE_HEADERS });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
var GET3 = withCdnCache(getUncached2, 300);

// backend/qms-src/lib/market-data/yahoo-finance-adapter.ts
var YAHOO_BASE_URL = "https://query1.finance.yahoo.com/v8/finance/chart";
function toYahooSymbol(ticker) {
  const normalized = ticker.trim().toUpperCase();
  if (normalized === "VNINDEX" || normalized === "VN-INDEX") return "^VNINDEX.VN";
  if (ticker.startsWith("^") || ticker.includes(".")) return ticker;
  return `${ticker}.VN`;
}
async function fetchOhlcvHistory(ticker, range = "3mo") {
  try {
    const symbol = toYahooSymbol(ticker);
    const url = `${YAHOO_BASE_URL}/${encodeURIComponent(symbol)}?range=${range}&interval=1d`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 1e4);
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        Accept: "application/json"
      },
      cache: "no-store",
      signal: controller.signal
    }).finally(() => clearTimeout(timeoutId));
    if (!res.ok) {
      return { success: false, data: null, error: `Yahoo Finance tra ve HTTP ${res.status} cho ma ${symbol}` };
    }
    const json = await res.json();
    const result = json?.chart?.result?.[0];
    if (!result || !Array.isArray(result.timestamp)) {
      const errMsg = json?.chart?.error?.description ?? "Khong nhan duoc du lieu hop le tu Yahoo Finance";
      return { success: false, data: null, error: `${errMsg} (ma: ${symbol})` };
    }
    const timestamps = result.timestamp;
    const quote = result.indicators?.quote?.[0];
    const adjcloseArr = result.indicators?.adjclose?.[0]?.adjclose;
    if (!quote) {
      return { success: false, data: null, error: "Thieu truong indicators.quote trong response Yahoo" };
    }
    const bars = timestamps.map((t, i) => ({
      date: new Date(t * 1e3).toISOString().slice(0, 10),
      open: quote.open?.[i],
      high: quote.high?.[i],
      low: quote.low?.[i],
      close: quote.close?.[i],
      volume: quote.volume?.[i],
      adjClose: adjcloseArr?.[i] ?? quote.close?.[i]
      // fallback ve close neu Yahoo thieu adjclose
    })).filter((bar) => bar.close !== null && bar.close !== void 0 && !Number.isNaN(bar.close));
    return { success: true, data: bars };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === "AbortError";
    return {
      success: false,
      data: null,
      error: isTimeout ? "Yahoo Finance khong phan hoi trong 10s (timeout)" : err instanceof Error ? err.message : String(err)
    };
  }
}
async function fetchQuote(ticker) {
  try {
    const symbol = toYahooSymbol(ticker);
    const url = `${YAHOO_BASE_URL}/${encodeURIComponent(symbol)}?interval=1d&range=1d`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        Accept: "application/json"
      },
      cache: "no-store"
    });
    if (!res.ok) {
      return { price: null, change: null, changePct: null, previousClose: null, error: `HTTP ${res.status}` };
    }
    const json = await res.json();
    const meta = json?.chart?.result?.[0]?.meta;
    if (!meta) {
      return { price: null, change: null, changePct: null, previousClose: null, error: "Khong co du lieu" };
    }
    const price = meta.regularMarketPrice ?? null;
    const previousClose = meta.previousClose ?? meta.chartPreviousClose ?? null;
    const change = price !== null && previousClose !== null ? price - previousClose : null;
    const changePct = change !== null && previousClose ? change / previousClose * 100 : null;
    return { price, change, changePct, previousClose };
  } catch (err) {
    return { price: null, change: null, changePct: null, previousClose: null, error: err instanceof Error ? err.message : String(err) };
  }
}
async function fetchQuoteBatch(tickers) {
  const result = {};
  const BATCH_SIZE2 = 15;
  for (let i = 0; i < tickers.length; i += BATCH_SIZE2) {
    const batch = tickers.slice(i, i + BATCH_SIZE2);
    const batchResults = await Promise.all(batch.map((t) => fetchQuote(t)));
    batch.forEach((ticker, idx) => {
      result[ticker] = batchResults[idx];
    });
  }
  return result;
}

// backend/qms-src/lib/market-data/vndirect-adapter.ts
var VND_BASE_URL = "https://dchart-api.vndirect.com.vn/dchart/history";
async function fetchIndexOhlcvHistory(symbol, days = 90) {
  try {
    const to = Math.floor(Date.now() / 1e3);
    const from = to - days * 24 * 60 * 60;
    const url = `${VND_BASE_URL}?resource=stock&symbol=${encodeURIComponent(symbol)}&resolution=D&from=${from}&to=${to}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 1e4);
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
      cache: "no-store",
      signal: controller.signal
    }).finally(() => clearTimeout(timeoutId));
    if (!res.ok) {
      return { success: false, data: null, error: `VNDirect dchart tra ve HTTP ${res.status} cho ma ${symbol}` };
    }
    const json = await res.json();
    if (json?.s !== "ok" || !Array.isArray(json?.t) || json.t.length === 0) {
      return { success: false, data: null, error: `VNDirect dchart khong co du lieu hop le cho ma ${symbol}` };
    }
    const bars = json.t.map((ts, i) => ({
      date: new Date(ts * 1e3).toISOString().slice(0, 10),
      open: json.o[i],
      high: json.h[i],
      low: json.l[i],
      close: json.c[i],
      volume: json.v[i]
    }));
    return { success: true, data: bars };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === "AbortError";
    return {
      success: false,
      data: null,
      error: isTimeout ? "VNDirect dchart khong phan hoi trong 10s (timeout)" : err instanceof Error ? err.message : String(err)
    };
  }
}

// backend/qms-src/lib/cotuc/vndirect-finfo-adapter.ts
var BASE = "https://api-finfo.vndirect.com.vn/v4";
var UA = "Mozilla/5.0 (compatible; GlobalQuanta/1.0)";
var ITEM_REVENUE = 21001;
var ITEM_NPAT_PARENT = 23e3;
async function getJson(url, fetchImpl, timeoutMs = 15e3) {
  const res = await fetchImpl(url, { headers: { "user-agent": UA, accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`VNDirect HTTP ${res.status}`);
  return res.json();
}
function parseVndEvents(rows) {
  const day = (s) => s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
  const cash = /* @__PURE__ */ new Map();
  const shares = /* @__PURE__ */ new Map();
  const meetings = /* @__PURE__ */ new Set();
  for (const e of rows) {
    if (e.locale && e.locale !== "VN") continue;
    const d = day(e.effectiveDate);
    if (!d) continue;
    if (e.type === "DIVIDEND" && typeof e.dividend === "number" && e.dividend > 0) {
      const k = `${d}`;
      const prev = cash.get(k);
      cash.set(k, { exDate: d, valuePerShare: (prev?.valuePerShare ?? 0) + e.dividend, note: e.note ?? null });
    } else if ((e.type === "STOCKDIV" || e.type === "KINDDIV") && typeof e.ratio === "number" && e.ratio > 0) {
      const k = `${d}:${e.type}`;
      shares.set(k, { exDate: d, ratio: e.ratio / 100, kind: e.type, note: e.note ?? null });
    } else if (e.type === "MEETING") {
      meetings.add(d);
    }
  }
  const byDate = (a, b) => a.exDate.localeCompare(b.exDate);
  return { cash: [...cash.values()].sort(byDate), shares: [...shares.values()].sort(byDate), meetings: [...meetings].sort() };
}
async function fetchVndCorporateActions(ticker, { fetchImpl = fetch } = {}) {
  try {
    const url = `${BASE}/events?q=code:${encodeURIComponent(ticker)}~locale:VN~group:investorRight~type:DIVIDEND,STOCKDIV,KINDDIV,MEETING&sort=effectiveDate:desc&size=500`;
    const json = await getJson(url, fetchImpl);
    return { ok: true, ...parseVndEvents(json.data ?? []) };
  } catch (e) {
    return { ok: false, cash: [], shares: [], meetings: [], error: e instanceof Error ? e.message : String(e) };
  }
}
function parseVndStatements(rows) {
  const by = /* @__PURE__ */ new Map();
  for (const r of rows) {
    if (r.reportType && r.reportType !== "QUARTER") continue;
    const fd = r.fiscalDate?.slice(0, 10);
    if (!fd || !/^\d{4}-\d{2}-\d{2}$/.test(fd)) continue;
    const month = Number(fd.slice(5, 7));
    if (![3, 6, 9, 12].includes(month)) continue;
    const q = by.get(fd) ?? { year: Number(fd.slice(0, 4)), quarter: month / 3, fiscalDate: fd, announceDate: null, revenue: null, netProfit: null };
    const created = r.createdDate?.slice(0, 10) ?? null;
    const lag = created ? (Date.parse(created) - Date.parse(fd)) / 864e5 : NaN;
    if (created && lag >= 1 && lag <= 120 && (!q.announceDate || created < q.announceDate)) q.announceDate = created;
    if (r.itemCode === ITEM_REVENUE && typeof r.numericValue === "number") q.revenue = r.numericValue;
    if (r.itemCode === ITEM_NPAT_PARENT && typeof r.numericValue === "number") q.netProfit = r.numericValue;
    by.set(fd, q);
  }
  return [...by.values()].sort((a, b) => b.fiscalDate.localeCompare(a.fiscalDate));
}
async function fetchVndQuarterlyFinancials(ticker, { fetchImpl = fetch } = {}) {
  try {
    const url = `${BASE}/financial_statements?q=code:${encodeURIComponent(ticker)}~reportType:QUARTER~itemCode:${ITEM_REVENUE},${ITEM_NPAT_PARENT}&size=200&sort=fiscalDate:desc`;
    const json = await getJson(url, fetchImpl);
    const quarters = parseVndStatements(json.data ?? []);
    return { available: quarters.length > 0, quarters, error: quarters.length ? void 0 : "VNDirect kh\xF4ng c\xF3 BCTC qu\xFD" };
  } catch (e) {
    return { available: false, quarters: [], error: e instanceof Error ? e.message : String(e) };
  }
}
function vndEventsToVciShape(rows) {
  const day = (s) => s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const e of rows) {
    if (e.locale && e.locale !== "VN") continue;
    const eff = day(e.effectiveDate);
    if (!eff) continue;
    const key = `${e.type}:${eff}:${e.dividend ?? ""}:${e.ratio ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const base = { publicDate: day(e.disclosureDate), recordDate: null, listingDate: null, source: "VNDIRECT" };
    if (e.type === "DIVIDEND" && typeof e.dividend === "number" && e.dividend > 0) {
      out.push({
        ...base,
        eventCode: "DIV",
        exrightDate: eff,
        issueDate: null,
        payoutDate: day(e.actualDate),
        eventTitleVi: e.note || `C\u1ED5 t\u1EE9c b\u1EB1ng ti\u1EC1n ${e.dividend.toLocaleString("vi-VN")} \u0111/cp`,
        valuePerShare: e.dividend,
        exerciseRatio: null
      });
    } else if ((e.type === "STOCKDIV" || e.type === "KINDDIV") && typeof e.ratio === "number" && e.ratio > 0) {
      const title = e.type === "STOCKDIV" ? "C\u1ED5 t\u1EE9c b\u1EB1ng c\u1ED5 phi\u1EBFu" : "C\u1ED5 phi\u1EBFu th\u01B0\u1EDFng";
      out.push({
        ...base,
        eventCode: "ISS",
        exrightDate: eff,
        issueDate: null,
        payoutDate: null,
        eventTitleVi: `${title}${e.note ? ` \u2014 ${e.note}` : ""}`,
        valuePerShare: null,
        exerciseRatio: e.ratio / 100
      });
    } else if (e.type === "MEETING") {
      out.push({
        ...base,
        eventCode: "AGME",
        exrightDate: null,
        issueDate: eff,
        payoutDate: null,
        eventTitleVi: e.note || e.typeDesc || "H\u1ECDp \u0110H\u0110C\u0110",
        valuePerShare: null,
        exerciseRatio: null
      });
    }
  }
  return out;
}
async function fetchVndEventsVciShape(ticker, from, to, { fetchImpl = fetch } = {}) {
  try {
    const q = `code:${encodeURIComponent(ticker)}~locale:VN~group:investorRight~type:DIVIDEND,STOCKDIV,KINDDIV,MEETING~effectiveDate:gte:${from}~effectiveDate:lte:${to}`;
    const json = await getJson(`${BASE}/events?q=${q}&sort=effectiveDate:desc&size=300`, fetchImpl);
    return { ok: true, events: vndEventsToVciShape(json.data ?? []) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
async function fetchVndEventsVciShapeBulk(tickers, from, to, { fetchImpl = fetch } = {}) {
  const byTicker = new Map(tickers.map((t) => [t, []]));
  try {
    for (let i = 0; i < tickers.length; i += 100) {
      const codes = tickers.slice(i, i + 100).map(encodeURIComponent).join(",");
      const q = `code:${codes}~locale:VN~group:investorRight~type:DIVIDEND,STOCKDIV,KINDDIV,MEETING~effectiveDate:gte:${from}~effectiveDate:lte:${to}`;
      const json = await getJson(`${BASE}/events?q=${q}&sort=effectiveDate:desc&size=10000`, fetchImpl, 3e4);
      const rows = json.data ?? [];
      const grouped = /* @__PURE__ */ new Map();
      for (const r of rows) {
        const c = r.code?.toUpperCase();
        if (c && byTicker.has(c)) grouped.set(c, [...grouped.get(c) ?? [], r]);
      }
      for (const [c, list] of grouped) byTicker.set(c, vndEventsToVciShape(list));
    }
    return { ok: true, byTicker };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

// backend/qms-src/lib/cotuc/vci-events-adapter.ts
var IQ_BASE_URL = "https://iq.vietcap.com.vn/api/iq-insight-service";
function toDateOnly(value) {
  if (!value || typeof value !== "string") return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}
function sortEventsByRelevance(events) {
  const todayStr = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const upcoming = events.filter((e) => e.exerciseDate !== null && e.exerciseDate >= todayStr).sort((a, b) => a.exerciseDate.localeCompare(b.exerciseDate));
  const past = events.filter((e) => e.exerciseDate !== null && e.exerciseDate < todayStr).sort((a, b) => b.exerciseDate.localeCompare(a.exerciseDate));
  const noDate = events.filter((e) => e.exerciseDate === null);
  return [...upcoming, ...past, ...noDate];
}
function toResult(ticker, rawEvents, source) {
  const events = rawEvents.map((e) => ({
    eventCode: e.eventCode ?? "",
    publicDate: toDateOnly(e.publicDate),
    exerciseDate: toDateOnly(e.exrightDate ?? e.issueDate ?? null),
    eventTitle: e.eventTitleVi ?? e.eventTitleEn ?? null,
    ratio: e.exerciseRatio !== void 0 && e.exerciseRatio !== null ? String(e.exerciseRatio) : null,
    settlementDate: toDateOnly(e.payoutDate ?? e.listingDate ?? null)
  }));
  return {
    ticker,
    available: true,
    source,
    exDividendEvents: sortEventsByRelevance(events.filter((e) => e.eventCode === "DIV")),
    agmEvents: sortEventsByRelevance(events.filter((e) => ["AGME", "AGMR", "EGME"].includes(e.eventCode))),
    rawEvents
  };
}
async function fetchDividendEvents(ticker, monthsBack = 60, monthsForward = 6) {
  const now = /* @__PURE__ */ new Date();
  const fromD = new Date(now);
  fromD.setMonth(fromD.getMonth() - monthsBack);
  const toD = new Date(now);
  toD.setMonth(toD.getMonth() + monthsForward);
  const vnd = await fetchVndEventsVciShape(ticker, fromD.toISOString().slice(0, 10), toD.toISOString().slice(0, 10));
  if (vnd.ok) return toResult(ticker, vnd.events, "VNDIRECT");
  const vci = await fetchDividendEventsVci(ticker, monthsBack, monthsForward);
  return vci.available ? vci : { ...vci, error: `VNDirect: ${vnd.error}; ${vci.error ?? ""}` };
}
async function fetchDividendEventsVci(ticker, monthsBack, monthsForward) {
  try {
    const now = /* @__PURE__ */ new Date();
    const from = new Date(now);
    from.setMonth(from.getMonth() - monthsBack);
    const to = new Date(now);
    to.setMonth(to.getMonth() + monthsForward);
    const fromStr = from.toISOString().slice(0, 10).replace(/-/g, "");
    const toStr = to.toISOString().slice(0, 10).replace(/-/g, "");
    const url = `${IQ_BASE_URL}/v1/events?ticker=${ticker}&fromDate=${fromStr}&toDate=${toStr}&eventCode=DIV,ISS,AGME,AGMR,EGME&page=0&size=100`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", Accept: "application/json" },
      cache: "no-store"
    });
    if (!res.ok) {
      return { ticker, available: false, exDividendEvents: [], agmEvents: [], rawEvents: [], error: `VCI HTTP ${res.status}` };
    }
    const json = await res.json();
    if (json?.successful !== true) {
      const reason = json?.exception ?? json?.msg ?? "Kh\xF4ng r\xF5 nguy\xEAn nh\xE2n";
      return { ticker, available: false, exDividendEvents: [], agmEvents: [], rawEvents: [], error: `VCI b\xE1o l\u1ED7i: ${String(reason).slice(0, 150)}` };
    }
    const rawEvents = json?.data?.content ?? (Array.isArray(json?.data) ? json.data : []);
    return toResult(ticker, rawEvents, "VCI");
  } catch (err) {
    return { ticker, available: false, exDividendEvents: [], agmEvents: [], rawEvents: [], error: err instanceof Error ? err.message : String(err) };
  }
}
async function fetchDividendEventsBatch(tickers, concurrency = 8) {
  const now = /* @__PURE__ */ new Date();
  const fromD = new Date(now);
  fromD.setMonth(fromD.getMonth() - 60);
  const toD = new Date(now);
  toD.setMonth(toD.getMonth() + 6);
  const bulk = await fetchVndEventsVciShapeBulk(tickers, fromD.toISOString().slice(0, 10), toD.toISOString().slice(0, 10));
  if (bulk.ok) return tickers.map((t) => toResult(t, bulk.byTicker.get(t) ?? [], "VNDIRECT"));
  const results = new Array(tickers.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, tickers.length) }, async () => {
    while (next < tickers.length) {
      const i = next++;
      try {
        results[i] = { status: "fulfilled", value: await fetchDividendEvents(tickers[i]) };
      } catch (reason) {
        results[i] = { status: "rejected", reason };
      }
    }
  }));
  return results.map(
    (r, i) => r.status === "fulfilled" ? r.value : { ticker: tickers[i], available: false, exDividendEvents: [], agmEvents: [], rawEvents: [], error: "Promise rejected" }
  );
}

// backend/qms-src/lib/cotuc/dividend-lifecycle.ts
function classifyIssEvent(eventTitleVi) {
  const t = eventTitleVi.toLowerCase();
  if (t.includes("c\u1ED5 t\u1EE9c b\u1EB1ng c\u1ED5 phi\u1EBFu")) return "STOCK_DIVIDEND";
  if (t.includes("cbcnv")) return "ESOP";
  if (t.includes("c\u1ED5 phi\u1EBFu th\u01B0\u1EDFng")) return "BONUS_ISSUE";
  return "BONUS_ISSUE";
}
function buildLifecycleEvents(ticker, rawEvents) {
  const agmEvents = rawEvents.filter((e) => ["AGME", "AGMR", "EGME"].includes(e.eventCode));
  function findNearestAgmBefore(publicDate) {
    if (!publicDate) return null;
    const targetTime = new Date(publicDate).getTime();
    const SIX_MONTHS_MS = 183 * 24 * 60 * 60 * 1e3;
    let best = null;
    for (const agm of agmEvents) {
      const agmDateStr = agm.issueDate ?? agm.exrightDate ?? null;
      if (!agmDateStr) continue;
      const agmTime = new Date(agmDateStr).getTime();
      const diff = targetTime - agmTime;
      if (diff >= 0 && diff <= SIX_MONTHS_MS) {
        if (!best || diff < best.diff) best = { date: agmDateStr, diff };
      }
    }
    return best?.date ?? null;
  }
  const divAndIssEvents = rawEvents.filter((e) => e.eventCode === "DIV" || e.eventCode === "ISS");
  return divAndIssEvents.map((e) => {
    const eventType = e.eventCode === "DIV" ? "CASH" : classifyIssEvent(e.eventTitleVi ?? "");
    const publicDate = e.publicDate ?? null;
    const settlementDate = e.payoutDate ?? e.listingDate ?? null;
    return {
      ticker,
      eventType,
      eventTitleVi: e.eventTitleVi ?? "",
      publicDate,
      agmDate: findNearestAgmBefore(publicDate),
      exrightDate: e.exrightDate ?? null,
      recordDate: e.recordDate ?? null,
      settlementDate,
      valuePerShare: eventType === "CASH" ? e.valuePerShare ?? null : null,
      exerciseRatio: eventType !== "CASH" ? e.exerciseRatio ?? null : null
    };
  });
}

// backend/qms-src/lib/cotuc/timing-v3/date-utils.ts
function toDayNumber(iso) {
  if (!iso) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const t = Date.UTC(y, mo - 1, d);
  const dt = new Date(t);
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return t / 864e5;
}
function dayNumberToIso(dayNumber) {
  return new Date(dayNumber * 864e5).toISOString().slice(0, 10);
}
function makeTradingCalendarFromPrices(priceDates) {
  const set = /* @__PURE__ */ new Set();
  for (const d of priceDates) {
    const n = toDayNumber(d);
    if (n !== null) set.add(n);
  }
  return {
    isTradingDay(dayNumber) {
      return set.has(dayNumber);
    }
  };
}

// backend/qms-src/lib/cotuc/timing-v3/decision/build-decision.ts
function averageTradedValue(bars, n = 20) {
  const rows = bars.filter((b) => b.close > 0 && typeof b.volume === "number" && b.volume >= 0).slice(-n);
  if (rows.length < Math.min(n, 10)) return null;
  return rows.reduce((a, b) => a + b.close * b.volume, 0) / rows.length;
}

// backend/qms-src/lib/cotuc/price-adjustment.ts
var CASH_DIVIDEND_TAX_RATE = 0.05;

// backend/qms-src/lib/cotuc/timing-v3/total-return.ts
function buildTotalReturnSeries(nominal, cash, shares = [], taxRate = CASH_DIVIDEND_TAX_RATE) {
  const bars = [...nominal].filter((p) => p.close > 0).sort((a, b) => a.date.localeCompare(b.date));
  const applied = [];
  const skipped = [];
  if (!bars.length) return { bars: [], applied, skipped };
  const first = bars[0].date, last = bars[bars.length - 1].date;
  const prevClose = (exDate) => {
    let p = null;
    for (const b of bars) {
      if (b.date < exDate) p = b.close;
      else break;
    }
    return p;
  };
  const factorAt = /* @__PURE__ */ new Map();
  const push = (exDate, f) => factorAt.set(exDate, (factorAt.get(exDate) ?? 1) * f);
  for (const c of cash) {
    if (!(c.valuePerShare > 0)) continue;
    if (c.exDate <= first || c.exDate > last) {
      skipped.push({ exDate: c.exDate, reason: "ngo\xE0i ph\u1EA1m vi gi\xE1" });
      continue;
    }
    const p = prevClose(c.exDate);
    if (!p) {
      skipped.push({ exDate: c.exDate, reason: "kh\xF4ng c\xF3 gi\xE1 phi\xEAn tr\u01B0\u1EDBc GDKHQ" });
      continue;
    }
    const y = c.valuePerShare * (1 - taxRate) / p;
    if (!(y > 0) || y >= 0.5) {
      skipped.push({ exDate: c.exDate, reason: `t\u1EF7 su\u1EA5t b\u1EA5t th\u01B0\u1EDDng ${(y * 100).toFixed(1)}%` });
      continue;
    }
    push(c.exDate, 1 - y);
    applied.push({ exDate: c.exDate, kind: "CASH", factor: 1 - y, detail: `${c.valuePerShare}\u0111/CP, sau thu\u1EBF ${(y * 100).toFixed(2)}% gi\xE1` });
  }
  for (const s of shares) {
    if (!(s.ratio > 0) || s.ratio >= 10) {
      skipped.push({ exDate: s.exDate, reason: `t\u1EF7 l\u1EC7 kh\xF4ng h\u1EE3p l\u1EC7 ${s.ratio}` });
      continue;
    }
    if (s.exDate <= first || s.exDate > last) {
      skipped.push({ exDate: s.exDate, reason: "ngo\xE0i ph\u1EA1m vi gi\xE1" });
      continue;
    }
    push(s.exDate, 1 / (1 + s.ratio));
    applied.push({ exDate: s.exDate, kind: "SHARES", factor: 1 / (1 + s.ratio), detail: `t\u1EF7 l\u1EC7 ${(s.ratio * 100).toFixed(1)}%` });
  }
  const out = new Array(bars.length);
  let k = 1;
  for (let i = bars.length - 1; i >= 0; i--) {
    out[i] = { date: bars[i].date, adjClose: bars[i].close * k };
    k *= factorAt.get(bars[i].date) ?? 1;
  }
  return { bars: out, applied: applied.sort((a, b) => a.exDate.localeCompare(b.exDate)), skipped };
}
function crossCheckWithReference(applied, refAdjustments, taxRate = CASH_DIVIDEND_TAX_RATE, until = "2024-12-31") {
  const refBy = new Map(refAdjustments.map((r) => [r.date, r.factor]));
  let matched = 0;
  const mismatched = [];
  const byDate = /* @__PURE__ */ new Map();
  for (const a of applied) {
    if (a.exDate > until) continue;
    const pre = a.kind === "CASH" ? 1 - (1 - a.factor) / (1 - taxRate) : a.factor;
    byDate.set(a.exDate, (byDate.get(a.exDate) ?? 1) * pre);
  }
  for (const [exDate, vci] of byDate) {
    const ref = refBy.get(exDate) ?? null;
    if (ref !== null && Math.abs(ref - vci) <= 4e-3) matched++;
    else mismatched.push({ exDate, vci: Math.round(vci * 1e4) / 1e4, ref });
  }
  return { matched, mismatched };
}

// backend/qms-src/lib/cotuc/timing-v3/price-source.ts
async function loadCorporateActions(ticker) {
  const vnd = await fetchVndCorporateActions(ticker);
  if (vnd.ok && (vnd.cash.length || vnd.shares.length)) {
    return { ok: true, source: "VNDIRECT", cash: vnd.cash.map(({ exDate, valuePerShare }) => ({ exDate, valuePerShare })), shares: vnd.shares.map(({ exDate, ratio }) => ({ exDate, ratio })) };
  }
  const ev = await fetchDividendEvents(ticker, 66, 0);
  if (!ev.available) return { ok: false, cash: [], shares: [], error: `VNDirect: ${vnd.error ?? "kh\xF4ng c\xF3 s\u1EF1 ki\u1EC7n"}; VCI: ${ev.error ?? "kh\xF4ng tr\u1EA3 s\u1EF1 ki\u1EC7n"}` };
  const life = buildLifecycleEvents(ticker, ev.rawEvents ?? []);
  const day = (s) => s ? s.slice(0, 10) : null;
  const cash = life.filter((e) => e.eventType === "CASH" && e.valuePerShare && day(e.exrightDate)).map((e) => ({ exDate: day(e.exrightDate), valuePerShare: e.valuePerShare }));
  const shares = life.filter((e) => (e.eventType === "STOCK_DIVIDEND" || e.eventType === "BONUS_ISSUE") && e.exerciseRatio && day(e.exrightDate)).map((e) => ({ exDate: day(e.exrightDate), ratio: e.exerciseRatio }));
  return { ok: true, source: "VCI", cash, shares };
}
async function loadStockPrices(ticker, years = 5) {
  const notes = [];
  const [ssi, ca] = await Promise.all([fetchSsiNominalHistory(ticker, years), loadCorporateActions(ticker)]);
  if (ssi.success && ssi.data && ssi.data.length >= 60 && ca.ok) {
    const tr = buildTotalReturnSeries(ssi.data, ca.cash, ca.shares);
    const cc = crossCheckWithReference(tr.applied, ssi.referenceAdjustments);
    notes.push(`Gi\xE1 SSI + ${tr.applied.length} s\u1EF1 ki\u1EC7n quy\u1EC1n ${ca.source} (c\u1ED5 t\u1EE9c ti\u1EC1n m\u1EB7t sau thu\u1EBF 5%)${tr.skipped.length ? `, b\u1ECF qua ${tr.skipped.length} \u0111\u1EE3t ngo\xE0i ph\u1EA1m vi/b\u1EA5t th\u01B0\u1EDDng` : ""}.`);
    if (cc.matched + cc.mismatched.length) {
      notes.push(`\u0110\u1ED1i chi\u1EBFu gi\xE1 tham chi\u1EBFu c\u1EE7a S\u1EDF (t\u1EDBi 2024): kh\u1EDBp ${cc.matched}${cc.mismatched.length ? `, l\u1EC7ch ${cc.mismatched.map((m) => `${m.exDate} (VCI ${m.vci} / S\u1EDF ${m.ref ?? "kh\xF4ng th\u1EA5y"})`).join("; ")}` : ""}.`);
    }
    return { ok: true, prices: tr.bars, source: "SSI_TOTAL_RETURN", notes, avgValue20: averageTradedValue(ssi.data), cashExDates: ca.cash.map((c) => c.exDate) };
  }
  notes.push(!ssi.success ? `SSI l\u1ED7i (${ssi.error ?? "thi\u1EBFu d\u1EEF li\u1EC7u"}) \u2014 d\xF9ng d\u1EF1 ph\xF2ng Yahoo (c\u1ED5 t\u1EE9c tr\u1EEB TR\u01AF\u1EDAC thu\u1EBF).` : `Thi\u1EBFu s\u1EF1 ki\u1EC7n quy\u1EC1n (${ca.error}) \u2014 kh\xF4ng d\xF9ng gi\xE1 SSI ch\u01B0a \u0111i\u1EC1u ch\u1EC9nh; d\xF9ng d\u1EF1 ph\xF2ng Yahoo (c\u1ED5 t\u1EE9c tr\u1EEB TR\u01AF\u1EDAC thu\u1EBF).`);
  const y = await fetchOhlcvHistory(ticker, `${years}y`);
  if (y.success && y.data && y.data.length >= 60) {
    const avgValue20 = ssi.success && ssi.data ? averageTradedValue(ssi.data) : null;
    return { ok: true, prices: y.data.map((b) => ({ date: b.date, adjClose: b.adjClose })), source: "YAHOO_FALLBACK", notes, avgValue20, cashExDates: ca.ok ? ca.cash.map((c) => c.exDate) : [] };
  }
  return { ok: false, prices: [], source: null, notes, error: `SSI: ${ssi.error ?? "-"}; VCI: ${ca.error ?? "-"}; Yahoo: ${y.error ?? "thi\u1EBFu d\u1EEF li\u1EC7u"}` };
}
async function loadBenchmarkPrices(years = 5) {
  const notes = [];
  const ssi = await fetchSsiNominalHistory("VNINDEX", years, { timeoutMs: 6e4 });
  if (ssi.success && ssi.data && ssi.data.length >= 60) {
    return { ok: true, prices: ssi.data.map((b) => ({ date: b.date, adjClose: b.close })), source: "SSI", notes };
  }
  notes.push(`SSI VN-Index l\u1ED7i (${ssi.error ?? "thi\u1EBFu d\u1EEF li\u1EC7u"}) \u2014 d\xF9ng d\u1EF1 ph\xF2ng VNDirect.`);
  const v = await fetchIndexOhlcvHistory("VNINDEX", Math.round(years * 365));
  if (v.success && v.data && v.data.length >= 60) {
    return { ok: true, prices: v.data.map((b) => ({ date: b.date, adjClose: b.close })), source: "VNDIRECT_FALLBACK", notes };
  }
  return { ok: false, prices: [], source: null, notes, error: `SSI: ${ssi.error ?? "-"}; VNDirect: ${v.error ?? "thi\u1EBFu d\u1EEF li\u1EC7u"}` };
}

// backend/qms-src/lib/cotuc/timing-v3/compute-cycle-paths.ts
function indexByDate(prices) {
  const m = /* @__PURE__ */ new Map();
  for (const p of prices) m.set(p.date, p.adjClose);
  return m;
}
function addTradingDays(dateIso, n, cal) {
  const start = toDayNumber(dateIso);
  if (start === null) throw new Error(`ng\xE0y kh\xF4ng h\u1EE3p l\u1EC7: ${dateIso}`);
  if (n === 0) return dateIso;
  const step = n > 0 ? 1 : -1;
  let d = start;
  let count = 0;
  const maxIterations = Math.abs(n) * 3 + 30;
  let safetyCounter = 0;
  while (count !== Math.abs(n)) {
    d += step;
    if (cal.isTradingDay(d)) count++;
    safetyCounter++;
    if (safetyCounter > maxIterations) {
      throw new Error(
        `addTradingDays: vuot qua ${maxIterations} lan lap khi dich ${n} ngay GD tu ${dateIso} - ngay dich co the nam ngoai pham vi du lieu gia da tai (qua gan bien du lieu lich su/tuong lai).`
      );
    }
  }
  return dayNumberToIso(d);
}
function marketAdjustedLogReturn(pCur, pPrev, bCur, bPrev) {
  if (pCur <= 0 || pPrev <= 0 || bCur <= 0 || bPrev <= 0) return null;
  return Math.log(pCur / pPrev) - Math.log(bCur / bPrev);
}
function buildOneCarPath(exDate, offsets, stockByDate, benchByDate, cal) {
  const priceAt = (date) => {
    const s = stockByDate.get(date);
    const b = benchByDate.get(date);
    if (s === void 0 || b === void 0) return null;
    return { s, b };
  };
  const baseDate = addTradingDays(exDate, offsets[0], cal);
  const base = priceAt(baseDate);
  const out = new Array(offsets.length).fill(null);
  if (!base) return out;
  out[0] = 0;
  let cum = 0;
  let prev = base;
  for (let i = 1; i < offsets.length; i++) {
    const date = addTradingDays(exDate, offsets[i], cal);
    const cur = priceAt(date);
    if (!cur) {
      out[i] = null;
      continue;
    }
    const r = marketAdjustedLogReturn(cur.s, prev.s, cur.b, prev.b);
    if (r === null) {
      out[i] = null;
      continue;
    }
    cum += r;
    out[i] = cum;
    prev = cur;
  }
  return out;
}
function computeCyclePaths(input) {
  const { ticker, stockPrices, benchmarkPrices, events, offsets, cal, currentExDate, version, asOf } = input;
  if (offsets.length < 2) throw new Error("offsets c\u1EA7n \xEDt nh\u1EA5t 2 ph\u1EA7n t\u1EED");
  for (let i = 1; i < offsets.length; i++) {
    if (offsets[i] <= offsets[i - 1]) throw new Error("offsets ph\u1EA3i t\u0103ng ng\u1EB7t");
  }
  const stockByDate = indexByDate(stockPrices);
  const benchByDate = indexByDate(benchmarkPrices);
  const eventPaths = [];
  const skippedEvents = [];
  const seen = /* @__PURE__ */ new Set();
  for (const ev of events) {
    if (toDayNumber(ev.exDate) === null) {
      skippedEvents.push({ exDate: ev.exDate, reason: "exDate kh\xF4ng h\u1EE3p l\u1EC7" });
      continue;
    }
    if (seen.has(ev.exDate)) {
      skippedEvents.push({ exDate: ev.exDate, reason: "exDate tr\xF9ng v\u1EDBi m\u1ED9t \u0111\u1EE3t \u0111\xE3 c\xF3" });
      continue;
    }
    seen.add(ev.exDate);
    let car;
    try {
      car = buildOneCarPath(ev.exDate, offsets, stockByDate, benchByDate, cal);
    } catch (err) {
      skippedEvents.push({ exDate: ev.exDate, reason: `loi khi tinh CAR path: ${err instanceof Error ? err.message : String(err)}` });
      continue;
    }
    if (car[0] !== 0) {
      skippedEvents.push({ exDate: ev.exDate, reason: `thi\u1EBFu gi\xE1 t\u1EA1i offset ${offsets[0]} (\u0111i\u1EC3m rebase)` });
      continue;
    }
    eventPaths.push({ exDate: ev.exDate, car });
  }
  eventPaths.sort((a, b) => a.exDate < b.exDate ? -1 : a.exDate > b.exDate ? 1 : 0);
  let currentPath = null;
  if (currentExDate && toDayNumber(currentExDate) !== null) {
    const path = buildOneCarPath(currentExDate, offsets, stockByDate, benchByDate, cal);
    currentPath = path[0] === 0 ? path : null;
  }
  return { ticker, version, asOf, offsets, eventPaths, currentPath, skippedEvents };
}
function toCyclePathsV3(out) {
  const { skippedEvents: _skipped, ...rest } = out;
  return rest;
}

// backend/qms-src/lib/cotuc/timing-v3/compute-cycle-stats.ts
var DEFAULT_GATING = {
  minEvents: 8,
  maxFdrQValue: 0.1,
  minOosMeanNetIfAvailable: 0,
  minYearsForOos: 3,
  confidenceLevel: 0.9
};

// backend/qms-src/lib/cotuc/timing-v3/candidate-windows.ts
var CANDIDATE_WINDOWS = [
  { id: "w1", label: "W1 \xB7 Gom s\u1EDBm tr\u01B0\u1EDBc M\u1ED1c 1", entryFrom: -75, entryTo: -60, exitOffset: -60 + 60, holdsThroughEx: true },
  { id: "w2", label: "W2 \xB7 Tr\u01B0\u1EDBc h\u1ECDp \u0110H\u0110C\u0110", entryFrom: -30, entryTo: -15, exitOffset: -15 + 20, holdsThroughEx: true },
  { id: "w3", label: "W3 \xB7 Tr\u01B0\u1EDBc GDKHQ (an to\xE0n)", entryFrom: -25, entryTo: -15, exitOffset: -15 + 18, holdsThroughEx: true },
  { id: "w4", label: "W4 \xB7 Ngay sau GDKHQ", entryFrom: 3, entryTo: 6, exitOffset: 6 + 4, holdsThroughEx: false },
  { id: "w5", label: "W5 \xB7 Sau khi CP/ti\u1EC1n v\u1EC1 TK", entryFrom: 20, entryTo: 35, exitOffset: 35 + 15, holdsThroughEx: false }
];
function buildRequiredOffsets() {
  const set = /* @__PURE__ */ new Set([0]);
  for (const w of CANDIDATE_WINDOWS) {
    set.add(w.entryFrom);
    set.add(w.entryTo);
    set.add(w.exitOffset);
  }
  return Array.from(set).sort((a, b) => a - b);
}

// backend/qms-src/lib/cotuc/timing-v3/compute-cycle-io.ts
var cycleMemo = null;
async function cycleHistory(ticker) {
  if (!cycleMemo || Date.now() - cycleMemo.at > 10 * 6e4) {
    const rows = await storeList("cycle", { fields: ["ticker", "exDate"] });
    const byTicker = /* @__PURE__ */ new Map();
    for (const r of rows) byTicker.set(r.ticker, [...byTicker.get(r.ticker) ?? [], { exDate: new Date(r.exDate) }]);
    for (const list of byTicker.values()) list.sort((a, b) => b.exDate.getTime() - a.exDate.getTime());
    cycleMemo = { at: Date.now(), byTicker };
  }
  return cycleMemo.byTicker.get(ticker) ?? [];
}
var CYCLE_YEARS = 10;
async function buildCycleContext(ticker, preloadedBenchmark) {
  const historyRows = await cycleHistory(ticker);
  const stockRes = await loadStockPrices(ticker, CYCLE_YEARS);
  let benchmarkPrices;
  let benchmarkSource = null;
  if (preloadedBenchmark) {
    benchmarkPrices = preloadedBenchmark;
    benchmarkSource = preloadedBenchmark.source ?? null;
  } else {
    const bench = await loadBenchmarkPrices(CYCLE_YEARS);
    if (!bench.ok) return { reason: "BENCHMARK_PRICE_FETCH_FAILED", detail: bench.error ?? "khong ro" };
    benchmarkPrices = bench.prices;
    benchmarkSource = bench.source;
  }
  if (!stockRes.ok || stockRes.prices.length < 60) {
    return { reason: "STOCK_PRICE_FETCH_FAILED", detail: stockRes.error ?? `so_phien=${stockRes.prices.length} (can >=60)` };
  }
  const todayIso = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const vndPast = [...new Set((stockRes.cashExDates ?? []).filter((d) => d < todayIso))].sort().reverse();
  if (vndPast.length === 0 && historyRows.length === 0) {
    return { reason: "NO_DIVIDEND_HISTORY", detail: `Khong co dot co tuc tien mat nao (VNDirect + DividendCycleWindow) cho ticker="${ticker}"` };
  }
  const stockPrices = stockRes.prices;
  const stockDateSet = new Set(stockPrices.map((p) => p.date));
  const commonDates = benchmarkPrices.map((p) => p.date).filter((d) => stockDateSet.has(d));
  const cal = makeTradingCalendarFromPrices(commonDates);
  const eventExDates = vndPast.length > 0 ? vndPast : historyRows.map((r) => r.exDate.toISOString().slice(0, 10));
  const offsets = buildRequiredOffsets();
  const cyclePaths = computeCyclePaths({
    ticker,
    stockPrices,
    benchmarkPrices,
    events: eventExDates.map((exDate) => ({ exDate })),
    offsets,
    cal,
    currentExDate: null,
    // GD hien tai (chua xay ra) - chua ho tro trong Giai doan 2, se bo sung neu can
    version: "v3-p2",
    asOf: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)
  });
  return {
    ticker,
    cyclePaths,
    eventExDates,
    priceSource: { stock: stockRes.source, benchmark: benchmarkSource, notes: stockRes.notes },
    stockPrices,
    benchmarkPrices,
    avgValue20: stockRes.avgValue20 ?? null,
    cashExDates: stockRes.cashExDates ?? []
  };
}
function buildCyclePathsV3(ctx) {
  return toCyclePathsV3(ctx.cyclePaths);
}

// backend/qms-src/app/api/cotuc/cycle-paths/route.ts
async function getUncached3(req) {
  const t0 = Date.now();
  try {
    const { searchParams } = new URL(req.url);
    const ticker = searchParams.get("ticker")?.toUpperCase();
    if (!ticker) return NextResponse.json({ error: "Thi\u1EBFu tham s\u1ED1 ticker." }, { status: 400 });
    console.error(`[cycle-paths] ${ticker} BAT DAU`);
    const ctx = await buildCycleContext(ticker);
    console.error(`[cycle-paths] ${ticker} buildCycleContext XONG (${Date.now() - t0}ms)`);
    if ("reason" in ctx) {
      console.error(`[api/cotuc/cycle-paths] ${ticker}: ${ctx.reason} - ${ctx.detail}`);
      return NextResponse.json({ error: "Kh\xF4ng \u0111\u1EE7 d\u1EEF li\u1EC7u gi\xE1/l\u1ECBch s\u1EED c\u1ED5 t\u1EE9c cho m\xE3 n\xE0y.", reason: ctx.reason, detail: ctx.detail }, { status: 404 });
    }
    const result = buildCyclePathsV3(ctx);
    console.error(`[cycle-paths] ${ticker} buildCyclePathsV3 XONG (${Date.now() - t0}ms) - HOAN TAT`);
    return NextResponse.json(result);
  } catch (err) {
    console.error(`[api/cotuc/cycle-paths] L\u1ED7i sau ${Date.now() - t0}ms:`, err);
    return NextResponse.json({ error: "Kh\xF4ng th\u1EC3 t\xEDnh \u0111\u01B0\u1EDDng CAR l\xFAc n\xE0y." }, { status: 500 });
  }
}
var GET4 = withCdnCache(getUncached3, 300);

// backend/qms-src/lib/cotuc/earnings-scoring.ts
function pctChange(current, previous) {
  if (current === null || previous === null || previous === 0) return null;
  return Math.round((current - previous) / Math.abs(previous) * 1e4) / 100;
}
function findSameQuarterLastYear(quarters, target) {
  return quarters.find((q) => q.year === target.year - 1 && q.quarter === target.quarter) ?? null;
}
function calculateEarningsGrowth(ticker, quarters) {
  if (quarters.length === 0) return null;
  const latest = quarters[0];
  const previous = quarters[1] ?? null;
  const sameQuarterLastYear = findSameQuarterLastYear(quarters, latest);
  const revenueGrowthQoQ = previous ? pctChange(latest.revenue, previous.revenue) : null;
  const revenueGrowthYoY = sameQuarterLastYear ? pctChange(latest.revenue, sameQuarterLastYear.revenue) : null;
  const profitGrowthQoQ = previous ? pctChange(latest.netProfit, previous.netProfit) : null;
  const profitGrowthYoY = sameQuarterLastYear ? pctChange(latest.netProfit, sameQuarterLastYear.netProfit) : null;
  const components = [];
  const weights = [];
  if (revenueGrowthYoY !== null) {
    components.push(scoreGrowth(revenueGrowthYoY));
    weights.push(0.3);
  }
  if (profitGrowthYoY !== null) {
    components.push(scoreGrowth(profitGrowthYoY));
    weights.push(0.3);
  }
  if (revenueGrowthQoQ !== null) {
    components.push(scoreGrowth(revenueGrowthQoQ));
    weights.push(0.2);
  }
  if (profitGrowthQoQ !== null) {
    components.push(scoreGrowth(profitGrowthQoQ));
    weights.push(0.2);
  }
  const totalWeight = weights.reduce((s, w) => s + w, 0);
  const earningsScore = totalWeight > 0 ? Math.round(components.reduce((s, c, i) => s + c * weights[i], 0) / totalWeight) : 0;
  return {
    ticker,
    latestQuarter: latest,
    revenueGrowthQoQ,
    revenueGrowthYoY,
    profitGrowthQoQ,
    profitGrowthYoY,
    earningsScore,
    dataQuality: "HARD_DATA"
  };
}
function scoreGrowth(growthPct) {
  const clamped = Math.max(-30, Math.min(50, growthPct));
  return Math.round((clamped + 30) / 80 * 100);
}
function rankBestEarnings(results, topN = 20) {
  return [...results].sort((a, b) => b.earningsScore - a.earningsScore).slice(0, topN);
}
function getQuarterEndDate(year, quarter) {
  const endMonth = quarter * 3;
  return new Date(year, endMonth, 0);
}
function addDaysUTC(date, days) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}
function estimateNextDisclosureDeadline(referenceDate = /* @__PURE__ */ new Date()) {
  const currentQuarter = Math.floor(referenceDate.getMonth() / 3) + 1;
  const currentYear = referenceDate.getFullYear();
  const quarterEnd = getQuarterEndDate(currentYear, currentQuarter);
  const deadlineStandalone = addDaysUTC(quarterEnd, 20);
  const deadlineConsolidated = addDaysUTC(quarterEnd, 45);
  const now = /* @__PURE__ */ new Date();
  now.setUTCHours(0, 0, 0, 0);
  const daysUntilStandalone = Math.ceil((deadlineStandalone.getTime() - now.getTime()) / 864e5);
  const daysUntilConsolidated = Math.ceil((deadlineConsolidated.getTime() - now.getTime()) / 864e5);
  return {
    quarterLabel: `Q${currentQuarter}/${currentYear}`,
    quarterEndDate: quarterEnd.toISOString().slice(0, 10),
    deadlineStandalone: deadlineStandalone.toISOString().slice(0, 10),
    deadlineConsolidated: deadlineConsolidated.toISOString().slice(0, 10),
    daysUntilStandalone,
    daysUntilConsolidated,
    isEstimate: true
  };
}

// backend/qms-src/lib/quant-cotuc.ts
var DIVIDEND_STOCKS = [
  { ticker: "BMP", name: "Nh\u1EF1a B\xECnh Minh", sector: "V\u1EADt li\u1EC7u XD", price: 115e3, pe: 9.8, roe: 32.1, dividendYield: 11.2, payoutRatio: 95, debtEquity: 0.05, growth: 12.3, marketCap: "Large", eps: 11734, fscore: 8, grossMargin: 41.2, pros: ["C\u1ED5 t\u1EE9c b\u1EC1n b\u1EC9 cao v\u01B0\u1EE3t tr\u1ED9i", "Th\u1EBF \u0111\u1ED9c quy\u1EC1n nh\xF3m", "T\xE0i ch\xEDnh g\u1EA7n nh\u01B0 kh\xF4ng n\u1EE3"], cons: ["Chi ph\xED h\u1EA1t nh\u1EF1a theo gi\xE1 d\u1EA7u", "B\u0110S d\xE2n d\u1EE5ng ph\u1EE5c h\u1ED3i ch\u1EADm"], technicalTrend: "Bullish", rsi: 62, revenueGrowthQtr: 14.5, institutionalHold: 55.4, exDividendDate: "12/06/2026", paymentDate: "05/07/2026", dividendAmount: 12e3, catalystScore: 9, newsSentiment: "Strong Positive", sectorWaveScore: 7.8, agmDate: "25/04/2026", agmAgenda: "Th\xF4ng qua chia c\u1ED5 t\u1EE9c ti\u1EC1n m\u1EB7t 100% v\xE0 ph\u01B0\u01A1ng \xE1n mua c\u1ED5 phi\u1EBFu qu\u1EF9", insiderStatus: "Nawaplastic/SCG li\xEAn t\u1EE5c gom gi\u1EEF", macroCatalyst: "Th\xE1o g\u1EE1 ph\xE1p l\xFD nh\xE0 \u1EDF d\xE2n d\u1EE5ng", globalIndicator: "Gi\xE1 h\u1EA1t nh\u1EF1a PVC", globalTrend: "Gi\u1EA3m m\u1EA1nh \u2014 n\u1EDBi bi\xEAn LN g\u1ED9p" },
  { ticker: "FPT", name: "FPT Corporation", sector: "C\xF4ng ngh\u1EC7 TT", price: 135e3, pe: 18.5, roe: 25.4, dividendYield: 3.5, payoutRatio: 45, debtEquity: 0.5, growth: 20.1, marketCap: "Large", eps: 7297, fscore: 7, grossMargin: 38.5, pros: ["T\u0103ng tr\u01B0\u1EDFng 20%/n\u0103m \u1ED5n \u0111\u1ECBnh", "V\u1ECB th\u1EBF c\xF4ng ngh\u1EC7 s\u1ED1 1", "D\xF2ng ti\u1EC1n vi\u1EC5n th\xF4ng t\u1ED1t"], cons: ["P/E s\xE1t \u0111\u1EC9nh l\u1ECBch s\u1EED", "\xC1p l\u1EF1c tuy\u1EC3n d\u1EE5ng cao c\u1EA5p"], technicalTrend: "Bullish", rsi: 68, revenueGrowthQtr: 22.1, institutionalHold: 49, exDividendDate: "28/05/2026", paymentDate: "18/06/2026", dividendAmount: 3e3, catalystScore: 8, newsSentiment: "Positive", sectorWaveScore: 9.5, agmDate: "04/04/2026", agmAgenda: "Ph\xEA chu\u1EA9n c\u1ED5 phi\u1EBFu th\u01B0\u1EDFng 20% v\xE0 t\u1EA1m \u1EE9ng c\u1ED5 t\u1EE9c ti\u1EC1n m\u1EB7t \u0111\u1EE3t m\u1EDBi", insiderStatus: "Kh\u1ED1i ngo\u1EA1i gi\u1EEF k\xEDn room 49%", macroCatalyst: "Chuy\u1EC3n \u0111\u1ED5i s\u1ED1 qu\u1ED1c gia v\xE0 Data Center", globalIndicator: "Nasdaq / Chi ti\xEAu AI to\xE0n c\u1EA7u", globalTrend: "T\u0103ng m\u1EA1nh \u2014 l\xE0n s\xF3ng AI & b\xE1n d\u1EABn" },
  { ticker: "VNM", name: "Vinamilk", sector: "Th\u1EF1c ph\u1EA9m", price: 66e3, pe: 16.2, roe: 19.2, dividendYield: 5.8, payoutRatio: 75, debtEquity: 0.15, growth: 3.5, marketCap: "Large", eps: 4074, fscore: 6, grossMargin: 40.8, pros: ["Th\u01B0\u01A1ng hi\u1EC7u s\u1EEFa s\u1ED1 1 n\u1ED9i \u0111\u1ECBa", "D\xF2ng ti\u1EC1n ho\u1EA1t \u0111\u1ED9ng m\u1EA1nh", "C\u1ED5 t\u1EE9c \u0111\u1EC1u \u0111\u1EB7n 20 n\u0103m"], cons: ["Th\u1ECB tr\u01B0\u1EDDng s\u1EEFa b\xE3o h\xF2a", "C\u1EA1nh tranh kh\u1ED1c li\u1EC7t t\u1EEB ngo\u1EA1i"], technicalTrend: "Neutral", rsi: 48, revenueGrowthQtr: 4.1, institutionalHold: 46.2, exDividendDate: "05/06/2026", paymentDate: "30/06/2026", dividendAmount: 3850, catalystScore: 7, newsSentiment: "Neutral", sectorWaveScore: 5.2, agmDate: "26/04/2026", agmAgenda: "Duy tr\xEC t\u1EF7 l\u1EC7 c\u1ED5 t\u1EE9c cao, tr\u1EA5n an c\u1ED5 \u0111\xF4ng ngo\u1EA1i F&N", insiderStatus: "F&N Dairy gom th\xEAm khi gi\xE1 h\u1EA5p d\u1EABn", macroCatalyst: "\u0110\u1EA9y m\u1EA1nh xu\u1EA5t kh\u1EA9u sang Trung \u0110\xF4ng", globalIndicator: "Gi\xE1 b\u1ED9t s\u1EEFa GDT", globalTrend: "\u0110i ngang \u2014 ki\u1EC3m so\xE1t chi ph\xED t\u1ED1t" },
  { ticker: "DPM", name: "Ph\xE2n b\xF3n Ph\xFA M\u1EF9", sector: "H\xF3a ch\u1EA5t", price: 34500, pe: 8.5, roe: 14.5, dividendYield: 8.5, payoutRatio: 70, debtEquity: 0.08, growth: -5, marketCap: "Mid", eps: 4058, fscore: 5, grossMargin: 22.4, pros: ["Ti\u1EC1n g\u1EEDi ng\xE2n h\xE0ng d\u1ED3i d\xE0o", "P/B s\xE1t gi\xE1 tr\u1ECB s\u1ED5 s\xE1ch", "Kh\u1EA5u hao s\u1EAFp ho\xE0n t\u1EA5t"], cons: ["Gi\xE1 kh\xED \u0111\u1EA7u v\xE0o bi\u1EBFn \u0111\u1ED9ng", "Ph\u1EE5 thu\u1ED9c chu k\u1EF3 ure"], technicalTrend: "Bearish", rsi: 38, revenueGrowthQtr: -8.4, institutionalHold: 24.5, exDividendDate: "20/06/2026", paymentDate: "15/07/2026", dividendAmount: 3e3, catalystScore: 8, newsSentiment: "Positive", sectorWaveScore: 6.9, agmDate: "18/04/2026", agmAgenda: "Tr\xECnh ph\u01B0\u01A1ng \xE1n chia c\u1ED5 t\u1EE9c \u0111\u1EB7c bi\u1EC7t t\u1EEB qu\u1EF9 \u0111\u1EA7u t\u01B0 l\u0169y k\u1EBF nhi\u1EC1u n\u0103m", insiderStatus: "PVN \u01B0u ti\xEAn thu c\u1ED5 t\u1EE9c v\u1EC1 ng\xE2n s\xE1ch", macroCatalyst: "Lu\u1EADt thu\u1EBF VAT ph\xE2n b\xF3n s\u1EEDa \u0111\u1ED5i", globalIndicator: "Gi\xE1 Ure th\u1EBF gi\u1EDBi FOB", globalTrend: "T\u0103ng nh\u1EB9 \u2014 ngu\u1ED3n cung th\u1EAFt ch\u1EB7t" },
  { ticker: "DCM", name: "Ph\xE2n b\xF3n C\xE0 Mau", sector: "H\xF3a ch\u1EA5t", price: 32e3, pe: 7.9, roe: 16.1, dividendYield: 9, payoutRatio: 65, debtEquity: 0.04, growth: -2.1, marketCap: "Mid", eps: 4050, fscore: 7, grossMargin: 24.1, pros: ["\u0110\xE3 xong kh\u1EA5u hao nh\xE0 m\xE1y", "N\u1EE3 vay b\u1EB1ng kh\xF4ng", "XK \u0110\xF4ng Nam \xC1 ti\u1EC1m n\u0103ng"], cons: ["R\u1EE7i ro th\u1EDDi ti\u1EBFt s\u1EE9c mua", "Ngu\u1ED3n kh\xED \u0111\u1EA7u v\xE0o h\u1EA1n ch\u1EBF"], technicalTrend: "Neutral", rsi: 45, revenueGrowthQtr: 3.2, institutionalHold: 18.2, exDividendDate: "25/06/2026", paymentDate: "20/07/2026", dividendAmount: 2e3, catalystScore: 9, newsSentiment: "Strong Positive", sectorWaveScore: 8.2, agmDate: "22/04/2026", agmAgenda: "C\xF4ng b\u1ED1 k\u1EBF ho\u1EA1ch b\xF9ng n\u1ED5 c\u1ED5 t\u1EE9c 2026 nh\u1EDD kh\u1EA5u hao gi\u1EA3m v\u1EC1 m\u1EE9c t\u1ED1i thi\u1EC3u", insiderStatus: "Ban \u0111i\u1EC1u h\xE0nh mua t\xEDch l\u0169y n\u1ED9i b\u1ED9", macroCatalyst: "Gi\xE1 g\u1EA1o neo cao th\xFAc \u0111\u1EA9y n\xF4ng d\xE2n b\xF3n ph\xE2n", globalIndicator: "Gi\xE1 Ure \xC1 \u0110\xF4ng", globalTrend: "T\u0103ng m\u1EA1nh \u2014 gi\xE1n \u0111o\u1EA1n cung t\u1EEB TQ" },
  { ticker: "REE", name: "C\u01A1 \u0110i\u1EC7n L\u1EA1nh REE", sector: "N\u0103ng l\u01B0\u1EE3ng", price: 61e3, pe: 11.2, roe: 15.2, dividendYield: 4.5, payoutRatio: 35, debtEquity: 0.6, growth: 8.5, marketCap: "Mid", eps: 5446, fscore: 6, grossMargin: 28.3, pros: ["T\xE0i s\u1EA3n sinh l\u1EDDi ph\xF2ng th\u1EE7", "D\xF2ng ti\u1EC1n cho thu\xEA v\u0103n ph\xF2ng cao", "L\xE3nh \u0111\u1EA1o chi\u1EBFn l\u01B0\u1EE3c d\xE0i h\u1EA1n"], cons: ["Th\u1EE7y \u0111i\u1EC7n nh\u1EA1y c\u1EA3m El Nino", "M\u1EA3ng M&E ph\u1EE5c h\u1ED3i ch\u1EADm"], technicalTrend: "Bullish", rsi: 58, revenueGrowthQtr: 10.5, institutionalHold: 38.1, exDividendDate: "10/07/2026", paymentDate: "05/08/2026", dividendAmount: 2500, catalystScore: 7, newsSentiment: "Positive", sectorWaveScore: 7.5, agmDate: "15/06/2026", agmAgenda: "C\u1EADp nh\u1EADt d\u1EF1 \xE1n Etown 6 v\xE0 k\u1EBF ho\u1EA1ch c\u1ED5 t\u1EE9c n\u0103m t\xE0i ch\xEDnh m\u1EDBi", insiderStatus: "Gia \u0111\xECnh b\xE0 Mai Thanh v\xE0 Platinum Victory gia c\u1ED1 s\u1EDF h\u1EEFu", macroCatalyst: "Quy ho\u1EA1ch \u0110i\u1EC7n VIII \u01B0u ti\xEAn th\u1EE7y \u0111i\u1EC7n", globalIndicator: "Xu th\u1EBF n\u0103ng l\u01B0\u1EE3ng xanh", globalTrend: "T\u0103ng n\xF3ng \u2014 v\u1ED1n qu\u1ED1c t\u1EBF \u0111\u1ED5 v\xE0o xanh" },
  { ticker: "ACB", name: "Ng\xE2n h\xE0ng \xC1 Ch\xE2u", sector: "Ng\xE2n h\xE0ng", price: 26e3, pe: 6.2, roe: 24.5, dividendYield: 5, payoutRatio: 25, debtEquity: 0.85, growth: 16.5, marketCap: "Large", eps: 4193, fscore: 8, grossMargin: 45, pros: ["Ch\u1EA5t l\u01B0\u1EE3ng t\xE0i s\u1EA3n t\u1ED1t nh\u1EA5t h\u1EC7 th\u1ED1ng", "N\u1EE3 x\u1EA5u c\u1EF1c th\u1EA5p", "ROE d\u1EABn \u0111\u1EA7u ng\xE0nh"], cons: ["T\xEDn d\u1EE5ng b\u1ECB gi\u1EDBi h\u1EA1n b\u1EDFi NHNN", "\u0110\xF2n b\u1EA9y \u0111\u1EB7c th\xF9 ng\xE2n h\xE0ng"], technicalTrend: "Bullish", rsi: 60, revenueGrowthQtr: 15.2, institutionalHold: 32.1, exDividendDate: "02/06/2026", paymentDate: "25/06/2026", dividendAmount: 1500, catalystScore: 9, newsSentiment: "Strong Positive", sectorWaveScore: 8.8, agmDate: "03/04/2026", agmAgenda: "Th\xF4ng qua c\u1ED5 t\u1EE9c ti\u1EC1n m\u1EB7t 15% + c\u1ED5 phi\u1EBFu th\u01B0\u1EDFng 10% \u2014 m\u1EE9c cao k\u1EF7 l\u1EE5c", insiderStatus: "Gia \u0111\xECnh Ch\u1EE7 t\u1ECBch Tr\u1EA7n H\xF9ng Huy v\xE0 Dragon Capital \u0111\u1ED3ng thu\u1EADn", macroCatalyst: "Th\xF4ng t\u01B0 gia h\u1EA1n n\u1EE3 x\u1EA5u gi\xFAp ACB NPL<1%", globalIndicator: "Basel III / L\xE3i su\u1EA5t Fed", globalTrend: "T\xEDch c\u1EF1c \u2014 h\u1EA1 l\xE3i su\u1EA5t Fed gi\u1EA3i t\u1ECFa t\u1EF7 gi\xE1" },
  { ticker: "GAS", name: "PetroVietnam Gas", sector: "D\u1EA7u kh\xED", price: 76e3, pe: 14.8, roe: 20.2, dividendYield: 6.2, payoutRatio: 60, debtEquity: 0.18, growth: 5.5, marketCap: "Large", eps: 5135, fscore: 7, grossMargin: 18.2, pros: ["\u0110\u1ED9c quy\u1EC1n kh\xED t\u1EF1 nhi\xEAn to\xE0n qu\u1ED1c", "Ti\u1EC1n m\u1EB7t t\xEDch l\u0169y l\u1EDBn", "Ti\u1EC1m n\u0103ng h\u1EA1 t\u1EA7ng LNG"], cons: ["S\u1EA3n l\u01B0\u1EE3ng m\u1ECF truy\u1EC1n th\u1ED1ng suy gi\u1EA3m", "Gi\xE1 b\xE1n kh\xED nh\u1EA1y c\u1EA3m d\u1EA7u"], technicalTrend: "Neutral", rsi: 47, revenueGrowthQtr: 3.8, institutionalHold: 95.7, exDividendDate: "30/06/2026", paymentDate: "25/07/2026", dividendAmount: 4500, catalystScore: 8, newsSentiment: "Positive", sectorWaveScore: 7.2, agmDate: "08/05/2026", agmAgenda: "Ph\xEA duy\u1EC7t c\u01A1 ch\u1EBF b\xE1n kh\xED LNG m\u1EDBi v\xE0 k\u1EBF ho\u1EA1ch c\u1ED5 t\u1EE9c v\u1EEFng m\u1EA1nh", insiderStatus: "Nh\xE0 n\u01B0\u1EDBc s\u1EDF h\u1EEFu 95% qua PVN", macroCatalyst: "N\xE2ng gi\xE1 kh\xED LNG c\u1EA5p Nh\u01A1n Tr\u1EA1ch 3&4", globalIndicator: "Gi\xE1 LNG Henry Hub", globalTrend: "T\u0103ng \u1ED5n \u0111\u1ECBnh \u2014 n\u0103ng l\u01B0\u1EE3ng s\u1EA1ch t\u0103ng" },
  { ticker: "DHG", name: "D\u01B0\u1EE3c H\u1EADu Giang", sector: "D\u01B0\u1EE3c ph\u1EA9m", price: 112e3, pe: 13.5, roe: 22.3, dividendYield: 5.5, payoutRatio: 60, debtEquity: 0.02, growth: 8, marketCap: "Mid", eps: 8296, fscore: 7, grossMargin: 46.5, pros: ["T\xE0i ch\xEDnh an to\xE0n tuy\u1EC7t \u0111\u1ED1i", "H\u01B0\u1EDFng l\u1EE3i nh\xE2n kh\u1EA9u gi\xE0 h\xF3a", "Japan-GMP hi\u1EC7n \u0111\u1EA1i"], cons: ["C\u1EA1nh tranh \u0111\u1EA5u th\u1EA7u b\u1EC7nh vi\u1EC7n", "Nguy\xEAn li\u1EC7u ph\u1EE5 thu\u1ED9c t\u1EF7 gi\xE1"], technicalTrend: "Neutral", rsi: 50, revenueGrowthQtr: 7.5, institutionalHold: 52, exDividendDate: "14/06/2026", paymentDate: "08/07/2026", dividendAmount: 6e3, catalystScore: 7, newsSentiment: "Neutral", sectorWaveScore: 6, agmDate: "28/04/2026", agmAgenda: "Taisho cam k\u1EBFt ti\u1EBFp t\u1EE5c ch\xEDnh s\xE1ch c\u1ED5 t\u1EE9c cao \u0111\u1EC1u \u0111\u1EB7n h\xE0ng n\u0103m", insiderStatus: "Taisho Pharmaceutical Nh\u1EADt n\u1EAFm 51%", macroCatalyst: "Lu\u1EADt D\u01B0\u1EE3c s\u1EEDa \u0111\u1ED5i n\u1EDBi l\u1ECFng \u0111\u1EA5u th\u1EA7u Japan-GMP", globalIndicator: "Xu h\u01B0\u1EDBng biotech & y t\u1EBF s\u1ED1", globalTrend: "T\u0103ng \u0111\u1EC1u \u2014 d\xF2ng ti\u1EC1n y t\u1EBF ph\xF2ng th\u1EE7 cao" },
  { ticker: "SAB", name: "Sabeco", sector: "Th\u1EF1c ph\u1EA9m", price: 78e3, pe: 19.5, roe: 28.1, dividendYield: 6.5, payoutRatio: 80, debtEquity: 0.12, growth: 7.5, marketCap: "Large", eps: 4e3, fscore: 7, grossMargin: 31.5, pros: ["Th\u01B0\u01A1ng hi\u1EC7u bia s\u1ED1 1 VN", "C\u1ED5 t\u1EE9c b\u1EC1n v\u1EEFng v\xE0 cao", "N\u1EE3 vay th\u1EA5p"], cons: ["P/E cao so v\u1EDBi ng\xE0nh", "\xC1p l\u1EF1c thu\u1EBF ti\xEAu th\u1EE5 \u0111\u1EB7c bi\u1EC7t"], technicalTrend: "Neutral", rsi: 49, revenueGrowthQtr: 6.2, institutionalHold: 53.6, exDividendDate: "22/07/2026", paymentDate: "17/08/2026", dividendAmount: 5e3, catalystScore: 7, newsSentiment: "Neutral", sectorWaveScore: 5.8, agmDate: "24/04/2026", agmAgenda: "Th\xF4ng qua k\u1EBF ho\u1EA1ch c\u1ED5 t\u1EE9c ti\u1EC1n m\u1EB7t v\xE0 \u1EE9ng ph\xF3 thu\u1EBF ti\xEAu th\u1EE5 \u0111\u1EB7c bi\u1EC7t m\u1EDBi", insiderStatus: "ThaiBev s\u1EDF h\u1EEFu 53.6%, t\u1ED1i \u01B0u chu\u1ED7i cung \u1EE9ng to\xE0n khu v\u1EF1c", macroCatalyst: "Kinh t\u1EBF ph\u1EE5c h\u1ED3i \u0111\u1EA9y ti\xEAu th\u1EE5 bia v\u1EC1 \u0111\u1EC9nh l\u1ECBch s\u1EED", globalIndicator: "Gi\xE1 l\xFAa m\u1EA1ch, g\u1EA1o nguy\xEAn li\u1EC7u", globalTrend: "\u0110i ngang \u2014 \u1ED5n \u0111\u1ECBnh chi ph\xED nguy\xEAn li\u1EC7u" },
  { ticker: "GMD", name: "Gemadept", sector: "V\u1EADn t\u1EA3i bi\u1EC3n", price: 54e3, pe: 12.1, roe: 17.5, dividendYield: 5.2, payoutRatio: 50, debtEquity: 0.45, growth: 19, marketCap: "Mid", eps: 4463, fscore: 7, grossMargin: 35.8, pros: ["C\u1EA3ng Gemalink l\u1EDBn nh\u1EA5t VN", "H\u01B0\u1EDFng l\u1EE3i d\u1ECBch chuy\u1EC3n chu\u1ED7i cung \u1EE9ng", "D\xF2ng ti\u1EC1n c\u1EA3ng bi\u1EC3n ph\xF2ng th\u1EE7"], cons: ["Chi ph\xED \u0111\u1EA7u t\u01B0 h\u1EA1 t\u1EA7ng l\u1EDBn", "C\u1EA1nh tranh c\u1EA3ng khu v\u1EF1c \u0110NA"], technicalTrend: "Bullish", rsi: 59, revenueGrowthQtr: 21.3, institutionalHold: 31.5, exDividendDate: "05/08/2026", paymentDate: "30/08/2026", dividendAmount: 2500, catalystScore: 9, newsSentiment: "Strong Positive", sectorWaveScore: 8.8, agmDate: "14/04/2026", agmAgenda: "C\u1EADp nh\u1EADt hi\u1EC7u qu\u1EA3 Gemalink v\xE0 \u0111\u1EC1 xu\u1EA5t t\u0103ng t\u1EF7 l\u1EC7 c\u1ED5 t\u1EE9c ti\u1EC1n m\u1EB7t", insiderStatus: "Gemadept v\xE0 c\u1ED5 \u0111\xF4ng s\xE1ng l\u1EADp gia t\u0103ng chi ph\u1ED1i", macroCatalyst: "B\u1ED9 GTVT n\xE2ng khung gi\xE1 b\u1ED1c x\u1EBFp c\u1EA3ng bi\u1EC3n 10%", globalIndicator: "C\u01B0\u1EDBc container Drewry WCI", globalTrend: "T\u0103ng m\u1EA1nh \u2014 c\u0103ng th\u1EB3ng Bi\u1EC3n \u0110\u1ECF l\u1EC7ch cung c\u1EA7u" },
  { ticker: "MWG", name: "Th\u1EBF Gi\u1EDBi Di \u0110\u1ED9ng", sector: "B\xE1n l\u1EBB", price: 67e3, pe: 15.8, roe: 18.5, dividendYield: 3.8, payoutRatio: 48, debtEquity: 0.65, growth: 22, marketCap: "Large", eps: 4240, fscore: 7, grossMargin: 22.3, pros: ["H\u1EC7 th\u1ED1ng b\xE1n l\u1EBB s\u1ED1 1 VN", "An Khang m\u1EDF r\u1ED9ng nhanh", "T\u0103ng tr\u01B0\u1EDFng b\u1EE9t ph\xE1 h\u1EADu kh\u1EE7ng ho\u1EA3ng"], cons: ["Bi\xEAn LN m\u1ECFng", "\xC1p l\u1EF1c th\u01B0\u01A1ng m\u1EA1i \u0111i\u1EC7n t\u1EED"], technicalTrend: "Bullish", rsi: 63, revenueGrowthQtr: 24.5, institutionalHold: 44.2, exDividendDate: "08/08/2026", paymentDate: "03/09/2026", dividendAmount: 2e3, catalystScore: 8, newsSentiment: "Positive", sectorWaveScore: 7.8, agmDate: "17/04/2026", agmAgenda: "C\u1EADp nh\u1EADt k\u1EBF ho\u1EA1ch m\u1EDF r\u1ED9ng An Khang v\xE0 ch\xEDnh s\xE1ch c\u1ED5 t\u1EE9c 2026", insiderStatus: "Founder Nguy\u1EC5n \u0110\u1EE9c T\xE0i v\xE0 nh\xF3m s\xE1ng l\u1EADp cam k\u1EBFt chi\u1EBFn l\u01B0\u1EE3c", macroCatalyst: "K\xEDch c\u1EA7u ti\xEAu d\xF9ng n\u1ED9i \u0111\u1ECBa v\xE0 gi\u1EA3m thu\u1EBF TNCN", globalIndicator: "Ch\u1EC9 s\u1ED1 ti\xEAu d\xF9ng b\xE1n l\u1EBB \u0110NA", globalTrend: "T\u0103ng m\u1EA1nh \u2014 s\u1EE9c mua ph\u1EE5c h\u1ED3i to\xE0n khu v\u1EF1c" },
  { ticker: "VCI", name: "Ch\u1EE9ng kho\xE1n Vietcap", sector: "Ch\u1EE9ng kho\xE1n", price: 38e3, pe: 10.2, roe: 21.5, dividendYield: 5.8, payoutRatio: 45, debtEquity: 0.4, growth: 28, marketCap: "Mid", eps: 3725, fscore: 8, grossMargin: 55, pros: ["T\u0103ng tr\u01B0\u1EDFng DT 28% b\u1EE9t ph\xE1", "M\u1EA3ng IB v\xE0 margin c\u1EF1c m\u1EA1nh", "P/B h\u1EA5p d\u1EABn nh\u1EA5t nh\xF3m CK"], cons: ["Nh\u1EA1y c\u1EA3m v\u1EDBi bi\u1EBFn \u0111\u1ED9ng thanh kho\u1EA3n", "R\u1EE7i ro margin call"], technicalTrend: "Bullish", rsi: 64, revenueGrowthQtr: 30.2, institutionalHold: 28, exDividendDate: "28/07/2026", paymentDate: "22/08/2026", dividendAmount: 2200, catalystScore: 9, newsSentiment: "Strong Positive", sectorWaveScore: 9.2, agmDate: "09/04/2026", agmAgenda: "Tr\xECnh ph\u01B0\u01A1ng \xE1n t\u0103ng v\u1ED1n v\xE0 chia c\u1ED5 t\u1EE9c ti\u1EC1n m\u1EB7t \u0111\xF3n \u0111\u1EA7u n\xE2ng h\u1EA1ng th\u1ECB tr\u01B0\u1EDDng", insiderStatus: "Dragon Capital v\xE0 VinaCapital t\u0103ng t\u1EF7 tr\u1ECDng tr\u01B0\u1EDBc n\xE2ng h\u1EA1ng", macroCatalyst: "KRX t\u0103ng m\u1EA1nh thanh kho\u1EA3n, m\u1EDF room margin r\u1ED9ng h\u01A1n", globalIndicator: "VN-Index & D\xF2ng v\u1ED1n ngo\u1EA1i ETF", globalTrend: "T\u0103ng t\u1ED1t \u2014 FTSE Emerging 2026 l\xE0 x\xFAc t\xE1c l\u1ECBch s\u1EED" },
  { ticker: "TCB", name: "Techcombank", sector: "Ng\xE2n h\xE0ng", price: 28500, pe: 7.1, roe: 19.8, dividendYield: 4.5, payoutRatio: 28, debtEquity: 0.82, growth: 18.5, marketCap: "Large", eps: 4014, fscore: 8, grossMargin: 52, pros: ["H\u1EC7 sinh th\xE1i s\u1ED1 & bancassurance s\u1ED1 1", "N\u1EC1n t\u1EA3ng kh\xE1ch h\xE0ng cao c\u1EA5p", "NIM duy tr\xEC cao"], cons: ["D\u1EF1 ph\xF2ng B\u0110S c\xF2n n\u1EB7ng", "Room t\xEDn d\u1EE5ng h\u1EA1n ch\u1EBF"], technicalTrend: "Bullish", rsi: 57, revenueGrowthQtr: 17.5, institutionalHold: 22.5, exDividendDate: "15/07/2026", paymentDate: "10/08/2026", dividendAmount: 1300, catalystScore: 8, newsSentiment: "Positive", sectorWaveScore: 8.5, agmDate: "19/04/2026", agmAgenda: "Tr\xECnh k\u1EBF ho\u1EA1ch c\u1ED5 t\u1EE9c ti\u1EC1n m\u1EB7t l\u1EA7n \u0111\u1EA7u sau nhi\u1EC1u n\u0103m gi\u1EEF l\u1EA1i LN", insiderStatus: "H\u1ED3 H\xF9ng Anh v\xE0 Warburg Pincus cam k\u1EBFt d\xE0i h\u1EA1n", macroCatalyst: "G\xF3i k\xEDch c\u1EA7u t\xEDn d\u1EE5ng B\u0110S m\u1EDF kh\xF3a t\u0103ng tr\u01B0\u1EDFng Q3", globalIndicator: "Basel III / Fed Funds Rate", globalTrend: "Gi\u1EA3m d\u1EA7n \u2014 h\u1EA1 l\xE3i su\u1EA5t m\u1EDF r\u1ED9ng NIM" },
  { ticker: "HPG", name: "H\xF2a Ph\xE1t Group", sector: "Th\xE9p", price: 28e3, pe: 14.2, roe: 12.5, dividendYield: 3, payoutRatio: 30, debtEquity: 0.55, growth: 15, marketCap: "Large", eps: 1971, fscore: 6, grossMargin: 15.6, pros: ["Th\u1ECB ph\u1EA7n th\xE9p s\u1ED1 1 VN", "Chu\u1ED7i cung \u1EE9ng kh\xE9p k\xEDn", "H\u01B0\u1EDFng l\u1EE3i \u0111\u1EA7u t\u01B0 c\xF4ng"], cons: ["Th\xE9p c\xF3 t\xEDnh chu k\u1EF3 cao", "N\u1EE3 vay t\u0103ng khi \u0111\u1EA7u t\u01B0 DQ2"], technicalTrend: "Bullish", rsi: 61, revenueGrowthQtr: 18.2, institutionalHold: 35.6, exDividendDate: "15/06/2026", paymentDate: "10/07/2026", dividendAmount: 1e3, catalystScore: 8, newsSentiment: "Positive", sectorWaveScore: 8.5, agmDate: "11/04/2026", agmAgenda: "C\u1EADp nh\u1EADt ti\u1EBFn \u0111\u1ED9 Dung Qu\u1EA5t 2 v\xE0 k\u1EBF ho\u1EA1ch t\u0103ng c\u1ED5 t\u1EE9c ti\u1EC1n m\u1EB7t t\u1EEB n\u0103m sau", insiderStatus: "Ch\u1EE7 t\u1ECBch Tr\u1EA7n \u0110\xECnh Long kh\u1EB3ng \u0111\u1ECBnh chu k\u1EF3 t\u0103ng m\u1EDBi", macroCatalyst: "\u0110\u01B0\u1EDDng s\u1EAFt cao t\u1ED1c B\u1EAFc-Nam v\xE0 Long Th\xE0nh", globalIndicator: "Gi\xE1 Th\xE9p HRC / Qu\u1EB7ng s\u1EAFt", globalTrend: "Ph\u1EE5c h\u1ED3i \u1ED5n \u0111\u1ECBnh \u2014 l\u1EF1c c\u1EA7u h\u1EA1 t\u1EA7ng" },
  { ticker: "NLG", name: "Nam Long Group", sector: "B\u1EA5t \u0111\u1ED9ng s\u1EA3n", price: 42e3, pe: 11.5, roe: 11.8, dividendYield: 3.5, payoutRatio: 35, debtEquity: 0.7, growth: 35, marketCap: "Mid", eps: 3652, fscore: 6, grossMargin: 28.5, pros: ["Qu\u1EF9 \u0111\u1EA5t s\u1EA1ch l\u1EDBn nh\u1EA5t affordable", "T\u1ED1c \u0111\u1ED9 b\xE0n giao t\u0103ng b\u1EE9t ph\xE1", "Ki\u1EC3m to\xE1n Big4 minh b\u1EA1ch"], cons: ["D\xF2ng ti\u1EC1n ph\u1EE5 thu\u1ED9c ti\u1EBFn \u0111\u1ED9 b\xE0n giao", "B\u0110S ph\u1EE5c h\u1ED3i ch\u01B0a \u0111\u1ED3ng \u0111\u1EC1u"], technicalTrend: "Bullish", rsi: 61, revenueGrowthQtr: 38.5, institutionalHold: 42.1, exDividendDate: "12/09/2026", paymentDate: "07/10/2026", dividendAmount: 1500, catalystScore: 8, newsSentiment: "Positive", sectorWaveScore: 7.5, agmDate: "30/04/2026", agmAgenda: "Th\xF4ng qua k\u1EBF ho\u1EA1ch b\xE0n giao 2026 v\xE0 t\u1EF7 l\u1EC7 c\u1ED5 t\u1EE9c b\u1EB1ng c\u1ED5 phi\u1EBFu", insiderStatus: "IFC World Bank duy tr\xEC c\u1ED5 ph\u1EA7n chi\u1EBFn l\u01B0\u1EE3c", macroCatalyst: "Lu\u1EADt Kinh doanh B\u0110S & Lu\u1EADt \u0110\u1EA5t \u0111ai gi\u1EA3i ph\xF3ng d\u1EF1 \xE1n", globalIndicator: "L\xE3i su\u1EA5t cho vay mua nh\xE0 VN", globalTrend: "Gi\u1EA3m d\u1EA7n \u2014 l\xE3i su\u1EA5t h\u1EA1 k\xEDch th\xEDch c\u1EA7u B\u0110S" },
  { ticker: "VCB", name: "Vietcombank", sector: "Ng\xE2n h\xE0ng", price: 61400, pe: 12.8, roe: 20.2, dividendYield: 3.2, payoutRatio: 20, debtEquity: 0.9, growth: 13.1, marketCap: "Large", eps: 4797, fscore: 8, grossMargin: 48, pros: ["Ng\xE2n h\xE0ng qu\u1ED1c doanh l\u1EDBn nh\u1EA5t", "Ch\u1EA5t l\u01B0\u1EE3ng t\xE0i s\u1EA3n t\u1ED1t nh\u1EA5t h\u1EC7 th\u1ED1ng", "D\xF2ng ti\u1EC1n ngo\u1EA1i t\u1EC7 m\u1EA1nh"], cons: ["Room ngo\u1EA1i 0.4% \u2014 kh\xF3 mua th\xEAm", "C\u1ED5 t\u1EE9c th\u1EA5p do gi\u1EEF l\u1EA1i v\u1ED1n"], technicalTrend: "Neutral", rsi: 50, revenueGrowthQtr: 12, institutionalHold: 74.8, exDividendDate: "20/07/2026", paymentDate: "15/08/2026", dividendAmount: 2e3, catalystScore: 7, newsSentiment: "Positive", sectorWaveScore: 7.2, agmDate: "26/04/2026", agmAgenda: "Tr\xECnh ph\u01B0\u01A1ng \xE1n t\u0103ng t\u1EF7 l\u1EC7 c\u1ED5 t\u1EE9c ti\u1EC1n m\u1EB7t sau khi \u0111\u01B0\u1EE3c NHNN ph\xEA duy\u1EC7t", insiderStatus: "Nh\xE0 n\u01B0\u1EDBc s\u1EDF h\u1EEFu 74.8%, ngo\u1EA1i t\u1EC7 USD ph\xF2ng th\u1EE7 cao", macroCatalyst: "T\u0103ng v\u1ED1n Tier 1 t\u1EEB k\u1EBF ho\u1EA1ch ph\xE1t h\xE0nh c\u1ED5 ph\u1EA7n m\u1EDBi", globalIndicator: "L\xE3i su\u1EA5t USD & DXY", globalTrend: "T\xEDch c\u1EF1c \u2014 h\u1EA1 l\xE3i su\u1EA5t USD gi\u1EA3m \xE1p t\u1EF7 gi\xE1" }
];

// backend/qms-src/lib/cotuc/cotuc-universe.ts
function buildCotucUniverse(rows) {
  const core = new Map(DIVIDEND_STOCKS.map((s) => [s.ticker, s]));
  const byTicker = /* @__PURE__ */ new Map();
  for (const r of rows) {
    const t = r.ticker?.trim().toUpperCase();
    if (t && /^[A-Z0-9]{3,10}$/.test(t) && !byTicker.has(t)) byTicker.set(t, r);
  }
  const mk = (t, r) => ({
    ticker: t,
    exchange: r?.exchange ?? null,
    sector: core.get(t)?.sector ?? r?.industry ?? r?.sector ?? null,
    sectorGroup: r?.sectorGroup ?? null,
    name: r?.name ?? core.get(t)?.name ?? null,
    avgValue20: r?.avgValue20 ?? null,
    core: core.has(t)
  });
  const head = DIVIDEND_STOCKS.map((s) => mk(s.ticker, byTicker.get(s.ticker)));
  const tail = [...byTicker.entries()].filter(([t]) => !core.has(t)).sort((a, b) => (b[1].avgValue20 ?? 0) - (a[1].avgValue20 ?? 0) || a[0].localeCompare(b[0])).map(([t, r]) => mk(t, r));
  return [...head, ...tail];
}
var cache = null;
var TTL_MS = 30 * 6e4;
async function getCotucUniverse({ fetchImpl = fetch, force = false } = {}) {
  if (!force && cache && Date.now() - cache.at < TTL_MS) return cache.value;
  try {
    const res = await fetchImpl(`${MARKET_GATEWAY_URL}/api/market/scanner/universe`, { cache: "no-store", signal: AbortSignal.timeout(15e3) });
    if (!res.ok) throw new Error(`Gateway HTTP ${res.status}`);
    const body = await res.json();
    const rows = Array.isArray(body.tickers) ? body.tickers : [];
    if (rows.length < 20) throw new Error(`Gateway tr\u1EA3 ${rows.length} m\xE3`);
    const value = { tickers: buildCotucUniverse(rows), source: "GATEWAY", builtAt: body.builtAt ?? null };
    cache = { at: Date.now(), value };
    return value;
  } catch (e) {
    const value = { tickers: buildCotucUniverse([]), source: "FALLBACK_17", builtAt: null, error: e instanceof Error ? e.message : String(e) };
    return cache?.value ?? value;
  }
}

// backend/qms-src/lib/cotuc/vndirect-fundamentals.ts
var BASE2 = "https://api-finfo.vndirect.com.vn/v4";
var UA2 = "Mozilla/5.0 (compatible; GlobalQuanta/1.0)";
var CHUNK = 50;
async function getJson2(url, fetchImpl) {
  const res = await fetchImpl(url, { headers: { "user-agent": UA2, accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(3e4) });
  if (!res.ok) throw new Error(`VNDirect HTTP ${res.status}`);
  return res.json();
}
var chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
var isoDaysAgo = (days, now = Date.now()) => new Date(now - days * 864e5).toISOString().slice(0, 10);
function latestRatios(rows) {
  const out = /* @__PURE__ */ new Map();
  for (const r of rows) {
    const code = r.code?.toUpperCase();
    if (!code || !r.ratioCode || !r.reportDate || typeof r.value !== "number" || !Number.isFinite(r.value)) continue;
    const m = out.get(code) ?? /* @__PURE__ */ new Map();
    const cur = m.get(r.ratioCode);
    if (!cur || r.reportDate > cur.date) m.set(r.ratioCode, { value: r.value, date: r.reportDate });
    out.set(code, m);
  }
  return out;
}
function groupStatements(rows) {
  const by = /* @__PURE__ */ new Map();
  for (const r of rows) {
    const code = r.code?.toUpperCase();
    const fd = r.fiscalDate?.slice(0, 10);
    if (!code || !fd || !/^\d{4}-\d{2}-\d{2}$/.test(fd) || r.reportType && r.reportType !== "QUARTER") continue;
    const month = Number(fd.slice(5, 7));
    if (![3, 6, 9, 12].includes(month) || typeof r.numericValue !== "number") continue;
    const m = by.get(code) ?? /* @__PURE__ */ new Map();
    const q = m.get(fd) ?? { fiscalDate: fd, year: Number(fd.slice(0, 4)), quarter: month / 3, revenue: null, netProfit: null, liabilities: null, equity: null };
    const item = Number(r.itemCode);
    if (item === 21001) q.revenue = r.numericValue;
    else if (item === 23e3) q.netProfit = r.numericValue;
    else if (item === 13e3) q.liabilities = r.numericValue;
    else if (item === 14e3) q.equity = r.numericValue;
    m.set(fd, q);
    by.set(code, m);
  }
  const out = /* @__PURE__ */ new Map();
  for (const [code, m] of by) out.set(code, [...m.values()].sort((a, b) => b.fiscalDate.localeCompare(a.fiscalDate)));
  return out;
}
function buildVndFundamentals(ticker, ratios, quarters) {
  const r = (k) => ratios?.get(k)?.value ?? null;
  const q = quarters ?? [];
  const last4 = q.slice(0, 4);
  const consecutive = last4.length === 4 && last4.every((x, i) => i === 0 || monthsBetween(x.fiscalDate, last4[i - 1].fiscalDate) === 3);
  const netProfitTtm = consecutive && last4.every((x) => x.netProfit !== null) ? last4.reduce((s, x) => s + x.netProfit, 0) : null;
  const latestBal = q.find((x) => x.equity !== null && x.liabilities !== null) ?? null;
  const equity = latestBal?.equity ?? null;
  const roe = netProfitTtm !== null && equity && equity > 0 ? netProfitTtm / equity * 100 : null;
  const debtEquity = latestBal && equity && equity > 0 ? latestBal.liabilities / equity : null;
  const pe = r("PRICE_TO_EARNINGS");
  const dates = [...ratios?.values() ?? []].map((v) => v.date).sort();
  return {
    ticker,
    peRatio: pe !== null && pe > 0 && pe < 500 ? pe : null,
    // EPS âm / gần 0 -> P/E vô nghĩa
    pbRatio: r("PRICE_TO_BOOK"),
    epsTtm: r("EPS_TR"),
    bvps: r("BVPS_CR"),
    dividendYield: r("DIVIDEND_YIELD"),
    beta: r("BETA"),
    roe: roe !== null && Number.isFinite(roe) ? Math.round(roe * 10) / 10 : null,
    debtEquity: debtEquity !== null && Number.isFinite(debtEquity) ? Math.round(debtEquity * 100) / 100 : null,
    netProfitTtm,
    equity,
    latestQuarter: q[0] ? `Q${q[0].quarter}/${q[0].year}` : null,
    asOf: dates.at(-1) ?? null
  };
}
function monthsBetween(a, b) {
  return (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));
}
function toQuarterlyIncomeRows(ticker, quarters) {
  return quarters.filter((q) => q.revenue !== null || q.netProfit !== null).map((q) => ({ ticker, year: q.year, quarter: q.quarter, revenue: q.revenue, netProfit: q.netProfit, eps: null, cogs: null, grossProfit: null, periodLabel: `Q${q.quarter}/${q.year}` }));
}
async function fetchVndFundamentalsBulk(tickers, { fetchImpl = fetch, now = Date.now() } = {}) {
  const ratioRows = [];
  const stmtRows = [];
  const errors = [];
  for (const part of chunks(tickers, CHUNK)) {
    const codes = part.map(encodeURIComponent).join(",");
    const jobs = [
      getJson2(`${BASE2}/ratios?q=code:${codes}~ratioCode:PRICE_TO_EARNINGS,PRICE_TO_BOOK,BVPS_CR,DIVIDEND_YIELD,BETA~reportDate:gte:${isoDaysAgo(10, now)}&size=10000`, fetchImpl).then((j) => {
        ratioRows.push(...j.data ?? []);
      }),
      getJson2(`${BASE2}/ratios?q=code:${codes}~ratioCode:EPS_TR~reportDate:gte:${isoDaysAgo(220, now)}&size=10000`, fetchImpl).then((j) => {
        ratioRows.push(...j.data ?? []);
      }),
      getJson2(`${BASE2}/financial_statements?q=code:${codes}~reportType:QUARTER~itemCode:21001,23000,13000,14000~fiscalDate:gte:${isoDaysAgo(800, now)}&size=10000`, fetchImpl).then((j) => {
        stmtRows.push(...j.data ?? []);
      })
    ];
    const settled = await Promise.allSettled(jobs);
    for (const s of settled) if (s.status === "rejected") errors.push(String(s.reason?.message ?? s.reason));
  }
  const ratios = latestRatios(ratioRows);
  const statements = groupStatements(stmtRows);
  return {
    fundamentals: tickers.map((t) => buildVndFundamentals(t, ratios.get(t), statements.get(t))),
    statements,
    errors
  };
}

// backend/qms-src/app/api/cotuc/earnings/route.ts
async function GET5() {
  try {
    const universe = await getCotucUniverse();
    const tickers = universe.tickers.map((t) => t.ticker);
    const { statements, errors: fetchErrors } = await fetchVndFundamentalsBulk(tickers);
    const growthResults = tickers.map((t) => calculateEarningsGrowth(t, toQuarterlyIncomeRows(t, statements.get(t) ?? []))).filter((r) => r !== null);
    const available = new Set(growthResults.map((r) => r.ticker));
    const failedTickers = tickers.filter((t) => !available.has(t));
    return NextResponse.json(
      {
        generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
        source: "VNDIRECT",
        totalRequested: tickers.length,
        totalAvailable: growthResults.length,
        failedTickers,
        errors: [
          ...fetchErrors.map((reason) => ({ ticker: "*", reason })),
          ...failedTickers.map((ticker) => ({ ticker, reason: "VNDirect ch\u01B0a c\xF3 BCTC qu\xFD" }))
        ],
        deadline: estimateNextDisclosureDeadline(),
        rankedTop20: rankBestEarnings(growthResults, 20)
      },
      { headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=7200" } }
    );
  } catch (err) {
    console.error("[api/cotuc/earnings] L\u1ED7i:", err);
    return NextResponse.json({ error: "Kh\xF4ng th\u1EC3 t\u1EA3i d\u1EEF li\u1EC7u KQKD l\xFAc n\xE0y." }, { status: 500 });
  }
}

// backend/qms-src/app/api/cotuc/earnings-cycle-paths/route.ts
async function getUncached4(req) {
  const p = parseTickerQuarter(req, true);
  if (p instanceof NextResponse) return p;
  try {
    const row = await readCache(p.ticker);
    const paths = row?.paths?.[String(p.quarter)];
    if (!paths) return notFound(row ? `Ch\u01B0a c\xF3 k\u1EF3 c\xF4ng b\u1ED1 Q${p.quarter} \u0111\u1EE7 d\u1EEF li\u1EC7u gi\xE1.` : "M\xE3 ch\u01B0a c\xF3 trong danh m\u1EE5c qu\xE9t m\xF9a v\u1EE5.");
    return NextResponse.json(paths, { headers: CACHE_HEADERS });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
var GET6 = withCdnCache(getUncached4, 300);

// backend/qms-src/app/api/cotuc/earnings-cycle-stats/route.ts
async function getUncached5(req) {
  const p = parseTickerQuarter(req, true);
  if (p instanceof NextResponse) return p;
  try {
    const row = await readCache(p.ticker);
    const stats = row?.stats?.[String(p.quarter)];
    if (!stats) return notFound(row ? "M\xE3 \u0111\xE3 thu th\u1EADp nh\u01B0ng ch\u01B0a ch\u1EA1y pha finalize." : "M\xE3 ch\u01B0a c\xF3 trong danh m\u1EE5c qu\xE9t m\xF9a v\u1EE5.");
    return NextResponse.json(stats, { headers: CACHE_HEADERS });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
var GET7 = withCdnCache(getUncached5, 300);

// backend/qms-src/lib/cotuc/vci-financials-adapter.ts
var IQ_BASE_URL2 = "https://iq.vietcap.com.vn/api/iq-insight-service";
async function fetchQuarterlyIncome(ticker) {
  try {
    const url = `${IQ_BASE_URL2}/v1/company/${ticker}/financial-statement?section=INCOME_STATEMENT&period=quarterly`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", Accept: "application/json" },
      cache: "no-store"
    });
    if (!res.ok) {
      return { ticker, available: false, quarters: [], error: `VCI HTTP ${res.status}` };
    }
    const json = await res.json();
    if (json?.successful !== true) {
      const reason = json?.exception ?? json?.msg ?? "Kh\xF4ng r\xF5 nguy\xEAn nh\xE2n";
      return { ticker, available: false, quarters: [], error: `VCI b\xE1o l\u1ED7i: ${String(reason).slice(0, 150)}` };
    }
    const rawRows = Array.isArray(json?.data?.quarters) ? json.data.quarters : [];
    const quarters = rawRows.map((row) => {
      const year = Number(row.yearReport);
      const quarter = Number(row.lengthReport);
      if (!year || !quarter || quarter < 1 || quarter > 4) return null;
      const revenue = row.isa1 ?? null;
      const netProfit = row.isa22 ?? null;
      const eps = row.isa23 ?? null;
      const cogs = row.isa4 ?? null;
      const grossProfit = row.isa5 ?? null;
      return {
        ticker,
        year,
        quarter,
        revenue: revenue !== null ? Number(revenue) : null,
        netProfit: netProfit !== null ? Number(netProfit) : null,
        eps: eps !== null ? Number(eps) : null,
        cogs: cogs !== null ? Number(cogs) : null,
        grossProfit: grossProfit !== null ? Number(grossProfit) : null,
        periodLabel: `Q${quarter}/${year}`
      };
    }).filter((r) => r !== null).sort((a, b) => b.year - a.year || b.quarter - a.quarter);
    if (quarters.length === 0) {
      return { ticker, available: false, quarters: [], error: "VCI tr\u1EA3 v\u1EC1 th\xE0nh c\xF4ng nh\u01B0ng kh\xF4ng c\xF3 d\xF2ng qu\xFD h\u1EE3p l\u1EC7 n\xE0o" };
    }
    return { ticker, available: true, quarters };
  } catch (err) {
    return { ticker, available: false, quarters: [], error: err instanceof Error ? err.message : String(err) };
  }
}
async function fetchQuarterlyIncomeBatch(tickers) {
  const results = await Promise.allSettled(tickers.map((t) => fetchQuarterlyIncome(t)));
  return results.map(
    (r, i) => r.status === "fulfilled" ? r.value : { ticker: tickers[i], available: false, quarters: [], error: "Promise rejected" }
  );
}

// backend/qms-src/lib/cotuc/cafef-earnings-disclosure-scraper.ts
var CAFEF_BASE = "https://cafef.vn/du-lieu/tin-doanh-nghiep";
var QUARTERLY_TITLE_RE = /bao cao tai chinh quy\s*(\d)\s*\/?\s*(\d{4})/i;
function stripDiacritics(s) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}
function parseCafefDate(dd, mm, yyyy) {
  const d = Number(dd), m = Number(mm), y = Number(yyyy);
  if (!d || !m || !y) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
async function fetchEarningsDisclosureHistory(ticker) {
  try {
    const url = `${CAFEF_BASE}/${encodeURIComponent(ticker)}/event.chn`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
      cache: "no-store"
    });
    if (!res.ok) {
      return { ticker, success: false, records: [], error: `CafeF tra ve HTTP ${res.status}` };
    }
    const html = await res.text();
    const lineRe = /(\d{2})\/(\d{2})\/(\d{4})[\s\S]{0,200}?<a[^>]*>([^<]+)<\/a>/g;
    const records = [];
    let match;
    while ((match = lineRe.exec(html)) !== null) {
      const [, dd, mm, yyyy, rawTitle] = match;
      const title = stripDiacritics(rawTitle);
      const m2 = QUARTERLY_TITLE_RE.exec(stripDiacritics(rawTitle));
      if (!m2) continue;
      const quarter = Number(m2[1]);
      const year = Number(m2[2]);
      if (quarter < 1 || quarter > 4) continue;
      const announceDate = parseCafefDate(dd, mm, yyyy);
      if (!announceDate) continue;
      records.push({
        year,
        quarter,
        isParentOnly: title.includes("cong ty me"),
        announceDate
      });
    }
    if (records.length === 0) {
      return { ticker, success: false, records: [], error: "Khong tim thay dong 'bao cao tai chinh quy' nao tren trang CafeF" };
    }
    return { ticker, success: true, records };
  } catch (err) {
    return { ticker, success: false, records: [], error: err instanceof Error ? err.message : String(err) };
  }
}

// backend/qms-src/lib/cotuc/timing-v3/earnings-signal.ts
var DEFAULT_LAG_WINDOW = 8;
var DEFAULT_MIN_QUARTERS_FOR_LAG = 4;
function median(xs) {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
function madStd(xs) {
  if (xs.length === 0) return 0;
  const m = median(xs);
  const dev = xs.map((x) => Math.abs(x - m));
  return 1.4826 * median(dev);
}
function estimateAnnounceDate(historicalRecords, targetLegalDeadline, opts = {}) {
  const lagWindow = opts.lagWindowQuarters ?? DEFAULT_LAG_WINDOW;
  const minQuarters = opts.minQuartersForLag ?? DEFAULT_MIN_QUARTERS_FOR_LAG;
  const lags = [];
  for (const r of historicalRecords) {
    if (!r.announceDate) continue;
    const dl = toDayNumber(r.legalDeadline);
    const an = toDayNumber(r.announceDate);
    if (dl === null || an === null) continue;
    lags.push(dl - an);
  }
  const recent = lags.slice(-lagWindow);
  const deadlineDay = toDayNumber(targetLegalDeadline);
  if (deadlineDay === null) {
    return { date: targetLegalDeadline, method: "DEADLINE_ONLY", lagStdDays: null };
  }
  if (recent.length < minQuarters) {
    return { date: targetLegalDeadline, method: "DEADLINE_ONLY", lagStdDays: null };
  }
  const lagMedian = median(recent);
  const lagStd = madStd(recent);
  const announceDay = deadlineDay - Math.round(lagMedian);
  return { date: dayNumberToIso(announceDay), method: "HISTORICAL_LAG", lagStdDays: lagStd };
}
function computeSue(series, currentActual, minHistory = 8) {
  if (currentActual === null) return { sue: null, yoyGrowth: null, quality: "THIN_HISTORY" };
  if (series.length < 5) return { sue: null, yoyGrowth: null, quality: "THIN_HISTORY" };
  const laggedSameQuarter = series[series.length - 4];
  if (laggedSameQuarter === void 0) return { sue: null, yoyGrowth: null, quality: "THIN_HISTORY" };
  const yoyGrowth = laggedSameQuarter !== 0 ? currentActual / laggedSameQuarter - 1 : null;
  if (Math.abs(laggedSameQuarter) < 1e-9 || laggedSameQuarter < 0) {
    return { sue: null, yoyGrowth: null, quality: "NEGATIVE_BASE" };
  }
  const yoyDiffs = [];
  for (let i = 4; i < series.length; i++) {
    const base = series[i - 4];
    if (base > 0) yoyDiffs.push(series[i] - base);
  }
  const drift = yoyDiffs.length ? yoyDiffs.reduce((a, b) => a + b, 0) / yoyDiffs.length : 0;
  const ue = currentActual - laggedSameQuarter - drift;
  const history = series.length >= minHistory ? series.slice(-minHistory) : series;
  const ueHistory = [];
  for (let i = 4; i < history.length; i++) {
    const base = history[i - 4];
    if (base > 0) ueHistory.push(history[i] - base - drift);
  }
  const sigma = Math.sqrt(sampleVar(ueHistory));
  if (sigma === 0 || ueHistory.length < 3) return { sue: null, yoyGrowth, quality: "THIN_HISTORY" };
  const sue = ue / sigma;
  return { sue, yoyGrowth, quality: series.length >= minHistory ? "OK" : "THIN_HISTORY" };
}
function sampleVar(xs) {
  if (xs.length < 2) return 0;
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1);
}
function buildEarningsSignal(input) {
  const expectedAnnounce = estimateAnnounceDate(input.history, input.target.legalDeadline);
  const series = input.history.map((h) => h.earningsMetric).filter((x) => x !== null);
  const currentActual = input.target.announceDate ? input.target.earningsMetric : null;
  const sueResult = computeSue(series, currentActual);
  const extraordinaryShare = input.target.extraordinaryShare ?? null;
  let quality = sueResult.quality;
  if (extraordinaryShare !== null && extraordinaryShare >= 0.3) {
    quality = "DISTORTED";
  }
  return {
    ticker: input.ticker,
    isBank: input.isBank,
    quarterLabel: input.target.quarterLabel,
    legalDeadline: input.target.legalDeadline,
    expectedAnnounce,
    sue: quality === "OK" ? sueResult.sue : null,
    revenueGrowthYoY: input.revenueGrowthYoY,
    profitGrowthYoY: input.profitGrowthYoY,
    profitTtmGrowthYoY: input.profitTtmGrowthYoY,
    extraordinaryShare,
    quality,
    version: input.version,
    asOf: input.asOf
  };
}

// backend/qms-src/lib/cotuc/timing-v3/earnings-signal-io.ts
function getQuarterEndDate2(year, quarter) {
  const endMonth = quarter * 3;
  return new Date(Date.UTC(year, endMonth, 0));
}
function legalDeadlineFor(year, quarter) {
  const quarterEnd = getQuarterEndDate2(year, quarter);
  const deadline = new Date(quarterEnd);
  deadline.setUTCDate(deadline.getUTCDate() + 45);
  return deadline.toISOString().slice(0, 10);
}
function pickConsolidated(records) {
  const map = /* @__PURE__ */ new Map();
  for (const r of records) {
    const key = `${r.year}-Q${r.quarter}`;
    const existing = map.get(key);
    if (!existing || existing.isParentOnly && !r.isParentOnly) map.set(key, r);
  }
  return map;
}
async function buildEarningsSignalForTicker(ticker, isBank) {
  const vnd = await fetchVndQuarterlyFinancials(ticker);
  const [finRes, discRes] = vnd.available ? [
    { available: true, quarters: vnd.quarters.map((q) => ({ year: q.year, quarter: q.quarter, revenue: q.revenue, netProfit: q.netProfit })), error: void 0 },
    { ticker, success: true, records: vnd.quarters.filter((q) => q.announceDate).map((q) => ({ year: q.year, quarter: q.quarter, isParentOnly: false, announceDate: q.announceDate })) }
  ] : await Promise.all([fetchQuarterlyIncome(ticker), fetchEarningsDisclosureHistory(ticker)]);
  if (!finRes.available || finRes.quarters.length === 0) {
    return { reason: "FINANCIALS_FETCH_FAILED", detail: finRes.error ?? "Khong co du lieu tai chinh tu VCI" };
  }
  const ascending = [...finRes.quarters].sort((a, b) => a.year - b.year || a.quarter - b.quarter);
  const target = ascending[ascending.length - 1];
  if (!target) return { reason: "NO_TARGET_QUARTER", detail: "Khong xac dinh duoc quy gan nhat" };
  const disclosureMap = discRes.success ? pickConsolidated(discRes.records) : /* @__PURE__ */ new Map();
  const history = ascending.slice(0, -1).map((q) => {
    const key = `${q.year}-Q${q.quarter}`;
    const disc = disclosureMap.get(key);
    return {
      quarterLabel: `Q${q.quarter}/${q.year}`,
      legalDeadline: legalDeadlineFor(q.year, q.quarter),
      announceDate: disc?.announceDate ?? null,
      earningsMetric: q.netProfit,
      extraordinaryShare: null
      // MISSING minh bach - VCI khong cung cap truc tiep, khong bia
    };
  });
  const targetKey = `${target.year}-Q${target.quarter}`;
  const targetDisc = disclosureMap.get(targetKey);
  const targetRecord = {
    quarterLabel: `Q${target.quarter}/${target.year}`,
    legalDeadline: legalDeadlineFor(target.year, target.quarter),
    announceDate: targetDisc?.announceDate ?? null,
    earningsMetric: target.netProfit,
    extraordinaryShare: null
  };
  const idx = ascending.length - 1;
  const yoyBase = ascending[idx - 4];
  const revenueGrowthYoY = yoyBase?.revenue && target.revenue !== null && yoyBase.revenue !== 0 ? target.revenue / yoyBase.revenue - 1 : null;
  const profitGrowthYoY = yoyBase?.netProfit && target.netProfit !== null && yoyBase.netProfit !== 0 ? target.netProfit / yoyBase.netProfit - 1 : null;
  const asOf = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const reported = buildEarningsSignal({
    ticker,
    isBank,
    history,
    target: targetRecord,
    revenueGrowthYoY,
    profitGrowthYoY,
    profitTtmGrowthYoY: null,
    // can 4 quy lien tiep cong don, ngoai pham vi don gian hoa Giai doan 3
    version: "v3-p3",
    asOf
  });
  return toUpcomingSignal(reported, { history, targetRecord, target, ticker, isBank, asOf });
}
function toUpcomingSignal(reported, ctx) {
  if (!ctx.targetRecord.announceDate) return reported;
  const nextQ = ctx.target.quarter === 4 ? 1 : ctx.target.quarter + 1;
  const nextY = ctx.target.quarter === 4 ? ctx.target.year + 1 : ctx.target.year;
  const upcoming = buildEarningsSignal({
    ticker: ctx.ticker,
    isBank: ctx.isBank,
    history: [...ctx.history, ctx.targetRecord],
    target: { quarterLabel: `Q${nextQ}/${nextY}`, legalDeadline: legalDeadlineFor(nextY, nextQ), announceDate: null, earningsMetric: null, extraordinaryShare: null },
    revenueGrowthYoY: null,
    profitGrowthYoY: null,
    profitTtmGrowthYoY: null,
    version: "v3-p3",
    asOf: ctx.asOf
  });
  return {
    ...reported,
    quarterLabel: upcoming.quarterLabel,
    legalDeadline: upcoming.legalDeadline,
    expectedAnnounce: upcoming.expectedAnnounce
  };
}

// backend/qms-src/lib/quant-data.ts
var stockUniverse = [
  { ticker: "FPT", sector: "Cong nghe", epsGrowth: 24.5, faScore: 92 },
  { ticker: "PVS", sector: "Dau khi", epsGrowth: 18.2, faScore: 86 },
  { ticker: "TCB", sector: "Ngan hang", epsGrowth: 15.8, faScore: 84 },
  { ticker: "HAH", sector: "Van tai bien", epsGrowth: 32.1, faScore: 88 },
  { ticker: "DGC", sector: "Hoa chat", epsGrowth: 21.4, faScore: 85 },
  { ticker: "GVR", sector: "Cao su", epsGrowth: 19.6, faScore: 83 },
  { ticker: "MWG", sector: "Ban le", epsGrowth: 28.3, faScore: 81 },
  { ticker: "STB", sector: "Ngan hang", epsGrowth: 14.2, faScore: 79 },
  { ticker: "NLG", sector: "Bat dong san", epsGrowth: 12.5, faScore: 78 },
  { ticker: "HPG", sector: "Thep", epsGrowth: 16.8, faScore: 77 },
  { ticker: "VCB", sector: "Ngan hang", epsGrowth: 13.1, faScore: 82 },
  { ticker: "VHM", sector: "Bat dong san", epsGrowth: 9.4, faScore: 70 },
  { ticker: "VIC", sector: "Bat dong san", epsGrowth: 7.2, faScore: 65 },
  { ticker: "MBB", sector: "Ngan hang", epsGrowth: 17.5, faScore: 80 },
  { ticker: "ACB", sector: "Ngan hang", epsGrowth: 14.9, faScore: 76 },
  { ticker: "CTG", sector: "Ngan hang", epsGrowth: 11.3, faScore: 71 },
  { ticker: "VPB", sector: "Ngan hang", epsGrowth: 10.7, faScore: 68 },
  { ticker: "SSI", sector: "Chung khoan", epsGrowth: 26.4, faScore: 79 },
  { ticker: "HCM", sector: "Chung khoan", epsGrowth: 22.1, faScore: 75 },
  { ticker: "VND", sector: "Chung khoan", epsGrowth: 20.8, faScore: 73 },
  { ticker: "PVD", sector: "Dau khi", epsGrowth: 16.5, faScore: 74 },
  { ticker: "GAS", sector: "Dau khi", epsGrowth: 8.9, faScore: 66 },
  { ticker: "PLX", sector: "Dau khi", epsGrowth: 6.4, faScore: 60 },
  { ticker: "PHR", sector: "Cao su", epsGrowth: 15.3, faScore: 72 },
  { ticker: "DPR", sector: "Cao su", epsGrowth: 13.8, faScore: 69 },
  { ticker: "HSG", sector: "Thep", epsGrowth: 12.1, faScore: 67 },
  { ticker: "NKG", sector: "Thep", epsGrowth: 10.5, faScore: 64 },
  { ticker: "GMD", sector: "Van tai bien", epsGrowth: 18.9, faScore: 77 },
  { ticker: "VOS", sector: "Van tai bien", epsGrowth: 25.6, faScore: 70 },
  { ticker: "PVT", sector: "Van tai bien", epsGrowth: 14.7, faScore: 71 },
  { ticker: "KDH", sector: "Bat dong san", epsGrowth: 8.1, faScore: 62 },
  { ticker: "DXG", sector: "Bat dong san", epsGrowth: 5.4, faScore: 55 },
  { ticker: "PDR", sector: "Bat dong san", epsGrowth: 4.2, faScore: 50 },
  { ticker: "DPM", sector: "Phan bon/Hoa chat", epsGrowth: -3.5, faScore: 48 },
  { ticker: "DCM", sector: "Phan bon/Hoa chat", epsGrowth: -1.8, faScore: 52 },
  { ticker: "VRE", sector: "Ban le", epsGrowth: 9.7, faScore: 63 },
  { ticker: "PNJ", sector: "Ban le", epsGrowth: 17.2, faScore: 76 },
  { ticker: "FRT", sector: "Ban le", epsGrowth: 22.9, faScore: 73 },
  { ticker: "REE", sector: "Nang luong/Dien", epsGrowth: 11.6, faScore: 68 },
  { ticker: "POW", sector: "Nang luong/Dien", epsGrowth: 6.8, faScore: 58 },
  { ticker: "NT2", sector: "Nang luong/Dien", epsGrowth: 5.1, faScore: 54 },
  { ticker: "VSH", sector: "Nang luong/Dien", epsGrowth: 13.4, faScore: 65 },
  { ticker: "VJC", sector: "Hang khong", epsGrowth: 19.3, faScore: 71 },
  { ticker: "HVN", sector: "Hang khong", epsGrowth: -8.2, faScore: 40 },
  { ticker: "GEX", sector: "Khu cong nghiep", epsGrowth: 16.1, faScore: 70 },
  { ticker: "KBC", sector: "Khu cong nghiep", epsGrowth: 14.5, faScore: 72 },
  { ticker: "IDC", sector: "Khu cong nghiep", epsGrowth: 12.8, faScore: 69 },
  { ticker: "SZC", sector: "Khu cong nghiep", epsGrowth: 10.2, faScore: 64 },
  { ticker: "BCM", sector: "Khu cong nghiep", epsGrowth: 8.6, faScore: 61 },
  { ticker: "TNG", sector: "Det may", epsGrowth: 23.7, faScore: 74 },
  { ticker: "MSH", sector: "Det may", epsGrowth: 18.4, faScore: 70 },
  { ticker: "STK", sector: "Det may", epsGrowth: 9.9, faScore: 59 },
  { ticker: "VHC", sector: "Xuat khau (Go, Thuy san)", epsGrowth: 20.6, faScore: 75 },
  { ticker: "ANV", sector: "Xuat khau (Go, Thuy san)", epsGrowth: 15.9, faScore: 68 },
  { ticker: "FMC", sector: "Xuat khau (Go, Thuy san)", epsGrowth: 13.2, faScore: 66 },
  { ticker: "IMP", sector: "Duoc pham", epsGrowth: 11.1, faScore: 63 },
  { ticker: "DHG", sector: "Duoc pham", epsGrowth: 7.5, faScore: 57 },
  { ticker: "DBC", sector: "Nong nghiep", epsGrowth: 26.8, faScore: 72 },
  { ticker: "HNG", sector: "Nong nghiep", epsGrowth: -12.4, faScore: 35 },
  { ticker: "BMP", sector: "Vat lieu xay dung", epsGrowth: 14.3, faScore: 67 },
  { ticker: "HT1", sector: "Vat lieu xay dung", epsGrowth: 3.8, faScore: 48 }
];

// backend/qms-src/app/api/cotuc/earnings-signal/route.ts
async function getUncached6(req) {
  try {
    const { searchParams } = new URL(req.url);
    const ticker = searchParams.get("ticker")?.toUpperCase();
    if (!ticker) return NextResponse.json({ error: "Thi\u1EBFu tham s\u1ED1 ticker." }, { status: 400 });
    const isBank = stockUniverse.find((s) => s.ticker === ticker)?.sector === "Ngan hang";
    const result = await buildEarningsSignalForTicker(ticker, isBank);
    if ("reason" in result) {
      console.error(`[api/cotuc/earnings-signal] ${ticker}: ${result.reason} - ${result.detail}`);
      return NextResponse.json({ error: "Kh\xF4ng \u0111\u1EE7 d\u1EEF li\u1EC7u KQKD cho m\xE3 n\xE0y.", reason: result.reason, detail: result.detail }, { status: 404 });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error("[api/cotuc/earnings-signal] L\u1ED7i:", err);
    return NextResponse.json({ error: "Kh\xF4ng th\u1EC3 t\xEDnh Earnings Signal l\xFAc n\xE0y." }, { status: 500 });
  }
}
var GET8 = withCdnCache(getUncached6, 300);

// backend/qms-src/app/api/cotuc/earnings-signals/route.ts
async function getUncached7() {
  try {
    const rows = (await storeList("season", { fields: ["ticker", "earningsSignal", "collectedAt"] })).map((r) => withDates(r, ["collectedAt"]));
    const signals = rows.filter((r) => r.earningsSignal).map((r) => r.earningsSignal);
    const generatedAt = rows.reduce((m, r) => r.collectedAt && (!m || r.collectedAt > m) ? r.collectedAt : m, null);
    return NextResponse.json({ generatedAt: generatedAt?.toISOString() ?? null, count: signals.length, signals }, { headers: CACHE_HEADERS });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
var GET9 = withCdnCache(getUncached7, 300);

// backend/qms-src/app/api/cotuc/fundamentals/route.ts
async function GET10() {
  try {
    const universe = await getCotucUniverse();
    const { fundamentals: raw, errors } = await fetchVndFundamentalsBulk(universe.tickers.map((t) => t.ticker));
    const fundamentals = raw.map((f) => {
      const core = [f.peRatio, f.roe, f.debtEquity].filter((v) => v !== null).length;
      return {
        ticker: f.ticker,
        price: null,
        peRatio: f.peRatio,
        roe: f.roe,
        debtEquity: f.debtEquity,
        rsi14: null,
        dataQuality: core === 3 ? "HARD_DATA" : core > 0 ? "PARTIAL" : "UNAVAILABLE",
        pbRatio: f.pbRatio,
        epsTtm: f.epsTtm,
        bvps: f.bvps,
        dividendYield: f.dividendYield,
        beta: f.beta,
        latestQuarter: f.latestQuarter
      };
    });
    return NextResponse.json(
      {
        generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
        source: "VNDIRECT",
        universeSource: universe.source,
        totalRequested: fundamentals.length,
        hardDataCount: fundamentals.filter((f) => f.dataQuality === "HARD_DATA").length,
        errors,
        fundamentals
      },
      { headers: { "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=7200" } }
    );
  } catch (err) {
    console.error("[api/cotuc/fundamentals] L\u1ED7i:", err);
    return NextResponse.json({ error: "Kh\xF4ng th\u1EC3 t\u1EA3i d\u1EEF li\u1EC7u c\u01A1 b\u1EA3n l\xFAc n\xE0y." }, { status: 500 });
  }
}

// backend/qms-src/lib/cotuc/vci-balance-sheet-adapter.ts
var IQ_BASE_URL3 = "https://iq.vietcap.com.vn/api/iq-insight-service";
async function fetchQuarterlyBalance(ticker) {
  try {
    const url = `${IQ_BASE_URL3}/v1/company/${ticker}/financial-statement?section=BALANCE_SHEET&period=quarterly`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", Accept: "application/json" },
      cache: "no-store"
    });
    if (!res.ok) {
      return { ticker, available: false, quarters: [], error: `VCI HTTP ${res.status}` };
    }
    const json = await res.json();
    if (json?.successful !== true) {
      const reason = json?.exception ?? json?.msg ?? "Kh\xF4ng r\xF5 nguy\xEAn nh\xE2n";
      return { ticker, available: false, quarters: [], error: `VCI b\xE1o l\u1ED7i: ${String(reason).slice(0, 150)}` };
    }
    const rawRows = Array.isArray(json?.data?.quarters) ? json.data.quarters : [];
    const quarters = rawRows.map((row) => {
      const year = Number(row.yearReport);
      const quarter = Number(row.lengthReport);
      if (!year || !quarter || quarter < 1 || quarter > 4) return null;
      const totalAssets = row.bsa53 ?? null;
      const totalLiabilities = row.bsa54 ?? null;
      const totalEquity = row.bsa78 ?? null;
      const currentAssets = row.bsa1 ?? null;
      const currentLiabilities = row.bsa55 ?? null;
      const longTermDebt = row.bsa67 ?? null;
      return {
        ticker,
        year,
        quarter,
        totalAssets: totalAssets !== null ? Number(totalAssets) : null,
        totalLiabilities: totalLiabilities !== null ? Number(totalLiabilities) : null,
        totalEquity: totalEquity !== null ? Number(totalEquity) : null,
        currentAssets: currentAssets !== null ? Number(currentAssets) : null,
        currentLiabilities: currentLiabilities !== null ? Number(currentLiabilities) : null,
        longTermDebt: longTermDebt !== null ? Number(longTermDebt) : null,
        periodLabel: `Q${quarter}/${year}`
      };
    }).filter((r) => r !== null).sort((a, b) => b.year - a.year || b.quarter - a.quarter);
    if (quarters.length === 0) {
      return { ticker, available: false, quarters: [], error: "VCI tr\u1EA3 v\u1EC1 th\xE0nh c\xF4ng nh\u01B0ng kh\xF4ng c\xF3 d\xF2ng qu\xFD h\u1EE3p l\u1EC7 n\xE0o" };
    }
    return { ticker, available: true, quarters };
  } catch (err) {
    return { ticker, available: false, quarters: [], error: err instanceof Error ? err.message : String(err) };
  }
}
async function fetchQuarterlyBalanceBatch(tickers) {
  const results = await Promise.allSettled(tickers.map((t) => fetchQuarterlyBalance(t)));
  return results.map(
    (r, i) => r.status === "fulfilled" ? r.value : { ticker: tickers[i], available: false, quarters: [], error: "Promise rejected" }
  );
}

// backend/qms-src/lib/cotuc/dividend-quality-score.ts
var SAVINGS_RATE_12M = 6.8;
function scorePayoutRatio(payoutPct) {
  if (payoutPct >= 30 && payoutPct <= 70) return 100;
  if (payoutPct < 30) return Math.max(0, payoutPct / 30 * 100);
  if (payoutPct <= 90) return 100 - (payoutPct - 70) / 20 * 50;
  return Math.max(0, 50 - (payoutPct - 90) / 10 * 50);
}
function scoreConsecutiveYears(years) {
  return Math.min(100, years / 5 * 100);
}
function scoreDebtEquityVsIndustry(debtEquity, industryMedian) {
  if (industryMedian <= 0) return 50;
  if (debtEquity <= industryMedian) return 100;
  return Math.max(0, 100 - (debtEquity - industryMedian) / industryMedian * 100);
}
function calculateTier1Score(input) {
  const parts = [];
  if (input.payoutRatioPct !== null) parts.push(scorePayoutRatio(input.payoutRatioPct));
  if (input.consecutiveYears !== null) parts.push(scoreConsecutiveYears(input.consecutiveYears));
  if (input.debtEquity !== null && input.industryMedianDebtEquity !== null) {
    parts.push(scoreDebtEquityVsIndustry(input.debtEquity, input.industryMedianDebtEquity));
  }
  if (parts.length === 0) return null;
  return parts.reduce((a, b) => a + b, 0) / parts.length;
}
function calculateTier2Score(input) {
  if (input.earningsScore === null) return null;
  const penalty = input.hasRedFlag ? 30 : 0;
  return Math.max(0, input.earningsScore - penalty);
}
function detectDividendRedFlag(netProfitYoYPct, latestDps, previousDps) {
  if (netProfitYoYPct === null || latestDps === null || previousDps === null) return false;
  return netProfitYoYPct < -20 && latestDps >= previousDps;
}
function scorePeVsIndustry(pe, industryMedianPe) {
  if (industryMedianPe <= 0) return 50;
  if (pe <= industryMedianPe) return 100;
  return Math.max(0, 100 - (pe - industryMedianPe) / industryMedianPe * 100);
}
function scoreYieldVsSavings(yieldPct, savingsRate = SAVINGS_RATE_12M) {
  if (savingsRate <= 0) return 50;
  return Math.max(0, Math.min(100, yieldPct / savingsRate * 100));
}
function calculateTier3Score(input) {
  const parts = [];
  if (input.pe !== null && input.industryMedianPe !== null) parts.push(scorePeVsIndustry(input.pe, input.industryMedianPe));
  if (input.dividendYieldPct !== null) parts.push(scoreYieldVsSavings(input.dividendYieldPct));
  if (parts.length === 0) return null;
  return parts.reduce((a, b) => a + b, 0) / parts.length;
}
function calculateConsecutiveYears(events) {
  const cashEvents = events.filter((e) => e.eventType === "CASH" && e.valuePerShare !== null);
  if (cashEvents.length === 0) return 0;
  const dpsByYear = /* @__PURE__ */ new Map();
  for (const e of cashEvents) {
    const dateStr = e.exrightDate ?? e.publicDate;
    if (!dateStr) continue;
    const year = new Date(dateStr).getFullYear();
    if (Number.isNaN(year)) continue;
    dpsByYear.set(year, (dpsByYear.get(year) ?? 0) + (e.valuePerShare ?? 0));
  }
  let years = Array.from(dpsByYear.keys()).sort((a, b) => b - a);
  const currentYear = (/* @__PURE__ */ new Date()).getFullYear();
  if (years.length > 0 && years[0] === currentYear) {
    years = years.slice(1);
  }
  if (years.length === 0) return 0;
  let consecutive = 1;
  for (let i = 0; i < years.length - 1; i++) {
    const currentYearInLoop = years[i];
    const prevYear = years[i + 1];
    if (currentYearInLoop - prevYear !== 1) break;
    const currentDps = dpsByYear.get(currentYearInLoop) ?? 0;
    const prevDps = dpsByYear.get(prevYear) ?? 0;
    if (currentDps >= prevDps) {
      consecutive++;
    } else {
      break;
    }
  }
  return consecutive;
}
function calculateMedian(values) {
  const nums = values.filter((v) => v !== null).sort((a, b) => a - b);
  if (nums.length === 0) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 === 0 ? (nums[mid - 1] + nums[mid]) / 2 : nums[mid];
}
function calculateFScoreLite(current, yearAgo) {
  const details = {
    roaPositive: null,
    roaIncreasing: null,
    leverageDecreasing: null,
    currentRatioIncreasing: null,
    grossMarginIncreasing: null,
    assetTurnoverIncreasing: null
  };
  const roaCurrent = current.netProfit !== null && current.totalAssets && current.totalAssets !== 0 ? current.netProfit / current.totalAssets : null;
  if (roaCurrent !== null) details.roaPositive = roaCurrent > 0;
  if (yearAgo) {
    const roaPrev = yearAgo.netProfit !== null && yearAgo.totalAssets && yearAgo.totalAssets !== 0 ? yearAgo.netProfit / yearAgo.totalAssets : null;
    if (roaCurrent !== null && roaPrev !== null) details.roaIncreasing = roaCurrent > roaPrev;
    const leverageCurrent = current.longTermDebt !== null && current.totalAssets && current.totalAssets !== 0 ? current.longTermDebt / current.totalAssets : null;
    const leveragePrev = yearAgo.longTermDebt !== null && yearAgo.totalAssets && yearAgo.totalAssets !== 0 ? yearAgo.longTermDebt / yearAgo.totalAssets : null;
    if (leverageCurrent !== null && leveragePrev !== null) details.leverageDecreasing = leverageCurrent < leveragePrev;
    const currentRatioCurrent = current.currentAssets !== null && current.currentLiabilities && current.currentLiabilities !== 0 ? current.currentAssets / current.currentLiabilities : null;
    const currentRatioPrev = yearAgo.currentAssets !== null && yearAgo.currentLiabilities && yearAgo.currentLiabilities !== 0 ? yearAgo.currentAssets / yearAgo.currentLiabilities : null;
    if (currentRatioCurrent !== null && currentRatioPrev !== null) details.currentRatioIncreasing = currentRatioCurrent > currentRatioPrev;
    const grossMarginCurrent = current.grossProfit !== null && current.revenue && current.revenue !== 0 ? current.grossProfit / current.revenue : null;
    const grossMarginPrev = yearAgo.grossProfit !== null && yearAgo.revenue && yearAgo.revenue !== 0 ? yearAgo.grossProfit / yearAgo.revenue : null;
    if (grossMarginCurrent !== null && grossMarginPrev !== null) details.grossMarginIncreasing = grossMarginCurrent > grossMarginPrev;
    const assetTurnoverCurrent = current.revenue !== null && current.totalAssets && current.totalAssets !== 0 ? current.revenue / current.totalAssets : null;
    const assetTurnoverPrev = yearAgo.revenue !== null && yearAgo.totalAssets && yearAgo.totalAssets !== 0 ? yearAgo.revenue / yearAgo.totalAssets : null;
    if (assetTurnoverCurrent !== null && assetTurnoverPrev !== null) details.assetTurnoverIncreasing = assetTurnoverCurrent > assetTurnoverPrev;
  }
  const score = Object.values(details).filter((v) => v === true).length;
  return { score, maxScore: 6, details };
}

// backend/qms-src/app/api/cotuc/quality-score/route.ts
async function getUncached8() {
  const tickers = DIVIDEND_STOCKS.map((s) => s.ticker);
  const sectorByTicker = new Map(DIVIDEND_STOCKS.map((s) => [s.ticker, s.sector]));
  try {
    const [incomeResults, balanceResults, eventsResults, quotes] = await Promise.all([
      fetchQuarterlyIncomeBatch(tickers),
      fetchQuarterlyBalanceBatch(tickers),
      fetchDividendEventsBatch(tickers),
      fetchQuoteBatch(tickers)
    ]);
    const incomeMap = new Map(incomeResults.map((r) => [r.ticker, r]));
    const balanceMap = new Map(balanceResults.map((r) => [r.ticker, r]));
    const eventsMap = new Map(eventsResults.map((r) => [r.ticker, r]));
    const rawByTicker = tickers.map((ticker) => {
      const sector = sectorByTicker.get(ticker) ?? "Khac";
      const income = incomeMap.get(ticker);
      const balance = balanceMap.get(ticker);
      const events = eventsMap.get(ticker);
      const quote = quotes[ticker];
      const last4 = income?.available ? income.quarters.slice(0, 4) : [];
      const hasFull4 = last4.length === 4;
      const epsTTM = hasFull4 ? last4.reduce((s, q) => s + (q.eps ?? 0), 0) : null;
      const netProfitTTM = hasFull4 ? last4.reduce((s, q) => s + (q.netProfit ?? 0), 0) : null;
      const latestBalance = balance?.available ? balance.quarters[0] : null;
      const totalEquity = latestBalance?.totalEquity ?? null;
      const totalLiabilities = latestBalance?.totalLiabilities ?? null;
      const debtEquity = totalLiabilities !== null && totalEquity ? totalLiabilities / totalEquity : null;
      const incomeQ0 = income?.available ? income.quarters[0] : null;
      const incomeQ4 = income?.available ? income.quarters[4] : null;
      const balanceQ4 = balance?.available ? balance.quarters[4] : null;
      const fScoreResult = calculateFScoreLite(
        {
          netProfit: incomeQ0?.netProfit ?? null,
          totalAssets: latestBalance?.totalAssets ?? null,
          longTermDebt: latestBalance?.longTermDebt ?? null,
          currentAssets: latestBalance?.currentAssets ?? null,
          currentLiabilities: latestBalance?.currentLiabilities ?? null,
          revenue: incomeQ0?.revenue ?? null,
          grossProfit: incomeQ0?.grossProfit ?? null
        },
        incomeQ4 && balanceQ4 ? {
          netProfit: incomeQ4.netProfit,
          totalAssets: balanceQ4.totalAssets,
          longTermDebt: balanceQ4.longTermDebt,
          currentAssets: balanceQ4.currentAssets,
          currentLiabilities: balanceQ4.currentLiabilities,
          revenue: incomeQ4.revenue,
          grossProfit: incomeQ4.grossProfit
        } : null
      );
      const price = quote?.price ?? null;
      const pe = price !== null && epsTTM !== null && epsTTM > 0 ? price / epsTTM : null;
      const lifecycle = events?.available ? buildLifecycleEvents(ticker, events.rawEvents) : [];
      const cashEvents = lifecycle.filter((e) => e.eventType === "CASH");
      const latestCash = cashEvents[0] ?? null;
      const previousCash = cashEvents[1] ?? null;
      const payoutRatioPct = latestCash?.valuePerShare !== null && latestCash?.valuePerShare !== void 0 && epsTTM && epsTTM > 0 ? latestCash.valuePerShare / epsTTM * 100 : null;
      const consecutiveYears = cashEvents.length > 0 ? calculateConsecutiveYears(lifecycle) : null;
      const growthResult = income?.available ? calculateEarningsGrowth(ticker, income.quarters) : null;
      const earningsScore = growthResult?.earningsScore ?? null;
      const hasRedFlag = detectDividendRedFlag(
        growthResult?.profitGrowthYoY ?? null,
        latestCash?.valuePerShare ?? null,
        previousCash?.valuePerShare ?? null
      );
      const dividendYieldPct = latestCash?.valuePerShare && price ? latestCash.valuePerShare / price * 100 : null;
      return { ticker, sector, debtEquity, pe, payoutRatioPct, consecutiveYears, earningsScore, hasRedFlag, dividendYieldPct, profitGrowthYoY: growthResult?.profitGrowthYoY ?? null, fScore: fScoreResult.score };
    });
    const allDebtEquities = rawByTicker.map((r) => r.debtEquity);
    const allPe = rawByTicker.map((r) => r.pe);
    const marketMedianDebtEquity = calculateMedian(allDebtEquities);
    const marketMedianPe = calculateMedian(allPe);
    const sectorGroups = /* @__PURE__ */ new Map();
    rawByTicker.forEach((r) => {
      const list = sectorGroups.get(r.sector) ?? [];
      list.push(r);
      sectorGroups.set(r.sector, list);
    });
    const industryMedianDebtEquity = /* @__PURE__ */ new Map();
    const industryMedianPe = /* @__PURE__ */ new Map();
    const usedMarketWideFallback = /* @__PURE__ */ new Map();
    sectorGroups.forEach((list, sector) => {
      const hasEnoughInSector = list.length >= 2;
      industryMedianDebtEquity.set(sector, hasEnoughInSector ? calculateMedian(list.map((r) => r.debtEquity)) : marketMedianDebtEquity);
      industryMedianPe.set(sector, hasEnoughInSector ? calculateMedian(list.map((r) => r.pe)) : marketMedianPe);
      usedMarketWideFallback.set(sector, !hasEnoughInSector);
    });
    const results = rawByTicker.map((r) => {
      const tier1 = calculateTier1Score({
        payoutRatioPct: r.payoutRatioPct,
        consecutiveYears: r.consecutiveYears,
        debtEquity: r.debtEquity,
        industryMedianDebtEquity: industryMedianDebtEquity.get(r.sector) ?? null
      });
      const tier2 = calculateTier2Score({ earningsScore: r.earningsScore, hasRedFlag: r.hasRedFlag });
      const tier3 = calculateTier3Score({
        pe: r.pe,
        industryMedianPe: industryMedianPe.get(r.sector) ?? null,
        dividendYieldPct: r.dividendYieldPct
      });
      return {
        ticker: r.ticker,
        sector: r.sector,
        tier1,
        tier2,
        tier3,
        details: {
          payoutRatioPct: r.payoutRatioPct,
          profitGrowthYoY: r.profitGrowthYoY,
          fScore: r.fScore,
          consecutiveYears: r.consecutiveYears,
          debtEquity: r.debtEquity,
          industryMedianDebtEquity: industryMedianDebtEquity.get(r.sector) ?? null,
          pe: r.pe,
          industryMedianPe: industryMedianPe.get(r.sector) ?? null,
          dividendYieldPct: r.dividendYieldPct,
          hasRedFlag: r.hasRedFlag,
          usedMarketWideMedianFallback: usedMarketWideFallback.get(r.sector) ?? false
        }
      };
    });
    return NextResponse.json({
      generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      note: "Tang 4 (RS 3 thang + Red Flag) tinh o frontend - da co san client-side. Ket hop voi tier1/tier2/tier3 o day theo trong so 30/30/25/15 de ra Dividend Quality Score cuoi cung.",
      results
    });
  } catch (err) {
    console.error("[api/cotuc/quality-score] L\u1ED7i:", err);
    return NextResponse.json({ error: "Kh\xF4ng th\u1EC3 t\xEDnh Dividend Quality Score l\xFAc n\xE0y." }, { status: 500 });
  }
}
var GET11 = withCdnCache(getUncached8, 300);

// backend/qms-src/lib/cotuc/timing-v3/seasonality/announce-date-model.ts
var WEAK_ANNOUNCE_PRIOR = { mu0: 30, kappa0: 1, a0: 1.5, b0: 1.5 * 15 * 15 };

// backend/qms-src/lib/cotuc/timing-v3/seasonality/scan-seasonal-opportunities.ts
function scanSeasonalOpportunities(inputs, options = {}) {
  const minLowerBound = options.minLowerBound ?? 0.5;
  const opportunities = [];
  for (const { ticker, quarter, stats } of inputs) {
    if (!stats.selectedWindowId || !stats.reactionProbability) continue;
    const window = stats.windows.find((w) => w.id === stats.selectedWindowId && w.selected);
    if (!window) continue;
    const lowerBound = stats.reactionProbability.ci[0];
    if (lowerBound < minLowerBound) continue;
    opportunities.push({
      ticker,
      quarter,
      reactionProbabilityLowerBound: lowerBound,
      reactionProbabilityMean: stats.reactionProbability.mean,
      expectedNetReturn: window.netExpectancyLcb,
      nEvents: window.nEvents,
      window: { entryFrom: window.entryFrom, entryTo: window.entryTo, exitOffset: window.exitOffset }
    });
  }
  opportunities.sort((a, b) => b.reactionProbabilityLowerBound - a.reactionProbabilityLowerBound);
  return options.limit !== void 0 ? opportunities.slice(0, options.limit) : opportunities;
}

// backend/qms-src/lib/cotuc/timing-v3/seasonality/opportunities.ts
function buildSeasonalOpportunities(statsByTicker, { watchLimit = 12 } = {}) {
  const inputs = [];
  const watch = [];
  for (const [ticker, byQ] of Object.entries(statsByTicker)) {
    for (const q of [1, 2, 3, 4]) {
      const stats = byQ[String(q)];
      if (!stats) continue;
      inputs.push({ ticker, quarter: q, stats });
      if (stats.selectedWindowId) continue;
      const cand = stats.windows.filter((w) => w.fdrQValue <= 0.2 || w.netExpectancyLcb > 0).sort((a, b) => a.fdrQValue - b.fdrQValue || b.netExpectancyLcb - a.netExpectancyLcb)[0];
      if (!cand) continue;
      const missing = [];
      if (cand.nEvents < DEFAULT_GATING.minEvents) missing.push(`c\u1EA7n \u2265 ${DEFAULT_GATING.minEvents} k\u1EF3 (\u0111ang ${cand.nEvents})`);
      if (cand.fdrQValue > DEFAULT_GATING.maxFdrQValue) missing.push(`q-value ${cand.fdrQValue.toFixed(2)} > ${DEFAULT_GATING.maxFdrQValue}`);
      if (cand.netExpectancyLcb <= 0) missing.push("c\u1EADn d\u01B0\u1EDBi l\u1EE3i nhu\u1EADn r\xF2ng \u2264 0");
      if (cand.oosMeanNet !== null && cand.oosMeanNet < DEFAULT_GATING.minOosMeanNetIfAvailable) missing.push("ngo\xE0i m\u1EABu \xE2m");
      watch.push({
        ticker,
        quarter: q,
        windowId: cand.id,
        label: cand.label,
        nEvents: cand.nEvents,
        netExpectancy: cand.netExpectancy,
        netExpectancyLcb: cand.netExpectancyLcb,
        winRate: cand.winRate,
        fdrQValue: cand.fdrQValue,
        missing
      });
    }
  }
  watch.sort((a, b) => a.missing.length - b.missing.length || a.fdrQValue - b.fdrQValue || b.netExpectancyLcb - a.netExpectancyLcb);
  return { opportunities: scanSeasonalOpportunities(inputs, { limit: 20 }), watchlist: watch.slice(0, watchLimit) };
}

// backend/qms-src/app/api/cotuc/seasonal-opportunities/route.ts
async function getUncached9() {
  try {
    const rows = (await storeList("season", { fields: ["ticker", "stats", "finalizedAt"] })).map((r) => withDates(r, ["finalizedAt"]));
    const statsByTicker = Object.fromEntries(rows.filter((r) => r.stats).map((r) => [r.ticker, r.stats]));
    const asOf = rows.reduce((m, r) => r.finalizedAt && (!m || r.finalizedAt > m) ? r.finalizedAt : m, null);
    return NextResponse.json({ asOf: asOf?.toISOString() ?? null, tickers: rows.length, ...buildSeasonalOpportunities(statsByTicker) }, { headers: CACHE_HEADERS });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
var GET12 = withCdnCache(getUncached9, 300);

// backend/qms-src/lib/locnganh/tracking-store.ts
function toTrack(r) {
  const d = withDates(r, ["issuedAt", "outcomeRecordedAt"]);
  return {
    ...r,
    level: r.level,
    components: r.components ?? [],
    issuedAt: d.issuedAt.toISOString(),
    outcome: r.outcome == null ? null : r.outcome ? 1 : 0,
    outcomeRecordedAt: d.outcomeRecordedAt?.toISOString() ?? null
  };
}

// backend/qms-src/lib/cotuc/timing-v3/decision/signal-tracking-log.ts
function createTrackingStore() {
  return { records: /* @__PURE__ */ new Map(), cusum: createCusumState() };
}
function recordSignal(store, record) {
  if (store.records.has(record.id)) throw new Error(`recordSignal: id \u0111\xE3 t\u1ED3n t\u1EA1i: ${record.id}`);
  store.records.set(record.id, { ...record });
}
function recordOutcome(store, id, outcome, recordedAt, options = {}) {
  const rec = store.records.get(id);
  if (!rec) throw new Error(`recordOutcome: kh\xF4ng t\xECm th\u1EA5y t\xEDn hi\u1EC7u id=${id}`);
  if (rec.outcome !== void 0) throw new Error(`recordOutcome: id=${id} \u0111\xE3 c\xF3 k\u1EBFt qu\u1EA3, kh\xF4ng ghi \u0111\xE8`);
  rec.outcome = outcome;
  rec.outcomeRecordedAt = recordedAt;
  store.cusum = cusumUpdate(store.cusum, outcome, options.cusumTarget ?? 0.5, options.cusumK ?? 0.05, options.cusumH ?? 5);
}
function resolvedOutcomes(store) {
  return [...store.records.values()].filter((r) => r.outcome !== void 0);
}
function rollingAccuracy(store, windowSize) {
  const resolved = resolvedOutcomes(store).sort((a, b) => a.issuedAt.localeCompare(b.issuedAt));
  if (resolved.length === 0) return null;
  const slice = windowSize ? resolved.slice(-windowSize) : resolved;
  return slice.reduce((a, r) => a + r.outcome, 0) / slice.length;
}
function brierScoreFromStore(store) {
  const resolved = resolvedOutcomes(store);
  if (resolved.length === 0) return null;
  const sum = resolved.reduce((a, r) => a + (r.predictedProbability - r.outcome) ** 2, 0);
  return sum / resolved.length;
}
function createCusumState() {
  return { posSum: 0, negSum: 0, n: 0, alarmed: false, alarmDirection: null };
}
function cusumUpdate(state, observed, target, k, h) {
  const z = observed - target;
  const posSum = Math.max(0, state.posSum + z - k);
  const negSum = Math.min(0, state.negSum + z + k);
  const n = state.n + 1;
  const alarmedHigh = posSum > h;
  const alarmedLow = -negSum > h;
  const alarmed = alarmedHigh || alarmedLow;
  return { posSum, negSum, n, alarmed, alarmDirection: alarmed ? alarmedLow ? "LOW" : "HIGH" : null };
}

// backend/qms-src/lib/cotuc/timing-v3/decision/tracking.ts
var ROLLING_WINDOW = 20;
function summarizeTracking(rows) {
  const store = createTrackingStore();
  const sorted = [...rows].sort((a, b) => a.issuedAt.localeCompare(b.issuedAt));
  for (const r of sorted) {
    recordSignal(store, { id: r.id, ticker: r.ticker, predictedProbability: r.predictedProbability, issuedAt: r.issuedAt, components: r.components });
  }
  const resolved = sorted.filter((r) => r.outcome !== null);
  const meanPredicted = resolved.length ? resolved.reduce((a, r) => a + r.predictedProbability, 0) / resolved.length : null;
  const byResolution = [...resolved].sort((a, b) => (a.outcomeRecordedAt ?? a.issuedAt).localeCompare(b.outcomeRecordedAt ?? b.issuedAt));
  for (const r of byResolution) {
    recordOutcome(store, r.id, r.outcome, r.outcomeRecordedAt ?? r.issuedAt, { cusumTarget: meanPredicted ?? 0.5 });
  }
  const levels = ["FAVORABLE", "WATCH"];
  return {
    totalSignals: rows.length,
    resolvedSignals: resolved.length,
    rollingAccuracy: rollingAccuracy(store, ROLLING_WINDOW),
    rollingWindowSize: ROLLING_WINDOW,
    brierScore: brierScoreFromStore(store),
    cusum: store.cusum,
    meanPredicted,
    byLevel: levels.map((level) => {
      const all = rows.filter((r) => r.level === level);
      const res = all.filter((r) => r.outcome !== null);
      return { level, total: all.length, resolved: res.length, hitRate: res.length ? res.reduce((a, r) => a + r.outcome, 0) / res.length : null };
    })
  };
}

// backend/qms-src/lib/locnganh/tracking.ts
function summarizeSectorTracking(rows) {
  return summarizeTracking(rows.map((r) => ({
    id: r.id,
    ticker: r.sectorCode,
    windowId: r.windowId,
    level: r.level,
    predictedProbability: r.predictedProbability,
    components: r.components,
    exDate: r.transitionDate,
    exDateStatus: "CONFIRMED",
    entryDate: r.entryDate,
    plannedExitDate: r.plannedExitDate,
    issuedAt: r.issuedAt,
    outcome: r.outcome,
    realizedCar: r.realizedCar,
    exitDate: r.exitDate,
    outcomeRecordedAt: r.outcomeRecordedAt
  })));
}

// backend/qms-src/app/api/locnganh/signal-tracking/route.ts
async function GET13() {
  let rows;
  try {
    rows = (await storeList("sectortrack")).map(toTrack).sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)).slice(0, 2e3);
  } catch (e) {
    console.error("[api/locnganh/signal-tracking]", e);
    return NextResponse.json({ error: "Kh\xF4ng \u0111\u1ECDc \u0111\u01B0\u1EE3c s\u1ED5 theo d\xF5i t\xEDn hi\u1EC7u ng\xE0nh l\xFAc n\xE0y.", code: cotucErrorCode(e) }, { status: 503 });
  }
  return NextResponse.json({ summary: summarizeSectorTracking(rows), recent: rows.slice(0, 30) }, { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=900" } });
}

// backend/qms-src/lib/market-data/technical-indicators.ts
function calculateSMA(closes, period) {
  if (closes.length < period) return null;
  const slice = closes.slice(closes.length - period);
  const sum = slice.reduce((a, b) => a + b, 0);
  return Math.round(sum / period * 100) / 100;
}
function percentVsMA(closes, period) {
  const ma = calculateSMA(closes, period);
  if (ma === null || ma === 0) return null;
  const lastClose = closes[closes.length - 1];
  return Math.round((lastClose - ma) / ma * 1e3) / 10;
}
function classifyMa50Status(closes) {
  const pct = percentVsMA(closes, 50);
  if (pct === null) return "safe";
  if (pct < -3) return "broken";
  if (pct < 0) return "warning";
  return "safe";
}
function calculateRelativeStrength(stockCloses, benchmarkCloses, periodDays) {
  if (stockCloses.length < periodDays + 1 || benchmarkCloses.length < periodDays + 1) {
    return null;
  }
  const stockStart = stockCloses[stockCloses.length - 1 - periodDays];
  const stockEnd = stockCloses[stockCloses.length - 1];
  const benchStart = benchmarkCloses[benchmarkCloses.length - 1 - periodDays];
  const benchEnd = benchmarkCloses[benchmarkCloses.length - 1];
  if (stockStart === 0 || benchStart === 0) return null;
  const stockPctChange = (stockEnd - stockStart) / stockStart * 100;
  const benchPctChange = (benchEnd - benchStart) / benchStart * 100;
  return Math.round((stockPctChange - benchPctChange) * 10) / 10;
}
function calculateVolumeSpikeRatio(bars, avgPeriod = 20) {
  if (bars.length < avgPeriod + 1) return null;
  const recentVolumes = bars.slice(bars.length - 1 - avgPeriod, bars.length - 1).map((b) => b.volume);
  const avgVolume = recentVolumes.reduce((a, b) => a + b, 0) / recentVolumes.length;
  if (avgVolume === 0) return null;
  const latestVolume = bars[bars.length - 1].volume;
  return Math.round(latestVolume / avgVolume * 100) / 100;
}
function extractCloses(bars) {
  return bars.map((b) => b.close);
}

// backend/qms-src/app/api/market-data/route.ts
var BATCH_SIZE = 10;
var BATCH_DELAY_MS = 250;
async function fetchOneTicker(ticker, vnIndexCloses) {
  const ohlcvResult = await fetchOhlcvHistory(ticker, "6mo");
  if (!ohlcvResult.success || !ohlcvResult.data) {
    return {
      ticker,
      latestClose: null,
      ma50: null,
      ma50Status: "safe",
      relativeStrength3m: null,
      volumeSpikeRatio: null,
      error: ohlcvResult.error
    };
  }
  const bars = ohlcvResult.data;
  const closes = extractCloses(bars);
  const ma50 = calculateSMA(closes, 50);
  const ma50Status = classifyMa50Status(closes);
  const rs3m = calculateRelativeStrength(closes, vnIndexCloses, 60);
  const volSpike = calculateVolumeSpikeRatio(bars, 20);
  return {
    ticker,
    latestClose: closes.length > 0 ? closes[closes.length - 1] : null,
    ma50,
    ma50Status,
    relativeStrength3m: rs3m,
    volumeSpikeRatio: volSpike
  };
}
async function getUncached10(request) {
  const { searchParams } = new URL(request.url);
  const limitParam = searchParams.get("limit");
  const limit = limitParam ? Math.min(Number(limitParam), stockUniverse.length) : stockUniverse.length;
  const tickersToFetch = stockUniverse.slice(0, limit).map((s) => s.ticker);
  try {
    const vnIndexResult = await fetchOhlcvHistory("^VNINDEX.VN", "6mo");
    const vnIndexCloses = vnIndexResult.success && vnIndexResult.data ? extractCloses(vnIndexResult.data) : [];
    const vnIndexLatestClose = vnIndexCloses.length > 0 ? vnIndexCloses[vnIndexCloses.length - 1] : null;
    const results = [];
    for (let i = 0; i < tickersToFetch.length; i += BATCH_SIZE) {
      const batch = tickersToFetch.slice(i, i + BATCH_SIZE);
      const batchResults = await Promise.all(
        batch.map((ticker) => fetchOneTicker(ticker, vnIndexCloses))
      );
      results.push(...batchResults);
      if (i + BATCH_SIZE < tickersToFetch.length) {
        await new Promise((r) => setTimeout(r, BATCH_DELAY_MS));
      }
    }
    const response = {
      generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      vnIndexLatestClose,
      tickers: results
    };
    return NextResponse.json(response);
  } catch (err) {
    console.error("[api/market-data] Loi khong xac dinh:", err);
    return NextResponse.json(
      { error: "Khong the lay du lieu thi truong luc nay." },
      { status: 500 }
    );
  }
}
var GET14 = withCdnCache(getUncached10, 60);

// backend/qms-src/app/api/market-data/breadth/route.ts
async function getUncached11() {
  try {
    const tickers = stockUniverse.map((s) => s.ticker);
    const quotes = await fetchQuoteBatch(tickers);
    let advancers = 0;
    let decliners = 0;
    let unchanged = 0;
    let noData = 0;
    for (const ticker of tickers) {
      const q = quotes[ticker];
      if (!q || q.price === null || q.changePct === null) {
        noData++;
        continue;
      }
      if (q.changePct > 0) advancers++;
      else if (q.changePct < 0) decliners++;
      else unchanged++;
    }
    return NextResponse.json({
      generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      advancers,
      decliners,
      unchanged,
      noData,
      totalUniverse: tickers.length
    });
  } catch (err) {
    console.error("[api/market-data/breadth] Loi:", err);
    return NextResponse.json(
      { error: "Khong tinh duoc do rong thi truong." },
      { status: 500 }
    );
  }
}
var GET15 = withCdnCache(getUncached11, 60);

// backend/qms-src/app/api/ohlcv/route.ts
var INDEX_TICKERS = /* @__PURE__ */ new Set(["VNINDEX", "VN-INDEX", "HNXINDEX", "HNX-INDEX"]);
async function getUncached12(request) {
  const { searchParams } = new URL(request.url);
  const ticker = searchParams.get("ticker");
  const range = searchParams.get("range") ?? "3mo";
  const limit = Number(searchParams.get("limit") ?? "30");
  if (!ticker) {
    return NextResponse.json({ error: "Thieu tham so ticker." }, { status: 400 });
  }
  const normalized = ticker.trim().toUpperCase();
  const isIndex = INDEX_TICKERS.has(normalized);
  const result = isIndex ? await fetchIndexOhlcvHistory(normalized.replace("-", ""), 120) : await fetchOhlcvHistory(ticker, range);
  if (!result.success || !result.data) {
    return NextResponse.json(
      { error: result.error ?? "Khong lay duoc du lieu OHLCV." },
      { status: 502 }
    );
  }
  const recentBars = result.data.slice(-limit);
  return NextResponse.json({ ticker, bars: recentBars });
}
var GET16 = withCdnCache(getUncached12, 60);

// backend/qms-src/app/api/proxy/yahoo/route.ts
var CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};
async function getUncached13(request) {
  const { searchParams } = new URL(request.url);
  const symbolsParam = searchParams.get("symbols");
  if (!symbolsParam) {
    return NextResponse.json({ error: "Thieu tham so symbols." }, { status: 400, headers: CORS_HEADERS });
  }
  const tickers = symbolsParam.split(",").map((s) => s.trim()).filter(Boolean);
  if (tickers.length === 0) {
    return NextResponse.json({ error: "Danh sach symbols rong." }, { status: 400, headers: CORS_HEADERS });
  }
  const quotes = await fetchQuoteBatch(tickers);
  return NextResponse.json(quotes, { headers: CORS_HEADERS });
}
var GET17 = withCdnCache(getUncached13, 60);

// backend/qms-src/lib/market-data/vci-listing-adapter.ts
var TRADING_URL = "https://trading.vietcap.com.vn/api";
async function fetchSymbolsByGroup(group) {
  try {
    const url = `${TRADING_URL}/price/symbols/getByGroup?group=${group}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        Accept: "application/json"
      },
      cache: "no-store"
    });
    if (!res.ok) {
      return { success: false, data: null, error: `VCI tra ve HTTP ${res.status} cho nhom ${group}` };
    }
    const json = await res.json();
    const symbols = Array.isArray(json) ? json.map((item) => typeof item === "string" ? item : item?.symbol).filter((s) => !!s) : [];
    if (symbols.length === 0) {
      return { success: false, data: null, error: `Khong parse duoc danh sach ma tu response VCI (nhom ${group})` };
    }
    return { success: true, data: symbols };
  } catch (err) {
    return { success: false, data: null, error: err instanceof Error ? err.message : String(err) };
  }
}
async function fetchVN30VN100Universe() {
  const [vn30, vn100] = await Promise.all([fetchSymbolsByGroup("VN30"), fetchSymbolsByGroup("VN100")]);
  if (!vn30.success && !vn100.success) {
    return { success: false, data: null, error: `Ca VN30 va VN100 deu loi: ${vn30.error} | ${vn100.error}` };
  }
  const merged = /* @__PURE__ */ new Set();
  vn30.data?.forEach((s) => merged.add(s));
  vn100.data?.forEach((s) => merged.add(s));
  return { success: true, data: Array.from(merged) };
}

// backend/qms-src/app/api/universe/route.ts
var sectorMap = {};
stockUniverse.forEach((s) => {
  sectorMap[s.ticker] = s.sector;
});
async function getUncached14() {
  try {
    const universeResult = await fetchVN30VN100Universe();
    const tickers = universeResult.success && universeResult.data ? universeResult.data : stockUniverse.map((s) => s.ticker);
    const universeSource = universeResult.success ? "VN30_VN100" : "FALLBACK_60";
    const list = tickers.map((ticker) => ({
      ticker,
      sector: sectorMap[ticker] ?? "-"
    }));
    return NextResponse.json({ universeSource, tickers: list });
  } catch (err) {
    console.error("[api/universe] Loi:", err);
    return NextResponse.json({ error: "Khong lay duoc danh sach ma." }, { status: 500 });
  }
}
var GET18 = withCdnCache(getUncached14, 900);

// backend/qms-src/qms-routes-entry.ts
var routes = {
  "/api/catalysts/domestic-events": { GET },
  "/api/catalysts/latest": { GET: GET2 },
  "/api/cotuc/annual-earnings-calendar": { GET: GET3 },
  "/api/cotuc/cycle-paths": { GET: GET4 },
  "/api/cotuc/earnings": { GET: GET5 },
  "/api/cotuc/earnings-cycle-paths": { GET: GET6 },
  "/api/cotuc/earnings-cycle-stats": { GET: GET7 },
  "/api/cotuc/earnings-signal": { GET: GET8 },
  "/api/cotuc/earnings-signals": { GET: GET9 },
  "/api/cotuc/fundamentals": { GET: GET10 },
  "/api/cotuc/quality-score": { GET: GET11 },
  "/api/cotuc/seasonal-opportunities": { GET: GET12 },
  "/api/locnganh/signal-tracking": { GET: GET13 },
  "/api/market-data": { GET: GET14 },
  "/api/market-data/breadth": { GET: GET15 },
  "/api/ohlcv": { GET: GET16 },
  "/api/proxy/yahoo": { GET: GET17 },
  "/api/universe": { GET: GET18 }
};
export {
  routes
};
