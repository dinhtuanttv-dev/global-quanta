// Wyckoff Pro · WP0: chấm một engine Wyckoff (bất kỳ) so với bộ nhãn chuẩn (docs/wyckoff-pro/02 §4).
//   Engine được chạy TIẾN THEO THỜI GIAN (walk-forward, mỗi bước chỉ thấy nến ≤ ngày đó) -> chuỗi "bước" + các sự kiện
//   đã được xác nhận tại thời điểm đó. Thước đo:
//     W1 độ đúng pha A–E theo từng bước (gold có cấu trúc);   W2 dương tính giả (gold không có cấu trúc mà engine báo đang hoạt động);
//     W3 RANGE CŨ (engine báo cấu trúc kết thúc TRƯỚC khi cấu trúc gold hiện tại bắt đầu — lỗi L1);
//     W4 đúng hướng từ Phase C trở đi;   W5 độ trùng range (thời gian × giá);   W6 F1 sự kiện theo nhóm, sai lệch ± tol nến;
//     W7 tỉ lệ vẽ lại (sự kiện đã xác nhận biến mất / đổi ngày khi thêm nến) — engine cung cấp.
import { EVENT_GROUP, phaseAt, sideOf, type GoldFrame, type GoldStructure, type WyPhase, type WySide, type WyEventType } from "./gold";

export interface PredRange { start: string; end: string; support: number; resistance: number }
export interface PredStep { date: string; active: boolean; phase: WyPhase | null; side: WySide; range: PredRange | null }
/** group: nhóm sự kiện theo EVENT_GROUP (adapter của engine tự quy đổi tên). */
export interface PredEvent { group: string; date: string }
export interface Prediction { steps: PredStep[]; events: PredEvent[]; repaint?: { checked: number; changed: number } }

export interface FrameScore {
  steps: number;
  goldSteps: number;
  /** W1 */ phaseAcc: number | null;
  /** W1 theo từng pha (độ phủ đúng). */ phaseAccBy: Partial<Record<WyPhase, number | null>>;
  /** W2 */ falseActive: number | null;
  /** W3 */ staleRange: number | null;
  /** W4 (mô tả từ 04/12/2026): bước chưa chốt hướng tính là sai. */ sideAcc: number | null;
  /** Số bước nhãn chuẩn ở C/D/E có phía; số bước engine đã chốt hướng trong đó. */ sideN?: number; sideCommittedN?: number;
  /** W4a (cổng, tệp 07 sửa 04/12/2026): đúng hướng trong số bước engine ĐÃ chốt hướng. */ sideCommitted?: number | null;
  /** W4b (cổng): độ phủ = bước engine đã chốt hướng / bước nhãn chuẩn ở C/D/E có phía. */ sideCoverage?: number | null;
  /** W5 (hồi cứu): mỗi cấu trúc gold so với range dự báo trùng nhiều nhất, dùng biên CUỐI của gold. */ rangeIoU: number | null;
  /** W5s (mô tả, 04/12/2026): theo từng bước gold có cấu trúc, độ trùng GIÁ giữa biên cuối gold và range engine đang báo (0 nếu engine không báo). */
  rangeIoUStep?: number | null;
  /** W5k (mô tả, 04/12/2026): như W5s nhưng dùng biên gold ĐÃ BIẾT tới ngày đó (knownBoundsAt) — không phạt engine vì biên mở rộng về sau (UA / ST-B). */
  rangeIoUKnown?: number | null;
  /** W6 */ eventF1: number | null; eventBy: Record<string, { tp: number; fp: number; fn: number }>;
  /** W7 */ repaint: number | null;
}

/** Nến tối thiểu cho biên known-at. */
export interface HLBar { date: string; high: number; low: number }

/**
 * Biên gold ĐÃ BIẾT tại nến `i` (04/12/2026, T-005 §4): biên cuối (support/resistance) có thể chỉ được xác lập ở UA / ST-B nhiều tháng
 * sau Phase A. Tại nến i, biên đã biết = cực trị chạy từ nến đầu cấu trúc tới i, kẹp trong biên cuối:
 *   support_i = max(support, min low[start..i]),  resistance_i = min(resistance, max high[start..i]).
 * Râu climax / Spring / UTAD vượt biên cuối bị kẹp lại, nên không làm rộng biên. Trả về hàm theo chỉ số nến.
 */
export function knownBoundsFn(g: Pick<GoldStructure, "start" | "support" | "resistance">, bars: HLBar[]): (i: number) => { support: number; resistance: number } | null {
  const i0 = bars.findIndex((b) => b.date >= g.start);
  if (i0 < 0) return () => null;
  const lo: number[] = [], hi: number[] = [];
  let mn = Infinity, mx = -Infinity;
  for (let i = i0; i < bars.length; i++) { mn = Math.min(mn, bars[i].low); mx = Math.max(mx, bars[i].high); lo.push(mn); hi.push(mx); }
  return (i: number) => {
    if (i < i0) return null;
    const k = i - i0;
    const support = Math.max(g.support, lo[k]), resistance = Math.min(g.resistance, hi[k]);
    return resistance > support ? { support, resistance } : { support: g.support, resistance: g.resistance };
  };
}

