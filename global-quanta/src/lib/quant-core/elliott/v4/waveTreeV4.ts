// Elliott Pro v4 · EW2 — pivot đa thang + NEO vào cực trị lớn (thay cửa sổ 500 nến trượt của v3)
//   + nhãn sóng mở đầu ở mép phải chọn theo xen kẽ (1 sau điều chỉnh, A sau sóng đẩy) + luật "sóng đẩy phải tiến" (L10).
//   Dùng lại bộ phân tích cây v3 (buildWaveTree) với các tuỳ chọn v4; khi không truyền tuỳ chọn, v3 giữ nguyên "ew-v3.1".
//   Mọi tham số dưới đây CHỐT TRƯỚC khi chấm ngoài mẫu (04 · EW2): LOOKBACK 1000 nến, thang ×1/×2/×4/×8, bước lượng tử 2^(1/4).
import { zigzag, type ElliottCandle } from "../elliottGet.js";
import { buildWaveTree, medianAtrPct, type WaveTree } from "../v3/waveTree";

export const WAVE_TREE_V4_VERSION = "ew-v4.0";
/** Số nến nhìn lại để tìm cực trị neo và đo ATR nền (mọi khung). */
export const V4_LOOKBACK = 1000;
/** Thang zigzag (bội của ngưỡng nền) dùng để xếp hạng pivot; thang lớn nhất cũng dùng để tìm cực trị neo. */
export const V4_SCALES = [2, 4, 8] as const;
/** Cửa sổ tối thiểu sau điểm neo; ngắn hơn thì quay về cửa sổ v3. */
export const V4_MIN_WINDOW = 120;

/** Ngưỡng nền lượng tử hoá theo thang log (bước 2^(1/4) ≈ 19%): ATR% dao động nhẹ không đổi ngưỡng → pivot cũ không bị tính lại. */
export function stickyBasePct(c: ElliottCandle[]): number {
  const raw = medianAtrPct(c, 14, V4_LOOKBACK);
  if (!(raw > 0)) return 0.03;
  const q = 2 ** (Math.round(4 * Math.log2(raw)) / 4);
  return Math.min(0.08, Math.max(0.008, Math.round(q * 1e5) / 1e5));
}

/**
 * Điểm neo: trên zigzag thang lớn nhất của CẢ chuỗi, lấy đáy thấp nhất và đỉnh cao nhất trong LOOKBACK nến cuối;
 * neo = điểm CŨ HƠN trong hai điểm đó (cấu trúc đang chạy bắt đầu từ cực trị lớn, không từ một mốc cửa sổ tuỳ ý).
 * Trả null khi không tìm được neo đủ xa (gọi nơi dùng quay về cửa sổ v3).
 */
export function findAnchor(c: ElliottCandle[], basePct: number): number | null {
  const from = Math.max(0, c.length - V4_LOOKBACK);
  const zz = zigzag(c, { pct: basePct * V4_SCALES[V4_SCALES.length - 1] }).filter((p) => p.i >= from);
  if (!zz.length) return null;
  let lo: number | null = null, hi: number | null = null;
  for (const p of zz) {
    if (p.type === "L" && (lo == null || c[p.i].low < c[lo].low)) lo = p.i;
    if (p.type === "H" && (hi == null || c[p.i].high > c[hi].high)) hi = p.i;
  }
  const cand = [lo, hi].filter((x): x is number => x != null).sort((a, b) => a - b);
  for (const a of cand) if (c.length - a >= V4_MIN_WINDOW) return a;
  return null;
}

/** Hạng pivot theo chỉ số nến trong cửa sổ: số thang lớn (×2/×4/×8) cũng có pivot cùng loại tại nến đó (0–3). */
export function pivotRanks(c: ElliottCandle[], basePct: number): Map<number, number> {
  const rank = new Map<number, number>();
  for (const s of V4_SCALES) for (const p of zigzag(c, { pct: basePct * s })) rank.set(p.i, (rank.get(p.i) ?? 0) + 1);
  return rank;
}

export interface V4Options {
  maxLevels?: number; confirmedOnly?: boolean;
  /** Chỉ để đo bóc tách (06 §4): tắt neo / tắt hạng pivot. Mặc định bật. */
  anchor?: boolean; ranks?: boolean;
}

/** Cây sóng v4 (EW2). Nhận chuỗi DÀI (lịch sử EW1); chỉ phân tích từ điểm neo. */
export function buildWaveTreeV4(candles: ElliottCandle[], opts: V4Options = {}): WaveTree | null {
  if (candles.length < 60) return null;
  const basePct = stickyBasePct(candles);
  const anchor = opts.anchor === false ? null : findAnchor(candles, basePct);
  const windowStart = anchor ?? Math.max(0, candles.length - 500);
  const ranks = pivotRanks(candles.slice(windowStart), basePct);
  return buildWaveTree(candles, {
    maxLevels: opts.maxLevels, confirmedOnly: opts.confirmedOnly, basePct, windowStart, strictMotive: true, version: WAVE_TREE_V4_VERSION,
    edgeStart: true,
    rankOf: opts.ranks === false ? undefined : (i) => ranks.get(i) ?? 0,
  });
}
