// Áp lực dòng tiền theo khung (ĐĐ PR 2–3, FEATURE_FLOW_PRESSURE, T-065, docs/dong-tien/04_SO_PHIEN.md mục 6–7). Hàm thuần.
//
// Mỗi phiên lưu một bản khung gọn (cột market_flow_daily.slots) trên lưới 18 ô theo sàn (flowBuckets.js):
//   v  KL nến phút của ô (THẬT; ATO/ATC/PLO là khối KL thật không mang chiều)
//   d  delta mua − bán chủ động của ô (ƯỚC LƯỢNG theo BVC hoặc ĐO theo Lee–Ready; null ở ô khớp định kỳ)
//   c  giá đóng ô tính bằng SỐ BƯỚC GIÁ so với tham chiếu (bước giá của sàn tại giá tham chiếu)
//   l  phần KL của ô khớp ở phút khoá trần / sàn (0–1): phút đó ghi "không xác định" vì BVC cho delta 0 giả còn Lee–Ready coi khớp ở trần là bán
// Trạng thái ô (mua ép / bán ép / hấp thụ / cạn) tính LÚC ĐỌC từ bản gọn của phiên đó và CHỈ các phiên trước (computeStates), với đúng
// ngưỡng bucketFlags của IFE để chỉ có một định nghĩa; thêm phiên t+1 không đổi phiên t.

import { bucketLayout, sessionSlots, slotOfMinute, tickSize, SLOT_COUNT } from "./flowBuckets.js";
import { signedMinutes, bucketFlags } from "./scanner/ife.js";
import { normalizeExchange } from "./flowDefs.js";

export const SLOTS_VERSION = "fs-1";
/** Ngưỡng đối soát Σ khung với KL khớp sàn. */
export const SLOT_RECON_TOLERANCE = 0.01;
/** Một ô coi là khoá trần / sàn khi ≥ 50% KL của ô khớp ở phút khoá. */
export const LOCK_SHARE = 0.5;
/** Cần ≥ 20 phiên trước cùng ô để chuẩn hoá nỗ lực / kết quả; ít hơn -> "chưa đủ lịch sử". */
export const MIN_PRIOR = 20;
export const STATE_WINDOW = 60;

