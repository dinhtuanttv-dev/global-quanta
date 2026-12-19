// T-065 ĐĐ PR 9 (FEATURE_FLOW_BAND): dải sai số 80% cho tỷ lệ mua − bán chủ động khi phiên chỉ có ƯỚC LƯỢNG BVC.
// Hiệu chuẩn trên các phiên có CẢ HAI cách đo: tick phủ ≥ 90% KL khớp liên tục (Lee–Ready coi là "đo") và delta BVC của chính phiên đó
// (cột bvc_delta, Sổ phiên PR 2). Sai số e = tỷ lệ Lee–Ready − tỷ lệ BVC. Dải 80% = [BVC + q10(e), BVC + q90(e)] theo ô
// (sàn × độ lớn |tỷ lệ BVC|), gộp mọi mã. Kiểm walk-forward: mỗi ngày chỉ dùng mẫu của các ngày TRƯỚC; ô đạt khi ≥ 30 mẫu huấn luyện,
// ≥ 30 lần kiểm và tỷ lệ phủ thực tế trong [75%, 85%]. Không đạt: "chưa hiệu chuẩn", giao diện không vẽ dải.
// Mô tả, chưa kiểm định: dải nói về sai số đo, không nói về hướng giá.
export const BAND_VERSION = "fb-1";
export const BAND_KV = "flow:band";
export const BAND_LEVEL = 0.8;
export const COVERAGE_MIN = 0.9;
export const CELL_MIN = 30;
export const WF_TARGET = Object.freeze([0.75, 0.85]);
/** Mốc độ lớn |tỷ lệ BVC|: sai số BVC thường lớn hơn khi phiên lệch mạnh một phía. */
export const MAG_EDGES = Object.freeze([0.1, 0.25]);
/** Giữ tối đa N mẫu gần nhất mỗi ô khi huấn luyện (cửa sổ trượt, tránh mẫu quá cũ). */
export const TRAIN_WINDOW = 2_000;

const quantile = (sorted, q) => {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
};
const r4 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10_000) / 10_000);

export function magBucket(ratio) {
  const a = Math.abs(ratio);
  return a < MAG_EDGES[0] ? "S" : a < MAG_EDGES[1] ? "M" : "L";
}
export const cellKey = (exchange, bvcRatio) => `${String(exchange ?? "HOSE").toUpperCase()}:${magBucket(bvcRatio)}`;

/** Một mẫu hiệu chuẩn từ dòng market_flow_daily (đã qua flowFromRow), hoặc null nếu không đủ điều kiện. */
export function sampleOf(f) {
  if (!f || f.method !== "LEE_READY" || !(f.tickCoverage >= COVERAGE_MIN)) return null;
  const cv = f.continuousVolume;
  if (!(cv > 0) || !Number.isFinite(f.delta) || !Number.isFinite(f.bvcDelta)) return null;
  const lr = f.delta / cv, bvc = f.bvcDelta / cv;
  if (!Number.isFinite(lr) || !Number.isFinite(bvc)) return null;
  return { symbol: f.symbol ?? null, date: f.date, exchange: f.exchange ?? "HOSE", lr, bvc, err: lr - bvc, cell: cellKey(f.exchange, bvc) };
}

const lowHigh = (errs) => {
  const s = [...errs].sort((a, b) => a - b);
  const tail = (1 - BAND_LEVEL) / 2;
  return { lo: quantile(s, tail), hi: quantile(s, 1 - tail) };
};

/**
 * Hiệu chuẩn + walk-forward. @param {Array} samples (bất kỳ thứ tự) @returns {{ cells, samples, dates, asOf }}
 * Không nhìn trước: mẫu của ngày d chỉ được kiểm bằng dải dựng từ mẫu có ngày < d.
 */
