// Elliott Pro v4 · EW1 (03/12/2026): LỊCH SỬ DÀI cho đếm sóng khung Tuần / Tháng (docs/elliott-pro-v4/02 §1).
//   SSI chỉ có từ 02/2020, VNDirect có chỉ số từ 24/08/2017 (cổ phiếu, giá điều chỉnh, từ 2013) -> đoạn VNINDEX 2000 → 23/08/2017
//   lấy từ DNSE (công khai, có từ 28/07/2000). Đối chiếu 03/12/2026 trên 2.282 phiên chồng: 99,52% phiên giá đóng cửa lệch ≤ 0,5%.
//   - Ghép theo thứ tự ưu tiên: đoạn sau thay đoạn trước kể từ ngày đầu của nó. CỔNG CHẤT LƯỢNG ở mối nối: trong 20 phiên chồng
//     ≥ 90% phiên lệch ≤ 0,5% — không đạt thì KHÔNG ghép (chỉ giữ đoạn sau) và ghi gaps[].
//   - 2000–2006: phiên "dẹt" O=H=L=C (khớp lệnh định kỳ một giá) là dữ liệu thật -> báo closeOnlyUntil, không sửa.
//   - Đoạn DNSE nạp MỘT LẦN rồi đóng băng trong tệp; đoạn VNDirect nối đuôi khi tệp cũ hơn 3 giờ (không gọi DNSE mỗi ngày).
//   - Chỉ Elliott dùng; chart chính (TA_SERIES_LIMIT 750) không đổi.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { createVndirectIndexProvider, vndirectIndexCode } from "../providers/vndirectIndexProvider.js";

export const ELLIOTT_HISTORY_VERSION = "eh-1";
const UA = { "user-agent": "Mozilla/5.0 (compatible; GlobalQuanta/1.0)", accept: "application/json" };
const DNSE_INDEX_URL = "https://services.entrade.com.vn/chart-api/v2/ohlcs/index";
const VND_STOCK_URL = "https://api-finfo.vndirect.com.vn/v4/stock_prices";
/** Chỉ số có đoạn DNSE trước VNDirect. */
const DNSE_INDEX = { VNINDEX: { from: "2000-01-01", until: "2017-09-30" } };
const VND_INDEX_FROM = "2017-08-01";
const VND_STOCK_FROM = "2013-01-01";
const REFRESH_MS = 3 * 3600_000;
const SEAM = { overlap: 20, tol: 0.005, minShare: 0.9 };
const MAX_CACHE = 24;
/** 15:30 giờ VN: sau mốc này nến hôm nay mới là nến đóng phiên. */
const CLOSE_UTC_MS = 8.5 * 3600_000;
/** Bản tải TRƯỚC giờ đóng phiên hôm nay mà bây giờ đã qua giờ đó -> phải tải lại (EW-51: job 16:15–16:45 từng dùng nến giữa phiên). */
export function needsRefresh(fetchedAt, nowMs) {
  const at = Date.parse(fetchedAt);
  if (!Number.isFinite(at) || nowMs - at > REFRESH_MS) return true;
  const close = Math.floor(nowMs / 86_400_000) * 86_400_000 + CLOSE_UTC_MS;
  return nowMs >= close && at < close;
}

export function elliottHistoryDirFromEnv(env = process.env, cwd = process.cwd()) {
  if (env.ELLIOTT_HISTORY_DIR) return path.resolve(env.ELLIOTT_HISTORY_DIR);
  if (env.RAILWAY_VOLUME_MOUNT_PATH) return `${env.RAILWAY_VOLUME_MOUNT_PATH.replace(/\/+$/, "")}/elliott/history`;
  return path.resolve(cwd, "data", "elliott", "history");
}

const ok = (b) => b && /^\d{4}-\d{2}-\d{2}$/.test(b.date) && [b.open, b.high, b.low, b.close].every((v) => Number.isFinite(v) && v > 0);
const r4 = (v) => Math.round(v * 1e4) / 1e4;
function clean(bars) {
  const m = new Map();
  for (const b of bars) if (ok(b)) m.set(b.date, { date: b.date, open: r4(b.open), high: r4(Math.max(b.high, b.open, b.close)), low: r4(Math.min(b.low, b.open, b.close)), close: r4(b.close), volume: Number(b.volume) > 0 ? Math.round(b.volume) : 0 });
  return [...m.values()].sort((a, b) => a.date.localeCompare(b.date));
}

