// T-047 L3 / T-051: chấm tuần tự cho registry challenger Pring — hàm THUẦN, không I/O, không cờ.
//   Điểm sự kiện: hạng của mã trong nhóm {mã + giả dược}, quy về [−1, 1] (rankScore).
//   Gộp khối THÁNG (trung bình điểm các sự kiện trong tháng), cắt ±0,3 — không cược từng sự kiện (cú sốc chung theo tháng
//   làm báo nhầm 5,2% > α, mô phỏng tác nhân B, docs/pring/tu-nang-cap-pring.md mục 2c).
//   e-process aGRAPA cho H0: E[x] ≤ 0 (Ville: P(sup E ≥ 1/a) ≤ a dưới H0).
//   e-LOND 9 suất γ dồn đầu, α = 0,05; mỗi suất chia 0,6 cho lần nhìn cố định 24 tháng và 0,4 cho e-process.
//   Dừng vì vô vọng: e-process ngược cho H0′: E[x] ≥ δ. e-detector (CUSUM) cho hạ hạng champion.

export const SEQ = Object.freeze({
  clip: 0.3,
  alpha: 0.05,
  gamma: Object.freeze([0.25, 0.2, 0.15, 0.1, 0.1, 0.05, 0.05, 0.05, 0.05]),
  fixedShare: 0.6,
  eShare: 0.4,
  futilityDelta: 0.05, // "lợi thế tối thiểu đáng giữ" theo đơn vị điểm hạng (≈ hơn 2,5% số giả dược)
  futilityLevel: 0.05,
  detectorAlarm: 120,
  deadlineMonths: 36,
  fixedLookMonths: 24,
});

/** Điểm hạng của giá trị sự kiện so với giả dược: (số giả dược thấp hơn − số cao hơn) / số giả dược, ∈ [−1, 1]. */
export function rankScore(value, placebos) {
  const ps = (placebos ?? []).filter(Number.isFinite);
  if (!Number.isFinite(value) || !ps.length) return null;
  let below = 0, above = 0;
  for (const p of ps) { if (p < value) below++; else if (p > value) above++; }
  return (below - above) / ps.length;
}

/** [{date, score}] -> [{month, n, x}] (x = TB điểm trong tháng, cắt ±clip), tăng dần theo tháng. */
export function monthlyBlocks(rows, clip = SEQ.clip) {
  const g = new Map();
  for (const r of rows ?? []) {
    if (!Number.isFinite(r?.score) || typeof r.date !== "string") continue;
    const m = r.date.slice(0, 7), a = g.get(m) ?? [0, 0];
    a[0] += r.score; a[1]++; g.set(m, a);
  }
  return [...g].sort((a, b) => a[0].localeCompare(b[0])).map(([month, [s, n]]) => ({ month, n, x: Math.max(-clip, Math.min(clip, s / n)) }));
}

/**
 * e-process aGRAPA cho H0: E[x] ≤ 0 với x ∈ [−c, c]. λ_t chỉ dùng x_1..x_{t−1} (khả đoán), λ ∈ [0, 1/(2c)] nên 1 + λx > 0.
 * @returns {{ e: number, max: number, path: number[], lambdas: number[] }}
 */
export function agrapa(xs, c = SEQ.clip) {
  let e = 1, max = 1, s = 0, s2 = 0, n = 0;
  const path = [], lambdas = [], lmax = 1 / (2 * c);
  for (const x of xs) {
    // ước lượng có co về 0 (thêm một quan sát ảo 0) để bước đầu λ = 0, không cược khi chưa có dữ liệu
    const m = s / (n + 1), v = s2 / (n + 1) - m * m;
    const lam = Math.max(0, Math.min(lmax, m / (Math.max(v, 1e-9) + m * m) || 0));
    e *= 1 + lam * x;
    max = Math.max(max, e);
    path.push(e); lambdas.push(lam);
    s += x; s2 += x * x; n++;
  }
  return { e, max, path, lambdas };
}

/** Vô vọng: e-process cho H0′: E[x] ≥ δ (dùng x′ = δ − x). Vượt 1/level -> có bằng chứng lợi thế < δ. */
export function futility(xs, delta = SEQ.futilityDelta, c = SEQ.clip) {
  return agrapa(xs.map((x) => delta - x), c + delta);
}

/** e-detector (CUSUM): M_t = max(1, M_{t−1}) · (1 + λ_t (−x_t)); báo động khi ≥ alarm (lợi thế đã mất). */
export function eDetector(xs, alarm = SEQ.detectorAlarm, c = SEQ.clip) {
  let m = 1, s = 0, s2 = 0, n = 0, alarmAt = null;
  const lmax = 1 / (2 * c), path = [];
  for (let i = 0; i < xs.length; i++) {
    const y = -xs[i];
    const mu = s / (n + 1), v = s2 / (n + 1) - mu * mu;
    const lam = Math.max(0, Math.min(lmax, mu / (Math.max(v, 1e-9) + mu * mu) || 0));
    m = Math.max(1, m) * (1 + lam * y);
    path.push(m);
    if (alarmAt == null && m >= alarm) alarmAt = i;
    s += y; s2 += y * y; n++;
  }
  return { m, path, alarmAt };
}

