// T-342 (cờ FEATURE_CUP_DRAW_V2): lớp vẽ cốc tay cầm trên chart, người dùng duyệt 02/01/2027 — CHỈ chart chính.
// Khác cupHandleSceneItems: đường chữ U trơn thay đường bám giá; nhãn đánh số neo đúng điểm; khối lượng trung bình từng đoạn;
// khi "đang hình thành" mà đã có nhịp lùi giống tay cầm thì vẽ "tay cầm tham khảo" bằng nét đứt (không phải tín hiệu).
// Cờ tắt: TVChartPanel gọi hàm cũ, y như main. Bộ lọc, Smart Note dùng mã khác, không đổi.
import type { OhlcvBar } from "../types";
import type { CupGeometry } from "../cupHandle/cupGeometry";
import { avgVolume, referenceHandle, uCurve } from "../cupHandle/cupDrawV2";
import type { CupScenePlan } from "./cupHandleScene";
import { GQ_COLORS, LABEL_PRIORITY, rgba, type SceneItem } from "./scene";

const CUP = "#4f8ef7", INK = "#e2e8f0", HANDLE = "#7dd3fc";
const num = (v: number, d = 0) => v.toLocaleString("vi-VN", { maximumFractionDigits: d });
const vol = (v: number | null) => (v === null ? "" : ` · KL ${v >= 1e6 ? `${num(v / 1e6, 1)} tr` : v >= 1e3 ? `${num(v / 1e3, 1)}k` : num(v)}`);

