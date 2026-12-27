// @gq/quant-core · Nền giá — thang mua 4 bước (T-258). Hàm thuần, giá bằng ĐỒNG, tại phiên t chỉ dùng nến 0..t.
// Bộ ảnh gợi ý chỉ kể cách làm, không cho số: MỌI ngưỡng ở STEP_RULE là tự đặt và chốt trước khi đo (docs/mtf-nen-gia/thang-4-buoc.md).
// Kết quả đo: bước 1 không chọn được mã tốt hơn ngẫu nhiên. Vì vậy chỉ MÔ TẢ đang ở đâu, không phải tín hiệu mua.
import type { Bar } from "../math";
import { cleanBars } from "./clean";

export const STEPS_VERSION = "bm-steps-1.0";
export const STEP_RULE = Object.freeze({
  /** Bước 1: đóng cửa hôm trước ≤ phần này của đỉnh 252 phiên. */ lowPart: 0.75, highBars: 252, lowBars: 60, lowAge: 10, up: 1.02, ma: 50, belowIn: 5, vol1: 2, volAvg: 50,
  /** Bước 2: 10 phiên trước nằm trong biên độ này. */ boxPct: 0.1, boxBars: 10, vol2: 1.4,
  /** Bước 3: đóng cửa trên đỉnh số phiên này. */ breakBars: 120,
  /** Bước 4: lùi khỏi đỉnh rồi vượt lại. */ backMin: 0.05, backMax: 0.2, backBarsMin: 5, backBarsMax: 40,
  /** Quá số phiên này chưa sang bước kế thì ngừng xét bước mới. */ waitBars: 120, maxBars: 250,
  /** Giá hỏng: bước 1 cách 20%, từ bước 2 cách 8%, từ bước 3 thêm đáy 20 phiên; chỉ nâng. */ stop1: 0.2, stop: 0.08, trailBars: 20,
  minBars: 260, minValue: 1e10, valueBars: 20, jumpSlack: 0.035, jumpBars: 252,
} as const);
/** Phần tiền theo ảnh ở từng bước (trên 100 phần dự định). */
export const STEP_PART = Object.freeze([5, 10, 25, 50] as const);

export type StepNo = 1 | 2 | 3 | 4;
/** Trạng thái SAU giờ đóng cửa phiên i. `stop` là giá hỏng dùng cho phiên kế tiếp. */
export interface StepDay { stage: 0 | StepNo; stop: number | null; at: readonly number[]; last: number; peak: number; ended: "stop" | "time" | null }
/** `stop` = giá hỏng cuối cùng của chuỗi. */
export interface StepChain { start: number; end: number; at: readonly number[]; stop: number; why: "stop" | "time" | "open" }
export interface StepsDoc { version: string; dates: string[]; bars: Bar[]; value: number[]; days: StepDay[]; chains: StepChain[]; /** Chỗ nhảy giá gần nhất nghi chưa điều chỉnh; -1 = không có. */ jumps: number[] }
export interface StepsOptions {
  /** false = nến cuối chưa đóng: bỏ nến đó, bước không đổi giữa phiên. */ lastClosed?: boolean;
  /** Biên độ ngày của sàn (0,07 = 7%), hoặc hàm theo ngày khi mã đổi sàn. Không biết -> 0,15 (rộng nhất). */ limit?: number | null | ((date: string) => number);
}

const most = (a: readonly number[], f: (x: number, y: number) => number, from: number, to: number): number => { if (from < 0 || to < from) return NaN; let x = a[from]; for (let j = from + 1; j <= to; j++) x = f(x, a[j]); return x; };
/** Cao nhất / thấp nhất của `k` phiên TRƯỚC phiên i. */
const hiBefore = (d: Cols, i: number, k: number) => most(d.h, Math.max, i - k, i - 1), loBefore = (d: Cols, i: number, k: number) => most(d.l, Math.min, i - k, i - 1);
const mean = (a: readonly number[], from: number, to: number): number => { if (from < 0 || to < from) return NaN; let s = 0; for (let j = from; j <= to; j++) s += a[j]; return s / (to - from + 1); };
interface Cols { h: number[]; l: number[]; c: number[]; value: number[] }
const colsCache = new WeakMap<StepsDoc, Cols>();
const colsOf = (doc: StepsDoc): Cols => { let c = colsCache.get(doc); if (!c) { c = { h: doc.bars.map((b) => b.high), l: doc.bars.map((b) => b.low), c: doc.bars.map((b) => b.close), value: doc.value }; colsCache.set(doc, c); } return c; };

