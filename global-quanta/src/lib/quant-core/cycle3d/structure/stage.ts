// @gq/quant-core · Chu kỳ 3D v1.2 — máy trạng thái giai đoạn Weinstein (MA30w) và 11 pha con (ý tưởng sự kiện Wyckoff).
// Mỗi tuần: chấm 11 quy tắc, chọn theo ưu tiên 4 > 2 > 3 > 1; đổi giai đoạn cần quy tắc đúng 2 tuần liền; pha con đổi ngay.
// Chuyển hợp lệ: 1→2, 2→3, 3→4, 4→1, 3→2, 1→4; 4→2 bị chặn (gán 1); bước nhảy khác được ghi cờ.
import type { Bar } from "../../math";
import type { Cycle3dParams } from "./params";
import { confirmQuadrants } from "./quadrant";
import { daysBetween, finite } from "./series";
import type { DailySeries, RuleCheck, RuleEval, Stage, StageRow, SubPhase, WeekRow } from "./types";

type Ctx = { w: WeekRow[]; t: number; prev: Stage; prevSub: SubPhase | null; bars: Bar[]; daily: DailySeries; p: Cycle3dParams };

const SUB_STAGE: Record<SubPhase, 1 | 2 | 3 | 4> = { "1A": 1, "1B": 1, "1C": 1, "2A": 2, "2B": 2, "2C": 2, "3A": 3, "3B": 3, "4A": 4, "4B": 4, "4C": 4 };
const PRIORITY: Record<1 | 2 | 3 | 4, number> = { 4: 0, 2: 1, 3: 2, 1: 3 };
const ALLOWED = new Set(["1>2", "2>3", "3>4", "4>1", "3>2", "1>4"]);

/** Một điều kiện; `null` = không đánh giá được (thiếu RS…) — bị bỏ khỏi cả tử và mẫu. */
const chk = (name: string, v: boolean | null): RuleCheck | null => (v === null ? null : { name, ok: v });
const nz = (x: number): boolean | null => (Number.isFinite(x) ? true : null);

function rule(sub: SubPhase, list: (RuleCheck | null)[]): RuleEval {
  const checks = list.filter((c): c is RuleCheck => c !== null);
  const hits = checks.filter((c) => c.ok).length;
  return { sub, stage: SUB_STAGE[sub], ok: checks.length > 0 && hits === checks.length, confidence: checks.length ? hits / checks.length : 0, checks };
}

// ---------------------------------------------------------------------------------------------------- hàm phụ theo tuần
const win = (w: WeekRow[], t: number, n: number) => w.slice(Math.max(0, t - n + 1), t + 1);
const maxHigh = (ws: WeekRow[]) => Math.max(...ws.map((x) => x.high));
const minLow = (ws: WeekRow[]) => Math.min(...ws.map((x) => x.low));
/** Số lần giá đóng cửa đổi phía so với MA30w trong n tuần gần nhất. */
export function crossCount(w: WeekRow[], t: number, n: number): number {
  let c = 0, side = 0;
  for (const x of win(w, t, n + 1)) {
    if (!finite(x.close, x.ma30w)) continue;
    const s = Math.sign(x.close - x.ma30w);
    if (s !== 0 && side !== 0 && s !== side) c++;
    if (s !== 0) side = s;
  }
  return c;
}
/** arr giảm (dir=-1) hoặc tăng (dir=+1) nghiêm ngặt k tuần liền tính tới t. */
export function monotone(w: WeekRow[], t: number, k: number, key: "s30" | "rs", dir: 1 | -1): boolean | null {
  if (t - k < 0) return null;
  for (let j = t - k + 1; j <= t; j++) {
    const a = w[j - 1][key], b = w[j][key];
    if (!finite(a, b)) return null;
    if (!(dir > 0 ? b > a : b < a)) return false;
  }
  return true;
}
const rangePct = (ws: WeekRow[]) => { const h = maxHigh(ws), l = minLow(ws); return h > 0 ? (h - l) / h : NaN; };

