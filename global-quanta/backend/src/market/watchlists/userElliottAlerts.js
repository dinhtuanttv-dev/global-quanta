// DW10 (23/10/2026) — CẢNH BÁO KHI GIÁ CHẠM MỐC của cách đếm Elliott (tự động hoặc chỉnh tay), người dùng tự bật.
// Bảng local-only (Railway Volume): market_user_elliott_alerts (cảnh báo) · market_user_elliott_alert_events (lần báo).
// Điều kiện:
//   level — giá chạm / vượt một mức (vd. mốc vô hiệu): side "below" = giá ≤ mức, "above" = giá ≥ mức;
//   zone  — giá vào vùng [low, high] (vd. vùng đích Fibonacci);
//   line  — giá vượt một ĐƯỜNG (kênh) xác định bằng 2 điểm (ngày, giá) trên khung ngày; giá trị hôm nay = nội suy theo SỐ PHIÊN
//           giao dịch (lịch VN), không theo ngày lịch.
// Bộ kiểm tra chạy mỗi 60 giây TRONG PHIÊN (ATO / LO / ATC), giá từ service.getQuotes (luồng SSI / bộ đệm Gateway).
// Có thời gian chờ giữa hai lần báo, mặc định báo một lần rồi tự tắt. Lời báo trung tính — không phải khuyến nghị mua / bán.
// C11 (28/11/2026): GOM CẢNH BÁO VỀ MỘT NƠI — cùng bảng / endpoint, thêm loại "price" (giá chạm mức), "drawing" (giá cắt hình vẽ:
//   đường ngang = level, hình chữ nhật = zone, đường xu hướng / tia = line, khung ngày hoặc tuần), "indicator" (giá cắt EMA / SMA khung ngày):
//   ma    — giá vượt lên / thủng xuống đường trung bình { ma: "ema" | "sma", period } tính trên giá đóng cửa đã điều chỉnh các phiên TRƯỚC
//           hôm nay + giá hiện tại làm điểm hôm nay (cùng công thức với chart).
import { expectsLiveTicks, isTradingDay, vnDate, vnParts } from "../calendar.js";
import { readFeatureFlags } from "../featureFlags.js";
import { topFitPatterns } from "../strategies/patternQuality.js";
import { trackJob } from "../loopLag.js";
// Blueprint v2 Bước 4 (03/12/2026): + loại "pattern" (cảnh báo mô hình từ Smart Note): mức / đường xu hướng động (có thể kèm
//   xác nhận nến + KL ≥ 1,5× — chỉ kiểm SAU phiên 14:45–15:30 bằng giá khớp ATC + tổng KL), đổi trạng thái mô hình (pattern_state),
//   mô hình đang phát triển đúng mẫu nhất (top_fit, cùng công thức chấm sao / Form-Fit với giao diện — patternQuality.js).

export const ALERTS_TABLE = "market_user_elliott_alerts";
export const ALERT_EVENTS_TABLE = "market_user_elliott_alert_events";
export const MAX_ALERTS = 100; // C11: 50 -> 100 (giá + hình vẽ + chỉ báo + Elliott chung một danh sách)
export const MAX_EVENTS = 200;
const SYMBOL_RE = /^[A-Z][A-Z0-9]{2,9}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const KINDS = new Set(["invalidation", "target", "channel", "custom", "price", "drawing", "indicator", "pattern"]);
/** C11: loại do người dùng tự đặt (không phải mốc Elliott) — lời báo / ghi chú trung tính chung. Blueprint v2: + "pattern". */
export const USER_KINDS = new Set(["price", "drawing", "indicator", "pattern"]);
const PATTERN_KEY_RE = /^(D|W)\|[A-Z0-9_]{2,30}\|\d{4}-\d{2}-\d{2}$/;
const PATTERN_STATES = new Set(["FORMING", "BREAKOUT", "CONFIRMED", "PULLBACK", "TARGET1", "TARGET2", "TARGET3", "FAILED", "EXPIRED"]);
export const STATE_VI = { FORMING: "Đang hình thành", BREAKOUT: "Phá vỡ", CONFIRMED: "Xác nhận", PULLBACK: "Pullback", TARGET1: "Đạt mục tiêu 1", TARGET2: "Đạt mục tiêu 2", TARGET3: "Đạt mục tiêu 3", FAILED: "Thất bại", EXPIRED: "Hết hiệu lực" };
// T-231: ewDone / ewTarget = chuông Elliott của Smart Note (sóng cuối hoàn tất, cú đẩy chạm mục tiêu tham khảo).
const META_ROLES = new Set(["breakout", "pullback", "fail", "target1", "developing", "state", "ewDone", "ewTarget"]);
export const ALERT_DISCLAIMER = "Mốc phân tích Elliott (EXPERIMENTAL) — không phải khuyến nghị mua / bán.";
export const USER_ALERT_DISCLAIMER = "Cảnh báo do bạn đặt — chỉ báo tin khi giá chạm điều kiện, không phải khuyến nghị mua / bán.";

