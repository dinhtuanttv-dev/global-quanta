// Smart Note Blueprint v2 — Bước 4 (03/12/2026): BẢN JS cho Gateway của 2 động cơ giao diện
//   src/lib/ta-command-center/patterns/patternRating.ts  (chấm sao 1★–5★)
//   src/lib/ta-command-center/patterns/developingFit.ts  (Form-Fit % + Top-Fit, chỉ FORMING)
// để bộ kiểm cảnh báo "top_fit_developing" chạy trên máy chủ. PHẢI cho cùng kết quả với bản TS — có test đối chiếu
// (src/lib/ta-command-center/patterns/gatewayParity.test.ts). Sao = độ chuẩn hình học, KHÔNG phải xác suất thắng.

const VOL_CONTRACT_KEYS = new Set(["vol", "volContract", "rsVol", "hvol"]);
const TRIANGLE_RE = /TRIANGLE|PENNANT/;
const round1 = (v) => Math.round(v * 10) / 10;
export const TOP_FIT = Object.freeze({ score: 80, stars: 4, distancePct: 3.5 });

export function starsOf(score) {
  return score >= 90 ? 5 : score >= 75 ? 4 : score >= 55 ? 3 : score >= 35 ? 2 : 1;
}

/** Điểm chất lượng 0–100 + sao (cùng công thức patternRating.ts). */
export function ratePattern(p) {
  const checks = p.checks ?? [];
  const valid = checks.filter((c) => c.ok !== null);
  const okN = valid.filter((c) => c.ok === true).length;
  const pring = 30 * (okN / Math.max(1, valid.length));
  let volume = 0;
  const vr = p.breakout?.volRatio ?? null;
  if (vr != null && vr >= 1.5) volume += 15; else if (vr != null && vr >= 1.1) volume += 8;
  if (checks.some((c) => VOL_CONTRACT_KEYS.has(c.key) && c.ok === true)) volume += 10;
  volume = Math.min(25, volume);
  let context = 0;
  const ctx = p.context;
  if (ctx?.withTrend === true && ctx?.counterTrend !== true) context += 12;
  if (ctx?.divergence === false) context += 7;
  const tri = TRIANGLE_RE.test(p.type), tp = ctx?.trianglePosition ?? null;
  if (!tri || tp == null || (tp >= 0.5 && tp <= 0.67)) context += 6;
  let trigger = 0;
  const rr = p.plan?.rr ?? null;
  if (rr != null && rr >= 3) trigger += 10; else if (rr != null && rr >= 2) trigger += 5;
  if ((p.barSignals?.confirm?.length ?? 0) > 0) trigger += 10;
  if ((p.barSignals?.warn?.length ?? 0) > 0) trigger -= 5;
  trigger = Math.max(0, trigger);
  const score = round1(round1(pring) + volume + context + trigger);
  return { score, stars: starsOf(score) };
}

export function barIdx(bars, date) {
  let lo = 0, hi = bars.length - 1, ans = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (bars[m][0] <= date) { ans = m; lo = m + 1; } else hi = m - 1; }
  return ans;
}
export function lineAtIdx(l, bars, k) {
  const a = barIdx(bars, l.d0), b = barIdx(bars, l.d1);
  if (a < 0 || b < 0) return null;
  if (a === b) return l.p1;
  return l.p0 + ((l.p1 - l.p0) * (k - a)) / (b - a);
}
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
function minTouches(type) {
  if (/^HS_/.test(type)) return 5;
  if (/TRIANGLE|RECTANGLE|WEDGE|BROAD|PENNANT/.test(type)) return 4;
  return 3;
}
export function triggerLine(p, bars) {
  const last = bars.length - 1;
  const vals = (p.lines ?? []).map((l) => ({ l, v: lineAtIdx(l, bars, last) })).filter((x) => x.v != null);
  if (!vals.length) return null;
  vals.sort((x, y) => (p.dir === "bull" ? y.v - x.v : x.v - y.v));
  return vals[0].l;
}

