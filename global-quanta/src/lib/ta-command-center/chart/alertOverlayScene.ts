// Smart Note Blueprint v2 — Bước 2 (03/12/2026): LỚP PHỦ CẢNH BÁO TRÊN CHART — song song với pringSceneItems (không sửa pringScene.ts).
// Đổi (1) cảnh báo đang bật gắn mô hình (chuông), (2) điểm dự kiến kích hoạt của mô hình Top-Fit đang phát triển (vòng nét đứt + chuông chờ),
// (3) nến hội tụ với mức của mô hình (vòng phát sáng) thành SceneItem "ring". Hàm thuần.
import { LABEL_PRIORITY, type SceneItem } from "./scene";
import type { ConfluenceSignal } from "../patterns/candleConfluence";

/** Màu theo chuẩn thị giác: cảnh báo / phá vỡ = hổ phách, hội tụ tăng = xanh, thất bại / giảm = đỏ. */
export const PIN_COLOR = { alert: "#FFB020", bull: "#00F5A0", bear: "#FF0055" } as const;

export interface PinAlert {
  /** Id cảnh báo (interactiveId trên chart). */
  id: string;
  /** Ngày neo + giá đã quy về hiện tại (đường động: giá nội suy tại nến cuối). */
  date: string; price: number;
  label: string;
  role?: "breakout" | "pullback" | "fail" | "target1" | "developing";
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
    out.push({ kind: "ring", t: s.date, price: s.price, color, r: 5, glow: true, interactiveId: id, emphasis: ems.has(id),
      label: { text: `${s.label} @ ${s.level}`, color, priority: pr - 5 } });
  }
  if (inp.topFit) {
    const f = inp.topFit;
    out.push({ kind: "ring", t: f.date, price: f.price, color: PIN_COLOR.alert, r: 6, dashed: true, bell: "armed", interactiveId: f.id, emphasis: ems.has(f.id),
      label: { text: `${f.label} ~${fmt(f.price)}`, color: PIN_COLOR.alert, priority: pr } });
  }
  for (const a of inp.alerts ?? []) {
    const color = a.role === "fail" ? PIN_COLOR.bear : PIN_COLOR.alert;
    out.push({ kind: "ring", t: a.date, price: a.price, color, r: 5, glow: a.triggered, bell: a.triggered ? "triggered" : "armed", interactiveId: a.id, emphasis: ems.has(a.id),
      label: { text: `🔔 ${a.label} ${fmt(a.price)}`, color, priority: pr } });
  }
  return out;
}
