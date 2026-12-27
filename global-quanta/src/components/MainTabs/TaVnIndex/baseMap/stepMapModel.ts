// Bản đồ bước của bảng Nền giá (T-266): phần tính, thuần. Mọi mốc lấy đúng từ luật steps.ts / engine.ts và chỉ dùng nến tới phiên i.
import { STEP_PART, STEP_RULE, chainAt, type StepsDoc } from "../../../../lib/quant-core/base-map/steps";
import { COST, tickUp } from "../../../../lib/quant-core/base-map/ladderMoney";
import type { BaseMapDoc } from "../../../../lib/quant-core/base-map/types";
import type { Venue } from "../../../../lib/price-action/market";

export interface MapBox { from: number; to: number; lo: number; hi: number; label: string }
export interface MapStep { i: number; /** Giá trị giao dịch so với TB 50 phiên trước. */ times: number | null; box?: MapBox; /** Mức vừa bị vượt. */ level?: number; /** Giá mở cửa phiên sau; chưa có thì giá đóng cửa phiên đạt bước. */ entry: number }
export interface MapBase { from: number; pivot: number; low: number; label: string; since: string; stop: number | null; stage2: boolean }
export interface StepMapModel { from: number; n: number; close: number[]; value: number[]; stop: (number | null)[]; steps: MapStep[]; base: MapBase | null; /** Phiên hỏng (chỉ số trong hình). */ failed: number | null }

const top = (a: readonly number[]) => Math.max(...a), bottom = (a: readonly number[]) => Math.min(...a);

/** Nền đang hình thành (khung Ngày) quy về chỉ số của `doc`; null khi không có hoặc ngoài dữ liệu. */
export function baseOf(base: BaseMapDoc | null, doc: StepsDoc, i: number, round: (p: number) => number): Omit<MapBase, "from"> & { start: number } | null {
  const b = base?.current;
  if (!b || b.kind !== "base" || b.startDate > doc.dates[i]) return null;
  const start = doc.dates.indexOf(b.startDate);
  return start < 0 ? null : { start, pivot: b.pivot, low: b.low, label: b.label, since: b.startDate, stop: base!.stop.now == null ? null : round(base!.stop.now), stage2: base!.stage.now === "S2" };
}

export function buildStepMap(doc: StepsDoc, i: number, venue: Venue | null, base: BaseMapDoc | null, kind: "active" | "failed" | "other" | "index"): StepMapModel {
  // Chỉ số: không có bước, không có bước giá.
  const at = kind === "other" || kind === "index" ? [] : (chainAt(doc, i)?.at.filter((x) => x <= i) ?? []), b = at.length ? null : baseOf(base, doc, i, (p) => (kind === "index" ? p : tickUp(venue, p)));
  const from = Math.max(0, Math.min(i - 149, at.length ? at[0] - 45 : i, b ? b.start - 45 : i)), hi = (a: number, z: number) => top(doc.bars.slice(a, z + 1).map((x) => x.high)), lo = (a: number, z: number) => bottom(doc.bars.slice(a, z + 1).map((x) => x.low)), R = STEP_RULE;
  const steps = at.map((x, k): MapStep => {
    const past = doc.value.slice(x - R.volAvg, x), avg = past.reduce((s, v) => s + v, 0) / past.length, s: MapStep = { i: x - from, times: avg > 0 ? doc.value[x] / avg : null, entry: x + 1 <= i ? doc.bars[x + 1].open : doc.bars[x].close };
    if (k === 1) s.box = { from: x - R.boxBars - from, to: x - 1 - from, lo: lo(x - R.boxBars, x - 1), hi: hi(x - R.boxBars, x - 1), label: "Vùng hẹp" };
    if (k === 2) s.level = hi(x - R.breakBars, x - 1);
    if (k === 3) { const p = doc.days[x - 1].peak; s.level = doc.bars[p].high; s.box = { from: p - from, to: x - 1 - from, lo: lo(p, x - 1), hi: s.level, label: "Nhịp lùi" }; }
    return s;
  });
  return {
    from, n: i - from + 1, close: doc.bars.slice(from, i + 1).map((x) => x.close), value: kind === "index" ? doc.bars.slice(from, i + 1).map((x) => x.volume) : doc.value.slice(from, i + 1),
    stop: doc.days.slice(from, i + 1).map((d, k) => (at.length && from + k >= at[0] && d.stop != null ? tickUp(venue, d.stop) : null)), steps,
    base: b ? { from: b.start - from, pivot: b.pivot, low: b.low, label: b.label, since: b.since, stop: b.stop, stage2: b.stage2 } : null, failed: kind === "failed" ? i - from : null,
  };
}

