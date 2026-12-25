// Smart Note Blueprint v2 — Bước 2 (03/12/2026): LỚP PHỦ CẢNH BÁO TRÊN CHART — song song với pringSceneItems (không sửa pringScene.ts).
// Đổi (1) cảnh báo đang bật gắn mô hình (chuông), (2) điểm dự kiến kích hoạt của mô hình Top-Fit đang phát triển (vòng nét đứt + chuông chờ),
// (3) nến hội tụ với mức của mô hình (vòng phát sáng) thành SceneItem "ring". Hàm thuần.
// SN2 (05/12/2026): cảnh báo (1) không còn là chuông chồng nhau ở nến cuối — mỗi MỨC GIÁ một "alertLine" kiểu TradingView
// (đường nét đứt + thẻ chuông mép phải); cảnh báo gần trùng mức (±0,3% — hai đường không tách được bằng mắt) gộp một thẻ "×n".
import { LABEL_PRIORITY, type SceneItem } from "./scene";
import type { ConfluenceSignal } from "../patterns/candleConfluence";

/** Màu theo chuẩn thị giác: cảnh báo / phá vỡ = hổ phách, hội tụ tăng = xanh, thất bại / giảm = đỏ. */
export const PIN_COLOR = { alert: "#FFB020", bull: "#00F5A0", bear: "#FF0055", /* T-231: chuông Elliott */ wave: "#a78bfa" } as const;

export interface PinAlert {
  /** Id cảnh báo (interactiveId trên chart). */
  id: string;
  /** Ngày neo + giá đã quy về hiện tại (đường động: giá nội suy tại nến cuối). */
  date: string; price: number;
  label: string;
  role?: "breakout" | "pullback" | "fail" | "target1" | "developing" | "ewDone" | "ewTarget";
  triggered: boolean;
}
export interface TopFitPin { id: string; date: string; price: number; label: string }
export interface AlertOverlayInput {
  alerts?: PinAlert[];
  topFit?: TopFitPin | null;
  confluence?: (ConfluenceSignal & { id?: string })[];
  /** Id đang rê chuột / chọn từ Smart Note — vẽ nổi bật. */
  emphasisId?: string | null;
  /** Nhiều id cùng nổi bật (rê chuột vào thẻ: điểm Top-Fit + mọi chuông của mô hình đó). */
  emphasisIds?: string[];
}

const fmt = (v: number) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString("vi-VN") : v.toLocaleString("vi-VN", { maximumFractionDigits: 2 }));
export const confluenceId = (s: ConfluenceSignal) => `cf:${s.date}:${s.kind}`;

export function alertOverlayItems(inp: AlertOverlayInput): SceneItem[] {
  const out: SceneItem[] = [], pr = LABEL_PRIORITY.user;
  const ems = new Set([...(inp.emphasisIds ?? []), ...(inp.emphasisId ? [inp.emphasisId] : [])]);
  for (const s of inp.confluence ?? []) {
    const id = s.id ?? confluenceId(s), color = s.direction === "bull" ? PIN_COLOR.bull : PIN_COLOR.bear;
    // T-148: có râu nến -> vòng ngay ngoài râu (tăng: dưới đáy, giảm: trên đỉnh), nhãn tách thành chữ ngoài vòng — không đè thân nến,
    // và cách thêm một tầng chữ để không trùng nhãn điểm mô hình ("Đỉnh 1" vẽ ngay trên / dưới điểm).
    const tip = s.direction === "bull" ? s.low : s.high;
    if (tip != null && Number.isFinite(tip)) {
      out.push({ kind: "ring", t: s.date, price: tip, color, r: 5, glow: true, interactiveId: id, emphasis: ems.has(id) });
      out.push({ kind: "text", t: s.date, price: tip, dy: s.direction === "bull" ? 30 : -22, label: { text: `${s.label} @ ${s.level}`, color, priority: pr - 5 } });
    } else out.push({ kind: "ring", t: s.date, price: s.price, color, r: 5, glow: true, interactiveId: id, emphasis: ems.has(id),
      label: { text: `${s.label} @ ${s.level}`, color, priority: pr - 5 } });
  }
  if (inp.topFit) {
    const f = inp.topFit;
    out.push({ kind: "ring", t: f.date, price: f.price, color: PIN_COLOR.alert, r: 6, dashed: true, bell: "armed", interactiveId: f.id, emphasis: ems.has(f.id),
      label: { text: `${f.label} ~${fmt(f.price)}`, color: PIN_COLOR.alert, priority: pr } });
  }
  const groups: { price: number; color: string; triggered: boolean; ids: string[]; labels: string[] }[] = [];
  for (const a of inp.alerts ?? []) {
    if (!(a.price > 0)) continue;
    const color = a.role === "fail" ? PIN_COLOR.bear : a.role === "ewDone" || a.role === "ewTarget" ? PIN_COLOR.wave : PIN_COLOR.alert;
    const g = groups.find((x) => Math.abs(x.price - a.price) / a.price <= 0.003 && x.color === color);
    if (g) { g.ids.push(a.id); g.labels.push(a.label); g.triggered ||= a.triggered; }
    else groups.push({ price: a.price, color, triggered: a.triggered, ids: [a.id], labels: [a.label] });
  }
  for (const g of groups) {
    const n = g.ids.length;
    out.push({ kind: "alertLine", price: g.price, color: g.color, triggered: g.triggered, ids: g.ids, text: `${fmt(g.price)}${n > 1 ? ` ×${n}` : ""}`,
      title: n > 1 ? `${g.labels[0]} +${n - 1}` : g.labels[0], emphasis: g.ids.some((id) => ems.has(id)) });
  }
  return out;
}