/** Spring theo ngày: trong `look` phiên gần nhất có phiên thủng đáy nền rồi đóng cửa lại trong nền ≤ 3 phiên. */
export function springAt(bars: Bar[], d: number, look = 10, baseDays = 40): boolean {
  if (d - look - baseDays < 0) return false;
  let baseLow = Infinity;
  for (let j = d - look - baseDays + 1; j <= d - look; j++) baseLow = Math.min(baseLow, bars[j].low);
  for (let j = d - look + 1; j <= d; j++) {
    if (bars[j].low >= baseLow) continue;
    for (let k = j; k <= Math.min(d, j + 3); k++) if (bars[k].close > baseLow) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------------------------------- 11 quy tắc
export function evaluateRules(c: Ctx): RuleEval[] {
  const { w, t, prev, prevSub, p } = c, x = w[t];
  const C = x.close, s30 = x.s30, rs = x.rs, rsOk = Number.isFinite(rs);
  const prior13 = win(w, t - 1, 13), last8 = win(w, t, 8), last4 = win(w, t, 4);
  const rsRising = t >= 4 && rsOk && Number.isFinite(w[t - 4].rs) ? rs > w[t - 4].rs : null;

  // 1A Dừng giảm: trước là 4; phiên VR ≥ 3 ở đáy mới rồi hồi ≥ 2 ATR; S30 > −0,5
  const climaxWk = last4.find((q) => q.vrMaxDay >= 3 && q.low <= minLow(win(w, q.i, 13)));
  const atrD = c.daily.atr14[x.dayIndex];
  const r1A = rule("1A", [
    chk("trước là giai đoạn 4", prev === 4 || (prev === 1 && prevSub === "1A")),
    chk("phiên VR ≥ 3 ở đáy mới (4 tuần)", !!climaxWk),
    chk("hồi ≥ 2 ATR từ đáy cao trào", climaxWk ? C - climaxWk.low >= 2 * atrD : false),
    chk("S30 > −0,5", nz(s30) && s30 > -p.slopeUp),
  ]);
  // 1B Xây nền: biên độ ≤ 25% ≥ 8 tuần; |S30| ≤ 0,5; cắt MA30w ≥ 2 lần; KL trung bình giảm dần
  const volNow = last4.reduce((s, q) => s + q.volume, 0) / last4.length;
  const volBefore = win(w, t - 4, 8);
  const volPrev = volBefore.length ? volBefore.reduce((s, q) => s + q.volume, 0) / volBefore.length : NaN;
  const after4 = prev === 4 || prev === 1;
  const r1B = rule("1B", [
    chk("trước là giai đoạn 4 hoặc 1", after4),
    chk("biên độ 8 tuần ≤ 25%", t >= 7 ? rangePct(last8) <= 0.25 : false),
    chk("|S30| ≤ 0,5", nz(s30) && Math.abs(s30) <= p.slopeUp),
    chk("cắt MA30w ≥ 2 lần (13 tuần)", crossCount(w, t, 13) >= 2),
    chk("KL trung bình giảm", Number.isFinite(volPrev) ? volNow < volPrev : null),
  ]);
  // 1C Kiểm định cuối: spring hoặc đáy cao dần với VR < 0,7; RS tăng
  const baseLow = t >= 12 ? minLow(w.slice(t - 12, t - 3)) : NaN;
  const higherLow = Number.isFinite(baseLow) && minLow(last4) > baseLow && x.vrW < 0.7;
  const r1C = rule("1C", [
    chk("trước là giai đoạn 4 hoặc 1", after4),
    chk("spring hoặc đáy cao dần với VR < 0,7", springAt(c.bars, x.dayIndex) || higherLow),
    chk("RS tăng (4 tuần)", rsRising),
    chk("vẫn trong vùng nền (13 tuần ≤ 35%)", t >= 12 ? rangePct(win(w, t, 13)) <= 0.35 : false),
    chk("C quanh/ trên MA30w hoặc S30 > −0,5", nz(s30) && s30 > -p.slopeUp),
  ]);
  // 2A Khởi đầu tăng: tuần đóng trên đỉnh nền với VR tuần ≥ 2 trong 13 tuần; C > MA30w; S30 > 0; RS > 0
  let breakout = false;
  for (let b = Math.max(9, t - 12); b <= t; b++) {
    const box = w.slice(b - 8, b);
    if (rangePct(box) <= p.zoneMaxDepth && w[b].close > maxHigh(box) && w[b].vrW >= 2) { breakout = true; break; }
  }
  const r2A = rule("2A", [
    chk("phá đỉnh nền với VR tuần ≥ 2 (≤ 13 tuần)", breakout),
    chk("C > MA30w", nz(x.ma30w) && C > x.ma30w),
    chk("S30 > 0", nz(s30) && s30 > 0),
    chk("RS > 0", rsOk ? rs > 0 : null),
  ]);
  // 2B Trưởng thành: đủ 7 điều kiện giá Trend Template; S30 > 0,5; RS > 0
  const r2B = rule("2B", [
    chk("Trend Template 7/7", nz(x.tt) && x.tt >= 7),
    chk("S30 > 0,5", nz(s30) && s30 > p.slopeUp),
    chk("RS > 0", rsOk ? rs > 0 : null),
  ]);
  // 2C Muộn: vẫn giai đoạn 2; C > 25% trên MA30w hoặc > 4 ATR tuần; S30 giảm 3 tuần
  const r2C = rule("2C", [
    chk("đang giai đoạn 2", prev === 2),
    chk("C > MA30w + 25% hoặc + 4 ATR tuần", finite(x.ma30w, x.atr14w) && (C > 1.25 * x.ma30w || C - x.ma30w > 4 * x.atr14w)),
    chk("S30 giảm 3 tuần liền", monotone(w, t, 3, "s30", -1)),
  ]);
  // 3A Đầu phân phối: trước là 2; C dưới MA10w; S30 < 0,5 và giảm; có phiên VR ≥ 2 mà giá tăng < 1%
  const churn = last4.some((q) => q.vrMaxDay >= 2 && q.vrMaxDayRet < 0.01);
  const r3A = rule("3A", [
    chk("trước là giai đoạn 2 hoặc 3", prev === 2 || prev === 3),
    chk("C < MA10w", nz(x.ma10w) && C < x.ma10w),
    chk("S30 < 0,5 và giảm", t >= 1 && finite(s30, w[t - 1].s30) ? s30 < p.slopeUp && s30 < w[t - 1].s30 : null),
    chk("phiên VR ≥ 2 mà giá tăng < 1%", churn),
  ]);
  // 3B Cuối phân phối: cắt MA30w ≥ 2 lần/10 tuần; RS giảm 4 tuần; upthrust/UTAD
  let upthrust = false;
  for (let b = Math.max(13, t - 7); b <= t; b++) {
    const ref = maxHigh(w.slice(b - 13, b));
    if (w[b].high > ref && w[b].close < ref) { upthrust = true; break; }
  }
  const r3B = rule("3B", [
    chk("trước là giai đoạn 2 hoặc 3", prev === 2 || prev === 3),
    chk("cắt MA30w ≥ 2 lần trong 10 tuần", crossCount(w, t, 10) >= 2),
    chk("RS giảm 4 tuần liền", monotone(w, t, 4, "rs", -1)),
    chk("upthrust / UTAD (8 tuần)", upthrust),
  ]);
  // 4A Khởi đầu giảm: đóng dưới đáy vùng đỉnh; C < MA30w; S30 < 0; RS < 0
  const r4A = rule("4A", [
    chk("đóng dưới đáy vùng 13 tuần trước", prior13.length >= 8 && C < minLow(prior13)),
    chk("C < MA30w", nz(x.ma30w) && C < x.ma30w),
    chk("S30 < 0", nz(s30) && s30 < 0),
    chk("RS < 0", rsOk ? rs < 0 : null),
  ]);
  // 4B Giảm trưởng thành: C < MA10w < MA30w; S30 < −0,5; MA50 < MA150 < MA200
  const r4B = rule("4B", [
    chk("C < MA10w < MA30w", finite(x.ma10w, x.ma30w) && C < x.ma10w && x.ma10w < x.ma30w),
    chk("S30 < −0,5", nz(s30) && s30 < -p.slopeUp),
    chk("MA50 < MA150 < MA200", finite(x.ma50, x.ma150, x.ma200) && x.ma50 < x.ma150 && x.ma150 < x.ma200),
  ]);
  // 4C Kiệt sức: C > 25% dưới MA30w; S30 bớt âm 3 tuần; có VR ≥ 3
  const r4C = rule("4C", [
    chk("C < MA30w − 25%", nz(x.ma30w) && C < 0.75 * x.ma30w),
    chk("S30 âm nhưng bớt âm 3 tuần", nz(s30) ? s30 < 0 && monotone(w, t, 3, "s30", 1) === true : null),
    chk("phiên VR ≥ 3 (2 tuần)", win(w, t, 2).some((q) => q.vrMaxDay >= 3)),
  ]);
  return [r1A, r1B, r1C, r2A, r2B, r2C, r3A, r3B, r4A, r4B, r4C];
}

/** Chọn ứng viên: quy tắc khớp đủ theo ưu tiên 4 > 2 > 3 > 1 (trong cùng giai đoạn: độ tin cao nhất). Không khớp => Weinstein lõi. */
export function pickCandidate(evals: RuleEval[], x: WeekRow, prev: Stage): { stage: 1 | 2 | 3 | 4; best: RuleEval | null; fallback: boolean } {
  const ok = evals.filter((e) => e.ok).sort((a, b) => PRIORITY[a.stage] - PRIORITY[b.stage] || b.confidence - a.confidence);
  if (ok.length) return { stage: ok[0].stage, best: ok[0], fallback: false };
  let stage: 1 | 2 | 3 | 4;
  if (finite(x.ma30w, x.s30) && x.close > x.ma30w && x.s30 > 0) stage = 2;
  else if (finite(x.ma30w, x.s30) && x.close < x.ma30w && x.s30 < 0) stage = 4;
  else stage = prev === 2 || prev === 3 ? 3 : 1;
  return { stage, best: bestOf(evals, stage), fallback: true };
}

const bestOf = (evals: RuleEval[], stage: 1 | 2 | 3 | 4): RuleEval | null =>
  evals.filter((e) => e.stage === stage).sort((a, b) => b.confidence - a.confidence)[0] ?? null;

export interface StageOptions { asOf?: string; delisted?: boolean }

/** Chạy máy trạng thái trên toàn bộ tuần. Kết quả tại tuần t chỉ dùng dữ liệu ≤ t. */
export function runStages(w: WeekRow[], bars: Bar[], daily: DailySeries, p: Cycle3dParams, opt: StageOptions = {}): { rows: StageRow[]; evals: RuleEval[][] } {
  const rows: StageRow[] = [], allEvals: RuleEval[][] = [];
  const q = confirmQuadrants(w.map((x) => x.y), w.map((x) => x.z), p);
  let cur: Stage = 0, sub: SubPhase | null = null, cand: Stage = 0, run = 0;
  for (let t = 0; t < w.length; t++) {
    const x = w[t];
    const warm = x.dayIndex + 1 >= p.warmupDays && t + 1 >= p.warmupWeeks && finite(x.ma30w, x.s30);
    if (!warm) {
      rows.push({ i: t, date: x.date, stage: 0, candidate: 0, sub: null, confidence: 0, flags: ["warmup"], quadrant: q.confirmed[t], quadrantRaw: q.raw[t] });
      allEvals.push([]);
      continue;
    }
    const evals = evaluateRules({ w, t, prev: cur, prevSub: sub, bars, daily, p });
    allEvals.push(evals);
    const pick = pickCandidate(evals, x, cur);
    const flags: string[] = pick.fallback ? ["fallback"] : [];
    if (cur === 0) { cur = pick.stage; cand = 0; run = 0; }
    else if (pick.stage === cur) { cand = 0; run = 0; }
    else {
      if (pick.stage === cand) run++; else { cand = pick.stage; run = 1; }
      if (run >= p.confirmWeeks) {
        let next: Stage = pick.stage;
        const key = `${cur}>${next}`;
        if (cur === 4 && next === 2) { flags.push("blocked:4→2"); next = 1; }
        else if (!ALLOWED.has(key)) flags.push(`jump:${cur}→${next}`);
        cur = next; cand = 0; run = 0;
      }
    }
    const st = cur as 1 | 2 | 3 | 4;
    // không quy tắc nào khớp đủ mà pha con cũ cùng giai đoạn => giữ pha con cũ (tránh nhấp nháy giữa các pha con)
    const keep: RuleEval | null = pick.fallback && sub !== null && SUB_STAGE[sub] === st ? evals.find((e) => e.sub === sub) ?? null : null;
    const chosen: RuleEval | null = keep ?? (pick.stage === st && pick.best ? pick.best : bestOf(evals, st));
    sub = chosen ? chosen.sub : null;
    rows.push({ i: t, date: x.date, stage: cur, candidate: pick.stage, sub, confidence: chosen ? chosen.confidence : 0, flags, quadrant: q.confirmed[t], quadrantRaw: q.raw[t] });
  }
  // D: huỷ niêm yết hoặc không có phiên nào trong `suspendDays` phiên (≈ ngày lịch × 7/5) tính tới asOf
  const last = rows[rows.length - 1];
  if (last && bars.length) {
    const gap = opt.asOf ? daysBetween(bars[bars.length - 1].date.slice(0, 10), opt.asOf.slice(0, 10)) : 0;
    if (opt.delisted || gap > (p.suspendDays * 7) / 5) { last.stage = "D"; last.sub = null; last.flags.push(opt.delisted ? "delisted" : "suspended"); }
  }
  return { rows, evals: allEvals };
}
