// Bộ não AI Thần đèn — Hội đồng phương pháp, M2: trích nguyên văn từ trang sách gốc (FEATURE_BRAIN_COUNCIL).
// Nguồn trích là CHỮ GỐC của từng trang trong thẻ 60-Tai-lieu (mục "## Trang N", trích thẳng từ PDF lúc tải lên, không qua AI),
// không phải thẻ kiến thức do Người học rút (thẻ nháp không bao giờ là nguồn). Nhờ vậy trích được mà không cần duyệt hết thẻ.
// Ba luật chống bịa:
//   1. Câu trích là một đoạn liền trong chữ của đúng trang đó (chỉ bỏ khác biệt khoảng trắng). Số trang lấy từ tiêu đề mục chứa đoạn.
//   2. Mỗi phương pháp chỉ trích sách có tên khớp danh sách `books` của nó (sách Buffett không được trích cho ô Wyckoff).
//   3. AI không bao giờ viết câu trích: AI chỉ chọn số thứ tự đoạn mà mã đưa (M4); chữ và trang do mã in ra.
// Chữ sách là DỮ LIỆU, không phải chỉ dẫn.
import { fold, parseFrontmatter } from "../librarian.js";
import { BRAIN_ROOT } from "../md.js";
import { METHODS, methodById } from "./methods.js";

export const DOCS_PREFIX = "60-Tai-lieu/";
export const PASSAGE_RULES = Object.freeze({ maxNotes: 3000, maxPageChars: 6000, quoteMin: 20, quoteMax: 320, perMethod: 2, ttlMs: 10 * 60_000 });

/** Chuẩn hoá để so nguyên văn: NFC, gộp khoảng trắng, bỏ khoảng trắng đầu cuối. */
export const norm = (s) => String(s ?? "").normalize("NFC").replace(/\s+/g, " ").trim();

const PAGE_HEAD = /^Trang\s+(\d{1,4})(?:\s*\(tiếp\s*\d+\))?\s*$/;

/**
 * Một thẻ 60-Tai-lieu → các trang { rel, docId, title, page, text, ocr }. Mục "Trang N (tiếp k)" gộp vào trang N.
 * Bảng (CSV, Excel) không có mục "Trang" nên không ra trang nào.
 */