async function getJson(url, fetchImpl, timeoutMs = 30_000) {
  let last;
  for (let a = 0; a < 3; a++) {
    try {
      const r = await fetchImpl(url, { headers: UA, signal: AbortSignal.timeout(timeoutMs) });
      if (r.ok) return await r.json();
      last = new Error(`HTTP ${r.status}`);
    } catch (e) { last = e; }
    if (a < 2) await new Promise((res) => setTimeout(res, 800 * (a + 1)));
  }
  throw last ?? new Error("không gọi được nguồn");
}

/** DNSE: nến ngày chỉ số. t = giây UTC lúc 00:00 giờ VN -> cộng 7 giờ để ra ngày VN. */
export async function fetchDnseIndexDaily(symbol, from, to, { fetchImpl = globalThis.fetch } = {}) {
  const f = Math.floor(Date.parse(`${from}T00:00:00Z`) / 1000), t = Math.floor(Date.parse(`${to}T23:59:59Z`) / 1000);
  const j = await getJson(`${DNSE_INDEX_URL}?from=${f}&to=${t}&symbol=${encodeURIComponent(symbol)}&resolution=1D`, fetchImpl);
  const ts = Array.isArray(j?.t) ? j.t : [];
  return clean(ts.map((s, i) => ({ date: new Date((s + 7 * 3600) * 1000).toISOString().slice(0, 10), open: +j.o?.[i], high: +j.h?.[i], low: +j.l?.[i], close: +j.c?.[i], volume: +j.v?.[i] })));
}

/** VNDirect: nến ngày cổ phiếu, GIÁ ĐIỀU CHỈNH (adOpen/adHigh/adLow/adClose) — cùng cơ sở trên toàn chuỗi. */
export async function fetchVndStockAdjusted(symbol, from, to, { fetchImpl = globalThis.fetch } = {}) {
  const out = [];
  let pages = 1; // VNDirect chỉ trả totalPages ở trang 1
  for (let p = 1; p <= 20; p++) {
    const j = await getJson(`${VND_STOCK_URL}?sort=date:asc&size=1000&page=${p}&q=code:${encodeURIComponent(symbol)}~date:gte:${from}~date:lte:${to}`, fetchImpl);
    const rows = Array.isArray(j?.data) ? j.data : [];
    for (const r of rows) out.push({ date: String(r.date).slice(0, 10), open: +r.adOpen, high: +r.adHigh, low: +r.adLow, close: +r.adClose, volume: +r.nmVolume });
    if (p === 1) pages = Number(j?.totalPages) || 1;
    if (p >= pages || rows.length < 1000) break;
  }
  return clean(out);
}

/** Kiểm mối nối: so 20 phiên chồng đầu tiên của đoạn sau với đoạn trước. */
export function seamCheck(prev, next, { overlap = SEAM.overlap, tol = SEAM.tol, minShare = SEAM.minShare } = {}) {
  const byDate = new Map(prev.map((b) => [b.date, b]));
  const shared = next.filter((b) => byDate.has(b.date)).slice(0, overlap);
  if (shared.length < Math.min(5, overlap)) return { ok: false, n: shared.length, share: 0, reason: "không đủ phiên chồng" };
  const within = shared.filter((b) => Math.abs(byDate.get(b.date).close / b.close - 1) <= tol).length;
  const share = within / shared.length;
  return { ok: share >= minShare, n: shared.length, share: Math.round(share * 1000) / 1000, reason: share >= minShare ? null : `lệch giá đóng cửa: ${within}/${shared.length} phiên ≤ ${tol * 100}%` };
}

/**
 * Ghép các đoạn theo thứ tự ưu tiên tăng dần (đoạn sau thay đoạn trước kể từ ngày đầu của nó).
 * @param {{source: string, bars: object[]}[]} segments
 */
