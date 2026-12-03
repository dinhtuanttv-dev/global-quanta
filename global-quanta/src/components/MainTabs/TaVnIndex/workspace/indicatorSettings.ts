// R5 — tham số chỉ báo do người dùng chỉnh (lưu theo tài khoản cùng bố cục). Mặc định = công thức chuẩn đang dùng
// (RSI 14 Wilder 70/30 · MACD 12/26/9 · ADX 14 ngưỡng 25 · Volume Profile 60 nến tam giác · AVWAP tự neo).
// Không tin dữ liệu vào: mọi số bị kẹp trong miền hợp lệ; ngày neo AVWAP lưu THEO MÃ (neo của FPT không áp cho HPG).

export type RsiMethod = "wilder" | "cutler";
export type ProfileMethodSetting = "triangular" | "uniform";
/** Pha B (03/12/2026): thêm WMA — dữ liệu cũ (ema / sma) vẫn hợp lệ. */
export type MaKind = "ema" | "sma" | "wma";
export interface IndicatorSettings {
  rsi: { period: number; upper: number; lower: number; method: RsiMethod };
  macd: { fast: number; slow: number; signal: number };
  adx: { period: number; threshold: number };
  vprofile: { bars: number; method: ProfileMethodSetting };
  bollinger: { period: number; mult: number };
  supertrend: { period: number; mult: number };
  /** Ngày neo AVWAP theo mã; mã không có -> tự động (đầu dải giao dịch). */
  avwap: { anchors: Record<string, string> };
  /** TA-T5: 4 đường trung bình (chu kỳ + kiểu) — mặc định EMA 21 · EMA 50 · EMA 100 · MA 200 (như trước). */
  ma: { p1: number; p2: number; p3: number; p4: number; t1: MaKind; t2: MaKind; t3: MaKind; t4: MaKind };
  /** TA-T5: tham số các chỉ báo T4 (mặc định = chỉ báo dựng sẵn TradingView). */
  /** Pha B: thêm ngưỡng trên / dưới (mặc định 80 / 20 như trước — đang vẽ cố định). */
  stoch: { length: number; smoothK: number; smoothD: number; upper: number; lower: number };
  stochRsi: { rsiLength: number; stochLength: number; smoothK: number; smoothD: number };
  atr: { period: number };
  mfi: { period: number; upper: number; lower: number };
  /** Pha B (03/12/2026): tham số mới — bố cục cũ chưa có thì sanitizeIndicators điền mặc định. */
  volMa: { period: number };
  ichimoku: { tenkan: number; kijun: number; senkouB: number; shift: number };
  /** Parabolic SAR: bước = điểm khởi đầu = mức tăng (TradingView 0,02), tối đa 0,2. */
  psar: { step: number; max: number };
  cci: { period: number };
  willr: { period: number };
}

export const DEFAULT_INDICATORS: IndicatorSettings = {
  rsi: { period: 14, upper: 70, lower: 30, method: "wilder" },
  macd: { fast: 12, slow: 26, signal: 9 },
  adx: { period: 14, threshold: 25 },
  vprofile: { bars: 60, method: "triangular" },
  bollinger: { period: 20, mult: 2 },
  supertrend: { period: 10, mult: 3 },
  avwap: { anchors: {} },
  ma: { p1: 21, p2: 50, p3: 100, p4: 200, t1: "ema", t2: "ema", t3: "ema", t4: "sma" },
  stoch: { length: 14, smoothK: 1, smoothD: 3, upper: 80, lower: 20 },
  stochRsi: { rsiLength: 14, stochLength: 14, smoothK: 3, smoothD: 3 },
  atr: { period: 14 },
  mfi: { period: 14, upper: 80, lower: 20 },
  volMa: { period: 20 },
  ichimoku: { tenkan: 9, kijun: 26, senkouB: 52, shift: 26 },
  psar: { step: 0.02, max: 0.2 },
  cci: { period: 20 },
  willr: { period: 14 },
};

