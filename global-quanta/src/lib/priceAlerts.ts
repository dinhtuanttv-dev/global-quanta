import { useSyncExternalStore } from "react";
import { makeVnTradingCalendar } from "./cotuc/vn-trading-calendar";

// Cảnh báo giá thật: theo dõi bằng giá realtime (MarketFeed), báo bằng toast + thông báo trình duyệt.
// Lưu trong trình duyệt (localStorage, đồng bộ giữa các tab); mỗi cảnh báo kích hoạt MỘT lần rồi chuyển sang "đã kích hoạt".

export type AlertKind = "above" | "below";
export interface PriceAlert {
  id: string; ticker: string; kind: AlertKind; price: number;
  /** Nhãn gợi nhớ: "Dừng lỗ gợi ý", "Đỉnh 20 phiên", "MA20"… */
  label: string | null;
  createdAt: string;
  triggeredAt: string | null;
  triggeredPrice: number | null;
  // Smart Note Blueprint v2 (03/12/2026) — trường TUỲ CHỌN: cảnh báo cũ (gq.priceAlerts.v1) không có -> hành vi y như trước.
  source?: "manual" | "smart-note";
  patternMeta?: PatternAlertMeta;
}
// T-231 (FEATURE_PSV2_EW): ewDone = sóng cuối (E / 5) hoàn tất, ewTarget = cú đẩy chạm mục tiêu Elliott tham khảo.
export type PatternAlertRole = "breakout" | "pullback" | "fail" | "target1" | "developing" | "ewDone" | "ewTarget";
export interface PatternAlertMeta {
  /** `${khung}|${loại}|${ngày bắt đầu}` của mô hình Pattern Scanner. */
  patternKey: string;
  role: PatternAlertRole;
  /** Đường biên động: giá cảnh báo hôm nay = nội suy tuyến tính theo SỐ PHIÊN giao dịch (lịch VN). */
  trendline?: { d0: string; p0: number; d1: string; p1: number };
  /** Chỉ báo khi có nến xác nhận & KL ≥ 1,5× (Gateway kiểm cuối phiên; cảnh báo trên máy này không kiểm được). */
  requireCandleConfirm?: boolean;
  /** Số sao lúc đặt. */
  stars?: number;
}

// ---------- Giá cảnh báo động (đường xu hướng) ----------
const vnCal = makeVnTradingCalendar(null);
const isSession = (iso: string) => { const w = new Date(`${iso}T00:00:00Z`).getUTCDay(); return w !== 0 && w !== 6 && !vnCal.isHolidayIso(iso); };
/** Số phiên giao dịch từ ngày a tới ngày b (a < b: dương). */
export function sessionsBetween(a: string, b: string): number {
  if (a === b) return 0;
  const sign = a < b ? 1 : -1, [from, to] = a < b ? [a, b] : [b, a];
  const d = new Date(`${from}T00:00:00Z`);
  let n = 0;
  for (let guard = 0; guard < 4000; guard++) {
    d.setUTCDate(d.getUTCDate() + 1);
    const s = d.toISOString().slice(0, 10);
    if (s > to) break;
    if (isSession(s)) n++;
  }
  return sign * n;
}
/** Ngày hôm nay theo giờ Việt Nam (YYYY-MM-DD). */
export const vnToday = (now = new Date()) => new Date(now.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
/** Giá cảnh báo tại ngày `nowDate`: đường động -> nội suy theo số phiên; còn lại -> mức cố định (như cũ). */
export function resolveAlertPrice(alert: Pick<PriceAlert, "price" | "patternMeta">, nowDate: string = vnToday()): number {
  const t = alert.patternMeta?.trendline;
  if (!t) return alert.price;
  const span = sessionsBetween(t.d0, t.d1);
  if (!span) return t.p1;
  return t.p0 + ((t.p1 - t.p0) * sessionsBetween(t.d0, nowDate)) / span;
}

const KEY = "gq.priceAlerts.v1";
const EVENT = "gq:priceAlerts";
export const MAX_ALERTS = 100;
const EMPTY: PriceAlert[] = [];
let memory: PriceAlert[] | null = null;
let cachedRaw: string | null = null;
let cached: PriceAlert[] = EMPTY;

function read(): PriceAlert[] {
  let raw: string | null = null;
  try { raw = window.localStorage.getItem(KEY); } catch { /* bỏ qua */ }
  if (raw === null) return memory ?? EMPTY;
  if (raw === cachedRaw) return cached;
  try {
    const parsed = JSON.parse(raw);
    cached = Array.isArray(parsed) ? parsed.filter((a) => a && typeof a.ticker === "string" && Number.isFinite(a.price)) : EMPTY;
    cachedRaw = raw;
    return cached;
  } catch {
    return memory ?? EMPTY;
  }
}

function write(next: PriceAlert[]) {
  memory = next;
  try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* chỉ giữ trong phiên */ }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) cb(); };
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => { window.removeEventListener(EVENT, cb); window.removeEventListener("storage", onStorage); };
}

