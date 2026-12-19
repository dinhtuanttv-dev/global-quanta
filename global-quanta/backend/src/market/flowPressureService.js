// API Áp lực dòng tiền + Chu kỳ trong phiên (ĐĐ PR 3, FEATURE_FLOW_PRESSURE, T-065, docs/dong-tien/04_SO_PHIEN.md mục 7).
// GET /api/market/flow-pressure/:symbol?date=YYYY-MM-DD
//   sessions: ≤ 60 phiên gần nhất cho làn Áp lực (tỷ lệ chủ động, phương pháp, hấp thụ, khoá, đối soát)
//   detail:   phiên được chọn (mặc định phiên mới nhất): trạng thái từng ô, hồ sơ p10 / p50 / p90 KL của 20 phiên TRƯỚC,
//             đường KL luỹ kế hôm nay so với đường cong bình thường, số lần đổi chiều, tỷ trọng ATC
// Mọi số tính từ bản khung đã lưu (market_flow_daily.slots) và CHỈ các phiên trước phiên đang xét: thêm phiên t+1 không đổi phiên t.
// Thiếu thì để trống (null), không vẽ 0. Đọc một mã ≈ 120 dòng.

import { canonicalSymbol, isValidSymbol, isIndexSymbol } from "./normalizer.js";
import { ValidationError } from "./errors.js";
import { bucketLayout } from "./flowBuckets.js";
import { decodeSlots, computeStates, directionFlips, STATE_LABELS, SLOT_RECON_TOLERANCE, LOCK_SHARE } from "./flowPressure.js";
import { fractionAt } from "./strategies/intradayVolumeCurve.js";
import { minutesElapsedAt } from "./strategies/sepa/intraday.js";
import { bandFor, BAND_KV } from "./research/flowBand.js";

export const LANE_SESSIONS = 60;
export const PROFILE_SESSIONS = 20;
export const PROFILE_MIN = 10;
const READ_ROWS = LANE_SESSIONS + 60;

const r4 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 10_000) / 10_000);
const quantile = (values, q) => {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
};

/** Trạng thái đối soát Σ khung từ độ lệch đã lưu. */
export function reconOf(fp) {
  if (!fp || fp.reconRatio === null || fp.reconRatio === undefined) return { status: "MISSING", ratio: null };
  return { status: Math.abs(fp.reconRatio) <= SLOT_RECON_TOLERANCE + 1e-12 ? "OK" : "MISMATCH", ratio: fp.reconRatio };
}

/** Tỷ lệ mua − bán chủ động của cả phiên trên các ô khớp liên tục không khoá: Σ delta ÷ Σ KL. */
export function sessionRatio(fp) {
  let d = 0, v = 0;
  for (let i = 0; i < fp.v.length; i++) {
    if (!Number.isFinite(fp.d?.[i]) || !(fp.v[i] > 0) || (fp.l?.[i] ?? 0) >= LOCK_SHARE) continue;
    d += fp.d[i];
    v += fp.v[i];
  }
  return v > 0 ? d / v : null;
}

/** Tỷ phần KL luỹ kế tới hết từng ô (null ở ô không tồn tại). */
export function cumulativeShares(fp) {
  if (!(fp.total > 0)) return fp.v.map(() => null);
  let acc = 0;
  return fp.v.map((v) => {
    if (v === null || v === undefined) return null;
    acc += v;
    return r4(acc / fp.total);
  });
}

/** Ô khớp định kỳ cuối phiên (ATC) của lưới, hoặc -1 (UPCoM không có). */
const atcSlot = (layout) => layout.findIndex((s) => s?.phase === "ATC");

/**
 * Dựng phản hồi từ các phiên đã giải mã (cũ -> mới). Hàm thuần.
 * @param {{ symbol: string, fps: any[], date?: string|null, curves?: Record<string, any>|null }} p
 */
export function buildPressureView({ symbol, fps, date = null, curves = null, band = null }) {
  const list = fps.filter(Boolean).sort((a, b) => a.date.localeCompare(b.date));
  const lane = list.slice(-LANE_SESSIONS).map((fp) => {
    const priors = list.filter((p) => p.date < fp.date);
    const states = computeStates(fp, priors);
    const recon = reconOf(fp);
    const ok = recon.status === "OK";
    return {
      date: fp.date, exchange: fp.exchange, method: fp.method,
      ratio: ok ? r4(sessionRatio(fp)) : null, // lệch số sàn > 1% hoặc thiếu: không vẽ
      recon: recon.status, reconRatio: r4(recon.ratio),
      absorb: ok && states.some((s) => s?.state === "ABSORB_SELL" || s?.state === "ABSORB_BUY"),
      buyPress: ok ? states.filter((s) => s?.state === "BUY_PRESS").length : null,
      sellPress: ok ? states.filter((s) => s?.state === "SELL_PRESS").length : null,
      locked: states.some((s) => s?.state === "UNKNOWN"),
      // ĐĐ PR 9 (FEATURE_FLOW_BAND): dải sai số 80% của tỷ lệ BVC; Lee–Ready = ĐO, không dải. Cờ tắt: không có trường này.
      ...(band ? { band: ok ? bandFor(band, { method: fp.method, exchange: fp.exchange, ratio: sessionRatio(fp) }) : { status: "UNCALIBRATED", band: null, cell: null, reason: "Phiên lệch số sàn." } } : {}),
    };
  });
  const target = (date ? list.find((p) => p.date === date) : list.at(-1)) ?? null;
  return {
    symbol, asOf: list.at(-1)?.date ?? null, sessions: lane,
    detail: target ? buildDetail(target, list.filter((p) => p.date < target.date), curves) : null,
    stateLabels: STATE_LABELS,
    ...(band ? { bandInfo: { version: band.version ?? null, asOf: band.asOf ?? null, level: band.level ?? 0.8, samples: band.samples ?? 0,
      cells: Object.fromEntries(Object.entries(band.cells ?? {}).map(([k, c]) => [k, { n: c.n, tests: c.tests, coverage: c.coverage, status: c.status, reason: c.reason ?? null }])) } } : {}),
    labels: {
      volume: "THẬT (KL nến phút, đối soát với KL khớp sàn)",
      ratio: "ƯỚC LƯỢNG (BVC) hoặc ĐO (Lee–Ready trên tick) theo phương pháp của từng phiên",
      state: "SUY RA (nỗ lực × kết quả so với 60 phiên trước của chính mã, ngưỡng IFE)",
      profile: "THẬT (KL 20 phiên trước, chỉ phiên đối soát đạt)",
      normal: "SUY RA (đường cong F(m) của sàn, hoặc trung vị 20 phiên trước của mã khi sàn chưa có đường cong)",
    },
    note: "Mô tả, chưa kiểm định",
  };
}