const minuteOf = (iso) => {
  const m = String(iso).match(/T(\d{2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/**
 * Bản khung gọn của một phiên.
 * @param {{ date: string, exchange: string, bars: any[], refPrice: number, ceiling?: number|null, floor?: number|null, tickFlow?: any|null }} p
 */
export function slotFootprint({ date, exchange, bars, refPrice, ceiling = null, floor = null, tickFlow = null }) {
  const ex = normalizeExchange(exchange);
  const layout = bucketLayout(ex, date);
  const slots = sessionSlots(bars, layout);
  const { minutes, method } = signedMinutes({ date, bars, refPrice, exchange: ex }, tickFlow);
  const tick = tickSize(ex, refPrice) ?? 100;
  const v = layout.map((s, i) => (s ? slots[i]?.volume ?? 0 : null));
  const d = layout.map((s) => (s && !s.auction ? 0 : null));
  for (const m of minutes) {
    const i = slotOfMinute(layout, m.minute);
    if (i < 0 || d[i] === null || !Number.isFinite(m.delta)) continue;
    d[i] += m.delta;
  }
  const lockedVol = layout.map(() => 0);
  if (ceiling > 0 || floor > 0) {
    for (const b of bars ?? []) {
      const i = slotOfMinute(layout, minuteOf(b.date));
      if (i < 0) continue;
      const atCeil = ceiling > 0 && b.low >= ceiling;
      const atFloor = floor > 0 && b.high <= floor;
      if (atCeil || atFloor) lockedVol[i] += Number(b.volume) || 0;
    }
  }
  const round2 = (x) => Math.round(x * 100) / 100;
  return {
    version: SLOTS_VERSION, date, exchange: ex, method, tick, refPrice,
    v, d: d.map((x) => (x === null ? null : Math.round(x))),
    c: layout.map((s, i) => (s && slots[i]?.close > 0 && refPrice > 0 ? Math.round((slots[i].close - refPrice) / tick) : null)),
    l: v.map((vol, i) => (vol > 0 && lockedVol[i] > 0 ? round2(lockedVol[i] / vol) : 0)),
    total: v.reduce((a, x) => a + (x ?? 0), 0),
  };
}

/** Đối soát Σ KL khung với KL khớp sàn công bố: { status: OK | MISMATCH | MISSING, ratio }. */
export function slotRecon(fp, matchVolume, tolerance = SLOT_RECON_TOLERANCE) {
  if (!fp || !(fp.total > 0) || !(matchVolume > 0)) return { status: "MISSING", ratio: null };
  const ratio = fp.total / matchVolume - 1;
  return { status: Math.abs(ratio) <= tolerance + 1e-12 ? "OK" : "MISMATCH", ratio };
}

/** Bản gọn để lưu jsonb (bỏ trường suy ra được). */
export function encodeSlots(fp, recon = null) {
  // l chỉ ghi khi có ô khoá trần / sàn (đa số phiên không có) để bản gọn ~370 byte.
  const locked = fp.l?.some((x) => x > 0);
  return { s: SLOTS_VERSION, x: fp.exchange, m: fp.method, t: fp.tick, v: fp.v, d: fp.d, c: fp.c, ...(locked ? { l: fp.l } : {}), ...(recon ? { r: recon.ratio === null ? null : Math.round(recon.ratio * 10_000) / 10_000 } : {}) };
}

/** Đọc lại bản gọn đã lưu (thiếu / sai phiên bản -> null). */
export function decodeSlots(date, raw) {
  if (!raw || raw.s !== SLOTS_VERSION || !Array.isArray(raw.v) || raw.v.length !== SLOT_COUNT) return null;
  const total = raw.v.reduce((a, x) => a + (x ?? 0), 0);
  return { version: raw.s, date, exchange: raw.x, method: raw.m, tick: raw.t, v: raw.v, d: raw.d, c: raw.c, l: raw.l ?? raw.v.map(() => 0), total, reconRatio: raw.r ?? null };
}

// ---------- Trạng thái ô từ lịch sử của chính mã (chỉ phiên trước) ----------

const median = (a) => {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const mad = (a, med = median(a)) => median(a.map((x) => Math.abs(x - med))) * 1.4826;

/** Lợi suất ô theo bước giá: c[i] − c[ô trước có giá] (ô đầu so với tham chiếu = 0). */
export function slotReturnsTicks(fp) {
  let prev = 0;
  return fp.c.map((c) => {
    if (c === null || c === undefined) return null;
    const r = c - prev;
    prev = c;
    return r;
  });
}

/** Thang chuẩn hoá từng ô từ các phiên trước: trung vị KL, trung vị/MAD của nỗ lực (delta ÷ KL trung vị) và kết quả (bước giá). */
export function slotScales(priors) {
  const rets = priors.map(slotReturnsTicks);
  return Array.from({ length: SLOT_COUNT }, (_, i) => {
    const usable = priors.map((p, k) => ({ v: p.v[i], d: p.d?.[i], r: rets[k][i], l: p.l?.[i] ?? 0 }))
      .filter((x) => Number.isFinite(x.v) && x.v > 0 && x.l < LOCK_SHARE);
    const medVol = median(usable.map((x) => x.v)) || 0;
    const eff = usable.filter((x) => Number.isFinite(x.d)).map((x) => (medVol ? x.d / medVol : 0));
    const res = usable.filter((x) => Number.isFinite(x.r)).map((x) => x.r);
    const eMed = median(eff), rMed = median(res);
    return { n: usable.length, medVol, effort: { med: eMed, scale: mad(eff, eMed) || 1 }, result: { med: rMed, scale: mad(res, rMed) || 1 } };
  });
}

export const STATE_LABELS = Object.freeze({
  BUY_PRESS: "Mua ép", SELL_PRESS: "Bán ép", ABSORB_SELL: "Hấp thụ bán", ABSORB_BUY: "Hấp thụ mua", DRY: "Cạn",
  NEUTRAL: "Cân bằng", AUCTION: "Không có chiều", UNKNOWN: "Không xác định", NA: "Chưa đủ lịch sử", EMPTY: "Không khớp",
});

/** Một trạng thái cho mỗi ô từ cờ IFE (ưu tiên ép > hấp thụ > cạn). */
export function stateFromFlags(flags) {
  if (flags.includes("initiativeBuy")) return "BUY_PRESS";
  if (flags.includes("initiativeSell")) return "SELL_PRESS";
  if (flags.includes("absorbSelling")) return "ABSORB_SELL";
  if (flags.includes("absorbBuying")) return "ABSORB_BUY";
  if (flags.includes("dryUp")) return "DRY";
  return "NEUTRAL";
}

/**
 * Trạng thái từng ô của phiên `fp` so với `priors` (CHỈ các phiên trước, cũ -> mới, tối đa 60 phiên được dùng).
 * @returns {{ slot, state, ratio, zEffort, zResult, rvol, retTicks }[]}
 */
export function computeStates(fp, priors, { window = STATE_WINDOW, minPrior = MIN_PRIOR } = {}) {
  const usable = priors.filter((p) => p && p.date < fp.date).slice(-window);
  const scales = slotScales(usable);
  const rets = slotReturnsTicks(fp);
  const layout = bucketLayout(fp.exchange, fp.date);
  return layout.map((s, i) => {
    if (!s) return null;
    const v = fp.v[i] ?? 0, d = fp.d?.[i];
    const ratio = !s.auction && v > 0 && Number.isFinite(d) ? d / v : null;
    const base = { slot: i, label: s.label, phase: s.phase, volume: v, delta: s.auction ? null : d ?? null, ratio, retTicks: rets[i] };
    if (s.auction) return { ...base, state: "AUCTION", zEffort: null, zResult: null, rvol: null };
    if ((fp.l?.[i] ?? 0) >= LOCK_SHARE) return { ...base, ratio: null, delta: null, state: "UNKNOWN", zEffort: null, zResult: null, rvol: null };
    const sc = scales[i];
    if (!(v > 0) || sc.n < minPrior || !(sc.medVol > 0) || !Number.isFinite(d) || rets[i] === null) return { ...base, state: v > 0 ? "NA" : "EMPTY", zEffort: null, zResult: null, rvol: sc.medVol > 0 ? v / sc.medVol : null };
    const zE = (d / sc.medVol - sc.effort.med) / sc.effort.scale;
    const zR = (rets[i] - sc.result.med) / sc.result.scale;
    const rvol = v / sc.medVol;
    return { ...base, state: stateFromFlags(bucketFlags(zE, zR, rvol)), zEffort: Math.round(zE * 100) / 100, zResult: Math.round(zR * 100) / 100, rvol: Math.round(rvol * 100) / 100 };
  });
}

/** Số lần chiều chủ động đổi dấu giữa các ô khớp liên tục có trạng thái xác định (bỏ ô ATO/ATC/PLO, khoá, trống). */
export function directionFlips(states) {
  let prev = 0, flips = 0;
  for (const s of states ?? []) {
    if (!s || s.ratio === null || s.ratio === undefined || s.state === "UNKNOWN" || s.state === "AUCTION") continue;
    const sign = Math.sign(s.ratio);
    if (sign === 0) continue;
    if (prev && sign !== prev) flips++;
    prev = sign;
  }
  return flips;
}
