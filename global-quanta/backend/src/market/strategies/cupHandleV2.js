// CAN SLIM — CỐC TAY CẦM v2 (CH1, 05/12/2026). Đăng ký trước: docs/canslim-cup-v2/00_PREREG_CH-r1.md (bậc Chuẩn O'Neil)
// + 01_PREREG_CH-r2.md (bậc Mở rộng: nới độ tròn đáy, bù độ chuẩn mẫu ≥ 50%; chỉ hiển thị, không vào sổ / Elite).
// Sơ đồ O'Neil: (1) đà tăng trước ≥ 30% → (2) cạnh trái + đáy chữ U (KL cạn) → (3) cạnh phải về gần môi trái (KL tăng)
// → (4) tay cầm ở nửa trên, trôi ngang / xuống, KL cạn → (5) phá vỡ pivot (đỉnh tay cầm + 1 bước giá) với KL ≥ 1,5× TB50.
// Điều kiện CỨNG lọc mẫu hình; tiêu chí MỀM chỉ cho điểm "độ chuẩn mẫu" (hiển thị). Không nhìn trước: chỉ dùng dữ liệu ≤ t.
// Hàm thuần — xuất đủ hình học (ngày + giá) để Bộ lọc mô phỏng và Smart Note vẽ lên chart.

import { hoseTick } from "../adjusted/adjustedHistory.js";

export const CUP_V2_ENGINE = "cup-handle-2.1.0";

export const CH = Object.freeze({
  cupMin: 35, cupMax: 325, depthMin: 0.12, depthMax: 0.4, idealDepthMin: 0.15, idealDepthMax: 0.35,
  priorRise: 0.3, priorLookback: 130,
  rightLipMin: 0.85, rightLipMax: 1.05, rightLipIdeal: 0.95,
  handleMin: 5, handleMax: 25, handleDepthMax: 0.15, handleDepthIdeal: 0.12, handleDriftMax: 0.02,
  bottomZone: 0.25, bottomMinFrac: 0.3, bottomMinBars: 6, bottomIdealFrac: 0.4, swingK: 3, uPosMin: 0.2, uPosMax: 0.8,
  buyZone: 0.05, setupZone: 0.05, breakoutVol: 1.5, marketDepthMult: 2.5,
  formingRecovery: 2 / 3, formingBottomAge: 10, maxCandidates: 4, postBreakoutBars: 10,
  stopPct: 0.08, targetPct: 0.2,
  // CH-r2 (05/12/2026) — bậc "Mở rộng": CHỈ thay cách đo độ tròn đáy, mọi điều kiện cứng khác giữ nguyên; bù bằng độ chuẩn mẫu ≥ 50%.
  extMidFrac: 0.55, extThirdFrac: 0.15, extThirdBars: 4, extUPosMin: 0.15, extUPosMax: 0.85, extStdMin: 50,
});

/** Bậc mẫu hình: "oneil" = đúng sơ đồ O'Neil (CH-r1); "extended" = nới độ tròn đáy (CH-r2, chỉ hiển thị). */
export const CUP_TIERS = Object.freeze(["oneil", "extended"]);
export const CUP_TIER_LABEL = Object.freeze({ oneil: "Chuẩn O'Neil", extended: "Mở rộng" });
/** Kết quả được ghi sổ tín hiệu / nhãn ngành / chỉ mục AI Chart Vision: BREAKOUT / SETUP của bậc Chuẩn O'Neil. */
export const isCupSignal = (r) => CUP_SIGNAL_STATUSES.includes(r?.status) && (r?.pattern?.cup?.tier ?? "oneil") === "oneil";

export const CUP_STATUS_LABEL = Object.freeze({
  FORMING: "Cốc đang hình thành — chưa có tay cầm",
  SETUP: "Tay cầm hợp lệ — chờ phá vỡ pivot",
  WEAK_BREAKOUT: "Vượt pivot nhưng KL < 1,5× TB50 — chưa tính phá vỡ",
  BREAKOUT: "Phá vỡ pivot kèm KL ≥ 1,5× TB50",
  POST_BREAKOUT: "Sau phá vỡ — còn trong vùng mua",
  EXTENDED: "Sau phá vỡ — đã quá vùng mua (> pivot +5%)",
  TARGET: "Sau phá vỡ — đã chạm mục tiêu +20%",
  FAILED: "Sau phá vỡ — thất bại (thủng mức cắt lỗ)",
});
/** Trạng thái được ghi sổ tín hiệu / gắn nhãn ngành (các trạng thái khác chỉ hiển thị). */
export const CUP_SIGNAL_STATUSES = Object.freeze(["BREAKOUT", "SETUP"]);

