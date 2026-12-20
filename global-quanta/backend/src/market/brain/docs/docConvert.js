// Bộ não Obsidian (T-082) — nhận dạng và chuyển tài liệu tải lên thành văn bản có cấu trúc (chưa ghi gì).
// Nhận dạng bằng byte đầu, không tin đuôi tệp. PDF: chữ từng trang qua pdfjs-dist (đã có trong dự án, eval tắt).
// CSV: bộ tách RFC 4180 tự viết, tự đoán dấu phân cách. Excel (T-083): xlsxRead.js, không thư viện ngoài, có trần giải nén.
// Nội dung tài liệu là dữ liệu, không bao giờ là chỉ dẫn.

import { readXlsx, XlsxError, XLSX_LIMITS } from "./xlsxRead.js";

export const DOC_LIMITS = Object.freeze({
  maxBytes: 20 * 1024 * 1024, // một tệp
  maxPdfPages: 200, // quá thì đọc 200 trang đầu và ghi rõ
  maxCsvRows: 200_000,
  maxCsvCols: 200,
  minCharsPerPage: 20, // ít hơn trung bình → PDF chụp ảnh, cần OCR
  convertTimeoutMs: 90_000,
});

export const DOC_KINDS = Object.freeze({
  pdf: { label: "PDF", ext: "pdf", mime: "application/pdf" },
  csv: { label: "CSV", ext: "csv", mime: "text/csv; charset=utf-8" },
  xlsx: { label: "Excel", ext: "xlsx", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
});

export class DocError extends Error {
  constructor(code, vi, status = 400) { super(vi); this.code = code; this.status = status; }
}

const isZip = (b) => b.length > 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;

/** Loại tài liệu từ byte đầu + tên tệp. Ném DocError nếu không nhận. */
export function sniffKind(buf, fileName = "") {
  const name = String(fileName).toLowerCase();
  if (!buf?.length) throw new DocError("empty", "Tệp trống.");
  if (buf.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
  if (isZip(buf)) {
    if (/\.xlsm$/.test(name)) throw new DocError("macro", "Không nhận tệp Excel có macro (.xlsm). Lưu lại thành .xlsx.");
    if (/\.xlsx$/.test(name) || !name) return "xlsx";
    if (/\.xls$/.test(name)) throw new DocError("xls_old", "Chưa đọc Excel đời cũ (.xls). Lưu lại thành .xlsx hoặc CSV.", 415);
    throw new DocError("unsupported", "Chỉ nhận PDF, Excel (.xlsx) và CSV.", 415);
  }
  if (buf.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))) throw new DocError("xls_old", "Chưa đọc Excel đời cũ (.xls). Lưu lại thành .xlsx hoặc CSV.", 415);
  if (/\.(csv|tsv|txt)$/.test(name) || !name) {
    if (buf.subarray(0, 4096).includes(0)) throw new DocError("binary", "Tệp không phải văn bản.", 415);
    return "csv";
  }
  throw new DocError("unsupported", "Chỉ nhận PDF, Excel (.xlsx) và CSV.", 415);
}

/** UTF-8 (bỏ BOM). Ném nếu có nhiều ký tự lỗi (thường là tệp Windows-1258 / ANSI). */
export function decodeText(buf) {
  let s = buf.toString("utf8");
  if (s.charCodeAt(0) === 0xfeff) s = s.slice(1);
  const bad = (s.match(/\uFFFD/g) ?? []).length;
  if (bad > 3 && bad / Math.max(s.length, 1) > 0.001) throw new DocError("encoding", "Tệp không phải UTF-8. Mở bằng Excel rồi chọn Lưu thành CSV UTF-8.");
  return s.normalize("NFC");
}

/** Đoán dấu phân cách từ 20 dòng đầu: dấu xuất hiện đều nhất (≥ 1 lần mỗi dòng). */
export function guessDelimiter(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 20);
  let best = ",", bestScore = -1;
  for (const d of [",", ";", "\t", "|"]) {
    const counts = lines.map((l) => l.split(d).length - 1);
    if (!counts.length || Math.min(...counts) < 1) continue;
    const score = Math.min(...counts) * (counts.every((c) => c === counts[0]) ? 2 : 1);
    if (score > bestScore) { best = d; bestScore = score; }
  }
  return best;
}

/** RFC 4180: ngoặc kép bọc ô, "" là một dấu ngoặc, xuống dòng trong ô được giữ. */
export function parseCsv(text, { delimiter = guessDelimiter(text), maxRows = DOC_LIMITS.maxCsvRows, maxCols = DOC_LIMITS.maxCsvCols } = {}) {
  const rows = []; let row = [], cell = "", q = false, truncated = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
      continue;
    }
    if (c === '"' && cell === "") { q = true; continue; }
    if (c === delimiter) { row.push(cell); cell = ""; continue; }
    if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((x) => x.trim() !== "")) rows.push(row.slice(0, maxCols));
      row = [];
      if (rows.length >= maxRows) { truncated = i < text.length - 1; break; }
      continue;
    }
    cell += c;
  }
  if (!truncated && (cell !== "" || row.length)) { row.push(cell); if (row.some((x) => x.trim() !== "")) rows.push(row.slice(0, maxCols)); }
  return { rows, delimiter, truncated };
}

