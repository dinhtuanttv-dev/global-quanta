// @gq/quant-core · Chu kỳ 3D v1.2 — VÙNG CỦNG CỐ (tích luỹ / tái tích luỹ / phân phối / cờ giảm) và SỔ GHI TIẾN.
// Hộp hợp lệ: ≥ zoneMinWeeks tuần, (đỉnh − đáy)/đỉnh ≤ zoneMaxDepth (nền đầu tiên sau giai đoạn 4: ≤ zoneMaxDepthFirst), giữ cửa sổ
// dài nhất kết thúc ở tuần t. Mỗi tuần t có vùng mở cho một dòng sổ; kết cục đo trong H tuần SAU t (không nhìn trước):
//   UP = tuần đóng > đỉnh hộp × (1 + margin)   DN = tuần đóng < đáy hộp × (1 − margin)   HOLD = vẫn trong hộp sau H tuần
//   D  = chuỗi dừng (huỷ niêm yết / ngừng GD) trước khi đủ H tuần   CENS = chưa đủ H tuần vì là dữ liệu mới nhất.
import type { Bar } from "../../math";
import type { Cycle3dParams } from "./params";
import { regimeAt, type RegimeRow } from "./regime";
import { atr, finite } from "./series";
import type { LedgerRow, Stage, StageRow, WeekRow, Zone, ZoneOutcome, ZoneType } from "./types";

export interface ZoneOptions { symbol?: string; regime?: RegimeRow[]; ended?: boolean }

/**
 * Phân loại vùng theo giai đoạn đã xác nhận quanh lúc vùng hình thành. Trong giai đoạn 4: đã giảm ≥ 13/26 tuần trước đó VÀ
 * (MA30w phẳng dần S30 ≥ −slopeUp hoặc động lượng Z ≥ 0) => nền tích luỹ A (nền thường bắt đầu khi nhãn còn là 4); còn lại => cờ giảm F.
 */
export function classifyZone(stages: Stage[], start: number, t: number, s30 = NaN, z = NaN, slopeUp = 0.5): ZoneType {
  const st = stages[t];
  const prior = stages.slice(Math.max(0, start - 26), start), last8 = prior.slice(-8);
  if (st === 4) {
    const longDecline = prior.filter((v) => v === 4).length >= 13;
    return longDecline && ((Number.isFinite(s30) && s30 >= -slopeUp) || (Number.isFinite(z) && z >= 0)) ? "A" : "F";
  }
  if (st === 3) return "T";
  if (st === 2) return "R";
  if (prior.includes(4) && !last8.includes(2)) return "A";
  if (last8.includes(2)) return "R";
  if (prior.includes(3)) return "T";
  return "A";
}

/** Các nhịp điều chỉnh trong vùng: đỉnh cục bộ (fractal 3 tuần) tới đáy thấp nhất trước đỉnh kế tiếp; bỏ nhịp < 2%. */
export function contractionsOf(w: WeekRow[], start: number, t: number): { depths: number[]; lastPeak: number } {
  const peaks: number[] = [];
  for (let j = start; j < t; j++) {
    const left = j === start ? -Infinity : w[j - 1].high;
    if (w[j].high >= left && w[j].high >= w[j + 1].high) peaks.push(j);
  }
  const depths: number[] = [];
  let lastPeak = NaN;
  peaks.forEach((k, idx) => {
    const end = idx + 1 < peaks.length ? peaks[idx + 1] : t + 1;
    let lo = Infinity;
    for (let j = k; j < end; j++) lo = Math.min(lo, w[j].low);
    const d = (w[k].high - lo) / w[k].high;
    if (d >= 0.02) { depths.push(d); lastPeak = w[k].high; }
  });
  return { depths, lastPeak };
}

export function isContracting(depths: number[], ratio: number): boolean {
  if (depths.length < 2) return false;
  for (let k = 1; k < depths.length; k++) if (depths[k] > ratio * depths[k - 1]) return false;
  return true;
}