const r2 = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
function avg(A, a, b) {
  a = Math.max(0, a);
  if (b < a) return null;
  let s = 0; for (let i = a; i <= b; i++) s += A[i];
  return s / (b - a + 1);
}
const at = (S, i, price) => ({ date: S.date[i], price: r2(price) });

/** Cắt lỗ theo plan CAN SLIM: 8% (O'Neil 7–8%), chặt hơn nếu đáy tay cầm cao hơn; luôn cách giá vào ≥ 3%. */
export const cupStop = (entry, handleLow) => Math.min(Math.max(entry * (1 - CH.stopPct), Number.isFinite(handleLow) ? handleLow * 0.99 : 0), entry * 0.97);

/** Cốc giữa môi trái l và môi phải r (điều kiện cứng 1–4). null nếu không đạt. */
function cupBetween(S, l, r, { forming = false, tier = "oneil" } = {}) {
  const { H, L, C } = S;
  const leftLip = H[l];
  let cupLow = Infinity, b = -1, inside = -Infinity;
  for (let i = l + 1; i < r; i++) { if (L[i] < cupLow) { cupLow = L[i]; b = i; } if (H[i] > inside) inside = H[i]; }
  if (forming) { if (L[r] < cupLow) { cupLow = L[r]; b = r; } }
  if (b < 0) return null;
  const rightLip = forming ? Math.max(...Array.from({ length: r - b + 1 }, (_, k) => H[b + k])) : H[r];
  if (!forming && inside > Math.max(leftLip, rightLip)) return null;
  const height = leftLip - cupLow, depth = height / leftLip;
  if (!(depth >= CH.depthMin && depth <= CH.depthMax)) return null;
  if (!forming && (rightLip < CH.rightLipMin * leftLip || rightLip > CH.rightLipMax * leftLip)) return null;
  let prior = Infinity, p = -1;
  for (let i = Math.max(0, l - CH.priorLookback); i < l; i++) if (L[i] < prior) { prior = L[i]; p = i; }
  if (p < 0 || !(leftLip >= (1 + CH.priorRise) * prior)) return null;
  const cupBars = r - l, zone = cupLow + CH.bottomZone * height;
  let bottomBars = 0, b0 = -1, b1 = -1;
  for (let i = l; i <= r; i++) if (C[i] <= zone) { bottomBars++; if (b0 < 0) b0 = i; b1 = i; }
  if (b0 < 0) { b0 = b; b1 = b; }
  const uPos = (b - l) / cupBars;
  const mid = cupLow + 0.5 * height, third = cupLow + height / 3;
  let midBars = 0, thirdBars = 0;
  for (let i = l; i <= r; i++) { if (C[i] <= mid) midBars++; if (C[i] <= third) thirdBars++; }
  if (tier === "oneil") {
    if (bottomBars < Math.max(CH.bottomMinBars, CH.bottomMinFrac * cupBars)) return null;
    if (forming ? uPos < CH.uPosMin || b > r - CH.formingBottomAge : uPos < CH.uPosMin || uPos > CH.uPosMax) return null;
  } else {
    // CH-r2: ≥ 55% phiên đóng cửa dưới giữa nền (V thẳng = 50%, U = 67%) + đáy có chỗ dừng (1/3 dưới ≥ max(4, 15%)).
    if (midBars < CH.extMidFrac * cupBars || thirdBars < Math.max(CH.extThirdBars, CH.extThirdFrac * cupBars)) return null;
    if (forming ? uPos < CH.extUPosMin || b > r - CH.formingBottomAge : uPos < CH.extUPosMin || uPos > CH.extUPosMax) return null;
  }
  return { l, r, b, p, b0, b1, leftLip, rightLip, cupLow, prior, height, depth, uPos, bottomBars, cupBars, midBars, thirdBars, tier };
}

