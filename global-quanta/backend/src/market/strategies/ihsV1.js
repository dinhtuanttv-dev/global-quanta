// VAI ĐẦU VAI NGƯỢC (IHS) v1 — IH3 (16/12/2026). Đặc tả: docs/ihs/04_DAC_TA_IH2.md (bản 2). Phương pháp Tech Charts / Kibar:
// đường cổ (ngang / dốc) → phá vỡ = đường cổ × 1,03 → dừng lỗ loại 2 (đường cổ) / 3 (LAST FULL DAY, Brandt) / 4 (phủ nhận: đáy vai phải)
// → mục tiêu = chiều cao mẫu. Mô-đun RIÊNG, đặt cạnh Cốc tay cầm v2 — KHÔNG sửa cupHandleV2.js / canSlimV2.js / pring/*.
// Hàm thuần, không I/O. Không nhìn trước: tại phiên t chỉ dùng dữ liệu [0..t]; điểm xoay chỉ dùng khi đã xác nhận ở ci ≤ t − 1.
// Nhãn: "Mô tả, chưa kiểm định" cho tới khi prereg IHS-r1 ĐẠT.

export const IHS_ENGINE = "ihs-1.0.0";

export const IHS = Object.freeze({
  // §1 điểm xoay: hai bậc zigzag trên H/L; ngưỡng = max(base, k × ATR%).
  levels: Object.freeze([
    Object.freeze({ key: "mid", base: 0.05, atrK: 2.5, minLen: 40, maxLen: 220 }),
    Object.freeze({ key: "large", base: 0.1, atrK: 4, minLen: 180, maxLen: 500 }),
  ]),
  atrN: 20, minSep: 10, recovery: 0.5,
  // §2 đường cổ
  tolPct: 0.015, tolAtr: 0.75, touchGap: 5, minTouches: 2, flatSlope: 0.15, maxSlope: 0.4, armSpan: 300,
  // §3 ràng buộc cứng
  headOverPct: 0.03, headDepthMin: 0.08, shoulderFrac: 0.15, shoulderPctMin: 0.03, timeRatioMin: 0.33, timeRatioMax: 3,
  minLen: 40, maxLen: 500, zeroVolMax: 0.1, minMedValue20: 0, // G7: 0 = tắt (prereg đặt ngưỡng + đơn vị giá)
  // §4 phân loại
  contRise: 0.25, contLookback: 130, bottomFall: 0.2, bottomLookback: 250, ma200Slope: 20,
  // §6 mức giao dịch
  trigger: 1.03, buyZone: 0.05, setupBand: 0.05, postBreakoutBars: 20,
  // tiêu chí độ chuẩn (chỉ hiển thị)
  shoulderSym: 0.015, breakoutVol: 1.5, baseFrac: 0.5, baseMinBars: 5,
});

export const IHS_KIND_LABEL = Object.freeze({ CONTINUATION: "Tiếp diễn", BOTTOM: "Đáy", OTHER: "Khác" });
export const IHS_STATUS_LABEL = Object.freeze({
  FORMING: "Đang hình thành vai phải",
  SETUP: "Vai phải hợp lệ — chờ phá vỡ đường cổ +3%",
  WEAK_BREAKOUT: "Vượt đường cổ nhưng chưa qua lọc 3%",
  BREAKOUT: "Phá vỡ: đóng cửa ≥ đường cổ × 1,03",
  POST_BREAKOUT: "Sau phá vỡ — còn trong vùng mua",
  EXTENDED: "Sau phá vỡ — đã quá vùng mua (> mức phá vỡ +5%)",
  TARGET: "Sau phá vỡ — đã chạm mục tiêu chiều cao mẫu",
  FAILED: "Phủ nhận mẫu — đóng cửa dưới đáy vai phải",
});
/** Chỉ BREAKOUT vào sổ tín hiệu / backtest (các trạng thái khác chỉ hiển thị). */
export const IHS_SIGNAL_STATUSES = Object.freeze(["BREAKOUT"]);
const STATUS_RANK = { BREAKOUT: 4, WEAK_BREAKOUT: 3, SETUP: 2, FORMING: 1 };