function badRequest(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}
const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);
const str = (v, n) => String(v ?? "").slice(0, n);

function sanitizeCondition(c) {
  if (!c || typeof c !== "object") return null;
  if (c.type === "level") {
    const price = num(c.price);
    // PA4 (16/12/2026): close = chỉ kiểm theo giá đóng cửa (sau phiên), KHÔNG đòi khối lượng — như setup Price Action (kích hoạt / vô hiệu theo giá đóng cửa).
    return price && (c.side === "above" || c.side === "below")
      ? { type: "level", price, side: c.side, ...(c.confirm === true ? { confirm: true } : {}), ...(c.close === true && c.confirm !== true ? { close: true } : {}) } : null;
  }
  if (c.type === "zone") {
    const a = num(c.low), b = num(c.high);
    return a && b ? { type: "zone", low: Math.min(a, b), high: Math.max(a, b) } : null;
  }
  if (c.type === "line") {
    const p = (x) => (x && DATE_RE.test(String(x.date ?? "")) && num(x.price) ? { date: String(x.date), price: Number(x.price) } : null);
    const a = p(c.a), b = p(c.b);
    return a && b && a.date < b.date && (c.side === "above" || c.side === "below") ? { type: "line", a, b, side: c.side, ...(c.confirm === true ? { confirm: true } : {}) } : null;
  }
  if (c.type === "ma") {
    const period = Number(c.period);
    return (c.ma === "ema" || c.ma === "sma") && Number.isInteger(period) && period >= 2 && period <= 400 && (c.side === "above" || c.side === "below")
      ? { type: "ma", ma: c.ma, period, side: c.side } : null;
  }
  if (c.type === "pattern_state") {
    const key = String(c.key ?? "");
    if (!PATTERN_KEY_RE.test(key)) return null;
    return { type: "pattern_state", key, ...(PATTERN_STATES.has(c.lastState) ? { lastState: c.lastState } : {}), ...(DATE_RE.test(String(c.missingSince ?? "")) ? { missingSince: String(c.missingSince) } : {}) };
  }
  if (c.type === "top_fit") {
    const fired = Array.isArray(c.firedKeys) ? c.firedKeys.filter((k) => typeof k === "string" && PATTERN_KEY_RE.test(k)).slice(-50) : [];
    return { type: "top_fit", firedKeys: fired };
  }
  return null;
}
/** Thông tin mô hình kèm cảnh báo (để giao diện gắn chuông đúng thẻ Smart Note). */
function sanitizeMeta(m) {
  if (!m || typeof m !== "object") return null;
  const key = String(m.patternKey ?? "");
  if (!PATTERN_KEY_RE.test(key) || !META_ROLES.has(m.role)) return null;
  const stars = Number(m.stars);
  return { patternKey: key, role: m.role, ...(Number.isInteger(stars) && stars >= 1 && stars <= 5 ? { stars } : {}) };
}

