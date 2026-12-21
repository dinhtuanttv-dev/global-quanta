// A5 (docs/than-den/07 C10): cảnh báo giá đặt từ thẻ mã. Dùng kho cảnh báo theo tài khoản trên Gateway (cùng kho với 🔔 Cảnh báo
// tab Kỹ thuật, PA4): điều kiện "level" + close: true = máy chủ kiểm theo GIÁ ĐÓNG CỬA sau phiên, khớp với giá trên thẻ.
// Hàm thuần: đọc số người dùng gõ, dựng bản xem trước. Lời báo trung tính, không phải khuyến nghị.
import { ddmm } from "./lines";

export interface LevelCondition { type: "level"; price: number; side: "above" | "below"; close: true }
export interface GenieAlertDraft { symbol: string; kind: "price"; timeframe: "D"; label: string; condition: LevelCondition }

/** Mức xa giá đóng cửa quá 50% coi là gõ nhầm (thiếu / thừa chữ số). */
export const MAX_DISTANCE = 0.5;

const vnd = (x: number) => `${Math.round(x).toLocaleString("vi-VN")} đ`;
const pctVi = (x: number) => `${x > 0 ? "+" : ""}${(x * 100).toFixed(1).replace(".", ",")}%`;

/** "100.000", "100 000", "100000", "100.000 đ" -> 100000. Số lẻ, chữ hay rỗng -> null. Giá cổ phiếu tính bằng đồng, không có phần lẻ. */
export function parsePriceVi(raw: string): number | null {
  const s = raw.trim().replace(/\s*(đ|vnd|vnđ)$/i, "");
  if (!/^\d{1,3}([.\s]\d{3})*$|^\d+$/.test(s)) return null;
  const n = Number(s.replace(/[.\s]/g, ""));
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export type DraftResult = { ok: true; draft: GenieAlertDraft; previewVi: string } | { ok: false; errorVi: string };

/** Bản nháp cảnh báo từ mức người dùng gõ. Mức ≥ giá đóng cửa -> "đóng cửa ≥"; thấp hơn -> "đóng cửa ≤". */
export function alertDraft(symbol: string, close: number | null, asOf: string | null, raw: string): DraftResult {
  if (close == null || !(close > 0)) return { ok: false, errorVi: "Thẻ không có giá đóng cửa nên chưa đặt được cảnh báo." };
  const price = parsePriceVi(raw);
  if (price == null) return { ok: false, errorVi: "Gõ mức giá bằng đồng, ví dụ 100.000." };
  if (price === close) return { ok: false, errorVi: "Mức trùng giá đóng cửa hiện tại; chọn mức cao hơn hoặc thấp hơn." };
  const d = price / close - 1;
  if (Math.abs(d) > MAX_DISTANCE) return { ok: false, errorVi: `Mức cách giá đóng cửa ${pctVi(d)}, quá xa (giới hạn ±50%). Kiểm lại số chữ số.` };
  const side = price > close ? "above" : "below";
  const op = side === "above" ? "≥" : "≤";
  return {
    ok: true,
    draft: { symbol, kind: "price", timeframe: "D", label: `AI Thần đèn · ${symbol} đóng cửa ${op} ${vnd(price)}`, condition: { type: "level", price, side, close: true } },
    previewVi: `Báo khi ${symbol} đóng cửa ${op} ${vnd(price)} (${pctVi(d)} so với giá đóng cửa phiên ${ddmm(asOf)} ${vnd(close)}). ` +
      "Lưu theo tài khoản; máy chủ kiểm sau mỗi phiên theo giá đóng cửa, báo một lần. Xem và xoá ở 🔔 Cảnh báo tab Kỹ thuật.",
  };
}