/** Nền chặt HG-v1: `days` phiên gần nhất có biên độ ≤ `range`. */
export function tightAt(bars: Bar[], d: number, days: number, range: number): boolean {
  if (d - days + 1 < 0) return false;
  let h = -Infinity, l = Infinity;
  for (let j = d - days + 1; j <= d; j++) { h = Math.max(h, bars[j].high); l = Math.min(l, bars[j].low); }
  return h > 0 && (h - l) / h <= range;
}

function outcomeAfter(w: WeekRow[], t: number, top: number, bottom: number, p: Cycle3dParams, ended: boolean): { outcome: ZoneOutcome; k: number } {
  for (let k = 1; k <= p.horizon; k++) {
    if (t + k >= w.length) return { outcome: ended ? "D" : "CENS", k };
    const c = w[t + k].close;
    if (c > top * (1 + p.zoneMargin)) return { outcome: "UP", k };
    if (c < bottom * (1 - p.zoneMargin)) return { outcome: "DN", k };
  }
  return { outcome: "HOLD", k: p.horizon };
}

/**
 * Phát hiện vùng và lập sổ ghi tiến cho một mã.
 * Mở vùng: cửa sổ dài nhất [s..t] (s ≥ điểm tìm) có độ sâu ≤ giới hạn, ≥ zoneMinWeeks tuần và độ trôi ≤ zoneMaxDrift; biên hộp ĐÓNG BĂNG.
 * Vùng sống khi tuần đóng trong dải [đáy × (1 − margin), đỉnh × (1 + margin)]; râu nến ra ngoài biên được ghi là spring / upthrust.
 * Đóng ngoài dải => phá lên / thủng; quá zoneMaxWeeks => hết hiệu lực. Mỗi mã có tối đa một vùng mở tại một thời điểm.
 * Loại vùng xác định lúc mở; trong lúc vùng còn mở: R đổi thành T khi giai đoạn xác nhận sang 3, F đổi thành A khi sang 1.
 */