/** Đỉnh dao động: cao nhất trong ±swingK phiên (đủ nến hai bên). */
function isSwingHigh(H, i, end) {
  if (i - CH.swingK < 0 || i + CH.swingK > end) return false;
  for (let k = i - CH.swingK; k <= i + CH.swingK; k++) if (H[k] > H[i]) return false;
  return true;
}
/** Ứng viên môi trái cho môi phải r: đỉnh dao động cao hơn mọi đỉnh tới r, thử từ cao nhất. */
function leftLipCandidates(S, r, end = r) {
  const { H } = S, out = [];
  let run = -Infinity;
  for (let i = r - 1; i >= Math.max(0, r - CH.cupMax); i--) {
    if (i <= r - CH.cupMin && H[i] >= run && isSwingHigh(H, i, end)) out.push(i);
    if (H[i] > run) run = H[i];
  }
  return out.sort((a, b) => H[b] - H[a] || b - a).slice(0, CH.maxCandidates);
}

/** Thử bậc Chuẩn O'Neil trên mọi ứng viên môi trái trước; chỉ khi không có mới thử bậc Mở rộng (nếu được phép). */
function* findCups(S, r, tiers, opts) {
  const cands = leftLipCandidates(S, r);
  for (const tier of CUP_TIERS) {
    if (!tiers.includes(tier)) continue;
    for (const l of cands) { const c = cupBetween(S, l, r, { ...opts, tier }); if (c) { yield c; break; } }
  }
}

/** Tiêu chí mềm "độ chuẩn mẫu". h = tay cầm (null khi cốc đang hình thành). */
function checklist(S, c, h) {
  const { V } = S, items = [];
  const add = (key, label, norm, ok, value) => items.push({ key, label, norm, ok: ok == null ? null : !!ok, value: r2(value) });
  add("depthIdeal", "Độ sâu cốc chuẩn mẫu", "15–35%", c.depth >= CH.idealDepthMin && c.depth <= CH.idealDepthMax, c.depth * 100);
  const vPrior = avg(V, c.p, c.l), vPre = c.p >= 20 ? avg(V, c.p - 50, c.p - 1) : null;
  add("priorVol", "KL tăng trong đà tăng trước", "≥ KL 50 phiên trước đó", vPrior != null && vPre ? vPrior >= vPre : null, vPrior != null && vPre ? vPrior / vPre : null);
  const vLeft = c.b0 > c.l ? avg(V, c.l, c.b0 - 1) : null, vBottom = avg(V, c.b0, c.b1), vRight = c.b1 < c.r ? avg(V, c.b1 + 1, c.r) : null;
  add("bottomDry", "KL cạn ở đáy cốc", "< KL cạnh trái", vLeft && vBottom != null ? vBottom < vLeft : null, vLeft && vBottom != null ? vBottom / vLeft : null);
  add("rightVol", "KL tăng ở cạnh phải", "> KL đáy", vRight != null && vBottom ? vRight > vBottom : null, vRight != null && vBottom ? vRight / vBottom : null);
  const vHandle = h ? avg(V, h.from, h.to) : null, v50r = avg(V, c.r - 49, c.r);
  add("handleDry", "KL cạn ở tay cầm", "< TB50", h && v50r ? vHandle < v50r : null, h && v50r ? vHandle / v50r : null);
  let mkt = null;
  if (S.idxC) {
    let hi = -Infinity, lo = Infinity;
    for (let i = c.l; i <= c.b; i++) if (S.idxC[i] != null && S.idxC[i] > hi) hi = S.idxC[i];
    for (let i = c.l; i <= c.r; i++) if (S.idxC[i] != null && S.idxC[i] < lo) lo = S.idxC[i];
    if (hi > 0 && lo < Infinity) mkt = Math.max(0, (hi - lo) / hi);
  }
  add("marketDepth", "Cốc không sâu quá so với VN-Index", `≤ ${CH.marketDepthMult}× mức sụt VN-Index`, mkt == null ? null : c.depth <= CH.marketDepthMult * Math.max(mkt, 0.01), mkt == null ? null : mkt * 100);
  add("handleDepthIdeal", "Tay cầm nông", "≤ 12%", h ? h.depth <= CH.handleDepthIdeal : null, h ? h.depth * 100 : null);
  add("rightLipIdeal", "Môi phải về sát môi trái", "≥ 95% môi trái", h ? c.rightLip >= CH.rightLipIdeal * c.leftLip : null, (c.rightLip / c.leftLip) * 100);
  add("uStrong", "Đáy tròn rõ (chữ U, không phải V)", "≥ 40% thời gian ở đáy", c.bottomBars / c.cupBars >= CH.bottomIdealFrac, (c.bottomBars / c.cupBars) * 100);
  const ma50 = h && S.ma50 ? S.ma50[h.to] : null;
  add("handleAboveMa50", "Tay cầm trên MA50", "đáy tay cầm ≥ MA50", h && Number.isFinite(ma50) ? h.low >= ma50 : null, h && Number.isFinite(ma50) ? ma50 : null);
  const measured = items.filter((x) => x.ok != null);
  return { items, std: measured.length ? Math.round((measured.filter((x) => x.ok).length / measured.length) * 100) : null, vols: { vPrior, vPre, vLeft, vBottom, vRight, vHandle, v50r } };
}

