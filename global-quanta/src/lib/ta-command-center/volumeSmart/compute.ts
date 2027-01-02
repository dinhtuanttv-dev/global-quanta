// VOL-SMART (T-330): phần tính thuần của chỉ báo "Khối lượng thông minh". Mô tả, chưa kiểm định.
// Giá trị tại i chỉ dùng bars[0..i]; nền thống kê chỉ dùng các nến TRƯỚC i.
import type { OhlcvBar } from "../types";

export interface ContextDay {
  date: string;
  dealRatio: number; // KL thoả thuận / KL khớp (danh nghĩa)
  locked: "CEIL" | "FLOOR" | null;
  marketVolume: number | null;
}
export interface VolumePace {
  date: string;
  ratio: number;
  median: number;
  traded: number;
  asOfTime: string;
  sessions: number;
}
export interface VolumeContext {
  days: ContextDay[];
  pace: VolumePace | null;
}

export interface VsBar {
  date: string;
  /** Chiều nến (đóng >= mở) — tô cột xanh / đỏ như nến. */
  up: boolean;
  volume: number;
  usual: number | null;
  z: number | null;
  level: "NONE" | "HIGH" | "EXTREME";
  dry: boolean;
  deal: number;
  locked: "CEIL" | "FLOOR" | null;
  tide: number | null;
}
export interface VsBox {
  kind: "STALL" | "THIN";
  from: number;
  to: number;
  lo: number;
  hi: number;
  state: "OPEN" | "UP" | "DOWN" | "EXPIRED";
  endedAt: number | null;
}
export interface VsRetest {
  anchor: number;
  at: number;
  side: "HIGH" | "LOW";
  ratio: number;
}
export interface VsResult {
  bars: VsBar[];
  boxes: VsBox[];
  retest: VsRetest | null;
  pace: (VolumePace & { expectedDay: number | null }) | null;
  status: {
    code: "LOCKED" | "RETEST" | "STALL" | "THIN" | "EXTREME" | "HIGH" | "NONE" | "NODATA";
    text: string;
  };
}

const BASE = 60;
const MIN_BASE = 40;
const ATR_N = 20;
const SWING = 5;
const RETEST_RECENT = 5;
const STALL_LIFE = 10;
const THIN_LIFE = 5;

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function computeBars(bars: OhlcvBar[], ctx?: VolumeContext): VsBar[] {
  const days = new Map((ctx?.days ?? []).map((d) => [d.date, d]));
  const day = bars.map((b) => days.get(b.date));
  return bars.map((b, i) => {
    const logs: number[] = [];
    const market: number[] = [];
    for (let j = Math.max(0, i - BASE); j < i; j++) {
      if (!day[j]?.locked && bars[j].volume > 0) logs.push(Math.log(bars[j].volume));
      const mv = day[j]?.marketVolume;
      if (mv != null && mv > 0) market.push(mv);
    }
    const locked = day[i]?.locked ?? null;
    let usual: number | null = null;
    let z: number | null = null;
    if (logs.length >= MIN_BASE) {
      const med = median(logs);
      usual = Math.exp(med);
      const mad = median(logs.map((x) => Math.abs(x - med)));
      // MAD cực nhỏ là sai số dấu phẩy động, coi như 0.
      if (mad > 1e-12 && b.volume > 0) z = (Math.log(b.volume) - med) / (1.4826 * mad);
    }
    const level = locked || z == null || z < 2 ? "NONE" : z >= 4 ? "EXTREME" : "HIGH";
    const mv = day[i]?.marketVolume;
    const tide = usual != null && mv != null && market.length >= MIN_BASE ? (usual * mv) / median(market) : null;
    return {
      date: b.date,
      up: b.close >= b.open,
      volume: b.volume,
      usual,
      z,
      level,
      dry: !locked && z != null && z <= -1.5,
      deal: b.volume * (day[i]?.dealRatio ?? 0),
      locked,
      tide,
    };
  });
}