export function buildSteps(input: readonly Bar[], opts: StepsOptions = {}): StepsDoc {
  const cleaned = cleanBars(input).bars, bars = opts.lastClosed === false ? cleaned.slice(0, -1) : cleaned, n = bars.length, R = STEP_RULE;
  const limitAt = typeof opts.limit === "function" ? opts.limit : () => (typeof opts.limit === "number" ? opts.limit : 0.15);
  const d: Cols = { h: bars.map((b) => b.high), l: bars.map((b) => b.low), c: bars.map((b) => b.close), value: bars.map((b) => b.close * b.volume) };
  const ma = d.c.map((_, i) => mean(d.c, i - R.ma + 1, i)), days: StepDay[] = [], chains: StepChain[] = [], jumps: number[] = [];
  let s: { start: number; stage: StepNo; last: number; at: number[]; stop: number; peak: number } | null = null, jump = -Infinity;
  for (let i = 0; i < n; i++) {
    const c = d.c[i], before = i ? d.c[i - 1] : NaN;
    if (i && Math.abs(c / before - 1) > limitAt(bars[i].date) + R.jumpSlack) { jump = i; jumps.push(i); }
    const avg = mean(d.value, i - R.volAvg, i - 1);
    let ended: StepDay["ended"] = null;
    if (s) {
      if (s.stage >= 3) s.stop = Math.max(s.stop, loBefore(d, i, R.trailBars));
      ended = c < s.stop ? "stop" : i - s.start >= R.maxBars ? "time" : null;
      if (ended) { chains.push({ start: s.start, end: i, at: s.at, stop: s.stop, why: ended }); s = null; }
      else {
        const cur: NonNullable<typeof s> = s, go = (k: StepNo) => { cur.stage = k; cur.last = i; cur.at = [...cur.at, i]; cur.stop = Math.max(cur.stop, (1 - R.stop) * c); };
        let justBroke = false;
        if (cur.stage === 1 && i - cur.last <= R.waitBars && i - cur.start > R.boxBars) {
          const hi = hiBefore(d, i, R.boxBars), lo = loBefore(d, i, R.boxBars);
          if (hi / lo - 1 <= R.boxPct && c > hi && d.value[i] >= R.vol2 * avg) go(2);
        }
        if (cur.stage === 2 && i - cur.last <= R.waitBars && c > hiBefore(d, i, R.breakBars)) { go(3); cur.peak = i; justBroke = true; } // hai bước cùng một phiên là hợp lệ
        if (cur.stage === 3 && !justBroke && i - cur.last <= R.waitBars) {
          const top = d.h[cur.peak], k = i - cur.peak;
          if (c > top) { const dep = 1 - most(d.l, Math.min, cur.peak, i - 1) / top; if (k >= R.backBarsMin && k <= R.backBarsMax && dep >= R.backMin && dep <= R.backMax) go(4); }
          if (d.h[i] > d.h[cur.peak]) cur.peak = i;
        }
      }
    } else if (mean(d.value, i - R.valueBars + 1, i) >= R.minValue && i >= R.minBars && i - jump >= R.jumpBars) {
      const near = lowestAt(d, i, R.lowBars);
      let below = false;
      for (let j = i - R.belowIn; j < i; j++) if (d.c[j] <= ma[j]) below = true;
      if (before <= R.lowPart * hiBefore(d, i, R.highBars) && i - near >= R.lowAge && c >= R.up * before && c > ma[i] && below && d.value[i] >= R.vol1 * avg) s = { start: i, stage: 1, last: i, at: [i], stop: (1 - R.stop1) * c, peak: -1 };
    }
    days.push(s ? { stage: s.stage, stop: s.stage >= 3 ? Math.max(s.stop, loBefore(d, i + 1, R.trailBars)) : s.stop, at: s.at, last: s.last, peak: s.peak, ended: null } : { stage: 0, stop: null, at: [], last: -1, peak: -1, ended });
  }
  if (s) chains.push({ start: s.start, end: n - 1, at: s.at, stop: days[n - 1].stop!, why: "open" });
  return { version: STEPS_VERSION, dates: bars.map((b) => b.date), bars, value: d.value, days, chains, jumps };
}
/** Chỉ số của đáy trong `k` phiên trước i (đáy trùng nhau: phiên sớm hơn). */
function lowestAt(d: Cols, i: number, k: number): number { let at = i - k; for (let j = at + 1; j < i; j++) if (d.l[j] < d.l[at]) at = j; return at; }

/** Chuỗi mới nhất đã bắt đầu tới phiên i. */
export const chainAt = (doc: StepsDoc, i: number): StepChain | null => { for (let k = doc.chains.length - 1; k >= 0; k--) if (doc.chains[k].start <= i) return doc.chains[k]; return null; };
/** Chuỗi đã kết thúc gần nhất tính tới phiên i. */
export const lastEnded = (doc: StepsDoc, i: number): StepChain | null => { for (let k = doc.chains.length - 1; k >= 0; k--) if (doc.chains[k].why !== "open" && doc.chains[k].end <= i) return doc.chains[k]; return null; };

export type NextNeed =
  | { code: "full" } | { code: "waited" } | { code: "young"; more: number } | { code: "tight"; width: number } | { code: "wide"; width: number }
  | { code: "break" } | { code: "shallow"; depth: number } | { code: "spoiled" } | { code: "short"; bars: number; more: number } | { code: "ready"; depth: number };
