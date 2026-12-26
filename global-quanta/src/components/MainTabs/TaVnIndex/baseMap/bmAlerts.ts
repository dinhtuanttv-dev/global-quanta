// Cảnh báo của lớp "Nền giá": hai mức cố định (pivot, cắt lỗ) gắn vào Trung tâm cảnh báo có sẵn; máy chủ kiểm sau phiên theo giá ĐÓNG CỬA.
// Mức không tự dời theo nền hay cắt lỗ mới. Hàm thuần.
import type { BaseMapDoc } from "../../../../lib/quant-core/base-map/types";
import type { CenterAlertDraft } from "../../../../lib/ta-command-center/alerts/alertCenter";

export type BmAlertRole = "pivot" | "stop";
export interface BmAlerts { /** Lý do chưa gắn được (chưa đăng nhập…); null = gắn được. */ note: string | null; active: (d: CenterAlertDraft) => boolean; add: (d: CenterAlertDraft) => void }

/** null khi không có mức, phiên chưa đóng (mức còn đổi) hoặc nền nghi giá chưa điều chỉnh. */
export function bmAlertDraft(doc: BaseMapDoc | null | undefined, role: BmAlertRole): CenterAlertDraft | null {
  if (!doc || doc.tf !== "D" || !doc.lastClosed) return null;
  const v = role === "pivot" ? (doc.current && !doc.current.suspect ? doc.current.pivot : null) : doc.stop.now;
  if (v == null || !(v > 0)) return null;
  const price = v >= 1000 ? Math.round(v) : Math.round(v * 100) / 100, text = price.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
  return { kind: "price", timeframe: "D", label: `Nền giá · đóng cửa ${role === "pivot" ? "trên pivot" : "dưới mức cắt lỗ"} ${text}`, condition: { type: "level", price, side: role === "pivot" ? "above" : "below", close: true } };
}
