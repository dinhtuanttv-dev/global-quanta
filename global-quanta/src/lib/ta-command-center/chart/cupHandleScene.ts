// CH3 (05/12/2026): "Vẽ lên chart" của CAN SLIM cốc tay cầm v2 từ Smart Note = ĐÚNG các lớp của mô phỏng ở Bộ lọc (CupHandleSketch):
// dải 4 giai đoạn + số ①–⑤, đà tăng trước (+%), đường cốc chữ U, môi trái kéo ngang, giữa nền, độ sâu cốc, kênh tay cầm,
// các điểm mô hình, pivot (+1 bước giá), vùng mua, đáy tay cầm (thất bại), cắt lỗ / mục tiêu +20%, phá vỡ (vòng + vạch + KL ×).
// Toạ độ miền, ghim theo nến ngày. Hàm thuần; mô tả, EXPERIMENTAL (CH-r1 chưa chạy).
import type { CupGeometry } from "../cupHandle/cupGeometry";
import { GQ_COLORS, LABEL_PRIORITY, rgba, type SceneItem } from "./scene";

const fmt = (v: number) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString("vi-VN") : v.toLocaleString("vi-VN", { maximumFractionDigits: 2 }));
const pct = (v: number, d = 1) => `${v > 0 ? "+" : ""}${v.toLocaleString("vi-VN", { maximumFractionDigits: d })}%`;
const STAGE = ["", "#6ee7b7", "#7dd3fc", "#c4b5fd", "#fcd34d"];
const CUP = "#38bdf8", GOLD = "#fbbf24", INK = "#e2e8f0";

export interface CupScenePlan { stop: number | null; target: number | null; buyZoneTop: number | null }

