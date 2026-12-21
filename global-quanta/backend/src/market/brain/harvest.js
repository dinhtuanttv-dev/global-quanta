// Bộ não AI Thần đèn — Thu hoạch (T-109, FEATURE_BRAIN_HARVEST): chủ dự án bấm "Lưu vào Thu hoạch" dưới câu trả lời bậc D
// → ghi chú 80-Thu-hoach/YYYY/MM/… trong kho (đồng bộ lên repo bộ não như mọi ghi chú).
// Không tin chữ từ trình duyệt: Gateway giữ bản câu trả lời ĐÃ KIỂM (chữ, nguồn, model) trong bộ nhớ theo answerId, chỉ người hỏi lưu được.
// Câu có nguồn Nhật ký (journal_*) KHÔNG lưu: Nhật ký mã hoá khi lưu, ghi ra kho (và repo bộ não) là chữ thường.
import { randomUUID } from "node:crypto";
import { BRAIN_ROOT, EVIDENCE, ddmmyyyy, note, safeNodeName } from "./md.js";

export const HARVEST_DIR = "80-Thu-hoach";
export const HARVEST = Object.freeze({ keep: 50, ttlMs: 2 * 3600_000, titleChars: 80 });

const vnDay = (ms) => new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);
const noteLink = (path) => `[[${String(path).replace(/\.md$/, "")}]]`;

/** Nội dung ghi chú Thu hoạch (thuần, có test). */
export function harvestMarkdown({ title, question, text, sources = [], model, provider, savedAt }) {
  const day = vnDay(Date.parse(savedAt));
  const src = sources.map((s) => {
    const when = s.asOf ? ` (${ddmmyyyy(String(s.asOf).slice(0, 10))})` : "";
    if (s.kind === "note" && s.path) return `- [${s.n}] ${s.labelVi}${when} · ${noteLink(s.path)}`;
    return `- [${s.n}] ${s.labelVi}${when}`;
  });
  return note(
    { type: "thu-hoach", title, question, asOf: day, savedAt, tier: "D", provider: provider ?? null, model: model ?? null, evidence: EVIDENCE.EXPLORATORY, sources: sources.length },
    [`# ${title}`, `## Câu hỏi\n${question}`, `## Trả lời (bậc D, ${model ?? provider ?? "AI"}, ${ddmmyyyy(day)})\n${text}`,
      src.length ? `## Nguồn\n${src.join("\n")}` : null,
      "> Câu trả lời AI đã đối chiếu số với nguồn lúc lưu (THĂM DÒ). Số liệu thị trường có thể đã đổi; xem ngày của từng nguồn."],
  );
}

/**
 * deps: getVault(), enabled() (công tắc), onChange(reason) (đồng bộ), now.
 * remember({ userId, question, answer }) → answerId | null  ·  save({ userId, answerId, title? }) → { ok, path } | { ok: false, error }
 */
export function createHarvest({ getVault, enabled = () => false, onChange = () => {}, now = Date.now, rules = HARVEST } = {}) {
  const kept = new Map();
  const sweep = () => {
    const t = now();
    for (const [k, v] of kept) if (t - v.at > rules.ttlMs) kept.delete(k);
    while (kept.size > rules.keep) kept.delete(kept.keys().next().value);
  };
  async function writeUnique(dir, name, text) {
    const vault = getVault();
    for (let k = 1; k < 50; k++) {
      const rel = `${dir}/${name}${k > 1 ? ` (${k})` : ""}.md`;
      if (!(await vault.read(`${BRAIN_ROOT}/${rel}`))) { await vault.write(`${BRAIN_ROOT}/${rel}`, text); return rel; }
    }
    throw new Error("quá nhiều ghi chú trùng tên");
  }
  return {
    remember({ userId, question, answer }) {
      if (!enabled() || !userId || !answer || answer.noData || !answer.text) return null;
      sweep();
      const id = randomUUID();
      kept.set(id, { userId, question: String(question ?? "").slice(0, 600), text: answer.text, sources: answer.sources ?? [], model: answer.model ?? null, provider: answer.provider ?? null, journal: answer.usedJournal === true || (answer.sources ?? []).some((s) => /^journal_/.test(String(s.tool ?? ""))), at: now() });
      return id;
    },
    async save({ userId, answerId, title } = {}) {
      if (!enabled()) return { ok: false, error: "off" };
      sweep();
      const a = typeof answerId === "string" ? kept.get(answerId) : null;
      if (!a || a.saved) return { ok: false, error: "gone" }; // lưu một lần (bản giữ lại cho Phản hồi T-110)
      if (a.userId !== userId) return { ok: false, error: "forbidden" };
      if (a.journal) return { ok: false, error: "journal" }; // lượt có gọi công cụ Nhật ký, dù câu không trích nó
      const t = now(), day = vnDay(t);
      const name = safeNodeName(typeof title === "string" && title.trim() ? title : a.question).slice(0, rules.titleChars) || "Thu hoạch";
      const rel = await writeUnique(`${HARVEST_DIR}/${day.slice(0, 4)}/${day.slice(5, 7)}`, `${day.slice(8, 10)}-${day.slice(5, 7)} ${name}`,
        harvestMarkdown({ title: name, question: a.question, text: a.text, sources: a.sources, model: a.model, provider: a.provider, savedAt: new Date(t).toISOString() }));
      a.saved = true;
      onChange("thu hoạch");
      return { ok: true, path: rel };
    },
    /** T-110: Phản hồi đúng / sai đọc lại bản đã kiểm (không xoá). */
    get(answerId) { sweep(); const a = typeof answerId === "string" ? kept.get(answerId) : null; return a ? { ...a, sources: [...a.sources] } : null; },
    size: () => kept.size,
  };
}