const r2 = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
const r4 = (v) => (Number.isFinite(v) ? Math.round(v * 1e4) / 1e4 : null);

function smaOf(A, n) {
  const out = new Float64Array(A.length).fill(NaN);
  let s = 0;
  for (let i = 0; i < A.length; i++) { s += A[i]; if (i >= n) s -= A[i - n]; if (i >= n - 1) out[i] = s / n; }
  return out;
}

/** ATR Wilder n phiên; trước phiên n−1 dùng trung bình TR các phiên đã có. */
export function atrWilder(S, n = IHS.atrN) {
  const { H, L, C } = S, out = new Float64Array(S.n);
  let sum = 0;
  for (let i = 0; i < S.n; i++) {
    const tr = i === 0 ? H[i] - L[i] : Math.max(H[i] - L[i], Math.abs(H[i] - C[i - 1]), Math.abs(L[i] - C[i - 1]));
    if (i < n) { sum += tr; out[i] = sum / (i + 1); } else out[i] = (out[i - 1] * (n - 1) + tr) / n;
  }
  return out;
}

/** Chuỗi chuẩn cho IHS từ nến {date, open, high, low, close, volume}. indexBars (VN-Index) tuỳ chọn: căn theo ngày. */
export function prepareIhs(bars, indexBars = null) {
  const n = bars.length;
  const S = { n, date: bars.map((b) => b.date), O: new Float64Array(n), H: new Float64Array(n), L: new Float64Array(n), C: new Float64Array(n), V: new Float64Array(n) };
  bars.forEach((b, i) => { S.O[i] = b.open; S.H[i] = b.high; S.L[i] = b.low; S.C[i] = b.close; S.V[i] = Number(b.volume) || 0; });
  S.ma200 = smaOf(S.C, 200);
  S.atr = atrWilder(S);
  if (indexBars?.length) {
    const m = new Map(indexBars.map((b) => [b.date, b.close]));
    S.idxC = S.date.map((d) => m.get(d) ?? null);
  }
  return S;
}

/**
 * Zigzag nhân quả trên H/L. Đỉnh e được XÁC NHẬN ở phiên ci khi L[ci] ≤ H[e] × (1 − thr(e)); đáy tương tự.
 * thr(i) = max(base, atrK × ATR[i] / C[i]). Trạng thái tại i chỉ phụ thuộc dữ liệu ≤ i, nên tập điểm có ci ≤ t − 1
 * trùng với kết quả chạy trên [0..t−1] (test tiền tố).
 * @returns {{i:number,type:"H"|"L",price:number,ci:number}[]}
 */
export function zigzag(S, { base, atrK }) {
  const { H, L, C } = S, atr = S.atr ?? atrWilder(S), out = [];
  const thr = (i) => Math.max(base, (atrK * atr[i]) / C[i]);
  let dir = 0, hi = 0, lo = 0, e = 0;
  for (let i = 1; i < S.n; i++) {
    if (dir === 0) {
      if (H[i] > H[hi]) hi = i;
      if (L[i] < L[lo]) lo = i;
      if (lo < i && H[i] >= L[lo] * (1 + thr(lo))) { out.push({ i: lo, type: "L", price: L[lo], ci: i }); dir = 1; e = i; }
      else if (hi < i && L[i] <= H[hi] * (1 - thr(hi))) { out.push({ i: hi, type: "H", price: H[hi], ci: i }); dir = -1; e = i; }
    } else if (dir === 1) {
      if (H[i] > H[e]) e = i;
      else if (L[i] <= H[e] * (1 - thr(e))) { out.push({ i: e, type: "H", price: H[e], ci: i }); dir = -1; e = i; }
    } else {
      if (L[i] < L[e]) e = i;
      else if (H[i] >= L[e] * (1 + thr(e))) { out.push({ i: e, type: "L", price: L[e], ci: i }); dir = 1; e = i; }
    }
  }
  return out;
}