export function cupHandleSceneItems(cup: CupGeometry, chartDates: readonly string[], plan: CupScenePlan | null = null): SceneItem[] {
  const out: SceneItem[] = [];
  if (!chartDates.length) return out;
  const idx = new Set(chartDates);
  const has = (d: string | null | undefined): d is string => !!d && idx.has(d);
  const pr = LABEL_PRIORITY.user, forming = cup.status === "FORMING";
  const right = cup.rightLip.date, lastDate = chartDates[chartDates.length - 1];

  for (const s of cup.stages) if (has(s.from) && has(s.to)) out.push({ kind: "band", t1: s.from, t2: s.to, fill: rgba(STAGE[s.n], 0.05) });
  // ① đà tăng trước
  if (has(cup.priorLow.date) && has(cup.leftLip.date)) {
    out.push({ kind: "segment", a: { t: cup.priorLow.date, price: cup.priorLow.price }, b: { t: cup.leftLip.date, price: cup.leftLip.price }, color: rgba(STAGE[1], 0.9), width: 1.2, dash: [4, 3], arrow: true });
    out.push({ kind: "text", t: cup.priorLow.date, price: cup.priorLow.price, dy: 16, label: { text: `① Đà tăng trước ${pct(cup.setupGainPct, 0)}`, color: STAGE[1], priority: pr - 3 } });
  }
  // đường cốc chữ U
  const curve = cup.curve.filter((p) => has(p.date)).map((p) => ({ t: p.date, price: p.price }));
  if (curve.length >= 2) out.push({ kind: "poly", points: curve, color: CUP, width: 2 });
  // môi trái kéo ngang + giữa nền
  if (has(cup.leftLip.date) && has(right)) {
    out.push({ kind: "hline", t1: cup.leftLip.date, t2: right, price: cup.leftLip.price, color: rgba(INK, 0.45), dash: [1, 3], width: 1 });
    out.push({ kind: "hline", t1: cup.leftLip.date, t2: right, price: cup.baseMid, color: rgba(INK, 0.35), dash: [2, 4], width: 1,
      label: { text: `Giữa nền ${fmt(cup.baseMid)}`, color: "#94a3b8", priority: pr - 7 } });
  }
  if (has(cup.cupLow.date)) {
    out.push({ kind: "text", t: cup.cupLow.date, price: cup.cupLow.price, dy: 30, label: { text: `② Đáy cốc · sâu ${cup.depthPct.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}% · ${cup.cupWeeks.toLocaleString("vi-VN", { maximumFractionDigits: 0 })} tuần`, color: STAGE[2], priority: pr - 2 } });
  }
  if (has(right)) {
    out.push({ kind: "text", t: right, price: Math.max(cup.leftLip.price, cup.rightLip.price), dy: -30,
      label: { text: forming ? `③ Cạnh phải · hiện tại ${pct(cup.offLeftPct)} so môi trái` : `③ Môi phải ${pct(cup.offLeftPct)} so môi trái`, color: STAGE[3], priority: pr - 3 } });
  }
  // ④ tay cầm
  if (cup.handleLines && cup.handleLow) {
    for (const ln of [cup.handleLines.top, cup.handleLines.bottom]) if (has(ln.a.date) && has(ln.b.date)) out.push({ kind: "segment", a: { t: ln.a.date, price: ln.a.price }, b: { t: ln.b.date, price: ln.b.price }, color: GOLD, width: 1.4 });
    // SN5-A: đường giữa tay cầm như CupHandleSketch (môi phải → đáy tay cầm + 3 phiên).
    if (cup.handleMid != null && has(right) && has(cup.handleLow.date)) {
      const k = chartDates.indexOf(cup.handleLow.date), end = chartDates[Math.min(chartDates.length - 1, k + 3)];
      out.push({ kind: "hline", t1: right, t2: end, price: cup.handleMid, color: rgba(GOLD, 0.8), dash: [1, 2], width: 1 });
    }
    if (has(cup.handleLow.date)) out.push({ kind: "text", t: cup.handleLow.date, price: cup.handleLow.price, dy: 18,
      label: { text: `④ Tay cầm ${cup.handleBars} phiên · ${cup.handleDepthPct?.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`, color: GOLD, priority: pr - 2 } });
  }
  // điểm mô hình
  const named: [string, CupGeometry["leftLip"]][] = [["Môi trái", cup.leftLip], ["Đáy cốc", cup.cupLow], [forming ? "Hiện tại" : "Môi phải", cup.rightLip]];
  if (cup.handleLow) named.push(["Đáy tay cầm", cup.handleLow]);
  const pts = named.filter(([, p]) => has(p.date));
  if (pts.length) out.push({ kind: "poly", points: pts.map(([, p]) => ({ t: p.date, price: p.price })), color: "#f8fafc", width: 0, nodeLabels: pts.map(([n]) => n), nodeStyle: "halo" });
  // mức giá: pivot, vùng mua, thất bại, cắt lỗ, mục tiêu (từ môi phải / phá vỡ kéo sang phải)
  const from = has(right) ? right : lastDate;
  const pivLabel = forming ? `Pivot dự kiến ${fmt(cup.pivot)} (môi trái + ${fmt(cup.tick)})` : `Pivot ${fmt(cup.pivot)} (đỉnh tay cầm + ${fmt(cup.tick)})`;
  out.push({ kind: "hline", t1: from, t2: null, price: cup.pivot, color: rgba(INK, 0.9), width: 1.2, label: { text: pivLabel, color: INK, priority: pr } });
  // SN5-A: như CupHandleSketch — vùng mua pivot → +5% khi kế hoạch thiếu buyZoneTop; cắt lỗ LUÔN vẽ (kể cả sát đáy tay cầm).
  const buyTop = plan?.buyZoneTop ?? cup.pivot * 1.05;
  if (!forming) out.push({ kind: "zone", t1: from, t2: null, top: buyTop, bottom: cup.pivot, fill: rgba(GQ_COLORS.bull, 0.07), stroke: rgba(GQ_COLORS.bull, 0.35), dash: [3, 3],
    label: { text: "Vùng mua (pivot → +5%)", color: GQ_COLORS.bull, priority: pr - 4 } });
  if (cup.handleLow && has(cup.handleLow.date)) out.push({ kind: "hline", t1: cup.handleLow.date, t2: null, price: cup.handleLow.price, color: rgba("#f43f5e", 0.85), dash: [4, 3], width: 1,
    label: { text: `Đáy tay cầm (thất bại) ${fmt(cup.handleLow.price)}`, color: "#fda4af", priority: pr - 1 } });
  const after = cup.breakout && has(cup.breakout.date) ? cup.breakout.date : from;
  if (!forming && plan?.stop) out.push({ kind: "hline", t1: after, t2: null, price: plan.stop, color: rgba("#f43f5e", 0.6), dash: [2, 3], width: 1,
    label: { text: `Cắt lỗ ${fmt(plan.stop)}`, color: "#fda4af", priority: pr - 5 } });
  if (!forming && plan?.target) out.push({ kind: "hline", t1: after, t2: null, price: plan.target, color: rgba(GQ_COLORS.bull, 0.8), dash: [2, 3], width: 1,
    label: { text: `Mục tiêu +20% ${fmt(plan.target)}${cup.status === "TARGET" ? " ✓" : ""}`, color: GQ_COLORS.bull, priority: pr - 2 } });
  // ⑤ phá vỡ
  if (cup.breakout && has(cup.breakout.date)) {
    out.push({ kind: "vline", t: cup.breakout.date, color: rgba(GOLD, 0.45), dash: [2, 3] });
    out.push({ kind: "ring", t: cup.breakout.date, price: cup.breakout.close, color: GOLD, r: 5, glow: true });
    out.push({ kind: "text", t: cup.breakout.date, price: cup.breakout.close, dy: 24,
      label: { text: `⑤ ▲ Phá vỡ ${cup.breakout.date.slice(5)} · KL ${cup.breakout.volRatio.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}×`, color: "#fbbf24", priority: pr } });
  }
  const anchor = has(cup.leftLip.date) ? cup.leftLip : null;
  if (anchor) out.push({ kind: "note", t: anchor.date, price: anchor.price, text: `CAN SLIM · Cốc tay cầm${cup.tierLabel ? ` (${cup.tierLabel})` : ""} · ${cup.statusLabel}${cup.std != null ? ` · chuẩn mẫu ${cup.std}%` : ""} · EXPERIMENTAL`, color: "#f8fafc", dy: -34 });
  return out;
}
