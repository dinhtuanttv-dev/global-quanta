// IH5 (16/12/2026): hình học vẽ Vai đầu vai ngược trên nến thật — hàm THUẦN, ghim theo NGÀY (không theo chỉ số của Gateway).
// Theo mẫu Tech Charts (Kibar): vai trái · đầu · vai phải, đường cổ qua các lần chạm, mức phá vỡ = đường cổ × 1,03, vùng mua +5%,
// dừng lỗ loại 2 (đường cổ) / 3 (LAST FULL DAY) / 4 (PHỦ NHẬN MẪU = đáy vai phải), mục tiêu = chiều cao mẫu.
import type { OhlcvBar } from "../types";
import type { IhsGeometry } from "./ihsTypes";

export interface IhsLevel { key: string; price: number; label: string; tone: "ink" | "up" | "down" | "warn" | "muted"; dash?: string; band?: [number, number] }
export interface IhsSketchModel {
  view: OhlcvBar[];
  cropped: boolean;
  idx: { ls: number | null; pA: number | null; hd: number | null; pB: number | null; rs: number | null; bo: number | null; lfd: number | null };
  touches: number[];
  /** Đường cổ: hai đầu mút trong khung nhìn (chỉ số khung, giá). */
  neck: { i0: number; p0: number; i1: number; p1: number } | null;
  levels: IhsLevel[];
  stages: { n: number; label: string; a: number; b: number }[];
  lo: number;
  hi: number;
  vmax: number;
}

const fmt = (v: number) => Math.round(v).toLocaleString("vi-VN");

export function ihsSketchModel(bars: OhlcvBar[], g: IhsGeometry): IhsSketchModel | null {
  if (bars.length < 30) return null;
  const i0 = bars.findIndex((b) => b.date >= g.leftShoulder.date);
  if (i0 < 0) return null;
  const endDate = g.breakout?.date ?? g.stages[g.stages.length - 1]?.to ?? g.rightShoulder.date;
  const iEnd = bars.findIndex((b) => b.date >= endDate);
  const span = (iEnd < 0 ? bars.length - 1 : iEnd) - i0;
  const from = Math.max(0, i0 - Math.max(10, Math.round(span * 0.2)));
  const to = iEnd < 0 ? bars.length - 1 : Math.min(bars.length - 1, iEnd + Math.max(15, Math.round(span * 0.3)));
  const view = bars.slice(from, to + 1);
  const at = (d: string | null | undefined) => { if (!d) return null; const i = view.findIndex((b) => b.date >= d); return i >= 0 ? i : null; };
  const idx = {
    ls: at(g.leftShoulder.date), pA: at(g.neckA.date), hd: at(g.head.date), pB: at(g.neckB.date), rs: at(g.rightShoulder.date),
    bo: at(g.breakout?.date), lfd: g.stops ? at(g.stops.type3Date) : null,
  };
  // Đường cổ: nội suy theo phiên giữa hai đầu mút đã gửi (from = vai trái, to = phiên phá vỡ / hôm nay), kéo tới hết khung.
  const nf = g.neckline.from, nt = g.neckline.to;
  const a = at(nf.date), b = at(nt.date);
  let neck: IhsSketchModel["neck"] = null;
  if (a != null && b != null && nf.price != null && nt.price != null) {
    const per = b === a ? 0 : (nt.price - nf.price) / (b - a);
    neck = { i0: a, p0: nf.price, i1: view.length - 1, p1: nf.price + per * (view.length - 1 - a) };
  }
  const touches = g.neckline.touches.map((p) => at(p.date)).filter((i): i is number => i != null);
  const pre = g.status === "FORMING" || g.status === "SETUP" || g.status === "WEAK_BREAKOUT";
  const levels: IhsLevel[] = [];
  if (g.trigger != null) levels.push({ key: "trigger", price: g.trigger, label: `${pre ? "Mức phá vỡ dự kiến" : "Mức phá vỡ"} (cổ +3%) ${fmt(g.trigger)}`, tone: "ink", dash: "5 3" });
  if (!pre && g.trigger != null && g.buyZoneTop != null) levels.push({ key: "buyZone", price: g.buyZoneTop, label: "Vùng mua (+5%)", tone: "up", band: [g.trigger, g.buyZoneTop] });
  if (g.target != null) levels.push({ key: "target", price: g.target, label: `Mục tiêu chiều cao ${fmt(g.target)}`, tone: "up", dash: "7 3" });
  if (g.stops) {
    if (g.stops.type3 != null) levels.push({ key: "type3", price: g.stops.type3, label: `${g.stops.type3Fallback ? "Dừng lỗ (đáy vai phải)" : "LAST FULL DAY"} ${fmt(g.stops.type3)}`, tone: "down", dash: "2 3" });
    if (g.stops.type4 != null && Math.abs(g.stops.type4 - (g.stops.type3 ?? -1)) > 1e-9) levels.push({ key: "type4", price: g.stops.type4, label: `Phủ nhận mẫu ${fmt(g.stops.type4)}`, tone: "warn", dash: "1 3" });
  } else if (g.rightShoulder.price != null) {
    levels.push({ key: "type4", price: g.rightShoulder.price, label: `Phủ nhận mẫu ${fmt(g.rightShoulder.price)}`, tone: "warn", dash: "1 3" });
  }
  const stages = g.stages.map((s) => ({ n: s.n, label: s.label, a: at(s.from), b: at(s.to) ?? view.length - 1 })).filter((s): s is { n: number; label: string; a: number; b: number } => s.a != null);
  const prices = [...view.flatMap((x) => [x.high, x.low]), ...levels.flatMap((l) => (l.band ? l.band : [l.price]))].filter(Number.isFinite);
  let lo = Math.min(...prices), hi = Math.max(...prices);
  const pad = (hi - lo) * 0.07; lo -= pad; hi += pad;
  const vmax = Math.max(1, ...view.map((x) => x.volume ?? 0));
  return { view, cropped: to < bars.length - 1, idx, touches, neck, levels, stages, lo, hi, vmax };
}