function zigzagCache(S, levels = IHS.levels) {
  S.atr ??= atrWilder(S); // S từ prepareCs (CAN SLIM) chưa có ATR
  S._ihsZz ??= new Map(); // khoá theo (bậc, ngưỡng) — lưới IHS-r1 dùng nhiều ngưỡng trên cùng S
  const out = {};
  for (const lv of levels) {
    const k = `${lv.key}:${lv.base}:${lv.atrK}`;
    if (!S._ihsZz.has(k)) S._ihsZz.set(k, zigzag(S, lv));
    out[lv.key] = S._ihsZz.get(k);
  }
  return out;
}

/**
 * Tham số lưới IHS-r1 (prereg §3): chỉ cho đổi G3 (`headDepthMin`) và ngưỡng zigzag bậc Trung (`midBase`, `midAtrK`).
 * Không truyền -> đúng IHS (hành vi mặc định không đổi).
 */
export function ihsCfg(over = null) {
  if (!over) return IHS;
  const bad = Object.keys(over).filter((k) => !["headDepthMin", "midBase", "midAtrK"].includes(k));
  if (bad.length) throw new Error(`ihsCfg: tham số không thuộc lưới IHS-r1: ${bad.join(", ")}`);
  const levels = IHS.levels.map((lv) => (lv.key === "mid" ? { ...lv, base: over.midBase ?? lv.base, atrK: over.midAtrK ?? lv.atrK } : lv));
  return { ...IHS, headDepthMin: over.headDepthMin ?? IHS.headDepthMin, levels };
}

const lineOf = (pA, pB) => { const b = (pB.price - pA.price) / (pB.i - pA.i); return { a: pA.price - b * pA.i, b }; };
const at = (S, i, price) => ({ date: S.date[i], price: r2(price), idx: i });