/** Đường cốc chữ U lấy mẫu theo ngày (parabol hai nửa qua môi trái → đáy → môi phải). */
/**
 * Đường cốc chữ U BÁM GIÁ THẬT (SN5-A, 16/12/2026 — trước đây là parabol lý tưởng qua 3 mốc, lệch nến tới 20–25% ở cốc
 * rơi nhanh / đáy phẳng, VD VPL). Chỉ để VẼ (bảng bộ lọc + chart), không vào điểm / trạng thái / kế hoạch:
 *   1. làm mượt giá đóng cửa trong [môi trái, môi phải] (trung bình trượt, nửa cửa sổ ≈ độ dài cốc / 40);
 *   2. kéo cục bộ về 3 mốc (môi trái = đỉnh, đáy cốc = đáy, môi phải) trong ±½ nửa cửa sổ (≥ 2 phiên);
 *   3. dáng chữ U: cạnh trái không tăng, cạnh phải không giảm (hồi quy đơn điệu PAVA), kẹp trong [đáy, môi];
 *   4. làm mượt nhẹ lần nữa cho tròn góc, ghim lại 3 mốc và giữ đơn điệu.
 */
export const CUP_CURVE_METHOD = "price-fit-1";
const movingMean = (a, h) => a.map((_, k) => { let s = 0, m = 0; for (let j = Math.max(0, k - h); j <= Math.min(a.length - 1, k + h); j++) { s += a[j]; m++; } return s / m; });
/** Hồi quy đơn điệu không giảm (pool-adjacent-violators). */
function isotonicUp(y) {
  const v = [], w = [];
  for (const x of y) { v.push(x); w.push(1); while (v.length > 1 && v[v.length - 2] > v[v.length - 1]) { const n = w.pop() + w[w.length - 1], m = (v.pop() * (n - w[w.length - 1]) + v[v.length - 1] * w[w.length - 1]) / n; v[v.length - 1] = m; w[w.length - 1] = n; } }
  return v.flatMap((x, i) => Array(w[i]).fill(x));
}
export function cupCurve(S, c) {
  const n = c.r - c.l + 1, kb = c.b - c.l, kr = n - 1;
  const h = Math.max(1, Math.round(n / 40)), D = Math.max(2, Math.round(0.5 * h));
  let y = movingMean(Array.from({ length: n }, (_, k) => S.C[c.l + k]), h);
  const pull = (k0, target) => { const d = target - y[k0]; y = y.map((v, k) => v + d * Math.max(0, 1 - Math.abs(k - k0) / D)); };
  pull(0, c.leftLip); pull(kb, c.cupLow); pull(kr, c.rightLip);
  const shape = (a) => {
    const left = isotonicUp(a.slice(0, kb + 1).reverse()).reverse(), right = isotonicUp(a.slice(kb));
    const out = [...left, ...right.slice(1)].map((v, k) => Math.min(Math.max(v, c.cupLow), k <= kb ? c.leftLip : c.rightLip));
    out[0] = c.leftLip; out[kb] = c.cupLow; out[kr] = c.rightLip;
    for (let k = 1; k <= kb; k++) out[k] = Math.min(out[k], out[k - 1]);
    for (let k = kr - 1; k >= kb; k--) out[k] = Math.min(out[k], out[k + 1]);
    for (let k = kb + 1; k <= kr; k++) out[k] = Math.max(out[k], out[k - 1]);
    return out;
  };
  y = shape(movingMean(shape(y), Math.max(1, Math.round(h / 2))));
  const step = Math.max(1, Math.floor(n / 80)), pts = [];
  for (let k = 0; k < kr; k += step) pts.push(at(S, c.l + k, y[k]));
  if (!pts.some((x) => x.date === S.date[c.b])) pts.push(at(S, c.b, c.cupLow));
  pts.push(at(S, c.r, c.rightLip));
  return pts.sort((a, b) => a.date.localeCompare(b.date));
}

