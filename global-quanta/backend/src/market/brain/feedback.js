// Bộ não AI Thần đèn — Phản hồi đúng / sai cho câu trả lời bậc D (T-110, FEATURE_BRAIN_FEEDBACK).
// Chủ dự án bấm Đúng / Sai (kèm ghi chú ngắn) dưới câu bậc D → lưu vào _state/assist-feedback.json trên Railway Volume
// (thư mục _state không đồng bộ lên repo bộ não). Câu trả lời lấy từ bản Gateway đã giữ theo answerId (harvest.get), không tin chữ gửi lên.
// Câu có nguồn Nhật ký: chỉ lưu câu hỏi, phán quyết và tên nguồn, KHÔNG lưu chữ trả lời (chứa số của Nhật ký mã hoá).
// exportEval(): các câu ĐÚNG thành dòng JSONL hợp lệ cho bộ đánh giá (must_cite = nguồn đã trích); câu SAI thành dòng chú thích "//" để chủ dự án điền đáp án.
import { fold } from "./librarian.js";

export const FEEDBACK_FILE = "_state/assist-feedback.json";
export const FEEDBACK = Object.freeze({ maxItems: 500, noteChars: 300 });
export const VERDICTS = Object.freeze({ dung: "Đúng", sai: "Sai" });

const isJournal = (s) => /^journal_/.test(String(s?.tool ?? ""));
const slim = (s) => ({ n: s.n, kind: s.kind, ...(s.tool ? { tool: s.tool } : {}), ...(s.path ? { path: s.path } : {}), ...(s.heading ? { heading: s.heading } : {}), ...(s.page != null ? { page: s.page } : {}) });

/** Nhóm bộ đánh giá đoán từ nguồn (chủ dự án sửa được khi chép vào bộ đánh giá). */
export function groupOf(sources) {
  if (sources.some(isJournal)) return "nhat-ky";
  if (sources.some((s) => String(s.path ?? "").startsWith("85-Kien-thuc/"))) return "tu-sach";
  if (sources.some((s) => String(s.path ?? "").startsWith("60-Tai-lieu/"))) return "tai-lieu";
  return "lich-su";
}

/** Dòng JSONL bộ đánh giá cho một phản hồi; câu sai → dòng chú thích. */
export function evalLine(item) {
  const id = `ph-${item.id.slice(0, 8)}`;
  const q = String(item.question).replace(/\s+/g, " ").trim().slice(0, 300);
  if (item.verdict === "sai") return `// SAI ${id} (${item.at.slice(0, 10)}): ${q}${item.note ? ` — ghi chú: ${item.note.replace(/\s+/g, " ")}` : ""} — cần điền must_say / must_cite đúng rồi bỏ "//"`;
  const cite = [...new Set(item.sources.map((s) => (s.kind === "tab" ? `tool:${s.tool}` : s.path)).filter(Boolean))].slice(0, 4);
  const section = [...new Set(item.sources.filter((s) => s.kind === "note" && s.page != null).map((s) => `Trang ${s.page}`))].slice(0, 2);
  return JSON.stringify({ id, group: groupOf(item.sources), question: q, must_cite: cite, ...(section.length ? { must_section: section } : {}) });
}

/**
 * deps: getVault(); getAnswer(answerId) → bản đã giữ { userId, question, text, sources, model, provider } | null; enabled(); now.
 */
export function createFeedback({ getVault, getAnswer = () => null, enabled = () => false, now = Date.now, rules = FEEDBACK } = {}) {
  let chain = Promise.resolve();
  const serial = (fn) => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; };
  const load = async () => (await getVault().readJson(FEEDBACK_FILE, null)) ?? { version: "FB-1", items: [] };
  return {
    record({ userId, answerId, verdict, note } = {}) {
      return serial(async () => {
        if (!enabled()) return { ok: false, error: "off" };
        if (!Object.hasOwn(VERDICTS, verdict)) return { ok: false, error: "bad-verdict" };
        const a = getAnswer(answerId);
        if (!a) return { ok: false, error: "gone" };
        if (a.userId !== userId) return { ok: false, error: "forbidden" };
        const journal = a.journal === true || a.sources.some(isJournal);
        const doc = await load();
        const item = { id: answerId, at: new Date(now()).toISOString(), verdict, note: typeof note === "string" && note.trim() ? note.trim().slice(0, rules.noteChars) : null,
          question: a.question, text: journal ? null : a.text, journal, model: a.model, provider: a.provider, sources: a.sources.map(slim) };
        doc.items = [item, ...doc.items.filter((x) => x.id !== answerId)].slice(0, rules.maxItems);
        await getVault().writeJson(FEEDBACK_FILE, doc);
        return { ok: true, verdict, count: doc.items.length };
      });
    },
    async summary() {
      const doc = await load();
      const by = (v) => doc.items.filter((x) => x.verdict === v).length;
      return { total: doc.items.length, dung: by("dung"), sai: by("sai"), latest: doc.items.slice(0, 20).map(({ text, ...x }) => x) };
    },
    async exportEval() {
      const doc = await load();
      const seen = new Set();
      const lines = [];
      for (const it of doc.items) { const k = fold(it.question); if (seen.has(k)) continue; seen.add(k); lines.push(evalLine(it)); }
      return `// Phản hồi bậc D (T-110) xuất ${new Date(now()).toISOString().slice(0, 10)}: câu ĐÚNG là dòng hợp lệ, câu SAI là chú thích cần điền đáp án. Xem lại trước khi thêm vào bộ đánh giá.\n${lines.join("\n")}\n`;
    },
  };
}
