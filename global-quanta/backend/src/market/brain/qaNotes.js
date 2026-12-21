// Bộ não AI Thần đèn (B4) — Ghi chép phần hỏi đáp (D4): lưu lượt hỏi đáp vào 70-Hoi-dap/ theo lô mỗi giờ.
// R31: không danh tính (không email, userId, IP); câu hỏi được lọc số điện thoại / email / số tài khoản / chuỗi giống khoá.
// R32: nhãn HỎI ĐÁP, Thủ thư không bao giờ trích. R33: chỉ lưu lượt có sources[] và đã qua Kiểm chứng (bậc B / C).
import { BRAIN_ROOT, EVIDENCE, frontmatter } from "./md.js";
import { vnDate } from "./budget.js";

export const QA_DIR = "70-Hoi-dap";
export const QA_NOTES = Object.freeze({ maxBuffer: 500, maxQuestion: 300, maxAnswer: 600 });
const GENERATOR = "brain-qa/B4 (11/12/2026)";

/** Ẩn thông tin cá nhân / bí mật trong văn bản người dùng nhập. */
export function redact(s) {
  return String(s ?? "")
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[đã ẩn]")
    .replace(/\b(sk|pk|rk)-[A-Za-z0-9_-]{12,}\b/g, "[đã ẩn]")
    .replace(/\b(AIza[0-9A-Za-z_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[abp]-[A-Za-z0-9-]{10,})\b/g, "[đã ẩn]")
    .replace(/\b(?=[A-Za-z0-9_-]{24,}\b)(?=[A-Za-z0-9_-]*\d)(?=[A-Za-z0-9_-]*[A-Za-z])[A-Za-z0-9_-]+\b/g, "[đã ẩn]")
    .replace(/(?:\+?84|\b0)[\s.-]?\d{2,3}[\s.-]?\d{3}[\s.-]?\d{3,4}\b/g, "[đã ẩn]")
    .replace(/\b\d{8,}\b/g, "[đã ẩn]")
    .replace(/[\r\n|]+/g, " ").replace(/\s{2,}/g, " ").trim();
}

const hhmm = (ms) => new Date(ms + 7 * 3_600_000).toISOString().slice(11, 16);
const qaPath = (date) => `${BRAIN_ROOT}/${QA_DIR}/Hỏi đáp ${date}.md`;
const head = (date) => `${frontmatter({ type: "hoi-dap", date, evidence: EVIDENCE.QA, source: "/api/genie/ask", generator: GENERATOR, tags: ["hoi-dap"] })}\n# Hỏi đáp ${date}\n\n> ${EVIDENCE.QA} — lượt hỏi đáp ẩn danh của AI Thần đèn, đã lọc thông tin cá nhân. **Không** dùng làm nguồn cho AI (R32), chỉ để thống kê câu hỏi hay gặp.\n`;

export function createQaRecorder({ getVault, now = Date.now, rules = QA_NOTES }) {
  let buf = [];
  return {
    /** Ghi vào bộ đệm (không ghi đĩa). Trả true nếu được nhận. */
    record(question, answer) {
      if (!answer || !["B", "C"].includes(answer.tier) || !answer.sources?.length) return false; // R33
      const q = redact(question).slice(0, rules.maxQuestion);
      if (!q) return false;
      buf.push({ at: now(), tier: answer.tier, intent: answer.intent, q, a: redact(answer.text).slice(0, rules.maxAnswer), src: answer.sources.map((s) => s.labelVi).slice(0, 4) });
      if (buf.length > rules.maxBuffer) buf.shift();
      return true;
    },
    pending: () => buf.length,
    /** Lô mỗi giờ (R35): nối các lượt vào ghi chú của ngày (giờ VN). */
    async flush() {
      if (!buf.length) return 0;
      const items = buf; buf = [];
      const vault = getVault();
      const byDay = new Map();
      for (const it of items) { const d = vnDate(it.at); byDay.set(d, [...(byDay.get(d) ?? []), it]); }
      for (const [date, list] of byDay) {
        const old = (await vault.read(qaPath(date))) ?? head(date);
        const add = list.map((it) => `\n## ${hhmm(it.at)} · bậc ${it.tier} · ${it.intent}\n- Hỏi: ${it.q}\n- Đáp: ${it.a}\n- Nguồn: ${it.src.join("; ")}\n`).join("");
        const md = `${old.replace(/\s+$/, "")}\n${add}`;
        if (Buffer.byteLength(md) > 240 * 1024) continue; // ngày quá nhiều lượt: dừng ghi, giữ dưới trần ghi chú của kho
        await vault.write(qaPath(date), md);
      }
      return items.length;
    },
  };
}