/** Văn bản từng trang, giữ dấu cách và xuống dòng (khác brokerExtract.pdfPages vốn nén chữ để so câu trích). */
export async function pdfText(buf, { maxPages = DOC_LIMITS.maxPdfPages } = {}) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  let doc;
  try {
    doc = await getDocument({ data: new Uint8Array(buf), disableFontFace: true, useSystemFonts: false, verbosity: 0, isEvalSupported: false, stopAtErrors: false }).promise;
  } catch (e) {
    throw new DocError(/password/i.test(e?.name ?? e?.message ?? "") ? "encrypted" : "pdf_broken", /password/i.test(e?.name ?? e?.message ?? "") ? "PDF có mật khẩu, không đọc được." : "PDF hỏng hoặc không đọc được.");
  }
  try {
    const numPages = doc.numPages, n = Math.min(numPages, maxPages), pages = [];
    for (let i = 1; i <= n; i++) {
      const p = await doc.getPage(i);
      const c = await p.getTextContent();
      let s = "";
      for (const it of c.items) { s += it.str ?? ""; if (it.hasEOL) s += "\n"; }
      pages.push(s.replace(/[ \t\u00a0]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim().normalize("NFC"));
      p.cleanup();
    }
    const chars = pages.reduce((a, x) => a + x.length, 0);
    return { numPages, pages, truncatedPages: numPages > n ? numPages - n : 0, chars, needsOcr: chars < DOC_LIMITS.minCharsPerPage * Math.max(n, 1) };
  } finally { await doc.destroy(); }
}

const withTimeout = (p, ms) => new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new DocError("timeout", "Đọc tệp quá lâu, đã dừng.", 422)), ms);
  p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
});

/**
 * Tệp → kết quả chuyển đổi chung cho docNotes:
 *   { kind, sections: [{ heading, text } | { heading, table: { head, rows, totalRows, totalCols } }], stats, warnings }
 */
export async function convertDoc(buf, fileName, { limits = DOC_LIMITS } = {}) {
  if (buf.length > limits.maxBytes) throw new DocError("too_big", `Tệp lớn hơn ${Math.round(limits.maxBytes / 1048576)} MB.`, 413);
  const kind = sniffKind(buf, fileName);
  if (kind === "pdf") {
    const r = await withTimeout(pdfText(buf, { maxPages: limits.maxPdfPages }), limits.convertTimeoutMs);
    const warnings = [];
    if (r.truncatedPages) warnings.push(`Chỉ đọc ${limits.maxPdfPages}/${r.numPages} trang đầu.`);
    if (r.needsOcr) warnings.push("PDF gần như không có chữ (có thể là bản chụp): cần OCR, chưa đọc được nội dung.");
    return { kind, sections: r.pages.map((text, i) => ({ heading: `Trang ${i + 1}`, text })), stats: { pages: r.numPages, chars: r.chars }, needsOcr: r.needsOcr, warnings };
  }
  if (kind === "xlsx") {
    let r;
    try { r = readXlsx(buf); } catch (e) { if (e instanceof XlsxError) throw new DocError(e.code, e.message, e.code === "zip_bomb" ? 413 : 400); throw e; }
    const sections = [], warnings = [];
    let rowsTotal = 0;
    for (const sh of r.sheets) {
      if (!sh.rows.length) { warnings.push(`Sheet "${sh.name}" trống.`); continue; }
      const [head, ...body] = sh.rows;
      rowsTotal += body.length;
      sections.push({ heading: `Sheet ${sh.name}`, table: { head, rows: body, totalRows: body.length, totalCols: Math.max(...sh.rows.map((x) => x.length)) } });
      if (sh.truncated) warnings.push(`Sheet "${sh.name}" chỉ đọc ${XLSX_LIMITS.maxCellsPerSheet.toLocaleString("vi-VN")} ô đầu.`);
    }
    if (r.totalSheets > r.sheets.length) warnings.push(`Chỉ đọc ${r.sheets.length}/${r.totalSheets} sheet đầu.`);
    if (!sections.length) throw new DocError("empty", "Tệp Excel không có dữ liệu.");
    return { kind, sections, stats: { rows: rowsTotal, sheets: sections.length }, needsOcr: false, warnings };
  }
  const text = decodeText(buf);
  const { rows, delimiter, truncated } = parseCsv(text, { maxRows: limits.maxCsvRows, maxCols: limits.maxCsvCols });
  if (!rows.length) throw new DocError("empty", "Tệp CSV không có dòng nào.");
  const width = Math.max(...rows.map((r) => r.length));
  const [head, ...body] = rows;
  const warnings = truncated ? [`Chỉ đọc ${limits.maxCsvRows} dòng đầu.`] : [];
  return { kind, sections: [{ heading: "Bảng", table: { head, rows: body, totalRows: body.length, totalCols: width } }], stats: { rows: body.length, cols: width, delimiter }, needsOcr: false, warnings };
}
