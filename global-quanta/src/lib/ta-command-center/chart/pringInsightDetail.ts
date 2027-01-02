// T-063 (PR 2, docs/pring/t061/KIEM_LAI.md): MỘT mô hình của Pring Insight v2 vẽ ĐẦY ĐỦ như "Mô phỏng trên giá thật" của Bộ lọc
// (cùng hình học với patternFullSceneItems: dải thân, biên + đoạn nét đứt chỉ tới phá vỡ thật, đường cong, điểm kiểu halo, đỉnh tam giác,
// vòng phá vỡ + vạch xác nhận, thất bại 50%, mục tiêu 1×/2×/3× với ✓). patternFullSceneItems KHÔNG đổi (hàm này viết riêng, không tách lõi).
// Phần riêng của Insight:
//   • đang hình thành: biên nét đứt; kịch bản (phá vỡ / mục tiêu 1× / vô hiệu) là mức HỮU HẠN — từ điểm cuối mô hình tới tối đa 6 nến tương lai;
//     scenario null (thiếu mức / sai chiều) -> không dựng mức nào;
//   • đã xác nhận: mức dừng ở ngày sớm nhất của {kết cục, dataAsOf}; ✓ theo targetsHitAfter (point-in-time, Gateway tính);
//   • không có ghi chú dài "Pattern Scanner v2 · …": nhãn ngắn (giá đầy đủ nằm ở thẻ bên phải);
//   • giữ cơ chế cắt mép trái của pringInsightSceneItems (mô hình bắt đầu trước vùng nến đã tải không bị bỏ, báo clipped).
// Kịch bản là quy tắc của Pring, KHÔNG phải dự báo. Mô tả, chưa kiểm định.
import type { OhlcvBar } from "../types";
import { GQ_COLORS, rgba, type SceneItem } from "./scene";
import { EVIDENCE_VI, UNCLEAR_VI } from "./insightMap";
import { mondayOf, pringShapeWaves, ROLE_VI, WAVE_VIOLET, wavesTitleTag, type PringInsightSceneResult, type PringInsightShape, type PringWaveOpts } from "./pringScene";
import { futureDates } from "./futureDates";
import { boundaryParts, clearLineLabel, hasTouch, isInner, touchLabels } from "../patterns/boundaryTouch";

/** Số nến tương lai tối đa của mức kịch bản (đang hình thành). */
export const FORMING_LEVEL_BARS = 6;

/** Ưu tiên nhãn: phá vỡ > vô hiệu / thất bại > T1 > xác nhận > điểm mô hình > T2/T3 (đều dưới nhãn người dùng vẽ tay = 85). */
export const DETAIL_PRIORITY = { breakout: 84, invalid: 83, t1: 82, confirm: 81, shape: 84, /* T-066 PR4: nhãn tên + bằng chứng phải thấy được */  point: 79, t2: 78, t3: 77 } as const;

const INK = "#e2e8f0";
const ms = (d: string) => Date.parse(`${d.slice(0, 10)}T00:00:00Z`);

/** Mô hình khung tuần (ngày = phiên cuối tuần của Gateway) -> thứ Hai, đổi MỌI trường ngày (toChartWeekly cũ bỏ sót kết cục / xác nhận). */
export function insightToChartWeekly(p: PringInsightShape): PringInsightShape {
  return {
    ...p,
    startDate: mondayOf(p.startDate), endDate: mondayOf(p.endDate),
    points: p.points.map((x) => ({ ...x, date: mondayOf(x.date) })),
    lines: p.lines.map((l) => ({ ...l, d0: mondayOf(l.d0), d1: mondayOf(l.d1) })),
    breakout: p.breakout ? { ...p.breakout, date: mondayOf(p.breakout.date), ...(p.breakout.confirmDate ? { confirmDate: mondayOf(p.breakout.confirmDate) } : {}) } : null,
    ...(p.confirmDate ? { confirmDate: mondayOf(p.confirmDate) } : {}),
    ...(p.outcome ? { outcome: { ...p.outcome, date: mondayOf(p.outcome.date) } } : {}),
    ...(p.apexDate ? { apexDate: mondayOf(p.apexDate) } : {}),
    ...(p.curve ? { curve: { ...p.curve, startDate: mondayOf(p.curve.startDate) } } : {}),
    ...(p.targetsHitAfter ? { targetsHitAfter: p.targetsHitAfter.map((h) => ({ ...h, date: mondayOf(h.date) })) } : {}),
  };
}

