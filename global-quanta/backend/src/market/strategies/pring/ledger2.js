// T-047 L1/L2 / T-051: sổ sự kiện Pring PRL-v1 trên KV — sau FEATURE_PRING_LEDGER2 (mặc định tắt).
//   pring:ev:<ngày>   tài liệu một ngày (events.js), GHI MỘT LẦN (đã có -> bỏ qua), chuỗi băm prevHash -> hash.
//   pring:ev:index    mục lục { dates, hashes } — tự lành từ các khoá thực có (ledgerIndex.loadLedgerIndex).
//   pring:seen        { keys: { "<symbol>|<key>|<kind>": tDetect } } — lần đầu thấy; tỉa > 90 ngày.
//   pring:out:<ngày>  kết quả T+5/10/20 của sự kiện và giả dược (mở cửa D+1 -> đóng cửa D+h), ghi khi đủ T+20.
import { createHash } from "node:crypto";
import { loadLedgerIndex } from "../../ledgerIndex.js";

export const EV_PREFIX = "pring:ev:";
export const OUT_PREFIX = "pring:out:";
export const EV_INDEX_KV = "pring:ev:index";
export const OUT_INDEX_KV = "pring:out:index";
export const SEEN_KV = "pring:seen";
export const MAX_DOC_BYTES = 200_000;
export const HORIZONS = Object.freeze([5, 10, 20]);
export const PRING_LEDGER_SCHEDULE = Object.freeze([{ name: "pringOutcomes", at: "16:50", tradingDayOnly: true }]);

const sha = (s) => createHash("sha256").update(s).digest("hex");
export const eventId = (e) => `${e.symbol}|${e.key}|${e.kind}`;
/** Băm của tài liệu (không gồm trường hash): sha256(prevHash + JSON). Tất định với cùng thứ tự khoá. */
export function docHash(doc) { const { hash, ...rest } = doc; return sha(`${rest.prevHash ?? ""}|${JSON.stringify(rest)}`); }

/** Kiểm chuỗi băm của các tài liệu (đã sắp theo ngày). */
export function verifyChain(docs) {
  let prev = null;
  for (const d of docs) {
    if ((d.prevHash ?? null) !== prev) return { ok: false, at: d.date, reason: "prevHash không khớp" };
    if (docHash(d) !== d.hash) return { ok: false, at: d.date, reason: "hash không khớp nội dung" };
    prev = d.hash;
  }
  return { ok: true, n: docs.length };
}

export async function loadSeen(store) {
  const doc = (await store.getKv(SEEN_KV))?.value ?? null;
  return new Map(Object.entries(doc?.keys ?? {}));
}

/** Sự kiện của sổ trong `n` ngày ghi gần nhất trước `date`: Map(symbol -> [{kind, dir, tDetect, eventDate}]). */
export async function loadRecent(store, date, n = 30) {
  const { dates } = await loadLedgerIndex(store, EV_INDEX_KV, EV_PREFIX);
  const out = new Map();
  for (const d of dates.filter((x) => x < date).slice(-n)) {
    const doc = (await store.getKv(EV_PREFIX + d))?.value;
    for (const e of doc?.events ?? []) {
      if (!out.has(e.symbol)) out.set(e.symbol, []);
      out.get(e.symbol).push({ kind: e.kind, dir: e.dir, tDetect: e.tDetect, eventDate: e.eventDate });
    }
  }
  return out;
}

/**
 * Ghi tài liệu một ngày (một lần). Quá MAX_DOC_BYTES -> bỏ vector tập mã (ghi `universeDropped`), vẫn quá -> lỗi.
 * @returns {{ skipped?: string, date, events, bytes, hash }}
 */
