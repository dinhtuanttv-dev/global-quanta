// SN4 (05/12/2026): "Vẽ lên chart" của mô hình Pattern Scanner v2 = ĐÚNG các lớp của "Mô phỏng trên giá thật" ở Bộ lọc (PringSketch):
// thân mô hình (dải nền), biên / viền cổ (+ đoạn nét đứt kéo tới điểm phá vỡ, hoặc tới nến cuối khi chưa phá), đường cong (đáy/đỉnh tròn),
// các điểm mô hình (nhãn), đỉnh tam giác, phá vỡ (vòng + "▲/▼ Phá vỡ MM-DD" + vạch dọc), xác nhận (giữ 2 thanh), mức thất bại 50%,
// mục tiêu 1× / 2× / 3× (✓ khi đã đạt). Trước đây dùng bản rút gọn NoteModel (thiếu phá vỡ, thất bại, mục tiêu 2×/3×, đỉnh, cong).
// Toạ độ miền, ghim theo nến của khung đang xem; khung tuần: ngày Gateway (phiên cuối tuần) -> thứ Hai (khoá nến tuần của chart).
// Hàm thuần; mô tả (kiểm định P3 chưa đạt — nhãn kiểm định nằm ở Smart Note, ⓘ).
// T-148 (22/12/2026): tiêu đề mô hình đặt GIỮA, PHÍA TRÊN mô hình (trước đặt ở điểm đầu, nền tối che nhãn "Đáy 3" / "Biên dưới");
// bỏ chữ EXPERIMENTAL trên chart; nhãn phá vỡ ghi cả giá (khớp hình "Trên mã — số liệu bộ lọc" của Smart Note).
import type { PatternFull } from "../../../hooks/usePatterns";
import { GQ_COLORS, LABEL_PRIORITY, rgba, type SceneItem } from "./scene";
import { mondayOf } from "./pringScene";
import { futureDates } from "./futureDates";
import { apexPriceAt } from "../patterns/apex";
import { boundaryParts, clearLineLabel, hasTouch, isInner, touchLabels } from "../patterns/boundaryTouch";
import { countedEnd, patternWaves, type PatternWaves } from "../patternWaves";

const fmt = (v: number) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString("vi-VN") : v.toLocaleString("vi-VN", { maximumFractionDigits: 2 }));

/** T-231 S2 (FEATURE_PSV2_EW): `waves` = thay nhãn Đỉnh/Đáy bằng đếm sóng Elliott khi mẫu khớp luật (tắt / không khớp: y như main). */
export interface PatternSceneOpts { /** T-237: vẽ mức phá vỡ + dừng lỗ khi chưa phá vỡ (hình Smart Note). */ planLevels?: boolean; waves?: boolean }

/** Đếm sóng Elliott của một mẫu đầy đủ (null khi ngoài phạm vi hoặc không khớp luật cứng). */
export function wavesOf(p: PatternFull): PatternWaves | null {
  const points = [...(p.points ?? [])].sort((a, b) => a.i - b.i);
  return patternWaves({ type: p.type, family: p.family, dir: p.dir, role: p.role, timeframe: p.timeframe, points });
}