/** Miền hợp lệ [min, max] — giống hệt phía Gateway (backend/src/market/watchlists/userWorkspace.js). */
export const INDICATOR_LIMITS = {
  rsi: { period: [2, 100], upper: [51, 95], lower: [5, 49] },
  macd: { fast: [2, 50], slow: [3, 200], signal: [2, 50] },
  adx: { period: [2, 100], threshold: [10, 60] },
  vprofile: { bars: [20, 500] },
  bollinger: { period: [5, 100], mult: [0.5, 5] },
  supertrend: { period: [2, 100], mult: [0.5, 10] },
  ma: { p1: [2, 400], p2: [2, 400], p3: [2, 400], p4: [2, 400] },
  stoch: { length: [2, 100], smoothK: [1, 20], smoothD: [1, 20], upper: [51, 95], lower: [5, 49] },
  stochRsi: { rsiLength: [2, 100], stochLength: [2, 100], smoothK: [1, 20], smoothD: [1, 20] },
  atr: { period: [1, 100] },
  mfi: { period: [2, 100], upper: [51, 95], lower: [5, 49] },
  volMa: { period: [2, 200] },
  ichimoku: { tenkan: [2, 100], kijun: [2, 200], senkouB: [2, 300], shift: [1, 100] },
  psar: { step: [0.001, 0.2], max: [0.05, 1] },
  cci: { period: [2, 200] },
  willr: { period: [2, 200] },
} as const;
const MAX_ANCHORS = 30;
const DATE_RE = /^\d{4}-\d{2}-\d{2}(T[0-9:.+Z-]{4,20})?$/;
const TICKER_RE = /^[A-Z0-9]{2,12}$/;

/** Hệ số cho phép một chữ số thập phân. */
const dec1 = (v: unknown, [lo, hi]: readonly [number, number], d: number) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Math.round(Number(v) * 10) / 10)) : d);
/** Ba chữ số thập phân (bước PSAR 0,02…). */
const dec3 = (v: unknown, [lo, hi]: readonly [number, number], d: number) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Math.round(Number(v) * 1000) / 1000)) : d);
const int = (v: unknown, [lo, hi]: readonly [number, number], d: number) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Math.round(Number(v)))) : d);

