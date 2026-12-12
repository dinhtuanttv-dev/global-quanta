// Cổng 1 · TC-2 (mục 2): trung vị số lần đổi pha chính / mã / năm ≤ 8 (P2 gộp P3; nhịp P2↔P3 báo riêng); tỷ lệ pha bị hủy ≤ 25%;
// trung vị độ trễ phát hiện ≤ 3 nến W1 so với nhãn tay Q-07. Chưa có nhãn tay thì phần độ trễ "không kết luận".
import type { Cong0Config } from "../config";
import { countChanges, episodes, type PhaseRun } from "../phase";
import type { Phase } from "../types";

export const TC2 = { maxChangesPerYear: 8, maxCancelled: 0.25, maxLagW: 3 } as const;

export interface HandLabel { ma: string; date: string; phase: Exclude<Phase, "P0"> }
export interface Tc2Input { ma: string; run: PhaseRun; weekDates: readonly string[] }

const median = (xs: number[]) => { if (!xs.length) return NaN; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const mainOf = (p: Phase) => (p === "P3" ? "P2" : p);

/** Độ trễ (số nến W1) từ tuần chứa nhãn tay tới khi máy vào cùng pha chính; null nếu máy không vào trong `maxWait` tuần. */
export function detectionLag(label: HandLabel, run: PhaseRun, weekDates: readonly string[], maxWait = 26): number | null {
  const w0 = weekDates.findIndex((d) => d.slice(0, 10) >= label.date.slice(0, 10));
  if (w0 < 0) return null;
  for (const t of run.transitions) {
    if (t.wIndex < w0) continue;
    if (t.wIndex - w0 > maxWait) break;
    if (mainOf(t.to) === mainOf(label.phase)) return t.wIndex - w0;
  }
  // máy đã ở đúng pha từ trước nhãn tay: độ trễ 0
  const before = run.steps[w0];
  return before && mainOf(before.phase) === mainOf(label.phase) ? 0 : null;
}

export interface Tc2Result {
  changesPerYear: { median: number; perSymbol: Record<string, number>; p2p3PerYear: number };
  cancelled: { ratio: number; n: number };
  lag: { median: number | null; n: number; missed: number } | null;
  verdict: "DAT" | "KHONG_DAT" | "KHONG_KET_LUAN";
  reasons: string[];
}

export function runTc2(items: readonly Tc2Input[], cfg: Cong0Config, labels: readonly HandLabel[] = []): Tc2Result {
  const perSymbol: Record<string, number> = {};
  const p2p3: number[] = [];
  let canc = 0, eps = 0;
  for (const it of items) {
    const years = it.weekDates.length / 52.1775;
    if (years <= 0) continue;
    const c = countChanges(it.run);
    perSymbol[it.ma] = c.main / years;
    p2p3.push(c.p2p3 / years);
    const ep = episodes(it.run, cfg).filter((e) => e.endW !== null);
    eps += ep.length; canc += ep.filter((e) => e.cancelled).length;
  }
  const med = median(Object.values(perSymbol));
  const ratio = eps ? canc / eps : NaN;
  const reasons: string[] = [];
  if (!(med <= TC2.maxChangesPerYear)) reasons.push(`trung vị ${med.toFixed(2)} lần đổi pha chính / năm > 8`);
  if (!(ratio <= TC2.maxCancelled)) reasons.push(`tỷ lệ pha bị hủy ${(ratio * 100).toFixed(1)}% > 25%`);
  let lag: Tc2Result["lag"] = null;
  if (labels.length) {
    const lags: number[] = [];
    let missed = 0;
    for (const l of labels) {
      const it = items.find((x) => x.ma === l.ma);
      if (!it) { missed++; continue; }
      const v = detectionLag(l, it.run, it.weekDates);
      if (v === null) missed++; else lags.push(v);
    }
    lag = { median: lags.length ? median(lags) : null, n: lags.length, missed };
    if (!(lag.median !== null && lag.median <= TC2.maxLagW)) reasons.push("trung vị độ trễ phát hiện > 3 nến W1");
  }
  const verdict = reasons.length ? "KHONG_DAT" : labels.length ? "DAT" : "KHONG_KET_LUAN";
  if (!labels.length) reasons.push("chưa có nhãn tay Q-07 nên chưa đo được độ trễ");
  return { changesPerYear: { median: med, perSymbol, p2p3PerYear: median(p2p3) }, cancelled: { ratio, n: eps }, lag, verdict, reasons };
}