export function calibrateBand(samples, { cellMin = CELL_MIN, window = TRAIN_WINDOW } = {}) {
  const list = samples.filter(Boolean).sort((a, b) => a.date.localeCompare(b.date));
  const train = new Map(); // ô -> sai số các ngày trước (cũ -> mới)
  const wf = new Map(); // ô -> { tests, hits }
  let i = 0;
  while (i < list.length) {
    const d = list[i].date;
    let j = i;
    while (j < list.length && list[j].date === d) j++;
    const today = list.slice(i, j);
    const bands = new Map();
    for (const s of today) {
      const errs = train.get(s.cell);
      if (!errs || errs.length < cellMin) continue;
      if (!bands.has(s.cell)) bands.set(s.cell, lowHigh(errs));
      const b = bands.get(s.cell);
      const w = wf.get(s.cell) ?? { tests: 0, hits: 0 };
      w.tests += 1;
      if (s.lr >= s.bvc + b.lo && s.lr <= s.bvc + b.hi) w.hits += 1;
      wf.set(s.cell, w);
    }
    for (const s of today) {
      const errs = train.get(s.cell) ?? [];
      errs.push(s.err);
      if (errs.length > window) errs.splice(0, errs.length - window);
      train.set(s.cell, errs);
    }
    i = j;
  }
  const cells = {};
  for (const [cell, errs] of train) {
    const { lo, hi } = lowHigh(errs);
    const w = wf.get(cell) ?? { tests: 0, hits: 0 };
    const coverage = w.tests ? w.hits / w.tests : null;
    let status = "OK", reason = null;
    if (errs.length < cellMin) { status = "UNCALIBRATED"; reason = `Mới có ${errs.length} phiên có cả hai cách đo, cần ≥ ${cellMin}.`; }
    else if (w.tests < cellMin) { status = "UNCALIBRATED"; reason = `Mới kiểm walk-forward ${w.tests} lần, cần ≥ ${cellMin}.`; }
    else if (coverage < WF_TARGET[0] || coverage > WF_TARGET[1]) { status = "UNCALIBRATED"; reason = `Walk-forward phủ ${Math.round(coverage * 100)}%, ngoài khoảng 75–85%.`; }
    cells[cell] = { n: errs.length, lo: r4(lo), hi: r4(hi), tests: w.tests, coverage: r4(coverage), status, reason };
  }
  return { version: BAND_VERSION, level: BAND_LEVEL, coverageMin: COVERAGE_MIN, cellMin, target: [...WF_TARGET], cells,
    samples: list.length, dates: new Set(list.map((s) => s.date)).size, asOf: list.length ? list[list.length - 1].date : null };
}

/**
 * Dải cho một tỷ lệ BVC. Phiên Lee–Ready: không cần dải (ĐO). Ô chưa đạt: UNCALIBRATED, không có dải.
 * @returns {{ status: "MEASURED"|"OK"|"UNCALIBRATED", band: [number, number] | null, cell: string|null, reason?: string|null }}
 */
export function bandFor(calibration, { method, exchange, ratio }) {
  if (method === "LEE_READY") return { status: "MEASURED", band: null, cell: null };
  if (!Number.isFinite(ratio)) return { status: "UNCALIBRATED", band: null, cell: null, reason: "Không có tỷ lệ." };
  const cell = cellKey(exchange, ratio);
  const c = calibration?.cells?.[cell];
  if (!c || c.status !== "OK") return { status: "UNCALIBRATED", band: null, cell, reason: c?.reason ?? "Chưa có mẫu hiệu chuẩn cho ô này." };
  const clip = (x) => Math.max(-1, Math.min(1, x));
  return { status: "OK", band: [r4(clip(ratio + c.lo)), r4(clip(ratio + c.hi))], cell };
}

/** Job 21:50: đọc phiên có tick phủ ≥ 90% trong ~400 ngày, hiệu chuẩn, lưu KV `flow:band`. */
export function createFlowBandJobs({ store, now = Date.now, lookbackDays = Number(process.env.FLOW_BAND_LOOKBACK_DAYS) || 400 }) {
  return {
    async flowBandCalibrate() {
      const from = new Date(now() - lookbackDays * 86_400_000).toISOString().slice(0, 10);
      const rows = await store.selectRows("market_flow_daily", {
        select: "symbol,trading_date,method,exchange,continuous_volume,delta,bvc_delta,tick_coverage",
        eq: { method: "LEE_READY" }, gte: { trading_date: from, tick_coverage: COVERAGE_MIN },
      });
      const num = (v) => (v === null || v === undefined ? NaN : Number(v));
      const samples = rows.map((r) => sampleOf({ symbol: r.symbol, date: r.trading_date, method: r.method, exchange: r.exchange,
        continuousVolume: num(r.continuous_volume), delta: num(r.delta), bvcDelta: num(r.bvc_delta), tickCoverage: num(r.tick_coverage) }));
      const cal = calibrateBand(samples);
      await store.setKv(BAND_KV, { ...cal, builtAt: new Date(now()).toISOString() });
      const ok = Object.values(cal.cells).filter((c) => c.status === "OK").length;
      return { samples: cal.samples, dates: cal.dates, cells: Object.keys(cal.cells).length, calibrated: ok };
    },
  };
}
export const FLOW_BAND_SCHEDULE = [{ name: "flowBandCalibrate", at: "21:50", tradingDayOnly: false }];