export function patternFullSceneItems(p: PatternFull, chartDates: readonly string[], opts: PatternSceneOpts = {}): SceneItem[] {
  const out: SceneItem[] = [];
  if (!chartDates.length) return out;
  const W = p.timeframe === "W", md = (d: string) => (W ? mondayOf(d) : d);
  const all = [...chartDates, ...futureDates(chartDates, 60)];
  const idx = new Map(all.map((d, i) => [d, i]));
  const has = (d: string | null | undefined): d is string => !!d && idx.has(md(d));
  const I = (d: string) => idx.get(md(d))!;
  const bull = p.dir === "bull", c = bull ? GQ_COLORS.bull : GQ_COLORS.bear, pr = LABEL_PRIORITY.user, INK = "#e2e8f0";
  const bo = p.breakout && has(p.breakout.date) ? I(p.breakout.date) : null;

  if (has(p.startDate) && has(p.endDate)) out.push({ kind: "band", t1: md(p.startDate), t2: md(p.endDate), fill: rgba(c, 0.035) });
  for (const l of p.lines ?? []) {
    if (!has(l.d0) || !has(l.d1)) continue;
    const i0 = I(l.d0), i1 = I(l.d1);
    for (const s of boundaryParts(l.name, { t: md(l.d0), price: l.p0 }, { t: md(l.d1), price: l.p1 }, p.points ?? [], (t) => idx.get(t) ?? 0, md))
      out.push({ kind: "segment", a: s.a, b: s.b, color: s.extended ? rgba(INK, 0.6) : INK, width: s.extended ? 1 : 1.5, ...(s.extended ? { dash: [3, 3] } : {}) });
    out.push({ kind: "text", t: md(l.d0), price: l.p0, dy: clearLineLabel(-8, l.d0, l.p0, p.points ?? []), label: { text: l.name, color: "#cbd5e1", priority: pr - 4 } });
    // Kéo dài: CHỈ tới điểm phá vỡ, như PringSketch của Bộ lọc (SN5-A / Q1 16/12/2026: bỏ đoạn kéo +5 phiên khi chưa phá vỡ).
    const to = bo;
    if (to != null && i1 !== i0 && to > i1) out.push({ kind: "segment", a: { t: md(l.d1), price: l.p1 }, b: { t: all[to], price: l.p0 + ((l.p1 - l.p0) * (to - i0)) / (i1 - i0) }, color: rgba(INK, 0.7), width: 1, dash: [3, 3] });
  }
  if (p.curve && has(p.curve.startDate)) {
    const i0 = I(p.curve.startDate), pts = [];
    for (let k = 0; k <= p.curve.N && i0 + k < all.length; k++) { const x = k / p.curve.N; pts.push({ t: all[i0 + k], price: Math.exp(p.curve.c0 + p.curve.b1 * x + p.curve.q * x * x) }); }
    if (pts.length >= 2) out.push({ kind: "poly", points: pts, color: "#a78bfa", width: 1.4 });
  }
  const shown = touchLabels(p.points ?? []), marked = hasTouch(p.points ?? []);
  const pts = (p.points ?? []).map((x, k) => ({ ...x, shown: shown[k] })).filter((x) => has(x.date)).sort((a, b) => a.date.localeCompare(b.date));
  const ew = opts.waves ? wavesOf(p) : null;
  // Nhãn sóng ghép theo chỉ số nến của điểm (i) — điểm không thuộc cách đếm để trống.
  const waveAt = new Map<number, string>();
  if (ew) [...(p.points ?? [])].sort((a, b) => a.i - b.i).forEach((x, k) => waveAt.set(x.i, ew.labels[k] ?? ""));
  if (pts.length) out.push({ kind: "poly", points: pts.map((x) => ({ t: md(x.date), price: x.price })), color: "#f8fafc", width: 0, nodeLabels: pts.map((x) => (ew ? waveAt.get(x.i) ?? "" : x.shown)), nodeStyle: "halo", ...(marked ? { nodeDots: pts.map(isInner) } : {}) });
  if (ew && p.apexDate && has(p.apexDate)) out.push({ kind: "vline", t: md(p.apexDate), color: rgba(GQ_COLORS.amber, 0.4), dash: [1, 4],
    label: { text: "Hội tụ", color: GQ_COLORS.amber, priority: pr - 6 } });
  else if (p.apexDate && has(p.apexDate)) out.push({ kind: "ring", t: md(p.apexDate), price: apexPriceAt(p.lines ?? [], (d) => (has(d) ? I(d) : null), I(p.apexDate)) ?? p.levelNow ?? pts[0]?.price ?? 0, color: GQ_COLORS.amber, r: 3, dashed: true,
    label: { text: "Đỉnh tam giác", color: GQ_COLORS.amber, priority: pr - 6 } });
  const from = bo != null ? all[bo] : has(p.endDate) ? md(p.endDate) : null;
  // T-237 (N5): chưa phá vỡ thì vẽ đủ hai mức trên thẻ (mức phá vỡ, dừng lỗ nếu vào lệnh); mục tiêu ghi rõ "nếu phá vỡ".
  const unbroken = opts.planLevels === true && bo == null;
  if (from && unbroken && p.levelNow != null && p.levelNow > 0) out.push({ kind: "hline", t1: from, t2: null, price: p.levelNow, color: rgba(INK, 0.85), width: 1,
    label: { text: `Mức phá vỡ ${fmt(p.levelNow)}`, color: INK, priority: pr - 1 } });
  if (from && unbroken && p.plan?.stop != null && p.plan.stop > 0) out.push({ kind: "hline", t1: from, t2: null, price: p.plan.stop, color: rgba("#f43f5e", 0.6), dash: [4, 3], width: 1,
    label: { text: `Dừng lỗ (nếu vào lệnh) ${fmt(p.plan.stop)}`, color: "#fda4af", priority: pr - 2 } });
  if (from && p.failLevel != null) out.push({ kind: "hline", t1: from, t2: null, price: p.failLevel, color: rgba("#f43f5e", 0.85), dash: [4, 3], width: 1,
    label: { text: `Dừng lỗ · thất bại 50% ${fmt(p.failLevel)}`, color: "#fda4af", priority: pr - 1 } });
  if (from) (p.targets ?? []).forEach((v, k) => {
    if (!(v > 0)) return;
    out.push({ kind: "hline", t1: from, t2: null, price: v, color: rgba(c, (1 - k * 0.25) * (unbroken ? 0.6 : 1)), dash: [2, 3], width: 1,
      label: { text: `Mục tiêu ${k + 1}× ${fmt(v)}${unbroken ? " (nếu phá vỡ)" : ""}${(p.targetsHit ?? []).some((h) => h.k === k + 1) ? " ✓" : ""}`, color: c, priority: pr - 2 - k } });
  });
  // Elliott (mô tả): mức vô hiệu nét liền tím, mục tiêu tham khảo nét chấm mờ — tín hiệu / dừng lỗ / mục tiêu vẫn theo Pring.
  // T-237 F5 (N8): kẻ từ điểm cuối của cách đếm (không phải điểm cuối mẫu — nêm có thể có nhịp hồi sau sóng 5).
  const ewPts = [...(p.points ?? [])].sort((a, b) => a.i - b.i), ewEnd = ew ? ewPts[countedEnd(ew)] : undefined;
  const ewFrom = ew && ewEnd && has(ewEnd.date) ? md(ewEnd.date) : null;
  if (ew && ewFrom && ew.invalidation) out.push({ kind: "hline", t1: ewFrom, t2: null, price: ew.invalidation.price, color: rgba("#a78bfa", 0.8), width: 1,
    label: { text: ew.invalidation.label, color: "#c4b5fd", priority: pr - 7 } });
  if (ew && ewFrom && ew.target) out.push({ kind: "hline", t1: ewFrom, t2: null, price: ew.target.price, color: rgba("#a78bfa", 0.45), dash: [1, 3], width: 1,
    label: { text: ew.target.label, color: "#c4b5fd", priority: pr - 8 } });
  if (bo != null && p.breakout) {
    out.push({ kind: "vline", t: all[bo], color: rgba(GQ_COLORS.amber, 0.45), dash: [2, 3] });
    out.push({ kind: "ring", t: all[bo], price: p.breakout.price, color: GQ_COLORS.amber, r: 5, glow: true });
    out.push({ kind: "text", t: all[bo], price: p.breakout.price, dy: bull ? 22 : -16, label: { text: `${bull ? "▲" : "▼"} Phá vỡ ${fmt(p.breakout.price)} · ${p.breakout.date.slice(8, 10)}/${p.breakout.date.slice(5, 7)}`, color: "#fbbf24", priority: pr } });
    if (p.breakout.confirmDate && has(p.breakout.confirmDate)) out.push({ kind: "vline", t: md(p.breakout.confirmDate), color: "rgba(251,191,36,0.3)", dash: [1, 3],
      label: { text: "Xác nhận (giữ 2 thanh)", color: "#fbbf24", priority: pr - 5 } });
  }
  // Tiêu đề: nến giữa thân mô hình, trên điểm / biên cao nhất (chữ nằm trên nhãn "Biên trên" / "Đỉnh n").
  const i0 = has(p.startDate) ? I(p.startDate) : pts.length ? I(pts[0].date) : null;
  const i1 = has(p.endDate) ? I(p.endDate) : pts.length ? I(pts[pts.length - 1].date) : null;
  const tops = [...pts.map((x) => x.price), ...(p.lines ?? []).flatMap((l) => [l.p0, l.p1])].filter((v) => Number.isFinite(v));
  if (i0 != null && i1 != null && tops.length) {
    const ewTag = ew ? ` · Elliott: ${ew.name}${ew.pending ? " (chờ E)" : ""}${ew.conflict ? " ⚠" : ""}` : "";
    out.push({ kind: "note", t: all[Math.round((i0 + i1) / 2)], price: Math.max(...tops), text: `${p.label} · ${p.stateLabel}${ewTag}`, color: "#f8fafc", dy: -24, align: "center" });
  }
  return out;
}