export function detectZones(w: WeekRow[], stageRows: StageRow[], bars: Bar[], p: Cycle3dParams, opt: ZoneOptions = {}): { zones: Zone[]; ledger: LedgerRow[] } {
  const n = w.length, zones: Zone[] = [], ledger: LedgerRow[] = [];
  const stages = stageRows.map((r) => r.stage);
  const wb: Bar[] = w.map((x) => ({ date: x.date, open: x.open, high: x.high, low: x.low, close: x.close, volume: x.volume }));
  const atr4 = atr(wb, 4), atr20 = atr(wb, 20);
  const symbol = opt.symbol ?? "";
  let open: Zone | null = null, searchFrom = 0;

  const depthLimit = (t: number) => (stages[t] === 1 && stages.slice(Math.max(0, t - 52), t).includes(4) ? p.zoneMaxDepthFirst : p.zoneMaxDepth);
  const finish = (z: Zone, t: number, status: Zone["status"]) => { z.status = status; z.exitWeek = t; };

  /** Cửa sổ mở vùng kết thúc ở t (dài nhất thoả mọi điều kiện); −1 nếu không có. */
  const findStart = (t: number): number => {
    const lim = depthLimit(t), from = Math.max(searchFrom, t - p.zoneMaxWeeks + 1);
    let hi = -Infinity, lo = Infinity, best = -1;
    for (let s = t; s >= from; s--) {
      hi = Math.max(hi, w[s].high); lo = Math.min(lo, w[s].low);
      if ((hi - lo) / hi > lim) break;
      if (t - s + 1 >= p.zoneMinWeeks && Math.abs(w[t].close - w[s].close) <= p.zoneMaxDrift * (hi - lo)) best = s;
    }
    return best;
  };

  for (let t = 0; t < n; t++) {
    if (stages[t] === 0 || stages[t] === "D") { if (open) { finish(open, t, "expired"); open = null; } searchFrom = t + 1; continue; }
    const x = w[t];
    if (open) {
      if (x.close > open.top * (1 + p.zoneMargin)) { finish(open, t, "broke_up"); open = null; searchFrom = t; }
      else if (x.close < open.bottom * (1 - p.zoneMargin)) { finish(open, t, "broke_down"); open = null; searchFrom = t; }
      else if (t - open.startWeek + 1 > p.zoneMaxWeeks) { finish(open, t, "expired"); open = null; searchFrom = t + 1; continue; }
      else {
        if (x.low < open.bottom) open.springLow = Number.isFinite(open.springLow) ? Math.min(open.springLow, x.low) : x.low;
        if (x.high > open.top) open.upthrustHigh = Number.isFinite(open.upthrustHigh) ? Math.max(open.upthrustHigh, x.high) : x.high;
        if (open.type === "R" && stages[t] === 3) open.type = "T";
        if (open.type === "F" && stages[t] === 1) open.type = "A";
      }
    }
    if (!open) {
      const s = findStart(t);
      if (s < 0) continue;
      let hi = -Infinity, lo = Infinity;
      for (let j = s; j <= t; j++) { hi = Math.max(hi, w[j].high); lo = Math.min(lo, w[j].low); }
      open = {
        id: `${symbol}:${w[s].date.slice(0, 10)}`, type: classifyZone(stages, s, t, x.s30, x.z, p.slopeUp), openedWeek: t, startWeek: s, endWeek: t, startDate: w[s].date, endDate: x.date,
        top: hi, bottom: lo, springLow: NaN, upthrustHigh: NaN, pivot: hi, depth: (hi - lo) / hi, weeks: 0, contractions: [], contracting: false,
        tight: false, volDry: NaN, box3d: { yMin: 0, yMax: 0, zMin: 0, zMax: 0 }, stageAtStart: stages[s], subAtStart: stageRows[s].sub,
        status: "open", exitWeek: null,
      };
      zones.push(open);
    }
    const z = open, start = z.startWeek, age = t - start + 1, hi = z.top, lo = z.bottom;
    let yMin = Infinity, yMax = -Infinity, zMin = Infinity, zMax = -Infinity;
    for (let j = start; j <= t; j++) {
      if (Number.isFinite(w[j].y)) { yMin = Math.min(yMin, w[j].y); yMax = Math.max(yMax, w[j].y); }
      if (Number.isFinite(w[j].z)) { zMin = Math.min(zMin, w[j].z); zMax = Math.max(zMax, w[j].z); }
    }
    const { depths, lastPeak } = contractionsOf(w, start, t);
    const v4 = w.slice(Math.max(0, t - 3), t + 1), v26 = w.slice(Math.max(0, t - 25), t + 1);
    const volDry = (v4.reduce((s, q) => s + q.volume, 0) / v4.length) / Math.max(1e-9, v26.reduce((s, q) => s + q.volume, 0) / v26.length);
    const pad = p.box3dPad;
    Object.assign(z, {
      endWeek: t, endDate: x.date, pivot: z.type === "R" && Number.isFinite(lastPeak) ? Math.min(lastPeak, hi) : hi,
      weeks: age, contractions: depths, contracting: isContracting(depths, p.contractionRatio),
      tight: tightAt(bars, x.dayIndex, p.tightDays, p.tightRange), volDry,
      box3d: Number.isFinite(yMin) && Number.isFinite(zMin) ? { yMin: yMin - pad, yMax: yMax + pad, zMin: zMin - pad, zMax: zMax + pad } : z.box3d,
    });
    const { outcome, k } = outcomeAfter(w, t, hi, lo, p, !!opt.ended);
    ledger.push({
      symbol, zoneId: z.id, type: z.type, t, date: x.date, top: hi, bottom: lo, pivot: z.pivot, age, depth: (hi - lo) / hi, pos: (x.close - lo) / Math.max(hi - lo, 1e-9),
      contr: finite(atr4[t], atr20[t]) && atr20[t] > 0 ? atr4[t] / atr20[t] : NaN, volDry,
      rs13: t >= 13 && finite(x.rs, w[t - 13].rs) ? x.rs - w[t - 13].rs : NaN,
      y: x.y, z: x.z, s30: x.s30, d52h: x.hi52 > 0 ? x.close / x.hi52 - 1 : NaN,
      regime: opt.regime ? regimeAt(opt.regime, x.date) : 1, stage: stages[t], quadrant: stageRows[t].quadrant,
      outcome, weeksToOutcome: k, fwdRet: t + p.horizon < n ? w[t + p.horizon].close / w[t + 1].open - 1 : NaN,
    });
  }
  return { zones, ledger };
}
