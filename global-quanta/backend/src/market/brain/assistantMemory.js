// Bộ não AI Thần đèn — nhớ hội thoại của bậc D (T-120, phương án A PR A3, FEATURE_BRAIN_ASSIST_MEMORY).
// Giữ 10 lượt hỏi đáp gần nhất của MỘT cuộc hỏi (conversationId do trình duyệt sinh) để câu hỏi tiếp nối như "còn mã thứ hai thì sao?"
// hiểu đúng ngữ cảnh. Chỉ trong bộ nhớ Gateway (không ghi đĩa, không ghi kho, mất khi khởi động lại), hết hạn sau 2 giờ không hỏi,
// khoá theo người hỏi + cuộc hỏi (người khác không đọc được). Chỉ lưu câu trả lời ĐÃ KIỂM của bậc D, bỏ số nguồn [n] (số nguồn của lượt cũ
// không còn nghĩa ở lượt mới); số liệu của lượt mới vẫn phải lấy lại từ công cụ và qua bộ kiểm số như cũ.
// Công tắc tắt (mặc định): không nhớ gì, mỗi câu là một lượt riêng như trước.

export const MEMORY_RULES = Object.freeze({ maxTurns: 10, ttlMs: 2 * 3_600_000, maxConvs: 200, maxQ: 600, maxA: 1_500 });
export const CONV_ID = /^[A-Za-z0-9_-]{8,64}$/;
/** Lời dặn thêm khi lượt có lịch sử. */
export const MEMORY_GUIDELINE = "Các lượt trước trong hội thoại chỉ để hiểu câu hỏi tiếp nối (\"mã thứ hai\", \"còn nó thì sao\"). Câu trả lời cũ không có nguồn trong lượt này: mọi số liệu phải lấy lại bằng công cụ và ghi số nguồn [n] của lượt này.";

const clip = (s, n) => { const t = String(s ?? "").trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
/** Bỏ số nguồn [n] và ghi chú "(Đã bỏ … câu …)" khỏi câu trả lời đã lưu. */
export const stripMarks = (s) => String(s ?? "").replace(/\s*\[\d{1,2}\]/g, "").replace(/\s*\(Đã bỏ \d+ câu không kiểm được\.\)/g, "").replace(/\s{2,}/g, " ").trim();

/** conversationId hợp lệ hoặc null. */
export const convIdOf = (raw) => (typeof raw === "string" && CONV_ID.test(raw) ? raw : null);

export function createConversationMemory({ enabled = () => false, now = Date.now, rules = MEMORY_RULES } = {}) {
  const convs = new Map(); // key → { at, turns: [{ q, a }] }
  const on = () => { try { return enabled() === true; } catch { return false; } };
  const keyOf = (userId, convId) => (userId && convIdOf(convId) ? `${userId}\u0000${convId}` : null);
  const sweep = () => {
    const t = now();
    for (const [k, c] of convs) if (t - c.at > rules.ttlMs) convs.delete(k);
    while (convs.size > rules.maxConvs) convs.delete(convs.keys().next().value); // cũ nhất trước (Map giữ thứ tự chèn)
  };
  return {
    enabled: on,
    /** Lịch sử dạng messages (cũ → mới) cho engine, hoặc []. */
    history(userId, convId) {
      if (!on()) return [];
      const k = keyOf(userId, convId);
      if (!k) return [];
      sweep();
      const c = convs.get(k);
      return c ? c.turns.flatMap((x) => [{ role: "user", content: x.q }, { role: "assistant", content: x.a }]) : [];
    },
    /** Ghi một lượt đã kiểm. */
    remember(userId, convId, question, answer) {
      if (!on()) return false;
      const k = keyOf(userId, convId);
      const a = stripMarks(answer);
      if (!k || !a) return false;
      const c = convs.get(k) ?? { at: 0, turns: [] };
      c.turns.push({ q: clip(question, rules.maxQ), a: clip(a, rules.maxA) });
      if (c.turns.length > rules.maxTurns) c.turns.splice(0, c.turns.length - rules.maxTurns);
      c.at = now();
      convs.delete(k); convs.set(k, c); // đưa lên cuối (mới nhất)
      sweep();
      return true;
    },
    /** Xoá một cuộc hỏi (nút "Cuộc hỏi mới" trên giao diện). */
    forget(userId, convId) { const k = keyOf(userId, convId); return k ? convs.delete(k) : false; },
    size: () => convs.size,
  };
}
