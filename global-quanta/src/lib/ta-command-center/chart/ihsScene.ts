// IHS (16/12/2026): "Vẽ lên chart" của Vai đầu vai ngược (ihs-1.0.0, Tech Charts / Kibar) từ Smart Note = ĐÚNG các lớp của hình ở
// bảng bộ lọc (IhsSketch): 3 giai đoạn (vai trái · đầu · vai phải), đường zigzag qua 5 điểm mẫu, đường cổ qua các lần chạm (kéo tới
// nến cuối), chiều cao đầu → cổ, mức phá vỡ = cổ × 1,03, vùng mua +5%, dừng lỗ LAST FULL DAY (loại 3), phủ nhận mẫu (đáy vai phải,
// loại 4), mục tiêu = chiều cao (mũi tên chiếu từ phiên phá vỡ), phiên phá vỡ (vòng + vạch + KL ×).
// Toạ độ miền, ghim theo NGÀY nến. Hàm thuần; chỉ mô tả (IHS-r1 KHÔNG ĐẠT — docs/ihs/06).
import type { IhsGeometry } from "../ihs/ihsTypes";
import { GQ_COLORS, LABEL_PRIORITY, rgba, type SceneItem } from "./scene";

const fmt = (v: number) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString("vi-VN") : v.toLocaleString("vi-VN", { maximumFractionDigits: 2 }));
const STAGE = ["", "#6ee7b7", "#c4b5fd", "#7dd3fc"];
const NECK = "#fbbf24", INK = "#e2e8f0", ZIG = "#38bdf8", DOWN = "#f43f5e";
const PRE = new Set(["FORMING", "SETUP", "WEAK_BREAKOUT"]);

/** Giá đường cổ tại một ngày nến của chart (nội suy theo PHIÊN giữa hai đầu mút đã gửi). null nếu đầu mút không có trên chart. */
export function ihsNeckAt(g: IhsGeometry, chartDates: readonly string[], date: string): number | null {
  const a = chartDates.indexOf(g.neckline.from.date), b = chartDates.indexOf(g.neckline.to.date), k = chartDates.indexOf(date);
  const pa = g.neckline.from.price, pb = g.neckline.to.price;
  if (a < 0 || b < 0 || k < 0 || pa == null || pb == null) return null;
  return b === a ? pa : pa + ((pb - pa) * (k - a)) / (b - a);
}

