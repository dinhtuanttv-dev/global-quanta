// SEPA SP6 — cảnh báo phá vỡ trong phiên cho các mã SEPA đang chờ pivot (KV strategies:sepa, quét sau ATC phiên trước).
// Giá + khối lượng lũy kế lấy từ service.getQuotes (luồng SSI đang chạy / bộ đệm quotes của Gateway — không thêm nguồn mới).
// Giá pivot thuộc chuỗi điều chỉnh LÙI nên cùng mặt bằng với giá danh nghĩa hôm nay; TB50 là khối lượng của chuỗi đó.
//
// IA0 (05/12/2026, docs/intraday-alerts/00 §2, rà soát T-012): đồng hồ theo sàn (HOSE/HNX/UPCoM); số phút theo GIỜ CỦA QUOTE;
// quote không mới hơn bản quét -> không đánh giá; bản quét quá hạn -> tạm ngừng; ngày GDKHQ -> quy đổi pivot/TB50 theo công thức
// Sở (hoặc tạm ngừng khi giá tham chiếu lệch mà không rõ sự kiện); cờ chạm trần / trắng bên bán.

import { isTradingDay, vnDate, vnParts } from "../calendar.js";
import { LIVE_PHASES, SESSION_MINUTES, exchangeOf, exchangePhase, hoseMinutesElapsed, intradayBreakout, minutesElapsedAt } from "./sepa/intraday.js";

export const SEPA_INTRADAY_VERSION = "sepa/SP6+IA0";
const WAITING = new Set(["FORMING", "NEAR_PIVOT", "SQUAT"]);
const ACTIVE_LISTS = new Set(["SẴN SÀNG MUA", "CẢNH BÁO MUA", "THEO DÕI"]);
const ORDER = { BREAKOUT: 0, BREAKOUT_LOW_VOL: 1, BREAKOUT_NO_VOL: 1, NEAR: 2, EXTENDED: 3, BELOW: 4 };
/** Quote cũ hơn số phút giao dịch này trong lúc sàn đang khớp -> "giá cũ" (không báo chuông). */
export const STALE_QUOTE_MINUTES = 15;
/** Giá tham chiếu lệch giá đóng cửa bản quét quá ngưỡng này (HOSE/HNX) -> có sự kiện quyền. */
const REF_GAP = 0.005;

export const INTRADAY_REASON_VI = Object.freeze({
  NO_QUOTE: "Chưa có giá",
  NO_NEW_QUOTE: "Chưa có giá mới hơn bản quét",
  SCAN_STALE: "Bản quét quá hạn — tạm ngừng",
  CORP_ACTION_UNKNOWN: "Ngày GDKHQ chưa rõ hệ số — tạm ngừng",
});

/** Mã chờ phá vỡ: thuộc 3 danh sách, có pivot, chưa vượt pivot ở phiên quét. */
export function sepaIntradayCandidates(doc) {
  return (doc?.results ?? []).filter((r) => ACTIVE_LISTS.has(r.list) && r.metrics?.pivot > 0 && WAITING.has(r.status) && r.metrics?.vol50 > 0);
}

const DAY = 24 * 60 * 60_000;
/** Ngày bản quét phải có: phiên giao dịch liền trước hôm nay (hôm nay nghỉ -> phiên giao dịch gần nhất). */
export function expectedScanDate(now = new Date()) {
  let cursor = new Date(now.getTime());
  if (!isTradingDay(cursor)) {
    for (let i = 0; i < 15 && !isTradingDay(cursor); i++) cursor = new Date(cursor.getTime() - DAY);
    return vnDate(cursor);
  }
  for (let i = 0; i < 15; i++) { cursor = new Date(cursor.getTime() - DAY); if (isTradingDay(cursor)) return vnDate(cursor); }
  return vnDate(now);
}

/** Giờ VN (phút từ 0:00) của quote; null khi nguồn chỉ có ngày (SSI REST trả T00:00:00). */
function quoteMinutes(time) {
  const m = String(time ?? "").match(/T(\d{2}):(\d{2})/);
  if (!m) return null;
  const v = Number(m[1]) * 60 + Number(m[2]);
  return v > 0 ? v : null;
}

/**
 * Hệ số quy đổi pivot/TB50 cho các sự kiện quyền có ngày GDKHQ sau ngày quét và không muộn hơn ngày của quote.
 * f = (P_prev − tiền) / (P_prev · (1 + tỷ lệ CP)) (công thức Sở, như corporateActions.adjustOhlcSeries); KL chia f_cp = 1/(1+tỷ lệ).
 */
export function corpFactor(events, { scanDate, quoteDate, prevClose }) {
  const due = (events ?? []).filter((e) => e.exDate > scanDate && e.exDate <= quoteDate);
  if (!due.length || !(prevClose > 0)) return null;
  let cash = 0, ratio = 0;
  for (const e of due) { cash += e.cash || 0; ratio += e.ratio || 0; }
  if (cash >= prevClose * 0.5) return null;
  return { price: (prevClose - cash) / (prevClose * (1 + ratio)), volume: 1 + ratio, label: due.map((e) => e.label).join(" + ") };
}

