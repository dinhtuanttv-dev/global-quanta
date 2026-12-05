// IA2 (05/12/2026, docs/intraday-alerts/00 §3–4): trigger gọn cho cảnh báo trong phiên — HÀM THUẦN.
// Mỗi bộ lọc (bản quét sau ATC, KV strategies:<id>) xuất trigger: mã, bộ lọc nguồn, loại (vượt lên / thủng xuống), mức giá,
// quy tắc KL, vùng mua, mức dừng, ngày bản quét. Engine (engine.js) áp trigger lên quote trong phiên và ghi lần đổi trạng thái.
//
// Bộ lọc ở IA2: SEPA (3 danh sách, chờ pivot), Golden SEPA (dùng chung sự kiện SEPA + số xác nhận chéo — 1 chuông),
// CAN SLIM cốc tay cầm (SETUP / FORMING, ≥ 1,5× TB50), Base Breakout (SETUP: vượt nền; thủng đáy nền = mất nền, cảnh báo rủi ro).
// Pattern Scanner, Hợp lưu, AI Chart Vision, Order Block: IA3.

import { sepaIntradayCandidates } from "../sepaIntraday.js";
import { INTRADAY_MIN_RELIABLE } from "../sepa/intraday.js";
import { projectIntradayVolume } from "../sepa/indicators.js";
import { SEPA } from "../sepa/config.js";

export const TRIGGER_VERSION = "ia2-triggers-2";
export const MAX_CHASE = SEPA.vcp.maxChasePct;
/** Base Breakout: giới hạn đuổi giá của chính bộ quét nền (baseBreakout.cjs DEFAULTS.maxExtend = 6%), không dùng 5% của SEPA (T-015 #7). */
export const BASE_MAX_CHASE = 0.06;
export const NEAR_PCT = 0.03;
export const SOURCES = Object.freeze(["sepa", "camslim", "base-breakout"]);
export const SOURCE_VI = Object.freeze({ sepa: "SEPA", camslim: "CAN SLIM", "base-breakout": "Base Breakout" });
const CUP_TIER_VI = { oneil: "Chuẩn O'Neil", extended: "Mở rộng" };

const round = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);

/**
 * SEPA (+ Golden SEPA): mã chờ pivot thuộc 3 danh sách. `confirms` = các bộ lọc khác cũng có mã này
 * (CAN SLIM / Base Breakout / Hợp lưu phía mua) — Golden SEPA hiển thị chung sự kiện, chỉ 1 chuông.
 */
export function sepaTriggers(doc, confirmsOf = () => []) {
  return sepaIntradayCandidates(doc).map((r) => ({
    id: `sepa|${r.ticker}|up`, symbol: r.ticker, source: "sepa", kind: "cross_up",
    level: r.metrics.pivot, prevClose: r.metrics.close ?? null,
    vol: { ratio: SEPA.vcp.breakoutVolRatio, base: r.metrics.vol50, basis: "TB50", required: true },
    buyZoneTop: r.metrics.pivot * (1 + MAX_CHASE), stop: r.metrics.stop ?? null, maxChase: MAX_CHASE,
    label: `Vượt pivot ${r.metrics.pattern ?? ""}`.trim(), meta: { list: r.list, scanStatus: r.status, golden: { confirms: confirmsOf(r.ticker) } },
    scanDate: doc.dataAsOf,
  }));
}

/** CAN SLIM cốc tay cầm: SETUP vượt pivot; FORMING vượt pivot dự kiến. TB50 lấy từ chuỗi giá (bản quét không lưu). */
export function camslimTriggers(doc, vol50Of = () => null) {
  return (doc?.results ?? [])
    .filter((r) => (r.status === "SETUP" || r.status === "FORMING") && r.metrics?.pivot > 0)
    .map((r) => ({
      id: `camslim|${r.ticker}|up`, symbol: r.ticker, source: "camslim", kind: "cross_up",
      level: r.metrics.pivot, prevClose: r.metrics.close ?? null,
      vol: { ratio: 1.5, base: vol50Of(r.ticker), basis: "TB50", required: true },
      buyZoneTop: r.plan?.buyZoneTop ?? r.metrics.pivot * (1 + MAX_CHASE), stop: r.plan?.stop ?? null, maxChase: MAX_CHASE,
      label: r.status === "SETUP" ? "Vượt pivot cốc tay cầm" : "Vượt pivot dự kiến (cốc đang hình thành)",
      meta: { scanStatus: r.status, grade: r.grade ?? null, tier: CUP_TIER_VI[r.metrics.cupTier] ?? null },
      scanDate: doc.dataAsOf,
    }));
}

