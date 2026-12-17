// C5 (FEATURE_WATCHLIST_PULSE): hàm thuần tính hướng kéo, lực (0–3) và độ bền (0–2) cho ngôi sao Danh mục.
// Một bản dùng chung cho trình duyệt (useWatchlistPulse) và backtest C6: chạy từng phút đã đóng như phiên thật.
//
// Nguồn số liệu:
// - Số nền (C3, /api/market/watchlist/baseline): KL TB20, ATR14% và đường cong F(m) của sàn, từ phiên đã đóng.
// - Dòng lệnh (C4, sự kiện SSE `flow`): mỗi phút liên tục đã đóng có mua, bán, KL nến, giá đóng, P̄ và KL lũy kế.
//
// Mọi ngưỡng là quy ước chưa kiểm định (PULSE_CFG); chỉ bật cho người dùng khi backtest C6 đạt.
// Trạng thái sao chỉ mô tả giao dịch hôm nay lệch khỏi thói quen của chính mã đó, không dự báo giá
// và không phải khuyến nghị mua bán.

export type FlowSource = 'LEE_READY' | 'BVC';

export interface FlowMinute {
  minute: number;
  buy: number;
  sell: number;
  unknown: number;
  /** KL nến của phút. */
  volume: number;
  close: number | null;
  /** P̄ lũy kế tới cuối phút. */
  vwap: number | null;
  /** KL lũy kế tới cuối phút, kể cả ATO. */
  cumVolume: number | null;
}

export interface FlowMessage {
  symbol: string;
  date: string;
  through: number;
  mode: 'snapshot' | 'delta';
  source: FlowSource;
  coverage: number;
  vwap: number | null;
  minutes: FlowMinute[];
}

export interface FlowSeries {
  date: string;
  through: number;
  source: FlowSource;
  coverage: number;
  vwap: number | null;
  minutes: FlowMinute[];
}

export interface VolumeCurve {
  exchange: string;
  f: number[];
}

export interface PulseBaseline {
  avgVol20: number | null;
  atr14Pct: number | null;
  exchange: string | null;
  curve: VolumeCurve | null;
}

export type PulseDirection = 'up' | 'down' | 'neutral';

export interface PulseFrames {
  count: number;
  price: number;
  flow: number;
  volume: number;
}

export interface PulseState {
  /** Phút đã đóng mà trạng thái đang phản ánh. */
  minute: number;
  direction: PulseDirection;
  force: 0 | 1 | 2 | 3;
  /** Số phút liên tiếp lực tính được thấp hơn lực đang hiện (để xuống mức có độ trễ). */
  belowCount: number;
  durability: 0 | 1 | 2;
  /** Khung 5 phút cuối dùng để tính độ bền, và hướng lúc đó. */
  durabilityFrameEnd: number | null;
  durabilityDirection: PulseDirection;
  frames: PulseFrames | null;
  holdMinutes: number;
  rvol: number | null;
  ofi15: number | null;
  distAtr: number | null;
  limit: 'ceiling' | 'floor' | null;
  source: FlowSource;
  coverage: number;
}

export interface PulseInput {
  /** Phút đã đóng gần nhất (giờ VN, phút từ 0:00). */
  minute: number;
  series: FlowSeries;
  baseline: PulseBaseline | null;
  refPrice: number | null;
  ceiling?: number | null;
  floor?: number | null;
}

export const PULSE_CFG = Object.freeze({
  rvol: [1.5, 2.0, 3.0] as const,
  ofi: [0.15, 0.2, 0.35] as const,
  dist: [0.3, 0.5, 0.8] as const,
  /** GT lũy kế tối thiểu (đồng) để xét lực. */
  minValueVnd: 1e9,
  continuousStart: 9 * 60 + 15,
  /** Hướng trung tính tới khi đủ 15 phút khớp lệnh liên tục. */
  directionWarmup: 15,
  atcStart: 14 * 60 + 30,
  ofiWindow: 15,
  downAfterMinutes: 2,
  frameMinutes: 5,
  frames: 4,
  holdVolumeRatio: 1.2,
  durableHoldMinutes: 20,
  curveGrid: 5,
});