/** Hình học đầy đủ cho vẽ (ngày + giá) — dùng chung cho mọi trạng thái. */
function geometry(S, c, h, status, { pivot, tick, ...extra } = {}) {
  const ck = checklist(S, c, h);
  const segs = [
    ["prior", "Đà tăng trước", c.p, c.l, ck.vols.vPrior],
    ["left", "Cạnh trái", c.l, Math.max(c.l, c.b0 - 1), ck.vols.vLeft],
    ["bottom", "Đáy cốc", c.b0, c.b1, ck.vols.vBottom],
    ["right", "Cạnh phải", Math.min(c.r, c.b1 + 1), c.r, ck.vols.vRight],
    ...(h ? [["handle", "Tay cầm", h.from, h.to, ck.vols.vHandle]] : []),
  ].map(([key, label, a, b, v]) => ({ key, label, from: S.date[a], to: S.date[b], avgVolume: v == null ? null : Math.round(v) }));
  return {
    engine: CUP_V2_ENGINE, status, statusLabel: CUP_STATUS_LABEL[status],
    tier: c.tier ?? "oneil", tierLabel: CUP_TIER_LABEL[c.tier ?? "oneil"], midFracPct: r2((c.midBars / c.cupBars) * 100),
    priorLow: at(S, c.p, c.prior), leftLip: at(S, c.l, c.leftLip), cupLow: at(S, c.b, c.cupLow),
    rightLip: at(S, c.r, c.rightLip), handleLow: h ? at(S, h.lowIdx, h.low) : null,
    pivot: r2(pivot), tick: r2(tick),
    baseMid: r2((c.leftLip + c.cupLow) / 2), handleMid: h ? r2((c.rightLip + h.low) / 2) : null,
    setupGainPct: r2((c.leftLip / c.prior - 1) * 100), depthPct: r2(c.depth * 100), handleDepthPct: h ? r2(h.depth * 100) : null,
    offLeftPct: r2((c.rightLip / c.leftLip - 1) * 100), cupBars: c.cupBars, cupWeeks: r2(c.cupBars / 5), handleBars: h ? h.bars : null,
    bottomFracPct: r2((c.bottomBars / c.cupBars) * 100),
    stages: [
      { n: 1, key: "prior", label: "Đà tăng trước", from: S.date[c.p], to: S.date[c.l] },
      { n: 2, key: "left", label: "Cạnh trái + đáy", from: S.date[c.l], to: S.date[c.b] },
      { n: 3, key: "right", label: "Cạnh phải", from: S.date[c.b], to: S.date[c.r] },
      ...(h ? [{ n: 4, key: "handle", label: "Tay cầm", from: S.date[h.from], to: S.date[h.to] }] : []),
    ],
    curve: cupCurve(S, c), curveMethod: CUP_CURVE_METHOD,
    handleLines: h ? h.lines : null,
    volume: { v50: r2(ck.vols.v50r), segments: segs },
    checklist: ck.items, std: ck.std,
    ...extra,
  };
}

