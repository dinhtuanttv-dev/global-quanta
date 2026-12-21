// Bộ não AI Thần đèn (B4) — tác nhân BIÊN TẬP (không LLM): ghép claim đã kiểm thành câu ≤ 480 ký tự (vừa phụ đề, D3),
// gắn nhãn bằng chứng của các ghi chú đã dùng (R27), dựng sources[] theo hợp đồng cũ, chặn từ cấm lần cuối (R17).
import { hasBanned } from "../genie/askRouter.js";

export const EDITOR = Object.freeze({ maxChars: 480 });

export const sourceOf = (p) => ({ id: `brain:${p.path}`, labelVi: `Ghi chú ${p.title}`, asOf: p.asOf ?? null });
const sentence = (s) => { const t = s.trim().replace(/\s+/g, " "); return /[.!?…]$/.test(t) ? t : `${t}.`; };

/** Cắt ở ranh giới câu nếu được, không thì ranh giới từ. */
function fit(sentences, budget) {
  const out = [];
  let used = 0;
  for (const s of sentences) {
    const add = s.length + (out.length ? 1 : 0);
    if (used + add > budget) {
      if (!out.length) { const cut = s.slice(0, budget - 1); out.push(`${cut.slice(0, Math.max(cut.lastIndexOf(" "), budget * 0.6)).replace(/[\s,;:·]+$/, "")}…`); }
      break;
    }
    out.push(s); used += add;
  }
  return out;
}

/** kept: claim đã qua Kiểm chứng (mỗi claim có .passage). suffix: câu dẫn đường của bậc A (vd. "Tôi đưa bạn tới đó."). */
export function editAnswer({ kept, suffix = "", rules = EDITOR }) {
  if (!kept?.length) return null;
  const used = [...new Map(kept.map((c) => [c.passage.path + c.passage.heading, c.passage])).values()];
  const labels = [...new Set(used.map((p) => p.evidence).filter(Boolean))];
  const tag = `(AI tóm tắt từ ${used.length} ghi chú${labels.length ? `; nhãn ${labels.join(", ")}` : ""}.)`;
  const tail = [tag, suffix].filter(Boolean).join(" ");
  const body = fit(kept.map((c) => sentence(c.text)), rules.maxChars - tail.length - 1);
  if (!body.length) return null;
  const text = `${body.join(" ")} ${tail}`;
  if (hasBanned(text)) return null;
  const sources = [...new Map(used.map((p) => [p.path, sourceOf(p)])).values()].slice(0, 4);
  return { text, sources, passages: used };
}
