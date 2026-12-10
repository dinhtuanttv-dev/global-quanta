// Lời thoại (Q1: xưng "tôi", gọi "bạn"; câu ngắn; luôn nêu rủi ro). R17: danh sách từ cấm trùng backend askRouter.BANNED_VI.
import type { WishesDoc } from "./types";

export const BANNED_VI = ["chắc chắn", "đảm bảo", "chắc thắng", "nên mua", "nên bán", "lãi chắc", "x2", "cam kết", "không thể thua", "100%"] as const;
export const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
export const hasBanned = (t: string) => BANNED_VI.some((w) => fold(t).includes(fold(w)));

export const TAGLINE_VI = "Đèn sáng khi thị trường có điều đáng nói.";
export const ddmm = (iso: string | null | undefined) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "—");

/** Câu chào khi triệu hồi — theo trạng thái điều ước (R8, R19). */
export function greeting(doc: WishesDoc | null | undefined): string {
  if (!doc) return "Đèn đã sáng. Tôi đang lấy dữ liệu.";
  if (!doc.wishes.length) return doc.reasonVi ?? "Hôm nay tôi không trao điều ước.";
  const n = doc.wishes.length;
  const late = doc.status === "LATE" ? ` Dữ liệu chậm ${doc.sessionsBehind ?? 1} phiên.` : "";
  return `Đèn đã sáng. Dựa trên phiên đóng cửa ${ddmm(doc.date)}, đây là ${n === 3 ? "ba" : n === 2 ? "hai" : "một"} điều ước. Mỗi điều ước đều kèm rủi ro.${late}`;
}

/** Câu tóm tắt khói (MÔ TẢ). */
export function moodLine(hue: number, state: string): string {
  if (state === "offline") return "Khói xám: tôi đang mất dữ liệu thị trường.";
  const tone = hue < 30 ? "đỏ cam: bên giảm chiếm ưu thế" : hue < 70 ? "vàng đồng: hai bên cân bằng" : "xanh: bên tăng chiếm ưu thế";
  return `Khói ${tone}${state === "closed" ? " (số liệu cuối phiên)" : ""}.`;
}