export function cupHandleSceneV2Items(cup: CupGeometry, bars: readonly OhlcvBar[], plan: CupScenePlan | null = null): SceneItem[] {
  const out: SceneItem[] = [];
  if (!bars.length) return out;
  const at = new Map(bars.map((x, i) => [x.date, i]));
  const I = (d: string | null | undefined) => (d ? at.get(d) ?? -1 : -1);
  const pr = LABEL_PRIORITY.user, forming = cup.status === "FORMING", last = bars.length - 1;
  const p0 = I(cup.priorLow.date), l = I(cup.leftLip.date), b = I(cup.cupLow.date);
  const ref = referenceHandle(cup, bars);
  const r = ref ? ref.r : I(cup.rightLip.date);
  const right = ref ? ref.peak : cup.rightLip.price;
  const text = (i: number, price: number, dy: number, t: string, color: string, priority: number) =>
    out.push({ kind: "text", t: bars[i].date, price, dy, label: { text: t, color, priority } });
  const handleText = (i: number, price: number, t: string, priority: number) =>
    out.push({ kind: "text", t: bars[i].date, price, dy: 22, align: "end", label: { text: t, color: HANDLE, priority } });
  const dot = (i: number, price: number, color: string) => out.push({ kind: "ring", t: bars[i].date, price, color, r: 4 });

  // ① đà tăng trước
  if (p0 >= 0 && l >= 0) {
    out.push({ kind: "segment", a: { t: cup.priorLow.date, price: cup.priorLow.price }, b: { t: cup.leftLip.date, price: cup.leftLip.price }, color: rgba(INK, 0.75), width: 1.2, arrow: true });
    dot(p0, cup.priorLow.price, INK);
    text(p0, cup.priorLow.price, 18, `① Đà tăng +${num(cup.setupGainPct)}%${vol(avgVolume(bars, p0, l))}`, INK, pr - 3);
  }
  // cốc chữ U (đường hình dạng, không phải giá)
  const curve = uCurve(bars, l, b, r, cup.leftLip.price, cup.cupLow.price, right);
  if (curve.length >= 2) out.push({ kind: "poly", points: curve, color: CUP, width: 2.4 });
  if (l >= 0) {
    out.push({ kind: "hline", t1: cup.leftLip.date, t2: r >= 0 ? bars[r].date : null, price: cup.leftLip.price, color: rgba(INK, 0.4), dash: [1, 3], width: 1 });
    dot(l, cup.leftLip.price, CUP);
    text(l, cup.leftLip.price, -14, `② Môi trái ${num(cup.leftLip.price)}`, INK, pr);
  }
  if (b >= 0) {
    dot(b, cup.cupLow.price, CUP);
    text(b, cup.cupLow.price, 20, `Đáy cốc −${num(cup.depthPct, 1)}%${vol(avgVolume(bars, l, b))}`, INK, pr - 1);
  }
  if (r >= 0 && r !== l) {
    dot(r, right, CUP);
    const label = { text: ref || !forming ? `③ Môi phải ${num(right)}` : `③ Hiện tại ${num(right)}`, color: INK, priority: pr - 1 };
    // Có điểm mua tham khảo nằm ngay trên môi phải: đặt nhãn bên trái, dưới điểm, để hai nhãn không đè nhau.
    out.push({ kind: "text", t: bars[r].date, price: right, ...(ref ? { dy: 16, align: "end" as const } : { dy: -14 }), label });
  }

  // ④ tay cầm: của bộ lọc (nét liền) hoặc tham khảo (nét đứt)
  if (cup.handleLines && cup.handleLow) {
    for (const ln of [cup.handleLines.top, cup.handleLines.bottom]) {
      if (I(ln.a.date) >= 0 && I(ln.b.date) >= 0) out.push({ kind: "segment", a: { t: ln.a.date, price: ln.a.price }, b: { t: ln.b.date, price: ln.b.price }, color: HANDLE, width: 1.5 });
    }
    const h = I(cup.handleLow.date);
    if (h >= 0) {
      dot(h, cup.handleLow.price, HANDLE);
      handleText(h, cup.handleLow.price, `④ Tay cầm ${cup.handleBars} phiên · −${num(cup.handleDepthPct ?? 0, 1)}%${vol(avgVolume(bars, Math.max(0, r), last))}`, pr - 1);
    }
  } else if (ref) {
    for (const [a, z] of [ref.top, ref.bottom]) out.push({ kind: "segment", a: { t: bars[ref.r].date, price: a }, b: { t: bars[last].date, price: z }, color: HANDLE, width: 1.3, dash: [4, 3] });
    dot(ref.low, ref.trough, HANDLE);
    handleText(ref.low, ref.trough, `④ Tay cầm ${ref.bars} phiên${ref.tooLong ? " (quá 25)" : ""} · −${num(ref.depth, 1)}%${vol(avgVolume(bars, ref.r, last))}`, pr - 1);
    out.push({ kind: "hline", t1: bars[ref.r].date, t2: null, labelAlign: "view", price: ref.buy, color: rgba(HANDLE, 0.9), width: 1.2, dash: [5, 4],
      label: { text: `⑤ Điểm mua ${num(ref.buy)} — bộ lọc chưa nhận`, color: HANDLE, priority: pr } });
  }

  // Mức của bộ lọc: giữ nguyên giá, để khớp cảnh báo đang gắn.
  const from = r >= 0 ? bars[r].date : bars[last].date;
  const pivot = forming ? `Pivot của bộ lọc ${num(cup.pivot)} (môi trái + ${num(cup.tick)})` : `⑤ Điểm mua ${num(cup.pivot)} (đỉnh tay cầm + ${num(cup.tick)})`;
  out.push({ kind: "hline", t1: from, t2: null, labelAlign: "view", price: cup.pivot, color: rgba(INK, forming && ref ? 0.35 : 0.9), width: forming && ref ? 1 : 1.2, ...(forming ? { dash: [2, 4] } : {}),
    label: { text: pivot, color: forming && ref ? "#94a3b8" : INK, priority: forming && ref ? pr - 6 : pr } });
  if (!forming) {
    const buyTop = plan?.buyZoneTop ?? cup.pivot * 1.05;
    out.push({ kind: "zone", t1: from, t2: null, top: buyTop, bottom: cup.pivot, fill: rgba(GQ_COLORS.bull, 0.07), stroke: rgba(GQ_COLORS.bull, 0.35), dash: [3, 3],
      label: { text: "Vùng mua (pivot → +5%)", color: GQ_COLORS.bull, priority: pr - 4 } });
    if (cup.handleLow && I(cup.handleLow.date) >= 0) out.push({ kind: "hline", t1: cup.handleLow.date, t2: null, labelAlign: "view", price: cup.handleLow.price, color: rgba("#f43f5e", 0.85), dash: [4, 3], width: 1,
      label: { text: `Đáy tay cầm (thất bại) ${num(cup.handleLow.price)}`, color: "#fda4af", priority: pr - 1 } });
    const after = cup.breakout && I(cup.breakout.date) >= 0 ? cup.breakout.date : from;
    if (plan?.stop) out.push({ kind: "hline", t1: after, t2: null, labelAlign: "view", price: plan.stop, color: rgba("#f43f5e", 0.6), dash: [2, 3], width: 1,
      label: { text: `Cắt lỗ ${num(plan.stop)}`, color: "#fda4af", priority: pr - 5 } });
    if (plan?.target) out.push({ kind: "hline", t1: after, t2: null, labelAlign: "view", price: plan.target, color: rgba(GQ_COLORS.bull, 0.8), dash: [2, 3], width: 1,
      label: { text: `Mục tiêu +20% ${num(plan.target)}${cup.status === "TARGET" ? " ✓" : ""}`, color: GQ_COLORS.bull, priority: pr - 2 } });
  }
  if (cup.breakout && I(cup.breakout.date) >= 0) {
    out.push({ kind: "vline", t: cup.breakout.date, color: rgba(HANDLE, 0.45), dash: [2, 3] });
    out.push({ kind: "ring", t: cup.breakout.date, price: cup.breakout.close, color: GQ_COLORS.bull, r: 5, glow: true });
    text(I(cup.breakout.date), cup.breakout.close, 24, `▲ Phá vỡ ${cup.breakout.date.slice(5)} · KL ${num(cup.breakout.volRatio, 1)}×`, GQ_COLORS.bull, pr);
  }
  if (l >= 0) {
    out.push({ kind: "note", t: cup.leftLip.date, price: cup.leftLip.price, dy: -38, color: "#f8fafc",
      text: `Cốc tay cầm${cup.tierLabel ? ` (${cup.tierLabel})` : ""} · ${forming ? "đang hình thành" : cup.statusLabel}` });
  }
  return out;
}