/** ATR20 (trung bình cộng TR) tính tới từng nến; null khi chưa đủ 20 nến. */
function computeAtr(bars: OhlcvBar[]): (number | null)[] {
  const tr = bars.map((b, i) => {
    if (i === 0) return b.high - b.low;
    const pc = bars[i - 1].close;
    return Math.max(b.high - b.low, Math.abs(b.high - pc), Math.abs(b.low - pc));
  });
  return bars.map((_, i) => {
    if (i < ATR_N - 1) return null;
    let sum = 0;
    for (let j = i - ATR_N + 1; j <= i; j++) sum += tr[j];
    return sum / ATR_N;
  });
}

function span(bars: OhlcvBar[], from: number, to: number): { lo: number; hi: number } {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = from; i <= to; i++) {
    lo = Math.min(lo, bars[i].low);
    hi = Math.max(hi, bars[i].high);
  }
  return { lo, hi };
}

/** Loại hộp mà cửa sổ w nến kết thúc tại t thoả, hoặc null. */
function windowKind(
  bars: OhlcvBar[],
  vs: VsBar[],
  atr: (number | null)[],
  t: number,
  w: number,
): VsBox["kind"] | null {
  const from = t - w + 1;
  const a = from > 0 ? atr[from - 1] : null;
  if (a == null || a <= 0) return null;
  let sum = 0;
  for (let i = from; i <= t; i++) {
    const z = vs[i].z;
    if (z == null || vs[i].locked) return null;
    sum += z;
  }
  const meanZ = sum / w;
  const move = Math.abs(bars[t].close - bars[from - 1].close) / (a * Math.sqrt(w));
  if (meanZ <= -0.5 && move >= 1.2) return "THIN";
  if (meanZ < 1 || move > 0.5) return null;
  const ranges: number[] = [];
  for (let s = Math.max(0, from - BASE); s + w <= from; s++) {
    const r = span(bars, s, s + w - 1);
    ranges.push(r.hi - r.lo);
  }
  const cur = span(bars, from, t);
  return ranges.length > 0 && cur.hi - cur.lo <= median(ranges) ? "STALL" : null;
}

function computeBoxes(bars: OhlcvBar[], vs: VsBar[], atr: (number | null)[], closed: number): VsBox[] {
  const boxes: VsBox[] = [];
  let open: VsBox[] = [];
  for (let t = 0; t < closed; t++) {
    // 1) Phân xử / hết hạn các hộp đã biết từ trước.
    for (const box of open) {
      const life = box.kind === "STALL" ? STALL_LIFE : THIN_LIFE;
      if (t - box.to > life) box.state = "EXPIRED";
      else if (box.kind === "STALL" && bars[t].close > box.hi) box.state = "UP";
      else if (box.kind === "STALL" && bars[t].close < box.lo) box.state = "DOWN";
      if (box.state !== "OPEN") box.endedAt = t;
    }
    open = open.filter((box) => box.state === "OPEN");
    // 2) Cửa sổ kết thúc tại t; cửa sổ rộng xét trước nên mép hộp mới bao trọn cụm.
    for (let w = 3; w >= 1; w--) {
      const kind = windowKind(bars, vs, atr, t, w);
      if (!kind) continue;
      const from = t - w + 1;
      let same: VsBox | undefined;
      for (const box of open) if (box.kind === kind && from <= box.to + 1) same = box;
      if (same) {
        same.from = Math.min(same.from, from);
        same.to = t;
      } else {
        const box: VsBox = { kind, from, to: t, ...span(bars, from, t), state: "OPEN", endedAt: null };
        boxes.push(box);
        open.push(box);
      }
    }
  }
  return boxes;
}

function isSwing(bars: OhlcvBar[], p: number, side: VsRetest["side"]): boolean {
  const v = (i: number) => (side === "HIGH" ? bars[i].high : -bars[i].low);
  for (let k = 1; k <= SWING; k++) {
    // Bằng nhau: lấy nến đầu tiên của đỉnh/đáy phẳng.
    if (v(p - k) >= v(p) || v(p + k) > v(p)) return false;
  }
  return true;
}