export function stitchSegments(segments, opts = {}) {
  let bars = [], sources = [];
  const gaps = [];
  for (const seg of segments) {
    const next = clean(seg.bars ?? []);
    if (!next.length) { gaps.push({ source: seg.source, reason: "nguồn rỗng" }); continue; }
    if (bars.length) {
      const check = seamCheck(bars, next, opts);
      if (!check.ok) {
        gaps.push({ source: seg.source, before: next[0].date, reason: check.reason, dropped: sources.map((s) => s.source) });
        bars = []; sources = [];
      }
    }
    const start = next[0].date;
    const head = bars.filter((b) => b.date < start);
    const headLast = head.at(-1)?.date;
    sources = sources.filter((s) => s.from < start).map((s) => ({ ...s, to: s.to >= start ? headLast : s.to }));
    bars = head.concat(next);
    sources.push({ source: seg.source, from: start, to: next.at(-1).date });
  }
  return { bars, sources, gaps };
}

/** Ngày cuối của giai đoạn "chỉ giá đóng cửa": cửa sổ 250 phiên có > 50% phiên dẹt O=H=L=C. */
export function closeOnlyUntil(bars) {
  let flat = 0, last = null;
  const isFlat = (b) => b.open === b.high && b.high === b.low && b.low === b.close;
  for (let i = 0; i < bars.length; i++) {
    if (isFlat(bars[i])) flat++;
    if (i >= 250 && isFlat(bars[i - 250])) flat--;
    if (i >= 249 && flat > 125) last = bars[i].date;
  }
  return last;
}

/** Thứ Hai (UTC) của tuần chứa ngày — khoá tuần giao dịch Thứ Hai → Thứ Sáu. */
function weekKey(date) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** Gộp nến ngày thành W (tuần) hoặc M (tháng dương lịch); ngày đại diện = phiên cuối của kỳ. */
export function aggregateBars(daily, tf) {
  if (tf === "D") return daily;
  const keyOf = tf === "W" ? weekKey : (d) => d.slice(0, 7);
  const out = [];
  let cur = null, key = null;
  for (const b of daily) {
    const k = keyOf(b.date);
    if (k !== key) { if (cur) out.push(cur); cur = { ...b }; key = k; continue; }
    cur.date = b.date; cur.high = Math.max(cur.high, b.high); cur.low = Math.min(cur.low, b.low); cur.close = b.close; cur.volume += b.volume;
  }
  if (cur) out.push(cur);
  return out;
}

const LIMITS = { D: 6500, W: 1400, M: 330 };