/**
 * @param bars nến của khung đang xem (W: ngày khoá thứ Hai)
 * @param shape mô hình (W: đã qua insightToChartWeekly)
 * @param dataAsOf phiên cuối Gateway dùng để tính (W: thứ Hai) — mức của mô hình đã xác nhận không vượt ngày này; đỉnh tam giác tương lai tính từ đây
 */
export function insightDetailSceneItems(bars: OhlcvBar[], shape: PringInsightShape, { dataAsOf = null as string | null, waves = false, timeframe = "D" }: { dataAsOf?: string | null } & PringWaveOpts = {}): PringInsightSceneResult {
  const out: PringInsightSceneResult = { items: [], drawn: 0, dropped: 0, clipped: 0 };
  if (!bars.length) return out;
  const dates = bars.map((b) => b.date), first = dates[0], last = dates[dates.length - 1];
  if (shape.endDate < first || shape.startDate > last) { out.dropped = 1; return out; }
  const future = futureDates(dates, 60), all = [...dates, ...future];
  /** Chỉ số nến đầu tiên có ngày ≥ d trong nến thật + tương lai (quá xa -> nến cuối của dãy). */
  const at = (d: string): number => {
    let lo = 0, hi = all.length - 1;
    if (d >= all[hi]) return hi;
    while (lo < hi) { const m = (lo + hi) >> 1; if (all[m] < d) lo = m + 1; else hi = m; }
    return lo;
  };
  /** Ngày nến thật gần nhất ≥ d (sau nến cuối -> nến cuối). */
  const snap = (d: string) => all[Math.min(at(d), dates.length - 1)];
  const p = shape, bull = p.dir === "bull", forming = p.kind === "forming";
  const c = bull ? GQ_COLORS.bull : GQ_COLORS.bear, I = out.items;
  let clipped = p.startDate < first;

  // 1) Thân mô hình.
  I.push({ kind: "band", t1: snap(p.startDate < first ? first : p.startDate), t2: snap(p.endDate), fill: rgba(c, 0.035) });

  // 2) Biên / viền cổ (cắt mép trái giữ độ dốc), đoạn nét đứt chỉ tới phá vỡ thật.
  const boIdx = p.breakout && p.breakout.date >= first ? at(p.breakout.date) : null;
  const edges: { i0: number; p0: number; i1: number; p1: number }[] = [];
  for (const l of p.lines) {
    if (l.d1 < first) { clipped = true; continue; }
    let d0 = l.d0, p0 = l.p0;
    if (d0 < first) {
      const f = (ms(first) - ms(l.d0)) / Math.max(1, ms(l.d1) - ms(l.d0));
      p0 = l.p0 + f * (l.p1 - l.p0); d0 = first; clipped = true;
    }
    const i0 = at(d0), i1 = Math.min(at(l.d1), dates.length - 1);
    edges.push({ i0, p0, i1, p1: l.p1 });
    // T-333: mô hình đã xác nhận -> liền giữa điểm chạm, đứt phần kéo thêm (đang hình thành vốn đã nét đứt cả đường).
    const ends = { a: { t: all[i0], price: p0 }, b: { t: all[i1], price: l.p1 } };
    for (const s of forming ? [{ ...ends, extended: false }] : boundaryParts(l.name, ends.a, ends.b, p.points, at, snap))
      I.push({ kind: "segment", a: s.a, b: s.b, color: s.extended ? rgba(INK, 0.6) : INK, width: s.extended ? 1 : 1.5, ...(forming ? { dash: [5, 4] } : s.extended ? { dash: [3, 3] } : {}) });
    // T-064 PR3: biên nằm trên giá -> nhãn phía trên, dưới giá -> phía dưới (không đè lên nến tại điểm đầu biên).
    const above = p0 >= (bars[Math.min(i0, dates.length - 1)]?.close ?? p0);
    I.push({ kind: "text", t: all[i0], price: p0, dy: clearLineLabel(above ? -8 : 14, d0, p0, p.points), label: { text: l.name, color: "#cbd5e1", priority: DETAIL_PRIORITY.point - 2 } });
    // Cột cờ không phải biên -> không kéo tới phá vỡ (kiểm ảnh VIC khung tuần 19/12: vệt chéo vô nghĩa lên đỉnh chart).
    if (boIdx != null && i1 !== i0 && boIdx > i1 && l.name !== "Cột cờ")
      I.push({ kind: "segment", a: { t: all[i1], price: l.p1 }, b: { t: all[boIdx], price: p0 + ((l.p1 - p0) * (boIdx - i0)) / (i1 - i0) }, color: rgba(INK, 0.7), width: 1, dash: [3, 3] });
  }

  // 3) Đường cong (đáy / đỉnh tròn) — công thức của Bộ lọc.
  if (p.curve && p.curve.startDate >= first && p.curve.startDate <= last) {
    const i0 = at(p.curve.startDate), pts = [];
    for (let k = 0; k <= p.curve.N && i0 + k < dates.length; k++) { const x = k / p.curve.N; pts.push({ t: all[i0 + k], price: Math.exp(p.curve.c0 + p.curve.b1 * x + p.curve.q * x * x) }); }
    if (pts.length >= 2) I.push({ kind: "poly", points: pts, color: "#a78bfa", width: 1.4 });
  }

  // 4) Điểm mô hình (halo) + nhãn ngắn tên mô hình.
  // T-231 (FEATURE_PSV2_EW): nhãn sóng ghép theo ngày GỐC của điểm (trước khi kẹp vào nến).
  const ew = waves ? pringShapeWaves(p, timeframe) : null;
  const shown = touchLabels(p.points), marked = hasTouch(p.points);
  const pts = p.points.map((x, k) => ({ ...x, shown: shown[k] })).filter((x) => x.date >= first).map((x) => ({ ...x, wave: ew?.byDate.get(x.date) ?? "", date: snap(x.date) })).sort((a, b) => a.date.localeCompare(b.date));
  if (pts.length < p.points.length) clipped = true;
  const role = p.role ? ROLE_VI[p.role] ?? p.role : null;
  // T-066 PR4: "chưa rõ hướng" thay vai trò khi hai chiều chưa phá vỡ; nhãn bằng chứng nổi trên chart (mọi mô hình vẫn hiện, không ẩn).
  const roleTxt = p.unclear ? UNCLEAR_VI : role, evTxt = p.evidence ? EVIDENCE_VI[p.evidence] : null;
  const name = { text: `${p.label}${roleTxt ? ` · ${roleTxt}` : ""}${evTxt ? ` · ${evTxt}` : ""}${ew ? wavesTitleTag(ew.waves) : ""}`, color: c, priority: DETAIL_PRIORITY.shape };
  if (pts.length) I.push({ kind: "poly", points: pts.map((x) => ({ t: x.date, price: x.price })), color: "#f8fafc", width: 0, nodeLabels: pts.map((x) => (ew ? x.wave : x.shown)), nodeStyle: "halo", ...(marked ? { nodeDots: pts.map(isInner) } : {}) });
  // T-064 PR3 (kiểm ảnh VIC 19/12): tên mô hình ở ĐẦU TRÁI, trên điểm cao nhất của mô hình (trước đây neo điểm cuối -> tràn mép phải, bị bỏ).
  const top = Math.max(...pts.map((x) => x.price), ...p.lines.flatMap((l) => [l.p0, l.p1]).filter(Number.isFinite));
  I.push({ kind: "text", t: snap(p.startDate < first ? first : p.startDate), price: Number.isFinite(top) ? top : p.levelNow ?? bars[bars.length - 1].close, dy: -22, label: name });

  // 5) Đỉnh tam giác: ngày đã qua (apexDate) hoặc tương lai (apexBarsAhead tính từ dataAsOf), giá = giao điểm các biên kéo dài.
  let apex: number | null = null;
  if (p.apexDate && p.apexDate >= first) apex = at(p.apexDate);
  else if (forming && dataAsOf && p.apexBarsAhead != null && p.apexBarsAhead > 0) { const k = at(dataAsOf) + p.apexBarsAhead; if (k < all.length) apex = k; }
  if (apex != null) {
    const ys = edges.filter((e) => e.i1 !== e.i0).map((e) => e.p0 + ((e.p1 - e.p0) * (apex! - e.i0)) / (e.i1 - e.i0));
    const price = ys.length >= 2 ? ys.reduce((s, y) => s + y, 0) / ys.length : p.levelNow ?? pts[0]?.price ?? null;
    if (price != null && Number.isFinite(price)) I.push({ kind: "ring", t: all[apex], price, color: GQ_COLORS.amber, r: 3, dashed: true, label: { text: ew ? "Hội tụ" : "Đỉnh", color: GQ_COLORS.amber, priority: DETAIL_PRIORITY.t3 - 1 } });
  }
  // Elliott (mô tả): mức vô hiệu đếm sóng, hữu hạn tới nến cuối — tín hiệu / thất bại / mục tiêu vẫn theo Pring.
  if (ew?.waves.invalidation && pts.length) I.push({ kind: "hline", t1: pts[pts.length - 1].date, t2: last, price: ew.waves.invalidation.price, color: rgba(WAVE_VIOLET, 0.8), width: 1,
    label: { text: ew.waves.invalidation.label, color: "#c4b5fd", priority: DETAIL_PRIORITY.point - 3 } });

  // 6) Mức ngang — luôn HỮU HẠN (không t2: null).
  if (forming) {
    const sc = p.scenario;
    if (sc) {
      const from = at(p.endDate < first ? first : p.endDate), to = all[Math.min(dates.length - 1 + FORMING_LEVEL_BARS, all.length - 1)];
      const t1 = all[Math.min(from, dates.length - 1)];
      if (sc.trigger != null) I.push({ kind: "hline", t1, t2: to, price: sc.trigger, color: rgba(GQ_COLORS.amber, 0.8), dash: [4, 3], width: 1, label: { text: "Phá vỡ", color: GQ_COLORS.amber, priority: DETAIL_PRIORITY.breakout } });
      if (sc.invalidation != null) I.push({ kind: "hline", t1, t2: to, price: sc.invalidation, color: rgba("#f43f5e", 0.75), dash: [2, 3], width: 1, label: { text: "Vô hiệu", color: "#fda4af", priority: DETAIL_PRIORITY.invalid } });
      if (sc.target != null) I.push({ kind: "hline", t1, t2: to, price: sc.target, color: rgba(c, 0.8), dash: [2, 3], width: 1, label: { text: "T1", color: c, priority: DETAIL_PRIORITY.t1 } });
    }
  } else {
    const fromIdx = boIdx != null ? Math.min(boIdx, dates.length - 1) : at(p.endDate);
    const ends = [p.outcome?.date, dataAsOf, last].filter((d): d is string => !!d).sort();
    const toIdx = Math.max(fromIdx, Math.min(at(ends[0]), dates.length - 1));
    const t1 = all[fromIdx], t2 = all[toIdx];
    if (p.failLevel != null) I.push({ kind: "hline", t1, t2, price: p.failLevel, color: rgba("#f43f5e", 0.85), dash: [4, 3], width: 1, label: { text: "Thất bại 50%", color: "#fda4af", priority: DETAIL_PRIORITY.invalid } });
    const hit = new Set((p.targetsHitAfter ?? []).map((h) => h.k));
    const tp = [DETAIL_PRIORITY.t1, DETAIL_PRIORITY.t2, DETAIL_PRIORITY.t3];
    p.targets.slice(0, 3).forEach((v, k, T) => {
      // Kiểm ngược T-062: mô hình Đảo không có chiều cao đo được -> T1 = T2 = T3; không vẽ chồng 3 đường cùng giá.
      if (!(v > 0) || (k > 0 && v === T[k - 1])) return;
      I.push({ kind: "hline", t1, t2, price: v, color: rgba(c, 1 - k * 0.25), dash: [2, 3], width: 1, label: { text: `T${k + 1}${hit.has(k + 1) ? " ✓" : ""}`, color: c, priority: tp[k] } });
    });
    if (boIdx != null && p.breakout) {
      I.push({ kind: "vline", t: all[fromIdx], color: rgba(GQ_COLORS.amber, 0.45), dash: [2, 3] });
      I.push({ kind: "ring", t: all[fromIdx], price: p.breakout.price, color: GQ_COLORS.amber, r: 5, glow: true });
      I.push({ kind: "text", t: all[fromIdx], price: p.breakout.price, dy: bull ? 22 : -16, label: { text: `${bull ? "▲" : "▼"} Phá vỡ`, color: "#fbbf24", priority: DETAIL_PRIORITY.breakout } });
      const cd = p.breakout.confirmDate ?? p.confirmDate;
      if (cd && cd >= first && cd <= last) I.push({ kind: "vline", t: snap(cd), color: "rgba(251,191,36,0.3)", dash: [1, 3], label: { text: "Xác nhận", color: "#fbbf24", priority: DETAIL_PRIORITY.confirm } });
    }
  }
  out.drawn = 1;
  if (clipped) out.clipped = 1;
  out.items = layoutLevelLabels(I, bars, all);
  return out;
}