/** Lãi / lỗ (đồng) nếu theo thang với `amount` đồng dự định và bán hết ở giá `exit`, đã trừ phí. */
export const planResult = (steps: readonly MapStep[], amount: number, exit: number): number => steps.reduce((s, x, k) => s + ((amount * STEP_PART[k]) / 100) * ((exit * (1 - COST.sell)) / (x.entry * (1 + COST.buy)) - 1), 0);
/** Phần trăm số tiền dự định đã vào sau `n` bước. */
export const partIn = (n: number): number => STEP_PART.slice(0, n).reduce((s, p) => s + p, 0);

export interface Placed { x: number; y: number; w: number; h: number }
/** Đặt nhãn các bước: gần điểm nhất mà không che đường giá và không đè nhau. Không còn chỗ thì nhận chỗ che ít nhất. */
export function placeLabels(points: readonly { x: number; y: number }[], price: readonly { x: number; y: number }[], size: { w: number; h: number }, area: { left: number; right: number; top: number }): Placed[] {
  const { w, h } = size, out: Placed[] = [];
  for (const p of points) {
    let best: Placed = { x: Math.max(area.left, Math.min(area.right - w, p.x - w / 2)), y: Math.max(area.top, p.y - h - 22), w, h }, score = Infinity;
    for (const up of [22, 40, 60, 85, 110, 140]) for (const f of [0.6, 0.8, 1.05, 0.3]) {
      const x = Math.max(area.left, Math.min(area.right - w, p.x - w * f)), y = p.y - h - up;
      if (y < area.top) continue;
      const hit = price.filter((q) => q.x > x - 5 && q.x < x + w + 5 && q.y > y - 5 && q.y < y + h + 5).length + 50 * out.filter((r) => x < r.x + r.w + 8 && r.x < x + w + 8 && y < r.y + r.h + 8 && r.y < y + h + 8).length;
      const s = hit * 100 + up + Math.abs(f - 0.6) * 20;
      if (s < score) { score = s; best = { x, y, w, h }; }
    }
    out.push(best);
  }
  return out;
}
/** Vạch giá đẹp trên trục, tối đa 5 vạch. */
export function priceTicks(lo: number, hi: number): number[] {
  const unit = 10 ** Math.floor(Math.log10((hi - lo) / 3)), step = [1, 2, 5, 10].map((m) => m * unit).find((q) => (hi - lo) / q <= 5) ?? unit * 10, out: number[] = [];
  for (let p = Math.ceil(lo / step) * step; p < hi; p += step) out.push(p);
  return out;
}
/** Nhãn trục phải: mức quan trọng đứng trước, vạch thường bị bỏ nếu chen, mức quan trọng thì dời. */
export function spreadAxis<T extends { y: number; rank: number }>(items: readonly T[], gap = 17): T[] {
  const out: T[] = [];
  for (const a of [...items].sort((p, q) => q.rank - p.rank)) {
    let y = a.y;
    for (let k = 0; k < 6; k++) { const near = out.find((o) => Math.abs(o.y - y) < gap); if (!near) break; if (!a.rank) { y = NaN; break; } y = near.y + (a.y >= near.y ? gap + 1 : -gap - 1); }
    if (Number.isFinite(y) && !out.some((o) => Math.abs(o.y - y) < gap)) out.push({ ...a, y });
  }
  return out;
}