export function ihsSceneItems(g: IhsGeometry, chartDates: readonly string[]): SceneItem[] {
  const out: SceneItem[] = [];
  if (!chartDates.length) return out;
  const idx = new Set(chartDates);
  const has = (d: string | null | undefined): d is string => !!d && idx.has(d);
  const pr = LABEL_PRIORITY.user, pre = PRE.has(g.status), lastDate = chartDates[chartDates.length - 1];

  // 3 giai đoạn
  for (const s of g.stages) if (has(s.from) && has(s.to)) out.push({ kind: "band", t1: s.from, t2: s.to, fill: rgba(STAGE[s.n] ?? INK, 0.05) });
  // đường zigzag qua 5 điểm mẫu (+ phá vỡ)
  const named: [string, { date: string; price: number | null }][] = [
    ["Vai trái", g.leftShoulder], ["Đỉnh cổ", g.neckA], ["Đầu", g.head], ["Đỉnh cổ", g.neckB], [pre ? "Vai phải (hiện tại)" : "Vai phải", g.rightShoulder],
  ];
  if (g.breakout) named.push(["Phá vỡ", { date: g.breakout.date, price: g.breakout.close }]);
  const zig = named.filter(([, p]) => has(p.date) && p.price != null).map(([, p]) => ({ t: p.date, price: p.price as number }));
  if (zig.length >= 2) out.push({ kind: "poly", points: zig, color: rgba(ZIG, 0.9), width: 1.4, dash: [4, 2] });
  // nhãn VAI TRÁI · ĐẦU · VAI PHẢI dưới đáy (như chart Tech Charts)
  for (const [text, p, n] of [["VAI TRÁI", g.leftShoulder, 1], ["ĐẦU", g.head, 2], ["VAI PHẢI", g.rightShoulder, 3]] as const) {
    if (has(p.date) && p.price != null) out.push({ kind: "text", t: p.date, price: p.price, dy: 18, label: { text, color: STAGE[n], priority: pr - 1 } });
  }
  // đường cổ: từ đầu mút trái kéo tới nến cuối; các lần chạm
  const n0 = g.neckline.from;
  const nEnd = ihsNeckAt(g, chartDates, lastDate);
  if (has(n0.date) && n0.price != null && nEnd != null) {
    out.push({ kind: "segment", a: { t: n0.date, price: n0.price }, b: { t: lastDate, price: nEnd }, color: NECK, width: 1.8 });
    out.push({ kind: "text", t: n0.date, price: n0.price, dy: -12, label: { text: `Đường cổ${g.neckline.flat ? " (ngang)" : ""} · ${g.neckline.touches.length} lần chạm`, color: NECK, priority: pr - 2 } });
  }
  for (const p of g.neckline.touches) if (has(p.date) && p.price != null) out.push({ kind: "ring", t: p.date, price: p.price, color: NECK, r: 5, width: 1.4 });
  // chiều cao: đầu -> đường cổ tại đầu
  const neckHead = ihsNeckAt(g, chartDates, g.head.date);
  if (has(g.head.date) && g.head.price != null && neckHead != null) {
    out.push({ kind: "segment", a: { t: g.head.date, price: g.head.price }, b: { t: g.head.date, price: neckHead }, color: rgba(INK, 0.7), width: 1, dash: [2, 2], arrow: true });
    if (g.headDepthPct != null) out.push({ kind: "text", t: g.head.date, price: (g.head.price + neckHead) / 2, dy: 0, label: { text: `Chiều cao ${g.headDepthPct.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`, color: INK, priority: pr - 4 } });
  }

  // mức giá — từ vai phải (chưa phá vỡ) / phá vỡ kéo sang phải
  const from = g.breakout && has(g.breakout.date) ? g.breakout.date : has(g.rightShoulder.date) ? g.rightShoulder.date : lastDate;
  if (g.trigger != null) out.push({ kind: "hline", t1: from, t2: null, price: g.trigger, color: rgba(INK, 0.9), width: 1.2, dash: [5, 3],
    label: { text: `${pre ? "Mức phá vỡ dự kiến" : "Mức phá vỡ"} (cổ +3%) ${fmt(g.trigger)}`, color: INK, priority: pr } });
  if (!pre && g.trigger != null && g.buyZoneTop != null) out.push({ kind: "zone", t1: from, t2: null, top: g.buyZoneTop, bottom: g.trigger, fill: rgba(GQ_COLORS.bull, 0.07),
    stroke: rgba(GQ_COLORS.bull, 0.35), dash: [3, 3], label: { text: "Vùng mua (+3% → +5%)", color: GQ_COLORS.bull, priority: pr - 4 } });
  if (g.stops?.type3 != null) {
    const t1 = has(g.stops.type3Date) ? g.stops.type3Date : from;
    out.push({ kind: "hline", t1, t2: null, price: g.stops.type3, color: rgba(DOWN, 0.75), dash: [2, 3], width: 1,
      label: { text: `${g.stops.type3Fallback ? "Dừng lỗ (đáy vai phải)" : "LAST FULL DAY"} ${fmt(g.stops.type3)}`, color: "#fda4af", priority: pr - 1 } });
    if (!g.stops.type3Fallback && has(g.stops.type3Date)) out.push({ kind: "ring", t: g.stops.type3Date, price: g.stops.type3, color: DOWN, r: 4, width: 1.2 });
  }
  const inval = g.stops?.type4 ?? g.rightShoulder.price;
  if (inval != null && has(g.rightShoulder.date) && Math.abs(inval - (g.stops?.type3 ?? -1)) > 1e-9) out.push({ kind: "hline", t1: g.rightShoulder.date, t2: null, price: inval,
    color: rgba(GQ_COLORS.amber, 0.7), dash: [1, 3], width: 1, label: { text: `Phủ nhận mẫu ${fmt(inval)}`, color: "#fcd34d", priority: pr - 5 } });
  if (g.target != null) {
    out.push({ kind: "hline", t1: from, t2: null, price: g.target, color: rgba(GQ_COLORS.bull, 0.8), dash: [7, 3], width: 1,
      label: { text: `Mục tiêu chiều cao ${fmt(g.target)}${g.status === "TARGET" ? " ✓" : ""}`, color: GQ_COLORS.bull, priority: pr - 2 } });
  }
  // phá vỡ: vạch + vòng + KL, mũi tên chiếu chiều cao từ đường cổ tới mục tiêu
  if (g.breakout && has(g.breakout.date) && g.breakout.close != null) {
    out.push({ kind: "vline", t: g.breakout.date, color: rgba(NECK, 0.45), dash: [2, 3] });
    out.push({ kind: "ring", t: g.breakout.date, price: g.breakout.close, color: NECK, r: 5, glow: true });
    const nb = ihsNeckAt(g, chartDates, g.breakout.date);
    if (nb != null && g.target != null) out.push({ kind: "segment", a: { t: g.breakout.date, price: nb }, b: { t: g.breakout.date, price: g.target }, color: rgba(GQ_COLORS.bull, 0.7), width: 1, dash: [2, 2], arrow: true });
    out.push({ kind: "text", t: g.breakout.date, price: g.breakout.close, dy: 24,
      label: { text: `▲ MUA · phá vỡ ${g.breakout.date.slice(5)}${g.breakout.volRatio != null ? ` · KL ${g.breakout.volRatio.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}×` : ""}`, color: NECK, priority: pr } });
  }
  if (has(g.leftShoulder.date) && g.leftShoulder.price != null) out.push({ kind: "note", t: g.leftShoulder.date, price: g.neckline.from.price ?? g.leftShoulder.price,
    text: `${g.caption || "Vai đầu vai ngược"} · ${g.statusLabel}${g.std != null ? ` · độ chuẩn ${g.std}%` : ""} · ${g.label}`, color: "#f8fafc", dy: -34 });
  return out;
}