const SESSION_MINUTES: Record<string, number> = { HOSE: 255, HNX: 270, UPCOM: 270 };
const PM_END: Record<string, number> = { HOSE: 14 * 60 + 45, HNX: 15 * 60, UPCOM: 15 * 60 };
const exKey = (ex: string | null | undefined) => (ex && ex in SESSION_MINUTES ? ex : 'HOSE');

/** Số phút giao dịch đã trôi qua tại giờ VN `minutes` (bản TS của minutesElapsedAt trên Gateway). */
export function minutesElapsedAt(exchange: string | null | undefined, minutes: number): number {
  const ex = exKey(exchange);
  const am = Math.max(0, Math.min(minutes, 11 * 60 + 30) - 9 * 60);
  const pm = Math.max(0, Math.min(minutes, PM_END[ex]) - 13 * 60);
  return Math.min(150, am) + Math.min(PM_END[ex] - 13 * 60, pm);
}

/** F(m) nội suy tuyến tính trên lưới 5 phút (bản TS của fractionAt trên Gateway). */
export function fractionAt(curve: VolumeCurve | null | undefined, elapsed: number): number | null {
  if (!curve?.f?.length) return null;
  const end = SESSION_MINUTES[exKey(curve.exchange)];
  const g = PULSE_CFG.curveGrid;
  const m = Math.max(0, Math.min(end, elapsed));
  const i = Math.min(Math.floor(m / g), curve.f.length - 1);
  const g0 = i * g, g1 = Math.min(g0 + g, end);
  const f0 = curve.f[i], f1 = curve.f[Math.min(i + 1, curve.f.length - 1)];
  return g1 > g0 ? f0 + ((f1 - f0) * (m - g0)) / (g1 - g0) : f0;
}

/** Nguồn trả giá theo đồng hoặc nghìn đồng; giá dưới 500 coi là nghìn đồng. */
export const toVnd = (price: number) => (price < 500 ? price * 1000 : price);

/** Gộp tin `flow` vào chuỗi đang có: snapshot thay hẳn, delta nối phút mới. */
export function applyFlowMessage(prev: FlowSeries | undefined, msg: FlowMessage): FlowSeries {
  if (msg.mode === 'snapshot' || !prev || prev.date !== msg.date) {
    return { date: msg.date, through: msg.through, source: msg.source, coverage: msg.coverage, vwap: msg.vwap, minutes: [...msg.minutes] };
  }
  const first = msg.minutes[0]?.minute ?? Infinity;
  return {
    date: msg.date,
    through: Math.max(prev.through, msg.through),
    source: msg.source,
    coverage: msg.coverage,
    vwap: msg.vwap,
    minutes: [...prev.minutes.filter((m) => m.minute < first), ...msg.minutes],
  };
}

const sign = (d: PulseDirection) => (d === 'up' ? 1 : d === 'down' ? -1 : 0);

function ofi(minutes: FlowMinute[]): number | null {
  let buy = 0, sell = 0;
  for (const m of minutes) { buy += m.buy; sell += m.sell; }
  return buy + sell > 0 ? (buy - sell) / (buy + sell) : null;
}

/** Lực tính được ở phút này, chưa qua độ trễ. */
function rawForce(dir: PulseDirection, rvol: number | null, ofi15: number | null, dist: number | null): 0 | 1 | 2 | 3 {
  const s = sign(dir);
  if (!s || rvol === null) return 0;
  const o = ofi15 === null ? 0 : ofi15 * s;
  const d = dist === null ? 0 : dist * s;
  const { rvol: R, ofi: O, dist: D } = PULSE_CFG;
  if (rvol >= R[2] && o >= O[2] && d >= D[2]) return 3;
  if (rvol >= R[1] && o >= O[1] && d >= D[1]) return 2;
  if (rvol >= R[0] && (o >= O[0] || d >= D[0])) return 1;
  return 0;
}