/**
 * IA2: bối cảnh phiên dùng chung cho mọi bộ lọc (SEPA và engine trigger) — pha từng sàn, chế độ bản quét.
 * NEXT: bản quét đã gồm phiên hôm nay (sau ATC) -> mức dành cho phiên kế tiếp; STALE: thiếu phiên liền trước -> tạm ngừng.
 */
export function sessionContext(now, scanDate) {
  const today = vnDate(now);
  const nowMin = vnParts(now).minutes;
  const tradingToday = isTradingDay(now);
  const phases = Object.fromEntries(["HOSE", "HNX", "UPCOM"].map((ex) => [ex, tradingToday ? exchangePhase(ex, nowMin) : "CLOSED"]));
  const session = phases.HOSE === "CLOSED" && LIVE_PHASES.includes(phases.UPCOM) ? "PT" : phases.HOSE;
  const live = Object.values(phases).some((p) => LIVE_PHASES.includes(p));
  const minutes = LIVE_PHASES.includes(phases.HOSE) ? hoseMinutesElapsed(nowMin) : session === "PRE_OPEN" ? 0 : 255;
  const expected = expectedScanDate(now);
  const scanMode = !scanDate ? "STALE" : tradingToday && scanDate >= today ? "NEXT" : scanDate >= expected ? "LIVE" : "STALE";
  return { today, nowMin, tradingToday, phases, session, live, minutes, scanDate: scanDate ?? null, expected, scanMode };
}

/**
 * IA2: đánh giá một quote so với bản quét (IA0) — dùng chung SEPA và engine trigger.
 * Trả { reason, ... } khi KHÔNG được đánh giá (NO_QUOTE / NO_NEW_QUOTE / CORP_ACTION_UNKNOWN), ngược lại bối cảnh đầy đủ:
 * sàn, số phút theo GIỜ CỦA QUOTE, quote cũ, hệ số quyền (priceFactor nhân vào mức giá, volumeFactor nhân vào KL nền), KL thiếu, trần.
 */
export function quoteContext({ q, exchangeHint = null, missing = false, ctx, prevClose, events = null }) {
  const price = Number(q?.price);
  if (missing || !q || !(price > 0)) return { reason: "NO_QUOTE" };
  const quoteDate = String(q.time ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(quoteDate) || (ctx.scanDate && quoteDate <= ctx.scanDate)) return { reason: "NO_NEW_QUOTE", quoteTime: q.time ?? null };
  const exchange = exchangeOf(q.exchange ?? exchangeHint);
  const sessionMinutes = SESSION_MINUTES[exchange];
  const quoteToday = quoteDate === ctx.today;
  // Số phút theo GIỜ CỦA QUOTE; nguồn chỉ có ngày -> hôm nay dùng giờ hiện tại, phiên cũ coi như đủ phiên.
  const qMin = quoteMinutes(q.time);
  const elapsed = minutesElapsedAt(exchange, qMin ?? (quoteToday ? ctx.nowMin : 24 * 60));
  const exLive = quoteToday && LIVE_PHASES.includes(ctx.phases[exchange]);
  const staleQuote = Boolean(exLive && qMin != null && minutesElapsedAt(exchange, ctx.nowMin) - elapsed > STALE_QUOTE_MINUTES);
  // Sự kiện quyền giữa ngày quét và ngày của quote.
  let priceFactor = 1, volumeFactor = 1, corpAction = null;
  const f = corpFactor(events, { scanDate: ctx.scanDate, quoteDate, prevClose });
  if (f) {
    priceFactor = f.price; volumeFactor = f.volume;
    corpAction = { label: f.label, priceFactor: Math.round(f.price * 1e6) / 1e6, volumeFactor: f.volume, source: "EVENTS" };
  } else if (exchange !== "UPCOM" && prevClose > 0 && Number(q.refPrice) > 0 && Math.abs(Number(q.refPrice) / prevClose - 1) > REF_GAP) {
    // HOSE/HNX: giá tham chiếu = giá đóng cửa phiên trước, trừ ngày GDKHQ. Lệch mà không có sự kiện -> không đoán hệ số.
    return { reason: "CORP_ACTION_UNKNOWN", exchange, price, refPrice: Number(q.refPrice), quoteTime: q.time ?? null };
  }
  // Giá đã khớp hôm nay (khác tham chiếu hoặc có biên độ) mà KL = 0 -> nguồn thiếu KL, không phải "không ai giao dịch".
  const traded = quoteToday && (Number(q.price) !== Number(q.refPrice) || Number(q.high) > Number(q.low));
  const volumeMissing = Boolean(traded && !(Number(q.totalVolume) > 0));
  // Trắng bên bán: chỉ kết luận khi nguồn có sổ lệnh (có bên mua) mà bên bán không còn khối lượng.
  const hasDepth = Array.isArray(q.bid) && q.bid.length > 0;
  const askEmpty = hasDepth ? !(q.ask ?? []).some((x) => Number(x?.volume) > 0) : null;
  return {
    reason: null, price, quoteDate, quoteTime: q.time ?? null, exchange, sessionMinutes, quoteToday, quoteTimeKnown: qMin != null, elapsed, staleQuote,
    priceFactor, volumeFactor, corpAction, volumeMissing, askEmpty, ceiling: Number(q.ceiling) || null, totalVolume: Number(q.totalVolume),
  };
}