/** Tay cầm (r, t−1] — điều kiện cứng 5–7 phần không cần cốc. */
function handleOf(S, r, t) {
  const { H, L, C } = S;
  let low = Infinity, lowIdx = -1, high = -Infinity;
  for (let i = r + 1; i <= t - 1; i++) { if (L[i] < low) { low = L[i]; lowIdx = i; } if (H[i] > high) high = H[i]; }
  if (lowIdx < 0 || high > H[r]) return null;
  const bars = t - 1 - r, depth = (H[r] - low) / H[r];
  if (depth > CH.handleDepthMax) return null;
  // Không dốc lên: hồi quy giá đóng cửa trong tay cầm.
  const n = bars; let sx = 0, sy = 0, sxy = 0, sxx = 0;
  for (let k = 0; k < n; k++) { const y = C[r + 1 + k]; sx += k; sy += y; sxy += k * y; sxx += k * k; }
  const slope = n > 1 ? (n * sxy - sx * sy) / (n * sxx - sx * sx) : 0;
  if ((slope * (n - 1)) / H[r] > CH.handleDriftMax) return null;
  // Kênh tay cầm: đỉnh r → đỉnh cao nhất nửa sau; đáy thấp nhất nửa đầu → đáy tay cầm.
  const mid = r + 1 + Math.floor(n / 2);
  let j = -1; for (let i = mid; i <= t - 1; i++) if (j < 0 || H[i] >= H[j]) j = i;
  let k = -1; for (let i = r + 1; i < Math.max(mid, r + 2); i++) if (k < 0 || L[i] <= L[k]) k = i;
  const lines = {
    top: { a: at(S, r, H[r]), b: j > r ? at(S, j, H[j]) : at(S, t - 1, H[r]) },
    bottom: k >= 0 && lowIdx > k ? { a: at(S, k, L[k]), b: at(S, lowIdx, low) } : { a: at(S, r + 1, low), b: at(S, t - 1, low) },
  };
  return { from: r + 1, to: t - 1, bars, low, lowIdx, high, depth, slopePct: (slope * (n - 1)) / H[r] * 100, lines };
}

/**
 * Cốc tay cầm tại phiên t: BREAKOUT / WEAK_BREAKOUT / SETUP, hoặc null.
 * @param opts.breakoutOnly  backtest: bỏ qua sớm khi phiên t không phải phá vỡ hợp lệ (nhanh hơn, cùng kết quả cho BREAKOUT).
 */
export function detectCupHandleV2(S, t, { breakoutOnly = false, tiers = CUP_TIERS, beyondZone = false } = {}) {
  const { H, C, V } = S;
  if (t < CH.cupMin + CH.handleMin + 2) return null;
  let r = -1;
  for (let i = Math.max(1, t - CH.handleMax - 1); i <= t - CH.handleMin - 1; i++) if (r < 0 || H[i] >= H[r]) r = i;
  if (r < 0) return null;
  const pivot = H[r] + hoseTick(H[r]);
  const c = C[t];
  // T-346 (beyondZone, chỉ dùng khi QUÉT): phiên phá vỡ đóng cửa quá vùng mua vẫn được ghi, để hiển thị EXTENDED.
  const crossed = c > pivot && (beyondZone || c <= pivot * (1 + CH.buyZone)) && C[t - 1] <= pivot;
  const near = !crossed && c <= pivot && c >= pivot * (1 - CH.setupZone);
  const v50 = avg(V, t - 50, t - 1), volRatio = v50 > 0 ? V[t] / v50 : null;
  const strong = crossed && volRatio != null && volRatio >= CH.breakoutVol;
  if (breakoutOnly ? !strong : !crossed && !near) return null;
  const h = handleOf(S, r, t);
  if (!h) return null;
  const ma200 = S.ma200?.[h.to];
  if (Number.isFinite(ma200) && h.low < ma200) return null;
  const status = strong ? "BREAKOUT" : crossed ? "WEAK_BREAKOUT" : "SETUP";
  const breakout = crossed ? { date: S.date[t], close: r2(c), volRatio: r2(volRatio), idx: t } : null;
  for (const cup of findCups(S, r, tiers)) {
    if (h.low < cup.cupLow + 0.5 * cup.height) continue; // tay cầm ở nửa trên của cốc
    const g = geometry(S, cup, h, status, { pivot, tick: hoseTick(H[r]), breakout });
    if (cup.tier === "extended" && !(g.std >= CH.extStdMin)) continue; // CH-r2: bù chất lượng
    return legacyShape(S, cup, h, t, status, g);
  }
  return null;
}

