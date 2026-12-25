// T-235 Bản tin tổng hợp — luật câu chữ. Bản tin chỉ MÔ TẢ trạng thái: không có từ ngữ xác suất thắng, mua / bán, khuyến nghị.
// Cụm cấm = BANNED_RE của Gateway (backend/src/market/strategies/patternExplain.js:18) + "tin cậy", "% thắng" (thẻ Wyckoff cũ in "Tin cậy N%").
// Lọc theo CỤM TỪ, không lọc chữ "mua" / "bán" đơn lẻ: "quá bán", "quá mua", "lực bán" là thuật ngữ mô tả hợp lệ.
// Vì vậy câu miễn trừ KHÔNG được chứa từ trong cụm cấm (kể cả dạng phủ định "không phải xác suất").

export const BRIEF_BANNED_RE = /xác suất|tỷ lệ thắng|tỉ lệ thắng|đáng tin nhất|chắc chắn|đảm bảo|nên mua|nên bán|mua vào|bán ra|khuyến nghị|điểm mua|điểm bán|cơ hội mua|chốt lời|cắt lỗ ngay|tin cậy|%\s*thắng/i;

export const BRIEF_LABEL = "Mô tả, chưa kiểm định";
export const BRIEF_NO_EDGE = "Chưa có lợi thế T+20 đã kiểm định.";
export const BRIEF_FOOTER = "Chỉ mô tả trạng thái, không phải tín hiệu giao dịch.";

/** Số kiểu Việt Nam (dấu phẩy thập phân). */
export const vn = (v: number, d = 1) => v.toLocaleString("vi-VN", { maximumFractionDigits: d, minimumFractionDigits: d });
/** Giá: ≥ 1.000 làm tròn số nguyên, nhỏ hơn giữ 2 chữ số. */
export const vnPrice = (v: number) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString("vi-VN") : v.toLocaleString("vi-VN", { maximumFractionDigits: 2 }));
/** "2026-12-24" → "24/12/2026". */
export const vnDate = (d: string | null | undefined) => (d && /^\d{4}-\d{2}-\d{2}/.test(d) ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—");

/** Mọi chuỗi bản tin sinh ra phải qua hàm này trong test. */
export function bannedIn(texts: readonly string[]): string[] {
  return texts.filter((t) => BRIEF_BANNED_RE.test(t));
}

/** Dòng Elliott Pro cho Bản tin: bỏ tiền tố "EW" và phần "MT …" (giá mục tiêu — Bản tin không hiện mục tiêu, Elliott chưa đo). */
export function elliottBriefLine(text: string | null): string | null {
  if (!text) return null;
  const parts = text.split(" · ").filter((x) => x && x !== "EW" && !/^MT\b/.test(x) && !/mục tiêu/i.test(x));
  return parts.length ? `Elliott v3 (chưa đo): ${parts.join(" · ")}` : null;
}