function buildDetail(fp, priorsAll, curves) {
  const layout = bucketLayout(fp.exchange, fp.date);
  const states = computeStates(fp, priorsAll);
  const recon = reconOf(fp);
  // Hồ sơ: chỉ 20 phiên TRƯỚC, cùng sàn (lưới cùng chỉ số nhưng pha có thể khác), đối soát đạt.
  const priors = priorsAll.filter((p) => reconOf(p).status === "OK" && p.exchange === fp.exchange).slice(-PROFILE_SESSIONS);
  const enough = priors.length >= PROFILE_MIN;
  const profile = layout.map((s, i) => {
    if (!s) return null;
    const vols = priors.map((p) => p.v[i]).filter((v) => Number.isFinite(v));
    return enough ? { p10: Math.round(quantile(vols, 0.1)), p50: Math.round(quantile(vols, 0.5)), p90: Math.round(quantile(vols, 0.9)) } : null;
  });
  const cumToday = recon.status === "OK" ? cumulativeShares(fp) : layout.map(() => null);
  const curve = curves?.[fp.exchange] ?? null;
  let normal = null, normalSource = null;
  if (curve?.f?.length) {
    normal = layout.map((s) => (s ? r4(fractionAt(curve, minutesElapsedAt(fp.exchange, Math.min(s.end, 15 * 60)))) : null));
    normalSource = "EXCHANGE_F";
  } else if (enough) {
    const shares = priors.map(cumulativeShares);
    normal = layout.map((s, i) => (s ? r4(quantile(shares.map((x) => x[i]).filter((x) => x !== null), 0.5)) : null));
    normalSource = "OWN_20";
  }
  const atc = atcSlot(layout);
  const share = (p) => (atc >= 0 && p.total > 0 && Number.isFinite(p.v[atc]) ? p.v[atc] / p.total : null);
  const atcPrior = priors.map(share).filter((x) => x !== null);
  return {
    date: fp.date, exchange: fp.exchange, method: fp.method, recon: recon.status, reconRatio: r4(recon.ratio),
    layout: layout.map((s) => (s ? { label: s.label, phase: s.phase } : null)),
    slots: states,
    profile, profileSessions: priors.length,
    cumToday, normal, normalSource,
    flips: recon.status === "OK" ? directionFlips(states) : null,
    atc: atc >= 0 ? { share: recon.status === "OK" ? r4(share(fp)) : null, p50: enough ? r4(quantile(atcPrior, 0.5)) : null, p90: enough ? r4(quantile(atcPrior, 0.9)) : null } : null,
  };
}

/** Dịch vụ cho route: đọc ≤ 120 phiên có khung của một mã + đường cong F(m) của sàn (KV watchlist:curves, nếu có). */
export function createFlowPressureService({ store, band = false }) {
  return {
    async get({ symbol: raw, date = null }) {
      const symbol = canonicalSymbol(raw);
      if (!isValidSymbol(symbol) || isIndexSymbol(symbol)) throw new ValidationError("Mã chứng khoán không hợp lệ.");
      if (date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) throw new ValidationError("Ngày không hợp lệ (YYYY-MM-DD).");
      const rows = await store.selectRows("market_flow_daily", { eq: { symbol }, select: "trading_date,slots", order: "trading_date.desc", limit: READ_ROWS });
      const fps = rows.map((r) => decodeSlots(r.trading_date, r.slots)).filter(Boolean);
      const curves = (await store.getKv("watchlist:curves").catch(() => null))?.value?.curves ?? null;
      // Cờ bật nhưng job chưa chạy: dải rỗng -> mọi phiên BVC "chưa hiệu chuẩn" (không im lặng bỏ dải).
      const cal = band ? ((await store.getKv(BAND_KV).catch(() => null))?.value ?? { cells: {} }) : null;
      return buildPressureView({ symbol, fps, date, curves, band: cal });
    },
  };
}
