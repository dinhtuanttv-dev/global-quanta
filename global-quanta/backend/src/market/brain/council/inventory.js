// Bộ não AI Thần đèn — Hội đồng phương pháp, M0: kiểm kê kho sách (CHỈ ĐỌC). Dùng bởi backend/scripts/council-inventory.mjs.
// Với mỗi sách đã nạp (thẻ 60-Tai-lieu có mục "## Trang N"): số trang có chữ, có phải chữ đọc từ ảnh, phương pháp nào khớp tên sách,
// số thẻ nháp đang chờ duyệt và số thẻ đã duyệt của Người học. Với mỗi phương pháp: có sách chưa, có thẻ đã duyệt chưa.
// Không ghi gì vào kho.
import { BRAIN_ROOT } from "../md.js";
import { fold } from "../librarian.js";
import { KNOWLEDGE_DIR, PENDING_DIR } from "../scholar.js";
import { METHODS } from "./methods.js";
import { createPassageIndex } from "./passages.js";

/** Tên thư mục thẻ của sách → khoá so khớp với tên sách (bỏ dấu, chỉ chữ số). */
const key = (s) => fold(s).replace(/[^a-z0-9]+/g, " ").trim();

/** Đếm thẻ theo thư mục sách: "Global Quanta/85-Kien-thuc/<sách>/<thẻ>.md" (bỏ _cho-duyet) hoặc "…/_cho-duyet/<sách>/<thẻ>.md". */
function countCards(rels, base) {
  const by = new Map(), pre = `${BRAIN_ROOT}/${base}/`;
  for (const r of rels) {
    if (!r.startsWith(pre)) continue;
    const segs = r.slice(pre.length).split("/");
    if (segs.length !== 2 || segs[0] === "_cho-duyet") continue;
    by.set(segs[0], (by.get(segs[0]) ?? 0) + 1);
  }
  return by;
}

/** Thẻ của sách: thư mục có khoá trùng, hoặc khoá này chứa khoá kia (tên thư mục thẻ có thể bị rút gọn). */
function cardsFor(title, by) {
  const k = key(title);
  let n = 0;
  for (const [dir, c] of by) { const d = key(dir); if (d && (d === k || k.includes(d) || d.includes(k))) n += c; }
  return n;
}

/** → { builtAt, books: [...], methods: [...], totals } */
export async function inventoryOf({ vault, now = Date.now, log = console } = {}) {
  const idx = createPassageIndex({ getVault: () => vault, now, log });
  const books = await idx.books();
  const allK = await vault.list(`${KNOWLEDGE_DIR}/`);
  const pending = countCards(allK, PENDING_DIR), approved = countCards(allK, KNOWLEDGE_DIR);
  const scholar = (await vault.readJson("_state/scholar.json", null)) ?? null;
  const rows = books.map((b) => ({ ...b, draftCards: cardsFor(b.title, pending), approvedCards: cardsFor(b.title, approved) }))
    .sort((a, b) => a.title.localeCompare(b.title));
  const methods = METHODS.map((m) => {
    const mine = rows.filter((b) => b.methods.includes(m.id));
    return { id: m.id, labelVi: m.labelVi, kind: m.kind, books: mine.length, pages: mine.reduce((s, b) => s + b.pages, 0),
      approvedCards: mine.reduce((s, b) => s + b.approvedCards, 0), evidence: m.evidence.status };
  });
  const sum = (f) => rows.reduce((s, b) => s + f(b), 0);
  return {
    builtAt: new Date(now()).toISOString(), books: rows, methods,
    unmatchedBooks: rows.filter((b) => !b.methods.length).map((b) => b.title),
    totals: { books: rows.length, pages: sum((b) => b.pages), ocrBooks: rows.filter((b) => b.ocr).length, draftCards: sum((b) => b.draftCards),
      approvedCards: sum((b) => b.approvedCards), scholarDocs: scholar && typeof scholar === "object" ? Object.keys(scholar.docs ?? scholar).length : null },
  };
}

/** Bảng Markdown để đọc nhanh. */
export function inventoryMarkdown(inv) {
  const n = (x) => Number(x ?? 0).toLocaleString("vi-VN");
  const lines = [
    `# Kiểm kê kho sách cho Hội đồng phương pháp (${inv.builtAt.slice(0, 10)})`, "",
    `${n(inv.totals.books)} sách, ${n(inv.totals.pages)} trang có chữ, ${n(inv.totals.ocrBooks)} sách đọc từ ảnh. Thẻ nháp chờ duyệt: ${n(inv.totals.draftCards)}; thẻ đã duyệt: ${n(inv.totals.approvedCards)}.`, "",
    "## Theo phương pháp", "", "| Phương pháp | Loại | Sách | Trang | Thẻ đã duyệt | Kiểm định |", "| --- | --- | --- | --- | --- | --- |",
    ...inv.methods.map((m) => `| ${m.labelVi} | ${m.kind} | ${n(m.books)} | ${n(m.pages)} | ${n(m.approvedCards)} | ${m.evidence} |`), "",
    "## Theo sách", "", "| Sách | Trang | Đọc từ ảnh | Phương pháp | Thẻ nháp | Thẻ đã duyệt |", "| --- | --- | --- | --- | --- | --- |",
    ...inv.books.map((b) => `| ${b.title.replace(/\|/g, "/")} | ${n(b.pages)} | ${b.ocr ? "có" : "không"} | ${b.methods.join(", ") || "—"} | ${n(b.draftCards)} | ${n(b.approvedCards)} |`),
  ];
  if (inv.unmatchedBooks.length) lines.push("", `Sách chưa gắn phương pháp nào (${inv.unmatchedBooks.length}): ${inv.unmatchedBooks.join("; ")}.`);
  return `${lines.join("\n")}\n`;
}