/** n = số nến ĐÃ ĐÓNG: nến đang chạy có khối lượng dở dang, không dùng để so với lần đầu. */
function findRetest(bars: OhlcvBar[], vs: VsBar[], atr: (number | null)[], n: number): VsRetest | null {
  let best: VsRetest | null = null;
  for (let p = SWING; p + SWING < n; p++) {
    for (const side of ["HIGH", "LOW"] as const) {
      if (!isSwing(bars, p, side)) continue;
      for (let t = p + SWING + 1; t < n; t++) {
        const a = atr[t];
        if (a == null) continue;
        const reached =
          side === "HIGH" ? bars[t].high >= bars[p].high - 0.5 * a : bars[t].low <= bars[p].low + 0.5 * a;
        if (!reached) continue;
        // Nhảy giá qua hẳn vùng mốc thì không phải "thử lại" (lần chạm đầu coi như đã mất).
        if (side === "HIGH" ? bars[t].low > bars[p].high + 0.5 * a : bars[t].high < bars[p].low - 0.5 * a) break;
        // Chỉ lần chạm đầu; không đọc được RVOL thì lần chạm đó vẫn tính là đã dùng.
        const first = vs[p];
        const now = vs[t];
        const readable = !first.locked && !now.locked && first.usual != null && now.usual != null && first.volume > 0;
        if (t >= n - RETEST_RECENT && readable && (!best || t >= best.at)) {
          best = { anchor: p, at: t, side, ratio: now.volume / now.usual! / (first.volume / first.usual!) };
        }
        break;
      }
    }
  }
  return best;
}

function readStatus(last: VsBar | undefined, retest: VsRetest | null, boxes: VsBox[], n: number): VsResult["status"] {
  // Hộp còn mở gần nhất; cửa sổ đã qua thì nói rõ cách đây mấy phiên.
  const open = (kind: VsBox["kind"]) => boxes.filter((b) => b.kind === kind && b.state === "OPEN").sort((a, b) => b.to - a.to)[0];
  const ago = (b: VsBox) => (n - 1 - b.to > 0 ? ` (${n - 1 - b.to} phiên trước)` : "");
  const stall = open("STALL");
  const thin = open("THIN");
  if (last?.locked) {
    return { code: "LOCKED", text: `Phiên khoá ${last.locked === "CEIL" ? "trần" : "sàn"}: không đọc khối lượng` };
  }
  if (retest) {
    const what = retest.side === "HIGH" ? "đỉnh" : "đáy";
    return {
      code: "RETEST",
      text: `Thử lại ${what} cũ: mức đột biến bằng ${Math.round(retest.ratio * 100)}% lần đầu`,
    };
  }
  if (stall) return { code: "STALL", text: `Khối lượng lớn, giá đứng: chưa ngã ngũ${ago(stall)}` };
  if (thin) return { code: "THIN", text: `Giá đi, khối lượng cạn${ago(thin)}` };
  if (last?.level === "EXTREME") {
    return { code: "EXTREME", text: "Khối lượng cực lớn so với nền" };
  }
  if (last?.level === "HIGH") return { code: "HIGH", text: "Khối lượng lớn hơn thường lệ" };
  if (!last || last.usual == null) return { code: "NODATA", text: "Chưa đủ 40 nến để so khối lượng" };
  return { code: "NONE", text: "Không có gì đáng chú ý" };
}

export function computeVolumeSmart(
  bars: OhlcvBar[],
  ctx?: VolumeContext,
  opts?: { forming?: boolean },
): VsResult {
  const vs = computeBars(bars, ctx);
  const atr = computeAtr(bars);
  // Nến chưa đóng không mở, không phân xử, không làm hết hạn hộp, không tính thử lại, không gắn "cạn" (KL còn tăng).
  const closed = bars.length - (opts?.forming ? 1 : 0);
  if (opts?.forming && vs.length) vs[vs.length - 1] = { ...vs[vs.length - 1], dry: false };
  const boxes = computeBoxes(bars, vs, atr, closed);
  const retest = findRetest(bars, vs, atr, closed);
  const last = vs[vs.length - 1];
  const pace = ctx?.pace && last && ctx.pace.date === last.date ? { ...ctx.pace, expectedDay: last.usual } : null;
  return { bars: vs, boxes, retest, pace, status: readStatus(last, retest, boxes, bars.length) };
}