/** Chuẩn hoá danh sách cảnh báo của một tài khoản. `allowTelegram` = tài khoản quản trị (bot gửi về chat của chủ hệ thống). */
export function sanitizeAlerts(raw, { allowTelegram = false, now = new Date() } = {}) {
  if (!Array.isArray(raw)) throw badRequest("alerts phải là mảng.");
  const out = [];
  const ids = new Set();
  for (const a of raw.slice(0, MAX_ALERTS)) {
    if (!a || typeof a !== "object") continue;
    const id = str(a.id, 60).replace(/[^A-Za-z0-9_-]/g, "");
    const symbol = str(a.symbol, 10).toUpperCase();
    const condition = sanitizeCondition(a.condition);
    if (!id || ids.has(id) || !SYMBOL_RE.test(symbol) || !condition) continue;
    // Đường (kênh / hình vẽ) nội suy theo số phiên: khung ngày hoặc tuần (ngày dạng YYYY-MM-DD); EMA / SMA chỉ khung ngày.
    if (condition.type === "line" && a.timeframe && a.timeframe !== "D" && a.timeframe !== "W") continue;
    if (condition.type === "ma" && a.timeframe && a.timeframe !== "D") continue;
    ids.add(id);
    const meta = sanitizeMeta(a.meta);
    out.push({
      id, symbol, timeframe: ["D", "W", "1H", "15m"].includes(a.timeframe) ? a.timeframe : "D",
      kind: KINDS.has(a.kind) ? a.kind : "custom", label: str(a.label, 120), condition,
      source: a.source === "mine" ? "mine" : "auto",
      channels: { telegram: allowTelegram && a.channels?.telegram === true },
      enabled: a.enabled !== false, oneShot: a.oneShot !== false,
      cooldownMin: Math.min(24 * 60, Math.max(30, Number(a.cooldownMin) || 240)),
      createdAt: typeof a.createdAt === "string" ? a.createdAt.slice(0, 30) : now.toISOString(),
      lastFiredAt: typeof a.lastFiredAt === "string" ? a.lastFiredAt.slice(0, 30) : null,
      firedCount: Number.isInteger(a.firedCount) && a.firedCount >= 0 ? a.firedCount : 0,
      ...(meta ? { meta } : {}),
    });
  }
  return out;
}

/** T-237 V4: số phiên vắng mặt liền nhau trước khi coi mô hình là đã mất. */
export const MISSING_SESSIONS = 5;
/** Trạng thái làm cảnh báo theo đường / mức của mô hình không còn ý nghĩa (trừ cảnh báo "thất bại"). */
const DEAD_STATES = new Set(["FAILED", "EXPIRED"]);

/** Số phiên giao dịch từ ngày a tới ngày b (a < b: dương). */
export function sessionsBetween(a, b) {
  if (a === b) return 0;
  const sign = a < b ? 1 : -1;
  const [from, to] = a < b ? [a, b] : [b, a];
  let n = 0;
  const d = new Date(`${from}T03:00:00Z`);
  while (true) {
    d.setUTCDate(d.getUTCDate() + 1);
    const s = d.toISOString().slice(0, 10);
    if (s > to) break;
    if (isTradingDay(d)) n++;
    if (n > 5000) break;
  }
  return sign * n;
}

/** Giá trị đường kênh tại ngày `date` (nội suy / ngoại suy theo số phiên). */
export function lineValueAt(cond, date) {
  const span = sessionsBetween(cond.a.date, cond.b.date);
  if (!span) return cond.b.price;
  const slope = (cond.b.price - cond.a.price) / span;
  return cond.a.price + slope * sessionsBetween(cond.a.date, date);
}

/**
 * C11: giá trị đường trung bình HÔM NAY khi giá hiện tại = `price`, từ giá đóng cửa các phiên trước (cũ -> mới).
 * SMA = (tổng period − 1 phiên trước + giá) / period; EMA khởi tạo bằng SMA period phiên đầu (giống chart), rồi cập nhật bằng giá.
 */