/** Ngưỡng của suất j (1-based) trong e-LOND. */
export function slotLevels(slot, { alpha = SEQ.alpha, gamma = SEQ.gamma, fixedShare = SEQ.fixedShare, eShare = SEQ.eShare } = {}) {
  const g = gamma[slot - 1];
  if (!(g > 0)) return null;
  const aj = alpha * g;
  return { slot, alphaJ: aj, eThreshold: 1 / (eShare * aj), fixedAlpha: fixedShare * aj };
}

/** t một phía và p (xấp xỉ phân phối t bằng chuẩn khi df ≥ 30; df nhỏ dùng chuỗi Hill) cho lần nhìn cố định. */
export function oneSidedT(xs) {
  const n = xs.length;
  if (n < 3) return { n, t: null, p: null };
  const m = xs.reduce((a, b) => a + b, 0) / n, v = xs.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1);
  const t = v > 0 ? m / Math.sqrt(v / n) : 0;
  return { n, t, p: 1 - studentCdf(t, n - 1) };
}

function studentCdf(t, df) {
  // CDF Student-t qua hàm beta không đầy đủ chuẩn hoá: P(T ≤ t) = 1 − ½ I_{df/(df+t²)}(df/2, ½) với t ≥ 0.
  const x = df / (df + t * t), ib = betaInc(x, df / 2, 0.5);
  return t >= 0 ? 1 - 0.5 * ib : 0.5 * ib;
}
function betaInc(x, a, b) {
  if (x <= 0) return 0; if (x >= 1) return 1;
  const lbeta = lgamma(a + b) - lgamma(a) - lgamma(b), front = Math.exp(Math.log(x) * a + Math.log(1 - x) * b + lbeta);
  if (x < (a + 1) / (a + b + 2)) return (front * cf(x, a, b)) / a;
  return 1 - (front * cf(1 - x, b, a)) / b;
}
function cf(x, a, b) {
  let c = 1, d = 1 - ((a + b) * x) / (a + 1); d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); let h = d;
  for (let m = 1; m <= 200; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((a + m2 - 1) * (a + m2)); d = 1 + aa * d; c = 1 + aa / c; d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d); h *= d * c;
    aa = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + m2 + 1)); d = 1 + aa * d; c = 1 + aa / c; d = 1 / (Math.abs(d) < 1e-30 ? 1e-30 : d);
    const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-12) break;
  }
  return h;
}
function lgamma(z) {
  const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let x = z, y = z, tmp = x + 5.5; tmp -= (x + 0.5) * Math.log(tmp); let ser = 1.000000000190015;
  for (const c of g) ser += c / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

/**
 * Trạng thái một challenger từ chuỗi khối tháng (đã lọc tDetect > registeredAt).
 * Cổng SHADOW -> CANDIDATE (tự động, chỉ nhãn nội bộ): E ≥ ngưỡng suất, ≥ 300 sự kiện, ≥ 18 tháng, dương cả hai nửa,
 * không tháng-năm nào đóng góp > 50%. (PF danh mục và cửa sổ HNX->HOSE do registry kiểm thêm.)
 */
export function challengerState(blocks, slot, { minEvents = 300, minMonths = 18 } = {}) {
  const lv = slotLevels(slot);
  const xs = blocks.map((b) => b.x), nEvents = blocks.reduce((s, b) => s + b.n, 0), months = blocks.length;
  const ap = agrapa(xs), fu = futility(xs);
  const half = Math.floor(months / 2), mean = (a) => (a.length ? a.reduce((s, b) => s + b, 0) / a.length : null);
  const h1 = mean(xs.slice(0, half)), h2 = mean(xs.slice(half));
  const byYear = new Map(); for (const b of blocks) byYear.set(b.month.slice(0, 4), (byYear.get(b.month.slice(0, 4)) ?? 0) + b.x * b.n);
  const tot = [...byYear.values()].reduce((s, v) => s + Math.max(0, v), 0);
  const yearShareMax = tot > 0 ? Math.max(...[...byYear.values()].map((v) => Math.max(0, v) / tot)) : null;
  const gates = {
    evidence: lv ? ap.max >= lv.eThreshold : false,
    events: nEvents >= minEvents,
    months: months >= minMonths,
    halves: h1 != null && h2 != null && h1 > 0 && h2 > 0,
    yearShare: yearShareMax != null && yearShareMax <= 0.5,
  };
  const futile = fu.max >= 1 / SEQ.futilityLevel;
  const state = Object.values(gates).every(Boolean) ? "CANDIDATE" : futile ? "FUTILE" : months >= SEQ.deadlineMonths ? "EXPIRED" : "SHADOW";
  return {
    state, slot, levels: lv, months, nEvents, e: ap.e, eMax: ap.max, futilityE: fu.max, halves: [h1, h2], yearShareMax, gates,
    fixedLook: months >= SEQ.fixedLookMonths ? { ...oneSidedT(xs), alpha: lv?.fixedAlpha ?? null } : null,
  };
}