/** exact = true: không làm tròn từng khung (WY-r2, T-030). Mặc định làm tròn 3 chữ số như WY-r1 / G3. */
const r3 = (x: number, exact?: boolean) => (exact ? x : Math.round(x * 1000) / 1000);
const ratioX = (a: number, b: number, exact?: boolean) => (b > 0 ? r3(a / b, exact) : null);

function goldStructureAt(f: GoldFrame, d: string): GoldStructure | null {
  for (const s of f.structures) if (d >= s.start && (s.end == null || d <= s.end)) return s;
  return null;
}

/** Độ trùng 1 chiều [a0,a1] ∩ [b0,b1] / hợp. */
function iou1(a0: number, a1: number, b0: number, b1: number) {
  const inter = Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
  const uni = Math.max(a1, b1) - Math.min(a0, b0);
  return uni > 0 ? inter / uni : 0;
}

/**
 * Chấm một khung. `dates` = các ngày nến của khung (để quy đổi sai lệch ngày ra số nến), `from`..`until` giới hạn đoạn chấm
 * (VD chỉ ngoài mẫu). tol = sai lệch cho phép khi khớp sự kiện (nến).
 */
export function scoreFrame(gold: GoldFrame, pred: Prediction, dates: string[], opts: { from?: string; until?: string; tol?: number; bars?: HLBar[]; exact?: boolean } = {}): FrameScore {
  const ratio = (a: number, b: number) => ratioX(a, b, opts.exact);
  const from = opts.from ?? gold.from;
  const until = opts.until ?? "9999-12-31";
  const tol = opts.tol ?? (gold.tf === "W" ? 1 : 3);
  const idx = new Map(dates.map((d, i) => [d, i] as const));
  const inWin = (d: string) => d >= from && d <= until;
  const steps = pred.steps.filter((s) => inWin(s.date));

  let gSteps = 0, phaseOk = 0, noneSteps = 0, falseAct = 0, stale = 0, sideN = 0, sideOk = 0, commN = 0;
  let iouStep = 0, iouKnown = 0;
  const kb = new Map<string, ReturnType<typeof knownBoundsFn>>();
  const barIdx = opts.bars ? new Map(opts.bars.map((b, i) => [b.date, i] as const)) : null;
  const byN: Partial<Record<WyPhase, number>> = {}, byOk: Partial<Record<WyPhase, number>> = {};
  for (const st of steps) {
    const g = goldStructureAt(gold, st.date);
    const gp = g ? phaseAt(g, st.date) : null;
    if (!g || !gp) {
      noneSteps++;
      if (st.active) falseAct++;
      continue;
    }
    gSteps++;
    byN[gp] = (byN[gp] ?? 0) + 1;
    if (st.active && st.phase === gp) { phaseOk++; byOk[gp] = (byOk[gp] ?? 0) + 1; }
    if (st.active && st.range && st.range.end < g.start) stale++;
    if (st.active && st.range) {
      iouStep += iou1(g.support, g.resistance, st.range.support, st.range.resistance);
      if (opts.bars && barIdx) {
        if (!kb.has(g.id)) kb.set(g.id, knownBoundsFn(g, opts.bars));
        const k = kb.get(g.id)!(barIdx.get(st.date) ?? -1) ?? { support: g.support, resistance: g.resistance };
        iouKnown += iou1(k.support, k.resistance, st.range.support, st.range.resistance);
      }
    }
    if (gp === "C" || gp === "D" || gp === "E") {
      const gs = sideOf(g.kind);
      if (gs) { sideN++; if (st.active && st.side === gs) sideOk++; if (st.active && st.side) commN++; }
    }
  }
  const phaseAccBy: FrameScore["phaseAccBy"] = {};
  for (const p of Object.keys(byN) as WyPhase[]) phaseAccBy[p] = ratio(byOk[p] ?? 0, byN[p]!);

  // W5: mỗi cấu trúc gold (trong cửa sổ) lấy range dự báo trùng nhiều nhất (thời gian theo chỉ số nến × giá).
  const goldIn = gold.structures.filter((s) => (s.end ?? "9999-12-31") >= from && s.start <= until);
  const preds = new Map<string, PredRange>();
  for (const st of steps) if (st.active && st.range) preds.set(`${st.range.start}|${st.range.support}|${st.range.resistance}`, st.range);
  const last = dates.length - 1;
  const ix = (d: string | null) => (d == null ? last : idx.get(d) ?? last);
  const ious = goldIn.map((g) => {
    let best = 0;
    for (const p of preds.values()) {
      const t = iou1(ix(g.start), ix(g.end) + 1, ix(p.start), ix(p.end) + 1);
      if (t > 0) best = Math.max(best, t * iou1(g.support, g.resistance, p.support, p.resistance));
    }
    return best;
  });

  // W6: khớp tham lam theo nhóm, mỗi sự kiện gold khớp tối đa một sự kiện dự báo trong ± tol nến.
  const gEv = goldIn.flatMap((s) => s.events).filter((e) => inWin(e.date)).map((e) => ({ group: EVENT_GROUP[e.type as WyEventType], i: idx.get(e.date) ?? -1 })).filter((e) => e.i >= 0);
  const pEv = pred.events.filter((e) => inWin(e.date)).map((e) => ({ group: e.group, i: idx.get(e.date) ?? -1 })).filter((e) => e.i >= 0);
  const eventBy: FrameScore["eventBy"] = {};
  const groups = new Set([...gEv.map((e) => e.group), ...pEv.map((e) => e.group)]);
  let tp = 0, fp = 0, fn = 0;
  for (const g of groups) {
    const gs = gEv.filter((e) => e.group === g).map((e) => e.i).sort((a, b) => a - b);
    const ps = pEv.filter((e) => e.group === g).map((e) => e.i).sort((a, b) => a - b);
    const used = new Set<number>();
    let t = 0;
    for (const gi of gs) {
      let bestK = -1;
      for (let k = 0; k < ps.length; k++) if (!used.has(k) && Math.abs(ps[k] - gi) <= tol && (bestK < 0 || Math.abs(ps[k] - gi) < Math.abs(ps[bestK] - gi))) bestK = k;
      if (bestK >= 0) { used.add(bestK); t++; }
    }
    eventBy[g] = { tp: t, fp: ps.length - t, fn: gs.length - t };
    tp += t; fp += ps.length - t; fn += gs.length - t;
  }
  const f1 = tp + fp + fn > 0 ? r3((2 * tp) / (2 * tp + fp + fn), opts.exact) : null;

  return {
    steps: steps.length, goldSteps: gSteps,
    phaseAcc: ratio(phaseOk, gSteps), phaseAccBy,
    falseActive: ratio(falseAct, noneSteps),
    staleRange: ratio(stale, gSteps),
    sideAcc: ratio(sideOk, sideN),
    sideN, sideCommittedN: commN, sideCommitted: ratio(sideOk, commN), sideCoverage: ratio(commN, sideN),
    rangeIoU: ious.length ? r3(ious.reduce((a, b) => a + b, 0) / ious.length, opts.exact) : null,
    rangeIoUStep: ratio(iouStep, gSteps),
    rangeIoUKnown: opts.bars ? ratio(iouKnown, gSteps) : null,
    eventF1: f1, eventBy,
    repaint: pred.repaint ? ratio(pred.repaint.changed, pred.repaint.checked) : null,
  };
}

