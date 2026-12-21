// Bộ não AI Thần đèn (B1, docs/than-den/04): tiện ích Markdown chuẩn Obsidian — frontmatter YAML an toàn, tên nút liên kết, định dạng số kiểu Việt.
// Hàm thuần, tất định (không phụ thuộc ICU của máy chạy) để ghi chú dựng lại luôn ra cùng một nội dung.

export const BRAIN_ROOT = "Global Quanta";
/** Nhãn bằng chứng của ghi chú (R27). HỎI ĐÁP không bao giờ là nguồn cho AI (R32). */
export const EVIDENCE = Object.freeze({ PASS: "ĐẠT", FAIL: "KHÔNG ĐẠT", EXPLORATORY: "THĂM DÒ", DESCRIPTIVE: "MÔ TẢ", RETRO: "HỒI CỨU", QA: "HỎI ĐÁP" });

const fin = (x) => typeof x === "number" && Number.isFinite(x);

/** Ký tự Obsidian không cho trong tên nút / tên tệp. */
export const safeNodeName = (s) => String(s ?? "").replace(/[[\]|#^\\/:*?"<>]/g, " ").replace(/\s{2,}/g, " ").trim();
export const link = (name, alias = null) => (alias ? `[[${safeNodeName(name)}|${safeNodeName(alias)}]]` : `[[${safeNodeName(name)}]]`);

function yamlScalar(v) {
  if (v == null) return "null";
  if (typeof v === "boolean") return v ? "true" : "false";
  if (fin(v)) return String(v);
  const s = String(v);
  // Luôn đặt trong nháy kép: tránh YAML hiểu nhầm "ĐẠT", ngày, "no", dấu hai chấm.
  return `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, " ")}"`;
}

/** Frontmatter YAML: chỉ chuỗi / số / bool / null / mảng phẳng. Khoá giữ đúng thứ tự truyền vào. */
export function frontmatter(obj) {
  const lines = ["---"];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      if (!v.length) { lines.push(`${k}: []`); continue; }
      lines.push(`${k}:`);
      for (const x of v) lines.push(`  - ${yamlScalar(x)}`);
    } else lines.push(`${k}: ${yamlScalar(v)}`);
  }
  lines.push("---");
  return lines.join("\n");
}

/** Số kiểu Việt: dấu chấm phân nghìn, dấu phẩy thập phân. */
export function vnNum(x, digits = 0) {
  if (!fin(x)) return "—";
  const neg = x < 0, abs = Math.abs(x);
  const [int, dec] = abs.toFixed(digits).split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${neg ? "−" : ""}${grouped}${dec ? `,${dec}` : ""}`;
}
/** Tỷ lệ (0,0482) → "4,82%"; signed thêm dấu +. */
export function vnPct(x, digits = 2, signed = false) {
  if (!fin(x)) return "—";
  const s = vnNum(x * 100, digits);
  return `${signed && x > 0 ? "+" : ""}${s}%`;
}
export const ddmmyyyy = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(String(iso ?? "")) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "—");

/** Bảng Markdown; ô được làm sạch ký tự "|" và xuống dòng. */
export function table(head, rows) {
  const cell = (c) => String(c ?? "—").replace(/\|/g, "/").replace(/\r?\n/g, " ");
  return [`| ${head.map(cell).join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.map(cell).join(" | ")} |`)].join("\n");
}

/** Ghép ghi chú: frontmatter + các khối, bỏ khối rỗng, kết thúc bằng một dòng trống. */
export function note(fm, blocks) {
  return `${frontmatter(fm)}\n\n${blocks.filter((b) => b != null && String(b).trim() !== "").join("\n\n")}\n`;
}