/** Form-Fit % (cùng công thức developingFit.ts); null nếu không FORMING. */
export function developingFit(p, bars, stars) {
  if (p.state !== "FORMING" || bars.length < 10) return null;
  const last = bars.length - 1;
  let boundary = 15;
  const h = (p.heightPct ?? 0) / 100;
  if (p.lines?.length && p.points?.length && h > 0) {
    const errs = p.points.map((pt) => {
      const k = barIdx(bars, pt.date);
      if (k < 0) return null;
      const d = Math.min(...p.lines.map((l) => { const v = lineAtIdx(l, bars, k); return v == null ? Infinity : Math.abs(pt.price - v); }));
      return Number.isFinite(d) ? d / (h * pt.price) : null;
    }).filter((x) => x != null);
    if (errs.length) boundary = 30 * Math.max(0, 1 - 2 * mean(errs));
  }
  const need = minTouches(p.type), n = p.points?.length ?? 0;
  let touches = 12.5 * Math.min(1, n / need);
  const idx = (p.points ?? []).map((pt) => barIdx(bars, pt.date)).filter((k) => k >= 0).sort((a, b) => a - b);
  const gaps = idx.slice(1).map((k, i) => k - idx[i]).filter((g) => g > 0);
  if (gaps.length >= 2) { const ratio = Math.max(...gaps) / Math.min(...gaps); touches += ratio <= 2.5 ? 12.5 : 12.5 * (2.5 / ratio); }
  let coiling = 0;
  const a = Math.max(0, barIdx(bars, p.startDate)), b = Math.min(last, Math.max(a, barIdx(bars, p.endDate)));
  const body = bars.slice(a, b + 1);
  if (body.length >= 12) {
    const head = body.slice(0, Math.min(20, body.length - 5)), tail = body.slice(-5);
    const rng = (x) => x[2] - x[3];
    const rr = mean(tail.map(rng)) / Math.max(1e-9, mean(head.map(rng)));
    const vv = mean(tail.map((x) => x[5])) / Math.max(1e-9, mean(head.map((x) => x[5])));
    coiling = (rr <= 0.65 ? 12.5 : rr >= 1.3 ? 0 : 12.5 * (1.3 - rr) / 0.65) + (vv <= 0.7 ? 12.5 : vv >= 1.2 ? 0 : 12.5 * (1.2 - vv) / 0.5);
  }
  const dist = p.distancePct == null ? null : Math.abs(p.distancePct);
  const near = dist == null ? 0 : dist <= 3 ? 12 : dist <= 6 ? 6 : 0;
  let proximity;
  if (p.apexBarsAhead != null && p.width > 0) { const frac = p.apexBarsAhead / p.width; proximity = near + (frac >= 0.15 && frac <= 0.45 ? 8 : frac > 0.45 ? 3 : 0); }
  else proximity = near * (20 / 12);
  const score = Math.round(Math.min(100, boundary + touches + coiling + proximity));
  const tl = triggerLine(p, bars), pv = tl ? lineAtIdx(tl, bars, last) : null;
  return {
    score,
    isTopFit: score >= TOP_FIT.score && stars >= TOP_FIT.stars && (dist ?? 99) <= TOP_FIT.distancePct,
    projected: pv != null ? { date: bars[last][0], price: Math.round(pv * 100) / 100 } : null,
  };
}

/** Khoá mô hình `${khung}|${loại}|${ngày bắt đầu}` (cùng patternKeyOf phía giao diện). */
export const patternKey = (p) => `${p.timeframe}|${p.type}|${p.startDate}`;

/** Mô hình Top-Fit đang phát triển của một mã từ chi tiết Pring (patternDetail). */
export function topFitPatterns(detail) {
  if (!detail) return [];
  const out = [];
  for (const p of [...(detail.daily ?? []), ...(detail.weekly ?? [])]) {
    const bars = p.timeframe === "W" ? detail.bars?.weekly ?? [] : detail.bars?.daily ?? [];
    const r = ratePattern(p), f = developingFit(p, bars, r.stars);
    if (f?.isTopFit) out.push({ key: patternKey(p), label: p.label, timeframe: p.timeframe, stars: r.stars, score: r.score, fit: f.score, projected: f.projected });
  }
  return out;
}
