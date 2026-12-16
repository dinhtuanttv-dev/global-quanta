// Smart Note Blueprint v2 — Bước 4 (03/12/2026): hợp đồng /api/market/ta/alerts = KHUNG NHÌN loại "pattern" của kho cảnh báo chung
// (market_user_elliott_alerts — cùng nút 🔔 Cảnh báo). Đổi qua lại giữa dạng API theo đặc tả và dạng lưu trong kho:
//   price_level          { price, direction, confirm? }              <-> { type: "level", price, side, confirm? }
//   trendline_cross      { d0, p0, d1, p1, direction, confirm? }     <-> { type: "line", a: {date, price}, b: {date, price}, side, confirm? }
//   pattern_state_change { patternKey, lastState? }                  <-> { type: "pattern_state", key, lastState? }
//   top_fit_developing   { }                                         <-> { type: "top_fit", firedKeys }
// Hàm thuần; kiểm dữ liệu cuối cùng vẫn do sanitizeAlerts của kho chung.

/** Dạng API -> dạng lưu (null nếu sai loại). */
export function toStoreCondition(c) {
  if (!c || typeof c !== "object") return null;
  const side = c.direction === "below" ? "below" : c.direction === "above" ? "above" : null;
  const confirm = c.confirm === true ? { confirm: true } : {};
  switch (c.kind) {
    case "price_level": return side ? { type: "level", price: Number(c.price), side, ...confirm, ...(c.close === true && c.confirm !== true ? { close: true } : {}) } : null;
    case "trendline_cross": return side ? { type: "line", a: { date: String(c.d0), price: Number(c.p0) }, b: { date: String(c.d1), price: Number(c.p1) }, side, ...confirm } : null;
    case "pattern_state_change": return { type: "pattern_state", key: String(c.patternKey ?? ""), ...(c.lastState ? { lastState: String(c.lastState) } : {}) };
    case "top_fit_developing": return { type: "top_fit", firedKeys: Array.isArray(c.firedKeys) ? c.firedKeys : [] };
    default: return null;
  }
}

/** Dạng lưu -> dạng API. */
export function toApiCondition(c) {
  switch (c?.type) {
    case "level": return { kind: "price_level", price: c.price, direction: c.side, ...(c.confirm ? { confirm: true } : {}), ...(c.close ? { close: true } : {}) };
    case "line": return { kind: "trendline_cross", d0: c.a.date, p0: c.a.price, d1: c.b.date, p1: c.b.price, direction: c.side, ...(c.confirm ? { confirm: true } : {}) };
    case "pattern_state": return { kind: "pattern_state_change", patternKey: c.key, ...(c.lastState ? { lastState: c.lastState } : {}) };
    case "top_fit": return { kind: "top_fit_developing", firedKeys: c.firedKeys ?? [] };
    default: return null;
  }
}

/** Cảnh báo dạng API -> dạng lưu (loại luôn "pattern"; đổi trạng thái / đúng mẫu nhất mặc định báo lặp, chờ 30 phút). */
export function fromTaAlert(a) {
  if (!a || typeof a !== "object") return null;
  const condition = toStoreCondition(a.condition);
  if (!condition) return null;
  const repeat = condition.type === "pattern_state" || condition.type === "top_fit";
  return {
    id: a.id, symbol: a.symbol, timeframe: a.timeframe ?? "D", kind: "pattern", label: a.label ?? "", condition, source: "mine",
    channels: { telegram: a.channels?.telegram === true }, enabled: a.enabled !== false,
    oneShot: a.oneShot ?? !repeat, cooldownMin: a.cooldownMin ?? (repeat ? 30 : 240),
    createdAt: a.createdAt, lastFiredAt: a.lastFiredAt ?? null, firedCount: a.firedCount ?? 0, ...(a.meta ? { meta: a.meta } : {}),
  };
}

/** PUT /ta/alerts: thay TOÀN BỘ cảnh báo loại "pattern" bằng danh sách mới, giữ nguyên mọi cảnh báo khác của tài khoản. */
export function mergeTaAlerts(currentAlerts, raw) {
  return [...currentAlerts.filter((a) => a.kind !== "pattern"), ...raw.map(fromTaAlert).filter(Boolean)];
}

/** Kết quả listUserAlerts -> khung nhìn /ta/alerts (chỉ loại "pattern", lọc theo mã nếu có). */
export function taView(list, symbol) {
  const sym = typeof symbol === "string" && symbol ? symbol.toUpperCase() : null;
  const alerts = list.alerts.filter((a) => a.kind === "pattern" && (!sym || a.symbol === sym)).map((a) => ({ ...a, condition: toApiCondition(a.condition) }));
  const ids = new Set(list.alerts.filter((a) => a.kind === "pattern").map((a) => a.id));
  const events = list.events.filter((e) => (e.kind === "pattern" || ids.has(e.alertId)) && (!sym || e.symbol === sym));
  return { alerts, events, unread: events.filter((e) => !e.read).length, disclaimer: list.userDisclaimer ?? list.disclaimer };
}
