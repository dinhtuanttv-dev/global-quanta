// PA4 (16/12/2026, docs/price-action-dock): cảnh báo từ thẻ setup Price Action — "đóng cửa vượt mức kích hoạt" và "đóng cửa thủng cắt lỗ".
// Cùng quy tắc với engine pa-book-2 (kích hoạt / vô hiệu theo GIÁ ĐÓNG CỬA), dùng kho cảnh báo theo tài khoản trên Gateway (close: true =
// chỉ kiểm sau phiên, không đòi khối lượng). Chỉ khung Ngày (máy chủ kiểm giá đóng cửa ngày). Lời báo trung tính — không phải khuyến nghị.
import type { CenterAlertDraft } from "../ta-command-center/alerts/alertCenter.ts";
import { PATTERN_VI, SETUP_VI } from "./summary.ts";
import type { PASetup } from "./types.ts";

export type PaAlertRole = "trigger" | "stop";

const f = (v: number) => Math.round(v).toLocaleString("vi-VN");

/** Vai trò cảnh báo gắn được cho setup: đang chờ -> kích hoạt + cắt lỗ; đã kích hoạt -> chỉ cắt lỗ; còn lại -> không. */
export function paAlertRoles(s: PASetup): PaAlertRole[] {
  if (s.state === "forming") return [...(s.entryReference != null ? ["trigger" as const] : []), ...(s.invalidationLevel != null ? ["stop" as const] : [])];
  if (s.state === "triggered") return s.invalidationLevel != null ? ["stop"] : [];
  return [];
}

/**
 * Bản nháp cảnh báo. Mua: kích hoạt = đóng cửa ≥ mức kích hoạt, cắt lỗ = đóng cửa ≤ mức cắt lỗ.
 * Bán (thoát / tránh mua): kích hoạt = đóng cửa ≤ mức kích hoạt, cắt lỗ = đóng cửa ≥ mức cắt lỗ.
 * (Engine dùng so sánh chặt; kho cảnh báo dùng ≥ / ≤ — chênh nhau đúng một trường hợp đóng cửa BẰNG mức.)
 */
export function paAlertDraft(s: PASetup, role: PaAlertRole): CenterAlertDraft | null {
  const price = role === "trigger" ? s.entryReference : s.invalidationLevel;
  if (price == null || !Number.isFinite(price) || price <= 0) return null;
  const bull = s.direction === "bullish";
  const side: "above" | "below" = (role === "trigger") === bull ? "above" : "below";
  const what = role === "trigger" ? `đóng cửa ${bull ? "vượt" : "thủng"} kích hoạt ${f(price)}` : `đóng cửa ${bull ? "thủng" : "vượt"} cắt lỗ ${f(price)}`;
  return {
    kind: "price", timeframe: "D",
    label: `Price Action · ${bull ? "mua" : "bán"} ${SETUP_VI[s.kind]} · ${PATTERN_VI[s.patternId]} ${s.confirmedDate} · ${what}`,
    condition: { type: "level", price, side, close: true },
  };
}