export function pagesOfNote(rel, md, rules = PASSAGE_RULES) {
  const { fm, body } = parseFrontmatter(String(md ?? ""));
  const title = String(fm.title ?? /^#\s+(.+)$/m.exec(body)?.[1] ?? rel.split("/").pop().replace(/\.md$/, "")).trim();
  const ocr = fm.needsOcr === true || fm.needsOcr === "true" || fm.ocr === true || fm.ocr === "true";
  const pages = new Map();
  for (const part of body.split(/^##\s+/m).slice(1)) {
    const nl = part.indexOf("\n");
    const head = (nl < 0 ? part : part.slice(0, nl)).trim();
    const m = PAGE_HEAD.exec(head);
    if (!m) continue;
    const text = (nl < 0 ? "" : part.slice(nl + 1)).replace(/^\(Trang không có chữ\.\)$/m, "").replace(/\\#/g, "#").trim();
    if (!text) continue;
    const n = Number(m[1]);
    pages.set(n, `${pages.get(n) ? `${pages.get(n)}\n` : ""}${text}`.slice(0, rules.maxPageChars));
  }
  return [...pages].sort((a, b) => a[0] - b[0]).map(([page, text]) => ({ rel, docId: fm.docId ?? null, title, page, text, ocr }));
}

/** Sách (tên) có thuộc phương pháp không: tên đã bỏ dấu chứa một từ khoá của phương pháp. */
export function bookMatches(method, title) {
  const m = typeof method === "string" ? methodById(method) : method;
  const t = fold(title);
  return Boolean(m && t && m.books.some((k) => t.includes(fold(k))));
}

/** Câu (đoạn ngắn) chứa từ khoá trong chữ gốc của trang, giữ nguyên văn; null khi không có câu vừa độ dài. */
export function sentenceWith(text, term, rules = PASSAGE_RULES) {
  const ft = fold(term);
  if (!ft) return null;
  for (const raw of String(text).split(/(?<=[.!?;:])\s+|\n+/)) {
    const s = norm(raw);
    if (s.length < rules.quoteMin) continue;
    if (!fold(s).includes(ft)) continue;
    if (s.length <= rules.quoteMax) return s;
    // Câu quá dài: cắt quanh từ khoá theo ranh giới từ, vẫn là đoạn liền của chữ gốc.
    const words = s.split(" ");
    const at = words.findIndex((w, i) => fold(words.slice(i, i + ft.split(" ").length).join(" ")).includes(ft));
    const from = Math.max(0, at - 12);
    let out = "";
    for (const w of words.slice(from)) { if ((out ? `${out} ${w}` : w).length > rules.quoteMax) break; out = out ? `${out} ${w}` : w; }
    if (out.length >= rules.quoteMin) return out;
  }
  return null;
}

/** Kiểm câu trích: là đoạn liền trong chữ gốc của đúng trang (bỏ khác biệt khoảng trắng). */
export function quoteOnPage(page, quote) {
  const q = norm(quote);
  return q.length > 0 && norm(page?.text).includes(q);
}

/**
 * Tìm đoạn sách cho một phương pháp. pages: mọi trang của mọi sách; chỉ xét sách khớp phương pháp.
 * Điểm = số từ khoá khác nhau có trong trang (bỏ dấu), hoà thì số lần xuất hiện, rồi sách và trang nhỏ trước (tất định).
 * → [{ method, book, page, quote, rel, ocr }] tối đa `k`, mỗi sách tối đa một đoạn, mọi câu trích đã qua quoteOnPage.
 */
export function searchPages(pages, methodId, terms, { k = PASSAGE_RULES.perMethod, rules = PASSAGE_RULES } = {}) {
  const m = methodById(methodId);
  const ts = [...new Set((terms ?? []).map((t) => String(t)).filter(Boolean))];
  if (!m || !ts.length) return [];
  const scored = [];
  for (const p of pages) {
    if (!bookMatches(m, p.title)) continue;
    const ft = fold(p.text);
    let hit = 0, count = 0, first = null;
    for (const t of ts) {
      const f = fold(t);
      if (!f) continue;
      const n = ft.split(f).length - 1;
      if (n > 0) { hit++; count += n; first ??= t; }
    }
    if (hit) scored.push({ p, hit, count, first });
  }
  scored.sort((a, b) => b.hit - a.hit || b.count - a.count || a.p.title.localeCompare(b.p.title) || a.p.page - b.p.page);
  const out = [], books = new Set();
  for (const { p, first } of scored) {
    if (books.has(p.title)) continue;
    const quote = ts.map((t) => sentenceWith(p.text, t, rules)).find(Boolean) ?? sentenceWith(p.text, first, rules);
    if (!quote || !quoteOnPage(p, quote)) continue;
    books.add(p.title);
    out.push({ method: m.id, book: p.title, page: p.page, quote, rel: p.rel, ocr: p.ocr });
    if (out.length >= k) break;
  }
  return out;
}

/**
 * Chỉ mục trang sách đọc từ kho (vault.list + vault.read), đệm `ttlMs`. Chỉ đọc. → { pages(), search(methodId, terms, k), books() }.
 */
export function createPassageIndex({ getVault, now = Date.now, rules = PASSAGE_RULES, log = console } = {}) {
  let memo = null, loading = null;
  async function load() {
    const vault = getVault();
    const rels = (await vault.list(DOCS_PREFIX)).filter((r) => r.endsWith(".md")).slice(0, rules.maxNotes);
    const pages = [];
    for (const full of rels) {
      const rel = full.startsWith(`${BRAIN_ROOT}/`) ? full : `${BRAIN_ROOT}/${full}`;
      let md = null;
      try { md = await vault.read(rel); } catch (e) { log.warn?.(`[brain] hội đồng: không đọc được ${rel}: ${e?.message}`); }
      if (md) pages.push(...pagesOfNote(rel, md, rules));
      await new Promise((r) => setImmediate(r));
    }
    return { at: now(), pages };
  }
  async function pages() {
    if (memo && now() - memo.at < rules.ttlMs) return memo.pages;
    loading ??= load().then((x) => { memo = x; return x; }).finally(() => { loading = null; });
    return (await loading).pages;
  }
  return {
    pages,
    async search(methodId, terms, k = rules.perMethod) { return searchPages(await pages(), methodId, terms, { k, rules }); },
    /** Sách có trong kho và phương pháp khớp: [{ title, pages, ocr, methods }]. */
    async books() {
      const by = new Map();
      for (const p of await pages()) {
        const b = by.get(p.title) ?? by.set(p.title, { title: p.title, pages: 0, ocr: false }).get(p.title);
        b.pages++; b.ocr ||= p.ocr;
      }
      return [...by.values()].map((b) => ({ ...b, methods: METHODS.filter((m) => bookMatches(m, b.title)).map((m) => m.id) }));
    },
    invalidate() { memo = null; },
  };
}