export const alertActions = {
  /** `extra` (tuỳ chọn, Smart Note v2): nguồn + thông tin mô hình. Không truyền -> y như trước. */
  add(ticker: string, kind: AlertKind, price: number, label: string | null = null, extra?: { source?: PriceAlert["source"]; patternMeta?: PatternAlertMeta }): PriceAlert | null {
    if (!(price > 0)) return null;
    const list = read();
    const t = ticker.toUpperCase();
    const p = Math.round(price);
    if (list.some((a) => !a.triggeredAt && a.ticker === t && a.kind === kind && a.price === p)) return null;
    // Cảnh báo mô hình: một mốc (vai trò) của một mô hình chỉ đặt một lần khi còn chờ.
    const pm = extra?.patternMeta;
    if (pm && list.some((a) => !a.triggeredAt && a.ticker === t && a.patternMeta?.patternKey === pm.patternKey && a.patternMeta?.role === pm.role)) return null;
    const alert: PriceAlert = { id: `${t}-${kind}-${p}-${Date.now().toString(36)}`, ticker: t, kind, price: p, label, createdAt: new Date().toISOString(), triggeredAt: null, triggeredPrice: null,
      ...(extra?.source ? { source: extra.source } : {}), ...(pm ? { patternMeta: pm } : {}) };
    write([...list, alert].slice(-MAX_ALERTS));
    return alert;
  },
  remove(id: string) { write(read().filter((a) => a.id !== id)); },
  clearTriggered(ticker?: string) { write(read().filter((a) => !a.triggeredAt || (ticker !== undefined && a.ticker !== ticker))); },
  markTriggered(hits: { id: string; price: number }[], at = new Date().toISOString()) {
    if (!hits.length) return;
    const byId = new Map(hits.map((h) => [h.id, h.price]));
    write(read().map((a) => (byId.has(a.id) && !a.triggeredAt ? { ...a, triggeredAt: at, triggeredPrice: byId.get(a.id)! } : a)));
  },
};

export function usePriceAlerts(): PriceAlert[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export function readAlerts(): PriceAlert[] { return read(); }

/** Cảnh báo đang chờ bị chạm bởi giá hiện tại (hàm thuần). */
export function checkAlerts(alerts: PriceAlert[], prices: Record<string, { price: number } | undefined>, nowDate: string = vnToday()): { alert: PriceAlert; price: number }[] {
  const out: { alert: PriceAlert; price: number }[] = [];
  for (const a of alerts) {
    if (a.triggeredAt) continue;
    const price = prices[a.ticker]?.price;
    if (!price || !(price > 0)) continue;
    // Smart Note v2: đường động -> mức hôm nay; cảnh báo thường -> a.price (không đổi).
    const level = resolveAlertPrice(a, nowDate);
    if ((a.kind === "above" && price >= level) || (a.kind === "below" && price <= level)) out.push({ alert: a, price });
  }
  return out;
}

export function alertText(a: PriceAlert, price?: number | null): string {
  const lv = a.price.toLocaleString("vi-VN");
  const now = price ? ` (giá ${price.toLocaleString("vi-VN")})` : "";
  return `${a.ticker} ${a.kind === "above" ? "≥" : "≤"} ${lv}${a.label ? ` · ${a.label}` : ""}${now}`;
}

export function resetPriceAlertsForTest() { memory = null; cachedRaw = null; cached = EMPTY; }

// ---------- Thông báo trình duyệt (dùng chung cho cảnh báo giá và sự kiện radar) ----------

export function notifyPermission(): NotificationPermission | "unsupported" {
  return typeof window !== "undefined" && "Notification" in window ? Notification.permission : "unsupported";
}

export async function requestNotifyPermission(): Promise<NotificationPermission | "unsupported"> {
  if (notifyPermission() === "unsupported") return "unsupported";
  try { return await Notification.requestPermission(); } catch { return Notification.permission; }
}

export function browserNotify(title: string, body: string, tag?: string) {
  if (notifyPermission() !== "granted") return;
  try { new Notification(title, { body, tag }); } catch { /* một số trình duyệt di động chỉ cho phép qua Service Worker */ }
}