/** Khung 5 phút đã đóng, mới nhất cuối. Chỉ phút liên tục; giờ nghỉ trưa không có phút nên tự bị bỏ qua. */
function closedFrames(minutes: FlowMinute[], through: number) {
  const size = PULSE_CFG.frameMinutes;
  const groups = new Map<number, FlowMinute[]>();
  for (const m of minutes) {
    const start = Math.floor(m.minute / size) * size;
    if (start + size - 1 > through) continue;
    const list = groups.get(start);
    if (list) list.push(m); else groups.set(start, [m]);
  }
  return [...groups.entries()].sort((a, b) => a[0] - b[0]).map(([start, list]) => ({ start, end: start + size, list }));
}

function durabilityAt(dir: PulseDirection, minutes: FlowMinute[], through: number, baseline: PulseBaseline | null) {
  const s = sign(dir);
  const frames = closedFrames(minutes, through).slice(-PULSE_CFG.frames);
  const ex = baseline?.curve?.exchange ?? baseline?.exchange ?? null;
  let price = 0, flow = 0, volume = 0;
  for (const f of frames) {
    const last = f.list[f.list.length - 1];
    if (last.close !== null && last.vwap !== null && Math.sign(last.close - last.vwap) === s) price++;
    const o = ofi(f.list);
    if (o !== null && Math.sign(o) === s) flow++;
    const f0 = fractionAt(baseline?.curve, minutesElapsedAt(ex, f.start));
    const f1 = fractionAt(baseline?.curve, minutesElapsedAt(ex, f.end));
    const expected = baseline?.avgVol20 && f0 !== null && f1 !== null ? baseline.avgVol20 * (f1 - f0) : null;
    const vol = f.list.reduce((acc, m) => acc + m.volume, 0);
    if (expected !== null && expected > 0 && vol >= PULSE_CFG.holdVolumeRatio * expected) volume++;
  }
  return { count: frames.length, price, flow, volume };
}

/** Số phút liên tiếp (tính lùi từ phút mới nhất) giá đóng nằm cùng phía P̄ với hướng. */
function holdMinutesOf(dir: PulseDirection, minutes: FlowMinute[]): number {
  const s = sign(dir);
  if (!s) return 0;
  let n = 0;
  for (let i = minutes.length - 1; i >= 0; i--) {
    const m = minutes[i];
    if (m.close === null || m.vwap === null || Math.sign(m.close - m.vwap) !== s) break;
    n++;
  }
  return n;
}

const EMPTY = (minute: number, series: FlowSeries): PulseState => ({
  minute, direction: 'neutral', force: 0, belowCount: 0, durability: 0, durabilityFrameEnd: null, durabilityDirection: 'neutral',
  frames: null, holdMinutes: 0, rvol: null, ofi15: null, distAtr: null, limit: null, source: series.source, coverage: series.coverage,
});

/**
 * Một bước cho một mã ở phút đã đóng `input.minute`. Gọi lại cùng phút thì trả nguyên trạng thái cũ,
 * nên lực đổi nhiều nhất một lần mỗi phút; độ bền chỉ tính lại khi một khung 5 phút vừa đóng.
 */
