// MOOD-v1 (10/12/2026): khói dữ liệu của AI Thần đèn — đặc tả mục 6, nguồn rút từ quan sát prod (docs/than-den/02, R12–R13c).
// Nhãn MÔ TẢ: chỉ minh hoạ trạng thái thị trường, không là tín hiệu.

export const MOOD_VERSION = "MOOD-v1 (10/12/2026)";
export const MOOD_RULES = Object.freeze({
  hueRed: 12, hueBrass: 42, hueGreen: 145, breadthLow: 0.3, breadthMid: 0.5, breadthHigh: 0.7,
  turbMin: 0.5, turbMax: 2, densMin: 0.4, densMax: 1.8, sigmaWindow: 20, medianWindow: 250, offHoursMotion: 0.5,
});

const fin = (x) => typeof x === "number" && Number.isFinite(x);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const r3 = (x) => Math.round(x * 1000) / 1000;

/** R12: hue theo độ rộng trong phiên = tăng / (tăng + giảm): 0,3 đỏ cam → 0,5 vàng đồng → 0,7 xanh lục. */
export function hueOf(breadth, R = MOOD_RULES) {
  if (!fin(breadth)) return R.hueBrass;
  const b = clamp(breadth, R.breadthLow, R.breadthHigh);
  return b <= R.breadthMid
    ? r3(R.hueRed + ((b - R.breadthLow) / (R.breadthMid - R.breadthLow)) * (R.hueBrass - R.hueRed))
    : r3(R.hueBrass + ((b - R.breadthMid) / (R.breadthHigh - R.breadthMid)) * (R.hueGreen - R.hueBrass));
}

/** Độ lệch chuẩn mẫu của lợi suất log trong cửa sổ kết thúc tại i (gồm i). */
export function sigmaAt(closes, i, w) {
  if (i < w) return null;
  const r = [];
  for (let k = i - w + 1; k <= i; k++) { const a = closes[k - 1], b = closes[k]; if (!(a > 0 && b > 0)) return null; r.push(Math.log(b / a)); }
  const m = r.reduce((s, x) => s + x, 0) / r.length;
  return Math.sqrt(r.reduce((s, x) => s + (x - m) ** 2, 0) / (r.length - 1));
}

const median = (a) => { const s = a.slice().sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };

/** R13b: turbulence = σ20 hiện tại / trung vị σ20 của 250 phiên (đóng phiên). Thiếu dữ liệu -> null. */
export function turbulenceOf(closes, R = MOOD_RULES) {
  if (!Array.isArray(closes)) return { value: null, sigma20: null, median: null, n: 0 };
  const c = closes.filter((x) => x > 0), last = c.length - 1;
  const s = sigmaAt(c, last, R.sigmaWindow);
  const hist = [];
  for (let i = Math.max(R.sigmaWindow, last - R.medianWindow + 1); i <= last; i++) { const v = sigmaAt(c, i, R.sigmaWindow); if (fin(v)) hist.push(v); }
  const med = hist.length >= R.medianWindow * 0.8 ? median(hist) : null;
  return { value: fin(s) && fin(med) && med > 0 ? r3(clamp(s / med, R.turbMin, R.turbMax)) : null, sigma20: fin(s) ? s : null, median: med, n: hist.length };
}

/** R13: density = GTGD đến mốc / TB 20 phiên cùng mốc (topbar.liquidity). */
export function densityOf(liq, R = MOOD_RULES) {
  const d = liq?.data;
  if (!d || !fin(d.current) || !fin(d.mean) || d.mean <= 0) return { value: null, cutoff: d?.cutoff ?? null, deviationPct: null };
  return { value: r3(clamp(d.current / d.mean, R.densMin, R.densMax)), cutoff: d.cutoff ?? null, deviationPct: fin(d.deviationPct) ? Math.round(d.deviationPct * 10) / 10 : null };
}

/**
 * Khói tổng hợp từ snapshot topbar + chuỗi đóng cửa VN-Index.
 * R13c: breadth không live -> chuyển động 50%; mất cả ba đầu vào hoặc khối stale -> offline (khói xám).
 */
export function computeMood({ topbar, vnCloses, now = Date.now() }, R = MOOD_RULES) {
  const br = topbar?.breadth, bd = br?.data;
  const breadth = bd && fin(bd.advances) && fin(bd.declines) && bd.advances + bd.declines > 0 ? bd.advances / (bd.advances + bd.declines) : null;
  const meta = br?.meta ?? null;
  // "closed" = số liệu cuối phiên (topbar tự gọi vậy): tuổi tăng dần cả buổi tối là bình thường, không phải mất dữ liệu.
  // Trước 24/12 mọi khối quá staleAfterMs (5 phút) đều bị coi là cũ -> sau 15:05 khói xám tới sáng hôm sau.
  const stale = Boolean(meta && (meta.status === "stale"
    || (meta.status !== "closed" && fin(meta.ageMs) && fin(meta.staleAfterMs) && meta.ageMs > meta.staleAfterMs)));
  const turb = turbulenceOf(vnCloses, R), dens = densityOf(topbar?.liquidity, R);
  const live = meta?.status === "live";
  const offline = stale || (breadth == null && turb.value == null && dens.value == null);
  return {
    version: MOOD_VERSION, label: "MÔ TẢ", labelKind: "descriptive", updatedAt: new Date(now).toISOString(),
    hue: hueOf(breadth, R), turbulence: turb.value ?? 1, density: dens.value ?? 1,
    motion: live ? 1 : R.offHoursMotion, state: offline ? "offline" : live ? "live" : "closed",
    inputs: {
      breadth: { value: breadth == null ? null : r3(breadth), advances: bd?.advances ?? null, declines: bd?.declines ?? null, measureVi: "Tỷ lệ mã tăng / (tăng + giảm) trong phiên, HOSE", status: meta?.status ?? null, asOf: meta?.asOf ?? null },
      turbulence: { value: turb.value, sigma20: turb.sigma20 == null ? null : Math.round(turb.sigma20 * 1e5) / 1e5, median250: turb.median == null ? null : Math.round(turb.median * 1e5) / 1e5, measureVi: "σ20 VN-Index / trung vị σ20 của 250 phiên" },
      density: { value: dens.value, cutoff: dens.cutoff, deviationPct: dens.deviationPct, measureVi: dens.cutoff ? `GTGD đến ${dens.cutoff} / TB 20 phiên cùng mốc` : "GTGD so với TB 20 phiên" },
    },
  };
}
