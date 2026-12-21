// AI Thần đèn hội thoại A3 (docs/than-den/07 C5, C7, R47): lượt hỏi trong bộ nhớ của sân khấu — không lưu máy, không gửi Gateway.
import type { AskAnswer } from "./types";
import { parseCards, type GenieCard } from "./cards";
import { ddmm } from "./lines";

export const MAX_TURNS = 20;

export interface Turn {
  id: number;
  question: string;
  /** null = đang chờ Gateway (R47: chỉ hiện "Đang trả lời…"). */
  answer: AskAnswer | null;
  cards: GenieCard[];
  error: string | null;
}

/** Thêm lượt mới; giữ tối đa MAX_TURNS lượt gần nhất (C7). */
export function addTurn(list: readonly Turn[], id: number, question: string): Turn[] {
  return [...list, { id, question, answer: null, cards: [], error: null }].slice(-MAX_TURNS);
}

/** Gắn câu trả lời vào đúng lượt theo id (lượt đã bị đẩy ra khỏi danh sách thì bỏ qua — không gắn nhầm lượt khác, C12). */
export function settleTurn(list: readonly Turn[], id: number, result: { answer: AskAnswer } | { error: string }): Turn[] {
  if (!list.some((t) => t.id === id)) return list as Turn[];
  return list.map((t) => (t.id !== id ? t : "answer" in result
    ? { ...t, answer: result.answer, cards: parseCards(result.answer.cards), error: null }
    : { ...t, answer: null, cards: [], error: result.error }));
}

/** C5: cách trả lời — KHÔNG phải độ tin cậy. Bậc C chỉ là chữ, không có hiệu ứng riêng. */
export const TIER_VI: Readonly<Record<NonNullable<AskAnswer["tier"]>, string>> = Object.freeze({
  A: "Quy tắc trên số liệu",
  B: "Trích ghi chú bộ não",
  B0: "Không đủ dữ liệu để trả lời",
  C: "AI tổng hợp, đã đối chiếu số với ghi chú",
  D: "Trợ lý chủ dự án, đã đối chiếu số với nguồn",
});

export function sourcesVi(sources: AskAnswer["sources"]): string | null {
  if (!sources?.length) return null;
  return `Nguồn: ${sources.map((s) => `${s.labelVi}${s.asOf ? ` (${ddmm(s.asOf)})` : ""}`).join(" · ")}`;
}

/** Nút sau câu trả lời: dẫn đường chỉ khi người dùng bấm (C6). */
export function answerActions(a: AskAnswer | null): { kind: "open" | "panel"; labelVi: string }[] {
  if (!a?.focus) return [];
  if (a.focus.panel === "wishes") return [{ kind: "panel", labelVi: "Xem khay điều ước" }];
  if (a.focus.panel === "ledger") return [{ kind: "panel", labelVi: "Mở Đèn nhớ" }];
  if (a.focus.ticker) return [{ kind: "open", labelVi: `Mở phân tích ${a.focus.ticker}` }];
  if (a.focus.tab) return [{ kind: "open", labelVi: "Mở trang phân tích" }];
  return [];
}