export async function writeLedgerDay(store, doc, { now = Date.now } = {}) {
  if (await store.getKv(EV_PREFIX + doc.date)) return { skipped: "EXISTS", date: doc.date };
  const idx = await loadLedgerIndex(store, EV_INDEX_KV, EV_PREFIX);
  const before = idx.dates.filter((d) => d < doc.date);
  const lastDate = before.at(-1) ?? null;
  if (idx.dates.some((d) => d > doc.date)) throw new Error(`pring ledger: đã có ngày mới hơn ${doc.date}; không ghi chen (sổ chỉ nối đuôi).`);
  let prevHash = lastDate ? idx.doc?.hashes?.[lastDate] ?? (await store.getKv(EV_PREFIX + lastDate))?.value?.hash ?? null : null;
  let body = { ...doc, writtenAt: new Date(now()).toISOString(), prevHash };
  let bytes = Buffer.byteLength(JSON.stringify(body));
  if (bytes > MAX_DOC_BYTES) { body = { ...body, universe: null, universeDropped: true }; bytes = Buffer.byteLength(JSON.stringify(body)); }
  if (bytes > MAX_DOC_BYTES) throw new Error(`pring ledger ${doc.date}: ${bytes} byte > ${MAX_DOC_BYTES}`);
  body.hash = docHash(body);
  await store.setKv(EV_PREFIX + doc.date, body);
  await store.setKv(EV_INDEX_KV, { dates: [...before, doc.date], hashes: { ...(idx.doc?.hashes ?? {}), [doc.date]: body.hash } });
  // tập "đã thấy": thêm sự kiện mới, tỉa khoá cũ hơn 90 ngày
  const seen = await loadSeen(store);
  for (const e of doc.events ?? []) seen.set(eventId(e), e.tDetect);
  const cutoff = new Date(Date.parse(doc.date) - 90 * 864e5).toISOString().slice(0, 10);
  await store.setKv(SEEN_KV, { keys: Object.fromEntries([...seen].filter(([, d]) => d >= cutoff)) });
  return { date: doc.date, events: doc.events?.length ?? 0, bytes, hash: body.hash };
}

/** Lợi suất mở cửa D+1 -> đóng cửa D+h của một chuỗi; null khi thiếu nến. */
export function forwardReturns(bars, date, horizons = HORIZONS) {
  const i = bars.findIndex((b) => b.date === date);
  if (i < 0) return null;
  const o = bars[i + 1]?.open;
  if (!(o > 0)) return null;
  return Object.fromEntries(horizons.map((h) => [h, bars[i + h]?.close > 0 ? Math.round((bars[i + h].close / o - 1) * 1e5) / 1e5 : null]));
}

/**
 * Kết quả một ngày sổ: mỗi sự kiện và giả dược của nó + TB tập đủ điều kiện ngày đó (để tính vượt trội).
 * @param series Map(symbol -> bars) — phải có tới D+20.
 */
export function outcomesFor(doc, series) {
  const uniSyms = Object.keys(doc.universe ?? {});
  const uniMean = {};
  for (const h of HORIZONS) {
    const vals = uniSyms.map((s) => forwardReturns(series.get(s) ?? [], doc.date)?.[h]).filter(Number.isFinite);
    uniMean[h] = vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 1e5) / 1e5 : null;
  }
  const events = (doc.events ?? []).map((e) => ({
    id: eventId(e), r: forwardReturns(series.get(e.symbol) ?? [], doc.date),
    placebo: Object.fromEntries((e.placebos ?? []).map((s) => [s, forwardReturns(series.get(s) ?? [], doc.date)])),
  }));
  return { date: doc.date, evHash: doc.hash ?? null, horizons: HORIZONS, uniMean, uniN: uniSyms.length, events };
}

/** Ngày sổ đã đủ T+20 (theo lịch giao dịch) mà chưa có kết quả. */
export function datesToScore(evDates, outDates, calendar, h = 20) {
  const have = new Set(outDates), idx = new Map(calendar.map((d, i) => [d, i]));
  return evDates.filter((d) => !have.has(d) && idx.has(d) && idx.get(d) + h <= calendar.length - 1);
}

export async function writeOutcomes(store, out) {
  if (await store.getKv(OUT_PREFIX + out.date)) return { skipped: "EXISTS", date: out.date };
  await store.setKv(OUT_PREFIX + out.date, out);
  const idx = await loadLedgerIndex(store, OUT_INDEX_KV, OUT_PREFIX);
  await store.setKv(OUT_INDEX_KV, { dates: [...new Set([...idx.dates, out.date])].sort() });
  return { date: out.date, events: out.events.length };
}