/** Giữ nguyên các trường v1 (bảng, handleConfluence, Smart Note cũ) + `cup` = hình học v2. */
function legacyShape(S, c, h, t, status, cup) {
  const pivot = cup.pivot;
  return {
    status,
    leftLipIdx: c.l, cupLowIdx: c.b, rightLipIdx: c.r, handleLowIdx: h ? h.lowIdx : null,
    leftLipDate: S.date[c.l], cupLowDate: S.date[c.b], rightLipDate: S.date[c.r], handleLowDate: h ? S.date[h.lowIdx] : null,
    leftLip: c.leftLip, cupLow: c.cupLow, rightLip: c.rightLip, handleLow: h ? h.low : null, pivot,
    depthPct: c.depth * 100, handleDepthPct: h ? h.depth * 100 : null, cupBars: c.cupBars, handleBars: h ? h.bars : 0,
    uShape: true, handleVolDry: cup.checklist.find((x) => x.key === "handleDry")?.ok ?? null,
    belowPivotPct: (1 - S.C[t] / pivot) * 100,
    cup,
  };
}

/** Cốc đang hình thành (chưa có tay cầm): đã hồi ≥ 2/3 chiều sâu, giá còn dưới môi trái. Chỉ hiển thị. */
export function detectFormingCup(S, t, { tiers = CUP_TIERS } = {}) {
  const { H, C } = S;
  if (t < CH.cupMin + 2) return null;
  const cands = leftLipCandidates(S, t, t);
  for (const tier of CUP_TIERS) for (const l of tiers.includes(tier) ? cands : []) {
    if (!(C[t] < H[l])) continue;
    const c = cupBetween(S, l, t, { forming: true, tier });
    if (!c) continue;
    const recovery = (C[t] - c.cupLow) / c.height;
    if (recovery < CH.formingRecovery) continue;
    const pivot = c.leftLip + hoseTick(c.leftLip);
    // Đầu phải của cốc đang hình thành = giá đóng cửa hiện tại (vị trí trên cạnh phải).
    const g = geometry(S, { ...c, rightLip: C[t] }, null, "FORMING", { pivot, tick: hoseTick(c.leftLip), breakout: null, recoveryPct: r2(recovery * 100), pivotPlanned: true });
    if (tier === "extended" && !(g.std >= CH.extStdMin)) continue;
    return {
      status: "FORMING",
      leftLipIdx: c.l, cupLowIdx: c.b, rightLipIdx: t, handleLowIdx: null,
      leftLipDate: S.date[c.l], cupLowDate: S.date[c.b], rightLipDate: S.date[t], handleLowDate: null,
      leftLip: c.leftLip, cupLow: c.cupLow, rightLip: C[t], handleLow: null, pivot,
      depthPct: c.depth * 100, handleDepthPct: null, cupBars: t - c.l, handleBars: 0,
      uShape: true, handleVolDry: null, belowPivotPct: (1 - C[t] / pivot) * 100,
      cup: g,
    };
  }
  return null;
}

/**
 * Trạng thái hiển thị tại phiên t (quét hằng ngày): phá vỡ / chờ phá vỡ hôm nay; nếu không, theo dõi phá vỡ trong 10 phiên trước
 * (POST_BREAKOUT / EXTENDED / TARGET / FAILED); nếu không, cốc đang hình thành. Backtest KHÔNG dùng hàm này.
 */
export function scanCupHandleV2(S, t, { beyondZone = false } = {}) {
  const now = detectCupHandleV2(S, t);
  if (now && now.status !== "WEAK_BREAKOUT") return now;
  for (let k = beyondZone ? 0 : 1; k <= CH.postBreakoutBars && t - k > 0; k++) {
    const p = detectCupHandleV2(S, t - k, { breakoutOnly: true, beyondZone });
    if (!p) continue;
    const bo = t - k, entry = S.C[bo], stop = cupStop(entry, p.handleLow), target = entry * (1 + CH.targetPct);
    let status = null;
    for (let i = bo + 1; i <= t && !status; i++) {
      if (S.C[i] < stop) status = "FAILED";
      else if (S.H[i] >= target) status = "TARGET";
    }
    status ??= S.C[t] > p.pivot * (1 + CH.buyZone) ? "EXTENDED" : "POST_BREAKOUT";
    return {
      ...p, status, belowPivotPct: (1 - S.C[t] / p.pivot) * 100,
      cup: { ...p.cup, status, statusLabel: CUP_STATUS_LABEL[status], daysSinceBreakout: k },
    };
  }
  if (now) return now; // WEAK_BREAKOUT
  return detectFormingCup(S, t);
}