export function stepPulse(prev: PulseState | null, input: PulseInput): PulseState {
  const { minute, series, baseline, refPrice } = input;
  if (prev && minute <= prev.minute) return prev;
  const minutes = series.minutes.filter((m) => m.minute <= minute);
  const last = minutes[minutes.length - 1];
  const base = EMPTY(minute, series);
  if (!last || last.close === null || last.vwap === null) return base;

  const price = last.close, vwap = last.vwap;
  const cfg = PULSE_CFG;
  const ex = baseline?.curve?.exchange ?? baseline?.exchange ?? null;

  // Hướng.
  let direction: PulseDirection = 'neutral';
  const warm = minute + 1 - cfg.continuousStart >= cfg.directionWarmup;
  if (warm && refPrice) {
    if (price > vwap && price > refPrice) direction = 'up';
    else if (price < vwap && price < refPrice) direction = 'down';
  }

  // Ba thành phần của lực.
  const f = fractionAt(baseline?.curve, minutesElapsedAt(ex, minute + 1));
  const cumVol = last.cumVolume ?? null;
  const rvol = cumVol !== null && baseline?.avgVol20 && f ? cumVol / (baseline.avgVol20 * f) : null;
  const ofi15 = ofi(minutes.filter((m) => m.minute > minute - cfg.ofiWindow));
  const distAtr = baseline?.atr14Pct && refPrice ? (price - vwap) / ((baseline.atr14Pct / 100) * refPrice) : null;

  const limit = input.ceiling && price >= input.ceiling ? 'ceiling' : input.floor && price <= input.floor ? 'floor' : null;
  const valueOk = cumVol !== null && cumVol * toVnd(vwap) >= cfg.minValueVnd;
  const inWindow = minute >= cfg.continuousStart && minute < cfg.atcStart;

  let raw = valueOk && inWindow ? rawForce(direction, rvol, ofi15, distAtr) : 0;
  const sameDir = prev?.direction === direction;
  // Ở trần hoặc sàn, OFI lệch vì không còn lệnh phía bên kia: giữ lực đang có.
  if (limit && prev && sameDir) raw = prev.force;

  let force: PulseState['force'] = raw;
  let belowCount = 0;
  if (prev && sameDir && raw < prev.force) {
    belowCount = prev.belowCount + 1;
    if (belowCount < cfg.downAfterMinutes) force = prev.force;
    else belowCount = 0;
  }

  // Độ bền: tính lại khi một khung 5 phút vừa đóng; về 0 ngay khi lực về 0 hoặc đổi hướng.
  const frameClosed = (minute + 1) % cfg.frameMinutes === 0;
  let durability: PulseState['durability'] = prev && sameDir ? prev.durability : 0;
  let durabilityFrameEnd = prev && sameDir ? prev.durabilityFrameEnd : null;
  let frames = prev && sameDir ? prev.frames : null;
  const holdMinutes = holdMinutesOf(direction, minutes);
  if (force === 0 || direction === 'neutral') {
    durability = 0;
    durabilityFrameEnd = null;
    frames = null;
  } else if (frameClosed || durabilityFrameEnd === null) {
    if (frameClosed) {
      const fr = durabilityAt(direction, minutes, minute, baseline);
      frames = fr;
      durabilityFrameEnd = minute + 1;
      if (fr.count < cfg.frames) durability = 0;
      else if (fr.price === 4 && fr.flow >= 3 && fr.volume >= 3 && holdMinutes >= cfg.durableHoldMinutes) durability = 2;
      else if (fr.price >= 3 && fr.flow >= 2) durability = 1;
      else durability = 0;
    } else {
      durability = 0;
    }
  }

  return {
    minute, direction, force, belowCount, durability, durabilityFrameEnd, durabilityDirection: direction, frames, holdMinutes,
    rvol, ofi15, distAtr, limit, source: series.source, coverage: series.coverage,
  };
}

/** Chạy lại cả phiên từ đầu tới `through`, mỗi phút đã đóng một bước (dùng cho backtest và khi mở trang giữa phiên). */
export function replayPulse(input: Omit<PulseInput, 'minute'> & { through: number }): PulseState | null {
  let state: PulseState | null = null;
  for (const m of input.series.minutes) {
    if (m.minute > input.through) break;
    state = stepPulse(state, { ...input, minute: m.minute });
  }
  return state;
}

/** So hai trạng thái theo những gì sao hiển thị, để không vẽ lại khi không có gì đổi. */
export function samePulseView(a: PulseState | null | undefined, b: PulseState | null | undefined): boolean {
  if (!a || !b) return a === b;
  return a.direction === b.direction && a.force === b.force && a.durability === b.durability && a.limit === b.limit;
}
