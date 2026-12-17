// A5 (docs/than-den/07 C11): 2–3 câu hỏi tiếp dựng bằng quy tắc ở trình duyệt, theo ý định câu vừa hỏi và mã vừa hỏi.
// Bấm chỉ điền vào ô hỏi, KHÔNG tự gửi (không tốn lượt /ask). Mọi câu đều khớp một ý định Gateway hiểu (askRouter INTENTS).
import type { AskAnswer, WishesDoc } from "./types";

export const MAX_FOLLOW_UPS = 3;
const norm = (s: string) => s.trim().toLowerCase().replace(/[?!.\s]+$/g, "");

/**
 * @param answer câu trả lời mới nhất
 * @param ticker mã của thẻ trong câu trả lời (nếu có)
 * @param asked các câu đã hỏi trong hội thoại (không gợi ý lại)
 * @param wishes khay điều ước (lấy mã để gợi ý "X thế nào?")
 */
export function followUps(answer: AskAnswer | null, ticker: string | null, asked: readonly string[], wishes: WishesDoc | null): string[] {
  if (!answer) return [];
  const wishTickers = (wishes?.wishes ?? []).map((w) => w.symbol).filter((s) => s !== ticker);
  const ask = (t: string) => `${t} thế nào?`;
  let pool: string[];
  switch (answer.intent) {
    case "TICKER": pool = ["Thị trường hôm nay?", ...wishTickers.slice(0, 1).map(ask), "Điều ước hôm nay"]; break;
    case "MARKET": pool = ["Điều ước hôm nay", "Tiền mặt", ...wishTickers.slice(0, 1).map(ask)]; break;
    case "WISHES": pool = [...wishTickers.slice(0, 2).map(ask), "Đèn nhớ: điều ước đúng sai thế nào?"]; break;
    case "CASH": pool = ["Thị trường hôm nay?", "Điều ước hôm nay"]; break;
    case "LEDGER": pool = ["Điều ước hôm nay", "Thị trường hôm nay?"]; break;
    default: pool = ["Thị trường hôm nay?", "Điều ước hôm nay", ...wishTickers.slice(0, 1).map(ask)];
  }
  const seen = new Set(asked.map(norm));
  const out: string[] = [];
  for (const q of pool) { const k = norm(q); if (!seen.has(k)) { seen.add(k); out.push(q); } }
  return out.slice(0, MAX_FOLLOW_UPS);
}