export function maValueToday(cond, prevCloses, price) {
  const n = cond.period, c = prevCloses.filter((x) => Number.isFinite(x) && x > 0);
  if (cond.ma === "sma") {
    if (c.length < n - 1) return null;
    const tail = c.slice(c.length - (n - 1));
    return (tail.reduce((a, b) => a + b, 0) + price) / n;
  }
  if (c.length < n) return null;
  const k = 2 / (n + 1);
  let e = c.slice(0, n).reduce((a, b) => a + b, 0) / n;
  for (let i = n; i < c.length; i++) e = c[i] * k + e * (1 - k);
  return price * k + e * (1 - k);
}

/** Điều kiện có thoả với giá hiện tại không (+ mô tả trung tính). `maValue` = giá trị EMA / SMA hôm nay (điều kiện "ma"). */
export function conditionMet(cond, price, today, { maValue = null } = {}) {
  if (!Number.isFinite(price)) return { met: false };
  const f = (v) => Math.round(v).toLocaleString("vi-VN");
  if (cond.type === "ma") {
    if (!Number.isFinite(maValue)) return { met: false };
    const name = `${cond.ma === "ema" ? "EMA" : "SMA"} ${cond.period}`;
    return { met: cond.side === "above" ? price > maValue : price < maValue, text: `${cond.side === "above" ? "vượt lên trên" : "thủng xuống dưới"} ${name} (≈ ${f(maValue)})` };
  }
  if (cond.type === "level") {
    const met = cond.side === "below" ? price <= cond.price : price >= cond.price;
    return { met, text: `${cond.side === "below" ? "chạm/thủng" : "chạm/vượt"} mức ${f(cond.price)}` };
  }
  if (cond.type === "zone") return { met: price >= cond.low && price <= cond.high, text: `vào vùng ${f(cond.low)}–${f(cond.high)}` };
  const v = lineValueAt(cond, today);
  return { met: cond.side === "above" ? price > v : price < v, text: `${cond.side === "above" ? "vượt lên trên" : "thủng xuống dưới"} đường (≈ ${f(v)} hôm nay)` };
}

export async function listUserAlerts(store, userId) {
  const rows = await store.selectRows(ALERTS_TABLE, { eq: { user_id: userId } });
  const alerts = rows.map((r) => r.doc).filter(Boolean).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  const ev = (await store.selectRows(ALERT_EVENTS_TABLE, { eq: { user_id: userId } })).map((r) => r.doc).filter(Boolean)
    .sort((a, b) => (a.firedAt < b.firedAt ? 1 : -1)).slice(0, 50);
  return { alerts, events: ev, unread: ev.filter((e) => !e.read).length, disclaimer: ALERT_DISCLAIMER, userDisclaimer: USER_ALERT_DISCLAIMER, maxAlerts: MAX_ALERTS };
}

export async function saveUserAlerts(store, userId, body, { allowTelegram = false, now = new Date() } = {}) {
  const alerts = sanitizeAlerts(body?.alerts, { allowTelegram, now });
  const existing = await store.selectRows(ALERTS_TABLE, { eq: { user_id: userId } });
  const keep = new Set(alerts.map((a) => a.id));
  for (const r of existing) if (!keep.has(r.id)) await store.deleteRows(ALERTS_TABLE, { eq: { user_id: userId, id: r.id } });
  if (alerts.length) await store.upsertRows(ALERTS_TABLE, alerts.map((a) => ({ user_id: userId, id: a.id, doc: a, updated_at: now.toISOString() })), "user_id,id");
  return listUserAlerts(store, userId);
}

export async function markEventsRead(store, userId, ids = null) {
  const rows = await store.selectRows(ALERT_EVENTS_TABLE, { eq: { user_id: userId } });
  const pick = rows.filter((r) => r.doc && !r.doc.read && (!ids || ids.includes(r.id)));
  if (pick.length) await store.upsertRows(ALERT_EVENTS_TABLE, pick.map((r) => ({ ...r, doc: { ...r.doc, read: true } })), "user_id,id");
  return listUserAlerts(store, userId);
}