/** Số nến (từ cuối mức sang trái) mà một nhãn mức chiếm — ước lượng, không biết mức thu phóng. */
export const LABEL_SPAN_BARS = 12; // kiểm ảnh VIC 19/12: thu phóng mặc định ~4 px/nến, nhãn ~40 px ≈ 10 nến — ước lượng thừa an toàn hơn thiếu

/**
 * T-064 PR3: nhãn mức ngang TRÁNH NẾN (chỉ nhánh Insight; Renderer / placeLabels dùng chung không đổi).
 * Nhãn tách khỏi hline thành `text` CANH PHẢI, kết thúc ở đầu phải của mức (không tràn mép phải khung; mô hình đang hình thành: vùng
 * tương lai trống); nếu ô nhãn (LABEL_SPAN_BARS nến tính về bên trái điểm neo) cắt dải thấp–cao của nến (đệm = 0,6 × biên độ nến trung vị) thì lùi dần dọc theo mức về đầu trái
 * tới chỗ trống đầu tiên; không có chỗ trống -> đầu phải, nhãn đẩy ra trên đỉnh / dưới đáy nến gần nhất. Hàm thuần, toạ độ miền.
 */
export function layoutLevelLabels(items: SceneItem[], bars: OhlcvBar[], all: readonly string[]): SceneItem[] {
  if (!bars.length) return items;
  const idx = new Map(all.map((d, i) => [d, i]));
  const ranges = bars.slice(-60).map((b) => b.high - b.low).filter((x) => x > 0).sort((a, b) => a - b);
  const pad = 0.6 * (ranges[ranges.length >> 1] ?? 0);
  const clear = (j: number, price: number) => {
    for (let k = Math.max(0, j - LABEL_SPAN_BARS + 1); k <= j && k < bars.length; k++) if (price >= bars[k].low - pad && price <= bars[k].high + pad) return false;
    return true;
  };
  const out: SceneItem[] = [], labels: SceneItem[] = [];
  for (const it of items) {
    if (it.kind !== "hline" || !it.label || it.t2 == null) { out.push(it); continue; }
    const i1 = idx.get(it.t1), i2 = idx.get(it.t2);
    const { label, ...line } = it;
    out.push(line);
    if (i1 == null || i2 == null) { labels.push({ kind: "text", t: it.t2, price: it.price, dy: -2, align: "end", label }); continue; }
    let j = i2;
    while (j > i1 && !clear(j, it.price)) j--;
    if (clear(j, it.price)) { labels.push({ kind: "text", t: all[j], price: it.price, dy: -2, align: "end", label }); continue; }
    // Không chỗ trống dọc theo mức (mức nằm giữa cụm nến, VD đường phá vỡ của tam giác sắp phá): giữ đầu phải, đẩy nhãn ra NGAY TRÊN
    // đỉnh / dưới đáy của các nến nhãn phủ — phía gần mức hơn; cùng màu với mức nên vẫn đọc được là nhãn của mức đó.
    let hi = -Infinity, lo = Infinity;
    for (let k = Math.max(0, i2 - LABEL_SPAN_BARS + 1); k <= i2 && k < bars.length; k++) { hi = Math.max(hi, bars[k].high); lo = Math.min(lo, bars[k].low); }
    const up = hi - it.price <= it.price - lo;
    labels.push({ kind: "text", t: all[i2], price: up ? hi + pad : lo - pad, dy: up ? -2 : 10, align: "end", label });
  }
  return [...out, ...labels];
}
