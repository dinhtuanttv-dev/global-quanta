// Bộ não AI Thần đèn (B4) — tác nhân KIỂM CHỨNG (không LLM). R25: claim không trỏ được tới đoạn trích → bỏ.
// R26: mọi con số trong claim phải truy được về CHÍNH đoạn nó trỏ tới (dùng auditNumbers sẵn có, cho phép làm tròn); lệch → bỏ claim, đếm numberMismatch.
// R17: claim chứa từ cấm → bỏ.
import { auditNumbers } from "../catalystChat/numberAudit.js";
import { hasBanned } from "../genie/askRouter.js";

/** Nguồn đối chiếu số của một đoạn: tiêu đề, mục, ngày dữ liệu, các dòng. */
const numberSource = (p) => [p.title, p.heading, p.asOf, p.date, ...(p.lines ?? [])].filter(Boolean);

export function verifyClaims({ question, claims, passages }) {
  const kept = [], dropped = [];
  let numberMismatch = 0;
  for (const c of claims ?? []) {
    const p = passages[c.src - 1];
    if (!p) { dropped.push({ ...c, why: "không nguồn" }); continue; }
    if (hasBanned(c.text)) { dropped.push({ ...c, why: "từ cấm" }); continue; }
    const bad = auditNumbers(c.text, numberSource(p), question);
    if (bad.length) { numberMismatch++; dropped.push({ ...c, why: `số lệch: ${bad.join(", ")}` }); continue; }
    kept.push({ ...c, passage: p });
  }
  return { kept, dropped, numberMismatch };
}

/** Kiểm lần cuối trên cả câu đã biên tập (chốt an toàn): mọi số phải có trong các đoạn đã dùng. */
export function finalAudit(text, passages, question) {
  return auditNumbers(text, passages.flatMap(numberSource), question);
}