/**
 * @param doc        KV strategies:sepa
 * @param quotes     { [symbol]: Quote } (getQuotes)
 * @param firstSeen  Map<"date|symbol|state", ISO> — thời điểm đầu tiên thấy trạng thái phá vỡ trong ngày (route lưu bền vào KV)
 * @param corpEvents Map<symbol, event[]> — sự kiện quyền đã chuẩn hoá (corporateActions); thiếu -> chỉ phát hiện qua giá tham chiếu
 * @param missing    mã không lấy được giá (lô lỗi) -> reason NO_QUOTE
 */
export function buildSepaIntraday({ doc, quotes, now = new Date(), firstSeen = new Map(), corpEvents = new Map(), missing = [] }) {
  const ctx = sessionContext(now, doc?.dataAsOf ?? null);
  const { today, session, phases, live, minutes, scanMode, expected } = ctx;
  const scanDate = ctx.scanDate;
  const missingSet = new Set(missing);
  const rows = [];
  for (const r of sepaIntradayCandidates(doc)) {
    const head = { ticker: r.ticker, name: r.name ?? null, sector: r.sector ?? null, list: r.list, pattern: r.metrics.pattern, footprint: r.metrics.footprint, scanStatus: r.status, pivot: r.metrics.pivot, stopPct: r.metrics.stopPct, vol50: r.metrics.vol50 };
    if (scanMode === "STALE") { rows.push({ ...head, state: null, reason: "SCAN_STALE" }); continue; }
    const c = quoteContext({ q: quotes?.[r.ticker], exchangeHint: r.exchange, missing: missingSet.has(r.ticker), ctx, prevClose: Number(r.metrics.close), events: corpEvents.get(r.ticker) });
    if (c.reason === "NO_QUOTE") { rows.push({ ...head, state: null, reason: "NO_QUOTE" }); continue; }
    if (c.reason) { const { reason, ...extra } = c; rows.push({ ...head, state: null, reason, ...extra }); continue; }
    const pivot = r.metrics.pivot * c.priceFactor, vol50 = r.metrics.vol50 * c.volumeFactor;
    const b = intradayBreakout({ pivot, vol50, price: c.price, totalVolume: c.totalVolume, minutesElapsed: c.elapsed, volumeMissing: c.volumeMissing, sessionMinutes: c.sessionMinutes, ceiling: c.ceiling, askEmpty: c.askEmpty });
    if (!b) continue;
    if (c.staleQuote) b.reliable = false;
    let since = null;
    if (b.state === "BREAKOUT" || b.state === "BREAKOUT_LOW_VOL" || b.state === "BREAKOUT_NO_VOL") {
      const key = `${c.quoteDate}|${r.ticker}|${b.state}`;
      if (!firstSeen.has(key)) firstSeen.set(key, now.toISOString());
      since = firstSeen.get(key);
    }
    rows.push({
      ...head, pivot, vol50, scanPivot: r.metrics.pivot,
      exchange: c.exchange, phase: phases[c.exchange], price: c.price, totalVolume: c.totalVolume || 0, quoteTime: c.quoteTime, quoteToday: c.quoteToday, quoteTimeKnown: c.quoteTimeKnown, staleQuote: c.staleQuote, corpAction: c.corpAction,
      ...b, since,
    });
  }
  rows.sort((a, b) => (ORDER[a.state] ?? 9) - (ORDER[b.state] ?? 9) || (b.projRatio ?? 0) - (a.projRatio ?? 0));
  const count = (s) => rows.filter((x) => x.state === s).length;
  return {
    version: SEPA_INTRADAY_VERSION, asOf: now.toISOString(), date: today, session, phases, live, minutesElapsed: minutes, sessionMinutes: 255,
    scanDataAsOf: scanDate, expectedScanDate: expected, scanMode, candidates: rows.length, missing: [...missingSet],
    counts: { breakout: count("BREAKOUT"), lowVol: count("BREAKOUT_LOW_VOL"), near: count("NEAR"), extended: count("EXTENDED") },
    rule: "Giá vượt pivot, KL cả phiên ngoại suy (HOSE 255 phút, HNX/UPCoM 270 phút) ≥ 1,4× TB50, chưa quá pivot + 5% (s.265, s.270)",
    rows,
  };
}