function median(a) {
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Phân loại §4 tại phiên t (đóng băng tại bo bởi người gọi). */
function classify(S, ls, hd, rs, t) {
  const { L, H, C } = S, ma = S.ma200;
  let lo = Infinity; for (let i = Math.max(0, ls - IHS.contLookback); i <= ls; i++) if (L[i] < lo) lo = L[i];
  let hi = -Infinity; for (let i = Math.max(0, ls - IHS.bottomLookback); i <= ls; i++) if (H[i] > hi) hi = H[i];
  const rise = L[ls] / lo - 1, fall = 1 - L[ls] / hi;
  const ma200Available = t >= 199 + IHS.ma200Slope;
  if (ma200Available && rise >= IHS.contRise && C[t] > ma[t] && ma[t] > ma[t - IHS.ma200Slope]) return { kind: "CONTINUATION", rise, fall, ma200Available };
  if (!ma200Available && rise >= IHS.contRise) return { kind: "CONTINUATION", rise, fall, ma200Available };
  if (fall >= IHS.bottomFall) {
    if (!ma200Available) return { kind: "BOTTOM", rise, fall, ma200Available };
    const hdDown = hd - IHS.ma200Slope >= 0 && Number.isFinite(ma[hd - IHS.ma200Slope]) && ma[hd] < ma[hd - IHS.ma200Slope];
    let below = 0, cnt = 0; for (let i = ls; i <= rs; i++) if (Number.isFinite(ma[i])) { cnt++; if (C[i] < ma[i]) below++; }
    if (hdDown || (cnt && below / cnt > 0.5)) return { kind: "BOTTOM", rise, fall, ma200Available };
  }
  return { kind: "OTHER", rise, fall, ma200Available };
}

/** Thử một đường cổ (a + b·i) cho bộ (ls, pA, hd, pB). Trả ứng viên hoặc null. */
function tryNeck(S, t, lv, piv, ls, pA, hd, pB, line, flat, opts) {
  const { H, L, C, V, atr } = S;
  const neck = (i) => line.a + line.b * i, tol = (i) => Math.max(IHS.tolPct * neck(i), IHS.tolAtr * atr[i]);
  const trig = (i) => neck(i) * IHS.trigger;
  const depth = (i) => neck(i) - L[i];
  const dHd = depth(hd);
  if (!(dHd > 0) || dHd / neck(hd) < (opts.cfgResolved ?? IHS).headDepthMin) return null; // G3
  // Vai phải §1.3: đáy thấp nhất sau pB, trước t − 1.
  const r0 = Math.max(pB.i + 1, hd + IHS.minSep), r1 = t - 2;
  if (r1 < r0) return null;
  let rs = r0; for (let i = r0 + 1; i <= r1; i++) if (L[i] < L[rs]) rs = i;
  // G1: đầu là đáy thấp nhất [ls..t]
  for (let i = ls; i <= t; i++) if (L[i] < L[hd]) return null;
  // G2
  if (Math.min(L[ls], L[rs]) - L[hd] < Math.max(IHS.headOverPct, atr[hd] / C[hd]) * L[hd]) return null;
  // G4
  const shoulderMin = (i) => Math.max(IHS.shoulderFrac * dHd, atr[i], IHS.shoulderPctMin * neck(i));
  if (depth(ls) < shoulderMin(ls) || depth(rs) < shoulderMin(rs)) return null;
  // G5, G6
  const tr = (rs - hd) / (hd - ls), len = rs - ls;
  if (tr < IHS.timeRatioMin || tr > IHS.timeRatioMax) return null;
  if (len < Math.max(IHS.minLen, lv.minLen) || len > Math.min(IHS.maxLen, lv.maxLen)) return null;
  // §2.5 độ dốc
  const slopeRatio = (neck(rs) - neck(ls)) / dHd;
  if (Math.abs(slopeRatio) > IHS.maxSlope) return null;
  // §2.4 không xuyên
  for (let i = ls; i <= pB.i; i++) if (C[i] > neck(i) + tol(i)) return null;
  for (let i = pB.i + 1; i <= t - 1; i++) if (C[i] >= trig(i)) return null;
  // §2.3 chạm: đỉnh đã xác nhận trong [ls, t−1], cách nhau ≥ touchGap
  const touches = [];
  for (const p of piv) {
    if (p.type !== "H" || p.i < ls || p.i > t - 1 || p.ci > t - 1) continue;
    if (Math.abs(H[p.i] - neck(p.i)) <= tol(p.i) && (!touches.length || p.i - touches.at(-1) >= IHS.touchGap)) touches.push(p.i);
  }
  if (touches.length < IHS.minTouches) return null;
  // G7: thanh khoản (tuỳ chọn) + phiên KL = 0
  let zero = 0; for (let i = ls; i <= t; i++) if (!(V[i] > 0)) zero++;
  if (zero / (t - ls + 1) > IHS.zeroVolMax) return null;
  if ((opts.minMedValue20 ?? IHS.minMedValue20) > 0) {
    const vals = []; for (let i = Math.max(0, t - 19); i <= t; i++) vals.push(C[i] * V[i] * (opts.valueScale ?? 1));
    if (median(vals) < (opts.minMedValue20 ?? IHS.minMedValue20)) return null;
  }
  const recovered = C[t] >= L[rs] + IHS.recovery * depth(rs);
  let status;
  // Phá vỡ phải là giá ĐI LÊN: đóng cửa cao hơn phiên trước. Đường cổ dốc xuống làm mức phá vỡ tự trượt xuống dưới giá đứng yên —
  // không tính là phá vỡ (đếm bộ phát triển 16/12: 9 trường hợp như vậy, xem đặc tả §6 / §12).
  if (recovered && C[t] >= trig(t) && C[t - 1] < trig(t - 1) && C[t] > C[t - 1]) status = "BREAKOUT";
  else if (C[t] >= trig(t)) return null; // đã ở trên mức phá vỡ từ trước: thuộc theo dõi sau phá vỡ (scanIhs)
  else if (recovered && C[t] > neck(t)) status = "WEAK_BREAKOUT";
  else if (recovered && C[t] >= neck(t) * (1 - IHS.setupBand)) status = "SETUP";
  else status = "FORMING";
  return { lv: lv.key, ls, pA: pA.i, hd, pB: pB.i, rs, line, flat, slopeRatio, touches, status, dHd, len, tr };
}

/**
 * §5 cụm vai: số đáy "dạng vai" trong [a, b] — đáy zigzag (đã xác nhận ≤ t − 1) hoặc i_rs, thoả G4 và cao hơn đầu theo G2 —
 * mỗi cặp liền nhau phải ngăn bởi một đỉnh zigzag chạm đường cổ. ≥ 2 ở một bên → COMPLEX.
 */
function shoulderCluster(S, piv, cand, a, b, t) {
  const { L, H, C, atr } = S, hdL = L[cand.hd];
  const neck = (i) => cand.line.a + cand.line.b * i, tol = (i) => Math.max(IHS.tolPct * neck(i), IHS.tolAtr * atr[i]);
  const shoulderMin = (i) => Math.max(IHS.shoulderFrac * cand.dHd, atr[i], IHS.shoulderPctMin * neck(i));
  const shoulderLike = (i) => neck(i) - L[i] >= shoulderMin(i) && L[i] - hdL >= Math.max(IHS.headOverPct, atr[cand.hd] / C[cand.hd]) * hdL;
  const pts = piv.filter((p) => p.i >= a && p.i <= b && p.ci <= t - 1);
  if (cand.rs >= a && cand.rs <= b && !pts.some((p) => p.i === cand.rs)) pts.push({ i: cand.rs, type: "L" });
  pts.sort((x, y) => x.i - y.i);
  let lows = 0, touch = false;
  for (const p of pts) {
    if (p.type === "H") { if (Math.abs(H[p.i] - neck(p.i)) <= tol(p.i)) touch = true; continue; }
    if (!shoulderLike(p.i)) continue;
    if (lows === 0 || touch) lows++;
    touch = false;
  }
  return lows;
}

/** Thứ tự chọn §2.6: trạng thái → nhiều lần chạm → đường ngang → bậc Trung → pB sớm hơn → ls muộn hơn (mẫu gọn hơn). */
function better(x, y) {
  if (!y) return true;
  const d = (STATUS_RANK[x.status] - STATUS_RANK[y.status]) || (x.touches.length - y.touches.length)
    || ((x.flat ? 1 : 0) - (y.flat ? 1 : 0)) || ((x.lv === "mid" ? 1 : 0) - (y.lv === "mid" ? 1 : 0))
    || (y.pB - x.pB) || (x.ls - y.ls);
  return d > 0;
}

/** Ứng viên tốt nhất tại phiên t (thô, chưa dựng hình học). */
function bestAt(S, t, opts = {}) {
  const { C } = S;
  if (t < IHS.minLen + 5) return null;
  if (opts.breakoutOnly && !(C[t] > C[t - 1])) return null; // tiền lọc = đúng điều kiện "đóng cửa cao hơn phiên trước" của BREAKOUT
  const cfg = ihsCfg(opts.cfg);
  opts = { ...opts, cfgResolved: cfg };
  const zz = zigzagCache(S, cfg.levels);
  let best = null;
  for (const lv of cfg.levels) {
    const piv = zz[lv.key].filter((p) => p.ci <= t - 1);
    for (let h = 0; h < piv.length; h++) {
      const hd = piv[h];
      if (hd.type !== "L" || t - hd.i > IHS.maxLen) continue;
      // pA: đỉnh trước đầu; ls: đáy pivot ngay trước pA (zigzag xen kẽ). pB: đỉnh sau đầu, đã xác nhận.
      for (let a = h - 1; a >= 1; a -= 2) {
        const pA = piv[a], ls = piv[a - 1];
        if (pA.type !== "H" || ls.type !== "L" || hd.i - pA.i > IHS.armSpan) break;
        for (let b = h + 1; b < piv.length; b += 2) {
          const pB = piv[b];
          if (pB.type !== "H" || pB.i - hd.i > IHS.armSpan) break;
          if (pB.i > t - 3) break;
          if (opts.breakoutOnly && !(C[t] >= Math.min(pA.price, pB.price) * IHS.trigger * (1 - IHS.maxSlope))) continue;
          const line = lineOf(pA, pB);
          const cands = [tryNeck(S, t, lv, piv, ls.i, pA, hd.i, pB, line, false, opts)];
          // §2.1(b) đường ngang: trung vị các đỉnh xác nhận quanh mức giữa pA, pB (khi cặp gần ngang)
          const dHd0 = line.a + line.b * hd.i - S.L[hd.i];
          if (dHd0 > 0 && Math.abs((line.b * (pB.i - ls.i)) / dHd0) <= IHS.flatSlope) {
            const mid = (pA.price + pB.price) / 2, hs = [];
            for (const p of piv) if (p.type === "H" && p.i >= ls.i && p.i <= t - 1 && Math.abs(S.H[p.i] - mid) <= Math.max(IHS.tolPct * mid, IHS.tolAtr * S.atr[p.i])) hs.push(S.H[p.i]);
            if (hs.length) cands.push(tryNeck(S, t, lv, piv, ls.i, pA, hd.i, pB, { a: median(hs), b: 0 }, true, opts));
          }
          for (const c of cands) if (c && (!opts.breakoutOnly || c.status === "BREAKOUT") && better(c, best)) best = { ...c, piv };
        }
      }
    }
  }
  return best;
}

/** Mức giao dịch §6 (đóng băng tại phiên bo). */
export function ihsLevels(S, cand, bo) {
  const { H, L } = S, neck = (i) => cand.line.a + cand.line.b * i;
  let lfd = -1; for (let i = bo - 1; i >= cand.rs; i--) if (H[i] <= neck(i)) { lfd = i; break; }
  const neckBo = neck(bo), trigger = neckBo * IHS.trigger;
  return {
    neck: neckBo, trigger, buyZoneTop: trigger * (1 + IHS.buyZone),
    stops: { type2: neckBo, type3: lfd >= 0 ? L[lfd] : L[cand.rs], type3Idx: lfd >= 0 ? lfd : cand.rs, type3Fallback: lfd < 0, type4: L[cand.rs] },
    target: neckBo + cand.dHd, patternBars: bo - cand.ls, targetBars: bo - cand.ls,
  };
}

function checklist(S, c, t, status, levels) {
  const { H, L, C, V } = S, items = [];
  const add = (key, label, norm, ok, value) => items.push({ key, label, norm, ok: ok == null ? null : !!ok, value: r2(value) });
  add("touches3", "Đường cổ chạm nhiều lần", "≥ 3 lần chạm", c.touches.length >= 3, c.touches.length);
  const sym = Math.abs(L[c.ls] - L[c.rs]) / ((L[c.ls] + L[c.rs]) / 2);
  add("shoulderSym", "Hai vai cân đối (LMW)", "chênh ≤ 1,5%", sym <= IHS.shoulderSym, sym * 100);
  add("flatNeck", "Đường cổ ngang", "|độ dốc| ≤ 15% chiều cao", Math.abs(c.slopeRatio) <= IHS.flatSlope, c.slopeRatio * 100);
  const avgV = (a, b) => { let s = 0, n = 0; for (let i = Math.max(0, a); i <= b; i++) { s += V[i]; n++; } return n ? s / n : null; };
  const vLs = avgV(c.ls - 5, c.pA), vRs = avgV(c.pB, t);
  add("rsVolDry", "KL vai phải thấp hơn vai trái", "< KL vai trái", vLs && vRs != null ? vRs < vLs : null, vLs ? vRs / vLs : null);
  const v50 = avgV(t - 50, t - 1), volRatio = v50 ? V[t] / v50 : null;
  add("breakoutVol", "KL phá vỡ cao (giả thuyết IHS-H8, không bắt buộc)", "≥ 1,5× TB50", status === "BREAKOUT" && volRatio != null ? volRatio >= IHS.breakoutVol : null, status === "BREAKOUT" ? volRatio : null);
  let hi = -Infinity, lo = Infinity; for (let i = c.rs; i <= t; i++) { if (H[i] > hi) hi = H[i]; if (L[i] < lo) lo = L[i]; }
  const dLs = c.line.a + c.line.b * c.ls - L[c.ls];
  const base = t - c.rs + 1 >= IHS.baseMinBars && hi - lo <= IHS.baseFrac * dLs;
  add("rsBase", "Vai phải dạng nền sát đường cổ", "biên độ ≤ 50% độ sâu vai trái, ≥ 5 phiên", base, ((hi - lo) / dLs) * 100);
  let rsBreak = null;
  if (S.idxC && S.idxC[t] > 0) {
    let mx = -Infinity, ok = true;
    for (let i = c.ls; i < t; i++) { if (!(S.idxC[i] > 0)) { ok = false; break; } const r = C[i] / S.idxC[i]; if (r > mx) mx = r; }
    rsBreak = ok ? C[t] / S.idxC[t] > mx : null;
  }
  add("rsBreak", "Sức mạnh tương đối (cổ phiếu / VN-Index) vượt đỉnh trong mẫu", "RS > đỉnh RS của mẫu", rsBreak, null);
  const measured = items.filter((x) => x.ok != null);
  return { items, std: measured.length ? Math.round((measured.filter((x) => x.ok).length / measured.length) * 100) : null, volRatio, rsShape: base ? "base" : null };
}

/** Hình học đầy đủ để vẽ (bảng bộ lọc + chart) — một nguồn cho cả hai. */
function geometry(S, c, t, status, bo = null) {
  const neck = (i) => c.line.a + c.line.b * i;
  const cls = classify(S, c.ls, c.hd, c.rs, bo ?? t);
  const ck = checklist(S, c, bo ?? t, bo != null ? "BREAKOUT" : status, null);
  const end = bo ?? t;
  // Cụm vai giới hạn bởi lần chạm đường cổ sát đầu nhất: đáy giữa lần chạm đó và đầu thuộc vùng đầu, không phải vai.
  const tBefore = Math.max(c.pA, ...c.touches.filter((i) => i < c.hd)), tAfter = Math.min(c.pB, ...c.touches.filter((i) => i > c.hd));
  const leftLows = shoulderCluster(S, c.piv, c, c.ls, tBefore, end);
  const rightLows = shoulderCluster(S, c.piv, c, tAfter, end - 2, end);
  const variant = leftLows >= 2 || rightLows >= 2 ? "COMPLEX" : "SIMPLE";
  const lv = bo != null ? ihsLevels(S, c, bo) : { neck: neck(t), trigger: neck(t) * IHS.trigger, buyZoneTop: neck(t) * IHS.trigger * (1 + IHS.buyZone), stops: null, target: neck(t) + c.dHd, patternBars: t - c.ls };
  const months = r2((end - c.ls) / 21);
  return {
    engine: IHS_ENGINE, status, statusLabel: IHS_STATUS_LABEL[status], label: "Mô tả, chưa kiểm định",
    kind: cls.kind, kindLabel: IHS_KIND_LABEL[cls.kind], variant, rsShape: ck.rsShape, level: c.lv,
    priorRisePct: r2(cls.rise * 100), priorFallPct: r2(cls.fall * 100), ma200Available: cls.ma200Available,
    leftShoulder: at(S, c.ls, S.L[c.ls]), neckA: at(S, c.pA, S.H[c.pA]), head: at(S, c.hd, S.L[c.hd]), neckB: at(S, c.pB, S.H[c.pB]), rightShoulder: at(S, c.rs, S.L[c.rs]),
    neckline: { from: at(S, c.ls, neck(c.ls)), to: at(S, end, neck(end)), flat: c.flat, slopePct: r2(c.slopeRatio * 100), perBar: r4(c.line.b), intercept: r4(c.line.a), touches: c.touches.map((i) => at(S, i, S.H[i])) },
    headDepthPct: r2((c.dHd / neck(c.hd)) * 100), patternBars: end - c.ls, months, timeRatio: r2(c.tr),
    caption: `${Math.max(1, Math.round(months))} THÁNG · VAI ĐẦU VAI NGƯỢC ${cls.kind === "CONTINUATION" ? "TIẾP DIỄN" : cls.kind === "BOTTOM" ? "ĐÁY" : ""}`.trim(),
    neck: r2(lv.neck), trigger: r2(lv.trigger), buyZoneTop: r2(lv.buyZoneTop), target: r2(lv.target),
    stops: lv.stops ? { type2: r2(lv.stops.type2), type3: r2(lv.stops.type3), type3Date: S.date[lv.stops.type3Idx], type3Fallback: lv.stops.type3Fallback, type4: r2(lv.stops.type4) } : null,
    targetBars: lv.patternBars,
    stages: [
      { n: 1, key: "left", label: "Vai trái", from: S.date[c.ls], to: S.date[c.pA] },
      { n: 2, key: "head", label: "Đầu", from: S.date[c.pA], to: S.date[c.pB] },
      { n: 3, key: "right", label: "Vai phải", from: S.date[c.pB], to: S.date[end] },
    ],
    breakout: bo != null ? { date: S.date[bo], idx: bo, close: r2(S.C[bo]), volRatio: r2(ck.volRatio) } : null,
    checklist: ck.items, std: ck.std,
  };
}

/** IHS tại phiên t: BREAKOUT / WEAK_BREAKOUT / SETUP / FORMING hoặc null. opts.breakoutOnly: backtest (chỉ BREAKOUT, nhanh). */
export function detectIhs(S, t, opts = {}) {
  const c = bestAt(S, t, opts);
  if (!c) return null;
  return { status: c.status, raw: c, ihs: geometry(S, c, t, c.status, c.status === "BREAKOUT" ? t : null) };
}

/**
 * Trạng thái hiển thị tại t (quét hằng ngày): phá vỡ hôm nay; nếu không, theo dõi phá vỡ trong 20 phiên trước bằng ĐÚNG đối tượng
 * dò tại phiên bo (đóng băng — không dò lại trên [0..t]); nếu không, WEAK_BREAKOUT / SETUP / FORMING. Backtest không dùng hàm này.
 */
export function scanIhs(S, t) {
  const now = detectIhs(S, t);
  if (now?.status === "BREAKOUT") return now;
  for (let k = 1; k <= IHS.postBreakoutBars && t - k > 0; k++) {
    const p = detectIhs(S, t - k, { breakoutOnly: true });
    if (!p) continue;
    const bo = t - k, lv = ihsLevels(S, p.raw, bo);
    let status = null;
    for (let i = bo + 1; i <= t && !status; i++) {
      if (S.C[i] < lv.stops.type4) status = "FAILED";
      else if (S.H[i] >= lv.target) status = "TARGET";
    }
    status ??= S.C[t] > lv.buyZoneTop ? "EXTENDED" : "POST_BREAKOUT";
    return { status, raw: p.raw, ihs: { ...p.ihs, status, statusLabel: IHS_STATUS_LABEL[status], daysSinceBreakout: k } };
  }
  return now;
}