/** Base Breakout: SETUP -> vượt đỉnh nền (KL chỉ hiện tỉ lệ so TB20, không bắt buộc như engine) + thủng đáy nền = mất nền. */
export function baseBreakoutTriggers(doc) {
  const out = [];
  const chase = Number(doc?.options?.maxExtend) > 0 ? Number(doc.options.maxExtend) : BASE_MAX_CHASE;
  for (const r of doc?.results ?? []) {
    const m = r.metrics ?? {};
    if (r.status !== "SETUP" || !(m.basePivot > 0)) continue;
    const vol = { ratio: null, base: m.avgVol20 ?? null, basis: "TB20", required: false };
    out.push({ id: `base-breakout|${r.ticker}|up`, symbol: r.ticker, source: "base-breakout", kind: "cross_up", level: m.basePivot, prevClose: m.close ?? null,
      vol, buyZoneTop: m.basePivot * (1 + chase), stop: m.plan?.stop ?? r.plan?.stop ?? null, maxChase: chase, label: "Vượt đỉnh nền", meta: { grade: r.grade ?? null }, scanDate: doc.dataAsOf });
    if (m.baseLow > 0) out.push({ id: `base-breakout|${r.ticker}|down`, symbol: r.ticker, source: "base-breakout", kind: "cross_down", level: m.baseLow, prevClose: m.close ?? null,
      vol, buyZoneTop: null, stop: null, label: "Thủng đáy nền (mất nền)", meta: { grade: r.grade ?? null, risk: true }, scanDate: doc.dataAsOf });
  }
  return out;
}

/** Trạng thái cảnh báo (ghi sự kiện khi vào) — còn lại là trạng thái theo dõi. */
export const ALERT_STATES = new Set(["BREAKOUT", "BREAKOUT_LOW_VOL", "BREAKOUT_NO_VOL", "BREAKDOWN"]);
export const STATE_VI = Object.freeze({
  BREAKOUT: "Vượt mức, đạt KL dự phóng",
  BREAKOUT_LOW_VOL: "Vượt mức, KL dự phóng yếu",
  BREAKOUT_NO_VOL: "Vượt mức, chưa có dữ liệu KL",
  EXTENDED: "Đã quá vùng mua (vượt giới hạn đuổi giá của bộ lọc)",
  NEAR: "Gần mức (≤ 3%)",
  BELOW: "Dưới mức",
  BREAKDOWN: "Thủng mức (cảnh báo rủi ro)",
  NEAR_DOWN: "Sát mức thủng (≤ 3%)",
  ABOVE: "Trên mức",
});

/**
 * Áp một trigger lên bối cảnh quote (quoteContext của sepaIntraday.js, đã qua mọi kiểm tra IA0).
 * Mức giá và KL nền nhân hệ số quyền (ngày GDKHQ). KL dự phóng: ngoại suy theo phút như SEPA (IA1 giữ quy tắc tuyến tính)
 * kèm cờ volumeMet = KL ĐÃ khớp thật ≥ ngưỡng.
 */
export function evaluateTrigger(t, c) {
  const level = t.level * c.priceFactor;
  const chase = t.maxChase ?? MAX_CHASE;
  const base = t.vol.base > 0 ? t.vol.base * c.volumeFactor : null;
  const price = c.price;
  if (!(level > 0) || !(price > 0)) return null;
  const minutes = Math.max(0, Math.min(c.sessionMinutes, c.elapsed));
  const projected = !c.volumeMissing && minutes > 0 && Number.isFinite(c.totalVolume) ? projectIntradayVolume(c.totalVolume, minutes, c.sessionMinutes) : null;
  const projRatio = projected != null && base ? projected / base : null;
  const distPct = (price / level - 1) * 100;
  let state;
  if (t.kind === "cross_down") state = price < level ? "BREAKDOWN" : price <= level * (1 + NEAR_PCT) ? "NEAR_DOWN" : "ABOVE";
  else if (price > level * (1 + chase)) state = "EXTENDED";
  else if (price > level) {
    if (!t.vol.required) state = "BREAKOUT";
    else if (c.volumeMissing || !base) state = "BREAKOUT_NO_VOL";
    else state = projRatio != null && projRatio >= t.vol.ratio ? "BREAKOUT" : "BREAKOUT_LOW_VOL";
  } else state = price >= level * (1 - NEAR_PCT) ? "NEAR" : "BELOW";
  return {
    // KL không bắt buộc (Base Breakout): vượt mức không kèm nhận định KL — TB20 chỉ để tham khảo (T-015 #7).
    state, label: state === "BREAKOUT" && !t.vol.required ? "Vượt mức (KL chỉ tham khảo)" : STATE_VI[state], level: round(level),
    // Mức mua / dừng cùng hệ quy chiếu với mức giá (ngày GDKHQ nhân hệ số quyền) — mức gốc của bản quét giữ ở scanBuyZoneTop / scanStop (T-015 #3).
    buyZoneTop: t.buyZoneTop > 0 ? round(t.buyZoneTop * c.priceFactor) : null, stop: t.stop > 0 ? round(t.stop * c.priceFactor) : null, distPct: round(distPct), projectedVolume: projected, projRatio: projRatio == null ? null : round(projRatio),
    volRatioReq: t.vol.ratio, volBasis: t.vol.basis,
    volumeMet: Boolean(t.vol.required && base && !c.volumeMissing && Number.isFinite(c.totalVolume) && c.totalVolume >= t.vol.ratio * base),
    // Không tin cậy khi: thiếu KL, mới < N phút, quote cũ, quote chỉ có ngày (không biết giờ khớp), hoặc KL bắt buộc mà thiếu mẫu số (T-015 #2).
    reliable: !c.volumeMissing && minutes >= INTRADAY_MIN_RELIABLE && !c.staleQuote && c.quoteTimeKnown !== false && !(t.vol.required && !base),
    ceilingFlag: c.ceiling > 0 && price >= c.ceiling ? (c.askEmpty === true ? "NO_ASK" : "AT_CEILING") : null,
  };
}