/** Điều còn thiếu để sang bước kế, nhìn từ sau giờ đóng cửa phiên i: mức giá phải đóng cửa TRÊN ở phiên kế, giá trị giao dịch tối thiểu nếu có. */
export function nextStep(doc: StepsDoc, i: number): { level: number | null; value: number | null; need: NextNeed } | null {
  const R = STEP_RULE, day = doc.days[i], d = colsOf(doc), j = i + 1, none = (need: NextNeed) => ({ level: null, value: null, need });
  if (!day?.stage) return null;
  if (day.stage === 4) return none({ code: "full" });
  if (j - day.last > R.waitBars) return none({ code: "waited" });
  if (day.stage === 1) {
    if (j - day.at[0] <= R.boxBars) return none({ code: "young", more: R.boxBars + 1 - (j - day.at[0]) });
    const hi = hiBefore(d, j, R.boxBars), width = hi / loBefore(d, j, R.boxBars) - 1;
    return width <= R.boxPct ? { level: hi, value: R.vol2 * mean(d.value, j - R.volAvg, j - 1), need: { code: "tight", width } } : none({ code: "wide", width });
  }
  if (day.stage === 2) return { level: hiBefore(d, j, R.breakBars), value: null, need: { code: "break" } };
  const top = d.h[day.peak], k = j - day.peak, depth = 1 - most(d.l, Math.min, day.peak, i) / top;
  if (depth > R.backMax || k > R.backBarsMax) return none({ code: "spoiled" });
  if (depth < R.backMin) return none({ code: "shallow", depth });
  return k < R.backBarsMin ? none({ code: "short", bars: k - 1, more: R.backBarsMin - k }) : { level: top, value: null, need: { code: "ready", depth } };
}

/** Khi chưa có bước nào: vì sao, và phiên kế có thể tới bước 1 không. Suy thẳng từ luật, không phải dự báo. */
export type StepGate =
  | { code: "history"; have: number; need: number } | { code: "jump"; date: string } | { code: "thin"; value: number }
  | { code: "strong"; /** Thấp hơn đỉnh một năm bao nhiêu (0,23 = 23%). */ under: number }
  | { code: "wait"; under: number; /** Giá đóng cửa tối thiểu, chưa làm tròn: phải ĐẠT `atLeast` và VƯỢT `above`. */ atLeast: number; above: number; value: number; lowOk: boolean; /** Có phiên đóng cửa dưới TB50 trong 5 phiên qua. */ fresh: boolean };
export function stepGate(doc: StepsDoc, i: number): StepGate | null {
  const R = STEP_RULE, day = doc.days[i], d = colsOf(doc), j = i + 1;
  if (!day || day.stage) return null;
  if (j < R.minBars) return { code: "history", have: j, need: R.minBars };
  const value = mean(d.value, i - R.valueBars + 1, i);
  if (!(value >= R.minValue)) return { code: "thin", value };
  const jump = doc.jumps.filter((x) => x <= i).pop();
  if (jump != null && j - jump < R.jumpBars) return { code: "jump", date: doc.dates[jump] };
  const c = d.c[i], top = hiBefore(d, j, R.highBars), under = 1 - c / top;
  if (c > R.lowPart * top) return { code: "strong", under };
  let fresh = false;
  for (let q = j - R.belowIn; q < j; q++) if (d.c[q] <= mean(d.c, q - R.ma + 1, q)) fresh = true;
  // đóng cửa phiên kế > TB50 của chính nó <=> > trung bình 49 phiên trước
  return { code: "wait", under, atLeast: R.up * c, above: mean(d.c, j - R.ma + 1, i), value: R.vol1 * mean(d.value, j - R.volAvg, i), lowOk: j - lowestAt(d, j, R.lowBars) >= R.lowAge, fresh };
}

/** Một dòng cho danh sách mã (máy chủ, 15:47): null khi mã không ở bước nào. */
export interface StepRow { k: StepNo; /** Phiên đạt bước hiện tại. */ d: string; /** Số phiên đã ở bước này. */ n: number; /** Giá hỏng. */ s: number; c: number; /** Mốc bước kế. */ x: number | null }
export function stepRow(doc: StepsDoc): StepRow | null {
  const i = doc.days.length - 1, day = doc.days[i];
  return day?.stage ? { k: day.stage, d: doc.dates[day.last], n: i - day.last, s: day.stop!, c: doc.bars[i].close, x: nextStep(doc, i)?.level ?? null } : null;
}
/** Sự kiện của phiên i: lên bước (có thể hai bước cùng phiên) hoặc kết thúc. Máy chủ ghi một lần, không sửa. */
export type StepEvent = { d: string; type: "step"; k: number; c: number; s: number } | { d: string; type: "stop" | "time"; k: number; c: number; s: number };
export function stepEvents(doc: StepsDoc, i: number): StepEvent[] {
  const day = doc.days[i], out: StepEvent[] = [];
  if (!day) return out;
  const d = doc.dates[i], c = doc.bars[i].close;
  if (day.ended) { const ch = lastEnded(doc, i)!; out.push({ d, type: day.ended, k: ch.at.length, c, s: ch.stop }); }
  day.at.forEach((x, k) => { if (x === i) out.push({ d, type: "step", k: k + 1, c, s: day.stop! }); });
  return out;
}