/**
 * Bộ kiểm tra: mỗi lượt đọc mọi cảnh báo đang bật, lấy giá (≤ 200 mã / lượt), ghi lần báo + Telegram (nếu bật), cập nhật
 * lastFiredAt / tự tắt (oneShot). Chỉ chạy trong phiên. `send(text)` = gửi Telegram (mặc định notifyOps).
 */
/** Sau phiên (14:45–15:30 ngày giao dịch): giá khớp ATC đã có — chỉ kiểm điều kiện "kèm xác nhận nến + KL". */
export function isPostClose(t) {
  if (!isTradingDay(t)) return false;
  const m = vnParts(t).minutes;
  return m >= 14 * 60 + 45 && m < 15 * 60 + 30;
}
const isPatternCond = (c) => c.type === "pattern_state" || c.type === "top_fit";

/**
 * `patterns` (tuỳ chọn, Blueprint v2): { doc(): tài liệu KV strategies:patterns, detail(symbol): patternDetail } — cho pattern_state / top_fit.
 */
export function createElliottAlertEvaluator({ store, service, send, patterns = null, now = () => new Date(), log = console }) {
  let timer = null;
  let running = false;
  // C11: giá đóng cửa điều chỉnh các phiên TRƯỚC hôm nay (≤ 450 phiên) — bộ đệm theo mã + ngày, lỗi nguồn -> bỏ qua cảnh báo lượt này.
  const closeCache = new Map();
  async function prevCloses(symbol, today) {
    const key = `${symbol}:${today}`;
    if (closeCache.has(key)) return closeCache.get(key);
    let closes = null;
    try {
      const r = await service.getOhlcv({ symbol, resolution: "1D", limit: 450, adjusted: "true" });
      closes = (r?.bars ?? []).filter((b) => b.date < today).map((b) => Number(b.close));
    } catch (e) { log.warn?.(`[alerts] ${symbol}: ${e.message}`); }
    if (closeCache.size > 300) closeCache.clear();
    closeCache.set(key, closes);
    return closes;
  }
  // Blueprint v2: KL trung bình 20 phiên TRƯỚC hôm nay (xác nhận nến / KL cuối phiên).
  const volCache = new Map();
  async function avgVol20(symbol, today) {
    const key = `${symbol}:${today}`;
    if (volCache.has(key)) return volCache.get(key);
    let avg = null;
    try {
      const r = await service.getOhlcv({ symbol, resolution: "1D", limit: 40 });
      const vols = (r?.bars ?? []).filter((b) => b.date < today).map((b) => Number(b.volume)).filter((v) => v > 0).slice(-20);
      avg = vols.length >= 10 ? vols.reduce((x, y) => x + y, 0) / vols.length : null;
    } catch (e) { log.warn?.(`[alerts] ${symbol}: ${e.message}`); }
    if (volCache.size > 300) volCache.clear();
    volCache.set(key, avg);
    return avg;
  }
  /** Đánh giá điều kiện mô hình -> { message, next } khi cần báo; { next } khi chỉ cập nhật trạng thái; null nếu không làm gì. */
  async function evalPattern(a) {
    if (!patterns) return null;
    const c = a.condition;
    if (c.type === "pattern_state") {
      const doc = await patterns.doc();
      if (!doc) return null;
      const row = (doc.results ?? []).find((x) => x?.ticker === a.symbol);
      const hit = (row?.patterns ?? []).find((x) => `${x.timeframe}|${x.type}|${x.startDate}` === c.key);
      // T-237 V4 (T14): vắng mặt không đồng nghĩa hết hiệu lực (giá đang thử biên, bị mô hình khác che, mã rớt ngưỡng thanh khoản) —
      // chỉ báo "Hết hiệu lực" khi vắng liền MISSING_SESSIONS phiên.
      if (!hit && readFeatureFlags().snV4 && c.lastState && c.lastState !== "EXPIRED") {
        const today = vnDate(now());
        if (!c.missingSince) return { next: { ...c, missingSince: today } };
        if (sessionsBetween(c.missingSince, today) < MISSING_SESSIONS) return null;
      }
      const state = hit?.state ?? "EXPIRED";
      if (hit && c.missingSince) { const { missingSince, ...rest } = c; if (state === c.lastState) return { next: rest }; return { next: { ...rest, lastState: state }, message: `Mô hình ${a.symbol}: ${a.label || c.key} chuyển ${STATE_VI[c.lastState] ?? c.lastState} → ${STATE_VI[state] ?? state}.` }; }
      if (!c.lastState) return { next: { ...c, lastState: state } };
      if (state === c.lastState) return null;
      return { next: { ...c, lastState: state }, message: `Mô hình ${a.symbol}: ${a.label || c.key} chuyển ${STATE_VI[c.lastState] ?? c.lastState} → ${STATE_VI[state] ?? state}.` };
    }
    if (c.type === "top_fit") {
      const fresh = topFitPatterns(await patterns.detail(a.symbol)).filter((x) => !c.firedKeys.includes(x.key));
      if (!fresh.length) return null;
      const f = fresh[0];
      return { next: { ...c, firedKeys: [...c.firedKeys, ...fresh.map((x) => x.key)].slice(-50) },
        message: `Mô hình ${a.symbol}: ĐÚNG MẪU NHẤT — ${f.label} (khung ${f.timeframe === "W" ? "tuần" : "ngày"}) Form-Fit ${f.fit}% · ${f.stars}★${f.projected ? ` · dự kiến kích hoạt ≈ ${Math.round(f.projected.price).toLocaleString("vi-VN")}` : ""}${fresh.length > 1 ? ` (+${fresh.length - 1} mô hình)` : ""}.` };
    }
    return null;
  }
  async function tick({ force = false } = {}) {
    const t = now();
    const live = expectsLiveTicks(t), post = isPostClose(t);
    if (running || (!force && !live && !post)) return { skipped: true };
    running = true;
    try {
      const rows = (await store.selectRows(ALERTS_TABLE, {})).filter((r) => r.doc?.enabled);
      if (!rows.length) return { checked: 0, fired: 0 };
      const symbols = [...new Set(rows.map((r) => r.doc.symbol))].slice(0, 200);
      const { quotes } = await service.getQuotes(symbols);
      const today = vnDate(t);
      let fired = 0;
      // Ghi một lần báo: sự kiện + cập nhật cảnh báo (oneShot tự tắt) + Telegram (nếu bật) + giữ tối đa MAX_EVENTS lần báo / tài khoản.
      async function fire(r, a, message, price, at) {
        const firedAt = at.toISOString();
        const userKind = USER_KINDS.has(a.kind);
        const evId = `${a.id}-${at.getTime().toString(36)}`;
        await store.upsertRows(ALERT_EVENTS_TABLE, [{ user_id: r.user_id, id: evId, doc: { id: evId, alertId: a.id, symbol: a.symbol, kind: a.kind, price, message, firedAt, read: false } }], "user_id,id");
        const next = { ...a, lastFiredAt: firedAt, firedCount: a.firedCount + 1, enabled: a.oneShot ? false : a.enabled };
        await store.upsertRows(ALERTS_TABLE, [{ ...r, doc: next, updated_at: firedAt }], "user_id,id");
        if (a.channels?.telegram && send) await Promise.resolve(send(`${message} ${userKind ? USER_ALERT_DISCLAIMER : ALERT_DISCLAIMER}`, a.id)).catch(() => {});
        const evs = await store.selectRows(ALERT_EVENTS_TABLE, { eq: { user_id: r.user_id } });
        if (evs.length > MAX_EVENTS) for (const x of evs.sort((p, q2) => (p.doc.firedAt < q2.doc.firedAt ? -1 : 1)).slice(0, evs.length - MAX_EVENTS)) await store.deleteRows(ALERT_EVENTS_TABLE, { eq: { user_id: r.user_id, id: x.id } });
      }
      for (const r of rows) {
        await new Promise((resolve) => setImmediate(resolve)); // T-042 L1b: nhường event loop giữa các cảnh báo (tick SSI không phải chờ cả vòng)
        const a = r.doc, q = quotes[a.symbol];
        // Blueprint v2: mô hình (đổi trạng thái / đúng mẫu nhất) — không cần giá; trong phiên hoặc sau phiên.
        if (isPatternCond(a.condition)) {
          if (a.lastFiredAt && t.getTime() - Date.parse(a.lastFiredAt) < a.cooldownMin * 60_000) continue;
          const res = await evalPattern(a);
          if (!res) continue;
          if (!res.message) { await store.upsertRows(ALERTS_TABLE, [{ ...r, doc: { ...a, condition: res.next }, updated_at: t.toISOString() }], "user_id,id"); continue; }
          fired++;
          await fire(r, { ...a, condition: res.next }, res.message, Number(q?.price ?? q?.close) || 0, t);
          continue;
        }
        const confirm = a.condition.confirm === true, atClose = confirm || a.condition.close === true;
        // Kèm xác nhận nến + KL, hoặc chỉ theo giá đóng cửa (PA4): chỉ kiểm sau phiên (giá ATC); còn lại: chỉ trong phiên.
        if (!force && (atClose ? !post : !live)) continue;
        const price = Number(q?.price ?? q?.close);
        if (!Number.isFinite(price) || price <= 0) continue;
        if (a.lastFiredAt && t.getTime() - Date.parse(a.lastFiredAt) < a.cooldownMin * 60_000) continue;
        let maValue = null;
        if (a.condition.type === "ma") {
          const closes = await prevCloses(a.symbol, today);
          maValue = closes ? maValueToday(a.condition, closes, price) : null;
        }
        const m = conditionMet(a.condition, price, today, { maValue });
        if (!m.met) continue;
        let confirmText = atClose && !confirm ? " · giá đóng cửa" : "";
        if (confirm) {
          const avg = await avgVol20(a.symbol, today), vol = Number(q?.totalVolume);
          if (!(avg > 0) || !(vol >= 1.5 * avg)) continue;
          confirmText = ` · đóng cửa xác nhận, KL ${(vol / avg).toFixed(1).replace(".", ",")}× TB20`;
        }
        // T-237 V4 (T14): mô hình đã thất bại / hết hiệu lực thì không báo mức của nó nữa (không tắt cảnh báo: người dùng tự xoá).
        let note = "";
        if (patterns && a.meta?.patternKey && a.meta.role !== "fail" && readFeatureFlags().snV4) {
          const row = ((await patterns.doc())?.results ?? []).find((x) => x?.ticker === a.symbol);
          const hit = (row?.patterns ?? []).find((x) => `${x.timeframe}|${x.type}|${x.startDate}` === a.meta.patternKey);
          if (hit && DEAD_STATES.has(hit.state)) continue;
          if (a.meta.role === "breakout" && !confirm) note = " · chạm đường biên, chưa phải phá vỡ được xác nhận";
        }
        fired++;
        const userKind = USER_KINDS.has(a.kind);
        const label = a.kind === "pattern" ? "Mô hình" : userKind ? "Cảnh báo" : "Elliott";
        const message = `${label} ${a.symbol}: giá ${Math.round(price).toLocaleString("vi-VN")} ${m.text}${confirmText}${note}${a.label ? ` — ${a.label}` : ""}.`;
        await fire(r, a, message, price, t);
      }
      return { checked: rows.length, fired };
    } catch (e) {
      log.warn?.(`[elliott-alerts] ${e.message}`);
      return { error: e.message };
    } finally {
      running = false;
    }
  }
  return {
    tick,
    start(intervalMs = 60_000) { if (!timer) { timer = setInterval(() => void trackJob("loop:elliottAlerts", tick), intervalMs); timer.unref?.(); } },
    stop() { if (timer) clearInterval(timer); timer = null; },
  };
}