export function sanitizeIndicators(raw: unknown): IndicatorSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, Record<string, unknown> | undefined>;
  const D = DEFAULT_INDICATORS, L = INDICATOR_LIMITS;
  const rsi = r.rsi ?? {}, macd = r.macd ?? {}, adx = r.adx ?? {}, vp = r.vprofile ?? {}, av = r.avwap ?? {}, bb = r.bollinger ?? {}, st = r.supertrend ?? {};
  const ma = r.ma ?? {}, sto = r.stoch ?? {}, sr = r.stochRsi ?? {}, at = r.atr ?? {}, mf = r.mfi ?? {};
  const vm = r.volMa ?? {}, ic = r.ichimoku ?? {}, ps = r.psar ?? {}, cc = r.cci ?? {}, wr = r.willr ?? {};
  const kind = (v: unknown, d: MaKind): MaKind => (v === "ema" || v === "sma" || v === "wma" ? v : d);
  const out: IndicatorSettings = {
    rsi: {
      period: int(rsi.period, L.rsi.period, D.rsi.period), upper: int(rsi.upper, L.rsi.upper, D.rsi.upper), lower: int(rsi.lower, L.rsi.lower, D.rsi.lower),
      method: rsi.method === "cutler" ? "cutler" : "wilder",
    },
    macd: { fast: int(macd.fast, L.macd.fast, D.macd.fast), slow: int(macd.slow, L.macd.slow, D.macd.slow), signal: int(macd.signal, L.macd.signal, D.macd.signal) },
    adx: { period: int(adx.period, L.adx.period, D.adx.period), threshold: int(adx.threshold, L.adx.threshold, D.adx.threshold) },
    vprofile: { bars: int(vp.bars, L.vprofile.bars, D.vprofile.bars), method: vp.method === "uniform" ? "uniform" : "triangular" },
    bollinger: { period: int(bb.period, L.bollinger.period, D.bollinger.period), mult: dec1(bb.mult, L.bollinger.mult, D.bollinger.mult) },
    supertrend: { period: int(st.period, L.supertrend.period, D.supertrend.period), mult: dec1(st.mult, L.supertrend.mult, D.supertrend.mult) },
    avwap: { anchors: {} },
    ma: {
      p1: int(ma.p1, L.ma.p1, D.ma.p1), p2: int(ma.p2, L.ma.p2, D.ma.p2), p3: int(ma.p3, L.ma.p3, D.ma.p3), p4: int(ma.p4, L.ma.p4, D.ma.p4),
      t1: kind(ma.t1, D.ma.t1), t2: kind(ma.t2, D.ma.t2), t3: kind(ma.t3, D.ma.t3), t4: kind(ma.t4, D.ma.t4),
    },
    stoch: {
      length: int(sto.length, L.stoch.length, D.stoch.length), smoothK: int(sto.smoothK, L.stoch.smoothK, D.stoch.smoothK), smoothD: int(sto.smoothD, L.stoch.smoothD, D.stoch.smoothD),
      upper: int(sto.upper, L.stoch.upper, D.stoch.upper), lower: int(sto.lower, L.stoch.lower, D.stoch.lower),
    },
    stochRsi: {
      rsiLength: int(sr.rsiLength, L.stochRsi.rsiLength, D.stochRsi.rsiLength), stochLength: int(sr.stochLength, L.stochRsi.stochLength, D.stochRsi.stochLength),
      smoothK: int(sr.smoothK, L.stochRsi.smoothK, D.stochRsi.smoothK), smoothD: int(sr.smoothD, L.stochRsi.smoothD, D.stochRsi.smoothD),
    },
    atr: { period: int(at.period, L.atr.period, D.atr.period) },
    mfi: { period: int(mf.period, L.mfi.period, D.mfi.period), upper: int(mf.upper, L.mfi.upper, D.mfi.upper), lower: int(mf.lower, L.mfi.lower, D.mfi.lower) },
    volMa: { period: int(vm.period, L.volMa.period, D.volMa.period) },
    ichimoku: {
      tenkan: int(ic.tenkan, L.ichimoku.tenkan, D.ichimoku.tenkan), kijun: int(ic.kijun, L.ichimoku.kijun, D.ichimoku.kijun),
      senkouB: int(ic.senkouB, L.ichimoku.senkouB, D.ichimoku.senkouB), shift: int(ic.shift, L.ichimoku.shift, D.ichimoku.shift),
    },
    psar: { step: dec3(ps.step, L.psar.step, D.psar.step), max: dec3(ps.max, L.psar.max, D.psar.max) },
    cci: { period: int(cc.period, L.cci.period, D.cci.period) },
    willr: { period: int(wr.period, L.willr.period, D.willr.period) },
  };
  // PSAR: mức tối đa phải ≥ bước — sai thì về mặc định cả cặp.
  if (out.psar.max < out.psar.step) out.psar = { ...D.psar };
  // MACD: đường nhanh phải ngắn hơn đường chậm — sai thì về mặc định cả cặp.
  if (out.macd.fast >= out.macd.slow) { out.macd.fast = D.macd.fast; out.macd.slow = D.macd.slow; }
  const anchors = av.anchors && typeof av.anchors === "object" ? Object.entries(av.anchors as Record<string, unknown>) : [];
  for (const [t, d] of anchors.slice(-MAX_ANCHORS)) if (TICKER_RE.test(t) && typeof d === "string" && DATE_RE.test(d)) out.avwap.anchors[t] = d;
  return out;
}

export const isDefaultSection = <K extends keyof IndicatorSettings>(s: IndicatorSettings, k: K) => JSON.stringify(s[k]) === JSON.stringify(DEFAULT_INDICATORS[k]);

/** Tiêu đề pane theo tham số đang dùng. */
export function paneTitles(s: IndicatorSettings): { rsi: string; macd: string; adx: string; stoch: string; stochRsi: string; atr: string; mfi: string; cci: string; willr: string } {
  return {
    stoch: `Stoch ${s.stoch.length} ${s.stoch.smoothK} ${s.stoch.smoothD} · ${s.stoch.upper} / ${s.stoch.lower}`,
    cci: `CCI ${s.cci.period} · +100 / −100`,
    willr: `Williams %R ${s.willr.period} · −20 / −80`,
    stochRsi: `Stoch RSI ${s.stochRsi.smoothK} ${s.stochRsi.smoothD} ${s.stochRsi.rsiLength} ${s.stochRsi.stochLength} · 80 / 20`,
    atr: `ATR ${s.atr.period}`,
    mfi: `MFI ${s.mfi.period} · ${s.mfi.upper} / ${s.mfi.lower}`,
    rsi: `RSI ${s.rsi.period}${s.rsi.method === "cutler" ? " (Cutler)" : ""} · ${s.rsi.upper} / ${s.rsi.lower}`,
    macd: `MACD ${s.macd.fast}/${s.macd.slow}/${s.macd.signal}`,
    adx: `ADX ${s.adx.period} · +DI / −DI · ngưỡng ${s.adx.threshold}`,
  };
}