/** Gộp nhiều khung (trung bình có trọng số theo số bước / số mẫu của từng thước đo). */
/** round = false: không làm tròn (dùng khi so ngưỡng — T-008). Mặc định làm tròn 3 chữ số như WY-r1. */
export function poolScores(xs: FrameScore[], round = true): Omit<FrameScore, "phaseAccBy" | "eventBy"> & { frames: number } {
  const w = (get: (x: FrameScore) => number | null, weight: (x: FrameScore) => number) => {
    let s = 0, n = 0;
    for (const x of xs) { const v = get(x); const k = weight(x); if (v != null && k > 0) { s += v * k; n += k; } }
    return n ? (round ? Math.round((s / n) * 1000) / 1000 : s / n) : null;
  };
  const evTot = (x: FrameScore) => Object.values(x.eventBy).reduce((a, e) => a + e.tp + e.fp + e.fn, 0);
  return {
    frames: xs.length,
    steps: xs.reduce((a, x) => a + x.steps, 0), goldSteps: xs.reduce((a, x) => a + x.goldSteps, 0),
    phaseAcc: w((x) => x.phaseAcc, (x) => x.goldSteps),
    falseActive: w((x) => x.falseActive, (x) => x.steps - x.goldSteps),
    staleRange: w((x) => x.staleRange, (x) => x.goldSteps),
    sideAcc: w((x) => x.sideAcc, (x) => x.goldSteps),
    sideN: xs.reduce((a, x) => a + (x.sideN ?? 0), 0), sideCommittedN: xs.reduce((a, x) => a + (x.sideCommittedN ?? 0), 0),
    sideCommitted: w((x) => x.sideCommitted ?? null, (x) => x.sideCommittedN ?? 0),
    sideCoverage: w((x) => x.sideCoverage ?? null, (x) => x.sideN ?? 0),
    rangeIoU: w((x) => x.rangeIoU, () => 1),
    rangeIoUStep: w((x) => x.rangeIoUStep ?? null, (x) => x.goldSteps),
    rangeIoUKnown: w((x) => x.rangeIoUKnown ?? null, (x) => x.goldSteps),
    eventF1: w((x) => x.eventF1, evTot),
    repaint: w((x) => x.repaint, () => 1),
  };
}