export function createElliottHistory({ dir = elliottHistoryDirFromEnv(), fetchImpl = globalThis.fetch, now = () => Date.now(), log = console } = {}) {
  const vndIndex = createVndirectIndexProvider({ fetchImpl, timeoutMs: 30_000 });
  const cache = new Map();
  const inflight = new Map();
  const today = () => new Date(now() + 7 * 3600_000).toISOString().slice(0, 10);
  const fileOf = (symbol) => path.join(dir, `${symbol}.json.gz`);

  function readFile(symbol) {
    try { return JSON.parse(zlib.gunzipSync(fs.readFileSync(fileOf(symbol))).toString("utf8")); } catch { return null; }
  }
  function writeFile(doc) {
    fs.mkdirSync(dir, { recursive: true });
    const file = fileOf(doc.symbol), tmp = `${file}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, zlib.gzipSync(JSON.stringify({ ...doc, bars: doc.bars.map((b) => [b.date, b.open, b.high, b.low, b.close, b.volume]) })));
    fs.renameSync(tmp, file);
  }
  const fromFile = (raw) => raw && raw.version === ELLIOTT_HISTORY_VERSION && Array.isArray(raw.bars)
    ? { ...raw, bars: raw.bars.map(([date, open, high, low, close, volume]) => ({ date, open, high, low, close, volume })) } : null;
  function remember(doc) {
    cache.delete(doc.symbol); cache.set(doc.symbol, doc);
    while (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
    return doc;
  }

  const kindOf = (symbol) => (vndirectIndexCode(symbol) ? "index" : "stock");

  async function build(symbol) {
    const to = today(), kind = kindOf(symbol), segments = [];
    if (kind === "index") {
      const d = DNSE_INDEX[symbol];
      if (d) segments.push({ source: "DNSE", bars: await fetchDnseIndexDaily(symbol, d.from, d.until, { fetchImpl }) });
      segments.push({ source: "VNDIRECT_FINFO", bars: await vndIndex.getIndexDaily(symbol, VND_INDEX_FROM, to) });
    } else {
      segments.push({ source: "VNDIRECT_ADJUSTED", bars: await fetchVndStockAdjusted(symbol, VND_STOCK_FROM, to, { fetchImpl }) });
    }
    const s = stitchSegments(segments);
    if (!s.bars.length) throw Object.assign(new Error(`Không có lịch sử dài cho ${symbol}.`), { statusCode: 404 });
    return { version: ELLIOTT_HISTORY_VERSION, symbol, kind, fetchedAt: new Date(now()).toISOString(), sources: s.sources, gaps: s.gaps, closeOnlyUntil: closeOnlyUntil(s.bars), bars: s.bars };
  }

  /** Nối đuôi VNDirect. Cổ phiếu: nếu phần chồng lệch (giá điều chỉnh đổi cơ sở do sự kiện quyền) -> dựng lại toàn bộ. */
  async function refreshTail(doc) {
    const last = doc.bars.at(-1).date;
    const from = new Date(Date.parse(`${last}T00:00:00Z`) - 20 * 86_400_000).toISOString().slice(0, 10);
    const tail = doc.kind === "index" ? await vndIndex.getIndexDaily(doc.symbol, from, today()) : await fetchVndStockAdjusted(doc.symbol, from, today(), { fetchImpl });
    const fresh = clean(tail);
    if (!fresh.length) return { ...doc, fetchedAt: new Date(now()).toISOString() };
    const check = seamCheck(doc.bars, fresh, { overlap: 10, tol: 0.001, minShare: 1 });
    if (!check.ok) return build(doc.symbol);
    const start = fresh[0].date;
    const bars = doc.bars.filter((b) => b.date < start).concat(fresh);
    const sources = doc.sources.map((s, i) => (i === doc.sources.length - 1 ? { ...s, to: bars.at(-1).date } : s));
    return { ...doc, bars, sources, fetchedAt: new Date(now()).toISOString() };
  }

  async function load(symbol) {
    let doc = cache.get(symbol) ?? fromFile(readFile(symbol));
    const retryOk = !doc?.failedAt || now() - Date.parse(doc.failedAt) > 60_000;
    const stale = !doc || (retryOk && (doc.stale === true || needsRefresh(doc.fetchedAt, now())));
    if (!stale) return remember(doc);
    if (inflight.has(symbol)) return inflight.get(symbol);
    const p = (async () => {
      try {
        doc = doc ? await refreshTail(doc) : await build(symbol);
        // Nguồn đã hồi phục: cờ "nguồn cũ" của lần lỗi trước không được dính lại vào bản mới và xuống tệp.
        delete doc.stale; delete doc.failedAt;
        writeFile(doc);
      } catch (e) {
        if (!doc) throw e;
        log.warn?.(`[elliott-history] ${symbol}: giữ bản đã lưu — ${e.message}`);
        doc = { ...doc, stale: true, failedAt: new Date(now()).toISOString() };
      }
      return remember(doc);
    })().finally(() => inflight.delete(symbol));
    inflight.set(symbol, p);
    return p;
  }

  return {
    /** @param {{symbol: string, tf?: "D"|"W"|"M", limit?: number}} q */
    async get({ symbol, tf = "W", limit }) {
      if (!LIMITS[tf]) throw Object.assign(new Error("tf phải là D, W hoặc M."), { statusCode: 400 });
      const doc = await load(symbol);
      const all = aggregateBars(doc.bars, tf);
      const n = Math.min(LIMITS[tf], Number(limit) > 0 ? Number(limit) : LIMITS[tf]);
      return { version: doc.version, symbol, tf, kind: doc.kind, asOf: doc.bars.at(-1).date, fetchedAt: doc.fetchedAt, stale: !!doc.stale,
        sources: doc.sources, gaps: doc.gaps, closeOnlyUntil: doc.closeOnlyUntil, total: all.length,
        cols: ["date", "open", "high", "low", "close", "volume"], rows: all.slice(-n).map((b) => [b.date, b.open, b.high, b.low, b.close, b.volume]) };
    },
    status: () => ({ cached: [...cache.keys()], dir }),
  };
}
