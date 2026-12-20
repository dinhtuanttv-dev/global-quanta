// Bộ não Obsidian (T-100) — đọc Excel .xlsx không cần thư viện ngoài: tự đọc mục lục ZIP, giải nén từng phần bằng zlib có trần,
// rồi tách XML của sheet. Vì sao tự viết: exceljs kéo theo unzipper/uuid/glob có lỗ hổng đã biết và hơn 2.000 dòng lockfile;
// ở đây chỉ cần đọc giá trị ô (không công thức, không định dạng), và tự kiểm được bom nén (zip bomb) trước khi giải nén.
import zlib from "node:zlib";

export const XLSX_LIMITS = Object.freeze({ maxEntries: 5000, maxUncompressed: 100 * 1024 * 1024, maxPart: 50 * 1024 * 1024, maxSheets: 10, maxCellsPerSheet: 50_000, maxCols: 200 });

export class XlsxError extends Error { constructor(code, vi) { super(vi); this.code = code; } }

/** Mục lục ZIP (End of Central Directory → Central Directory). Không hỗ trợ ZIP64 (tệp > 4 GB không qua được trần 20 MB). */
export function readZip(buf, limits = XLSX_LIMITS) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new XlsxError("zip", "Tệp Excel hỏng (không đọc được mục lục nén).");
  const count = buf.readUInt16LE(eocd + 10), cdOffset = buf.readUInt32LE(eocd + 16);
  if (count > limits.maxEntries) throw new XlsxError("zip_bomb", "Tệp Excel có quá nhiều phần.");
  const entries = new Map();
  let p = cdOffset, total = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw new XlsxError("zip", "Tệp Excel hỏng (mục lục lệch).");
    const method = buf.readUInt16LE(p + 10), comp = buf.readUInt32LE(p + 20), size = buf.readUInt32LE(p + 24);
    const nLen = buf.readUInt16LE(p + 28), xLen = buf.readUInt16LE(p + 30), cLen = buf.readUInt16LE(p + 32), local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nLen).toString("utf8");
    if (comp === 0xffffffff || size === 0xffffffff) throw new XlsxError("zip", "Không đọc định dạng ZIP64.");
    total += size;
    if (total > limits.maxUncompressed) throw new XlsxError("zip_bomb", "Tệp Excel giải nén quá lớn (nghi bom nén).");
    entries.set(name, { method, comp, size, local });
    p += 46 + nLen + xLen + cLen;
  }
  /** Nội dung một phần (chuỗi UTF-8) hoặc null nếu không có. Giải nén có trần = kích thước khai báo. */
  const text = (name) => {
    const e = entries.get(name);
    if (!e) return null;
    if (e.size > limits.maxPart) throw new XlsxError("zip_bomb", `Phần ${name} quá lớn.`);
    if (buf.readUInt32LE(e.local) !== 0x04034b50) throw new XlsxError("zip", "Tệp Excel hỏng (đầu phần lệch).");
    const start = e.local + 30 + buf.readUInt16LE(e.local + 26) + buf.readUInt16LE(e.local + 28);
    const data = buf.subarray(start, start + e.comp);
    let out;
    if (e.method === 0) out = data;
    else if (e.method === 8) {
      try { out = zlib.inflateRawSync(data, { maxOutputLength: Math.max(e.size, 1) }); } catch { throw new XlsxError("zip_bomb", `Không giải nén được ${name} trong trần khai báo.`); }
    } else throw new XlsxError("zip", "Kiểu nén không hỗ trợ.");
    return out.toString("utf8");
  };
  return { names: [...entries.keys()], has: (n) => entries.has(n), text };
}

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
export const unxml = (s) => String(s).replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, e) => (e[0] === "#" ? String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e]));
const attr = (tag, name) => { const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag); return m ? unxml(m[1]) : null; };
/** Nối mọi <t> trong một khối (chuỗi giàu định dạng), bỏ phiên âm <rPh>. */
const texts = (xml) => [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unxml(m[1])).join("");

const BUILTIN_DATE = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58]);
/** Định dạng số là ngày? Bỏ phần trong ngoặc kép / [màu] trước khi tìm d m y h s. */
export const isDateFormat = (id, code) => BUILTIN_DATE.has(id) || (code != null && /[dmyhs]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, "")) && !/^general$/i.test(code));

/** Số seri Excel → yyyy-mm-dd (hoặc yyyy-mm-dd hh:mm nếu có giờ). */
export function excelDate(serial, date1904 = false) {
  const ms = Math.round((Number(serial) + (date1904 ? 1462 : 0)) * 86_400_000) + Date.UTC(1899, 11, 30);
  const iso = new Date(ms).toISOString();
  return Number(serial) % 1 ? `${iso.slice(0, 10)} ${iso.slice(11, 16)}` : iso.slice(0, 10);
}

/** "BC12" → chỉ số cột 0-based. */
export const colIndex = (ref) => { let n = 0; for (const ch of String(ref).replace(/\d+$/, "")) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };

/** .xlsx → [{ name, rows: string[][], truncated }]; sheet ẩn vẫn đọc (dữ liệu có thể nằm ở đó). */
export function readXlsx(buf, limits = XLSX_LIMITS) {
  const zip = readZip(buf, limits);
  if (zip.has("xl/vbaProject.bin")) throw new XlsxError("macro", "Không nhận tệp Excel có macro.");
  const wb = zip.text("xl/workbook.xml");
  if (!wb) throw new XlsxError("not_xlsx", "Tệp nén không phải Excel .xlsx.");
  const date1904 = /<workbookPr\b[^>]*\sdate1904="(1|true)"/.test(wb);
  const rels = new Map([...(zip.text("xl/_rels/workbook.xml.rels") ?? "").matchAll(/<Relationship\b[^>]*>/g)].map((m) => [attr(m[0], "Id"), attr(m[0], "Target")]));
  const shared = [...(zip.text("xl/sharedStrings.xml") ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]));
  const styles = zip.text("xl/styles.xml") ?? "";
  const fmtCode = new Map([...styles.matchAll(/<numFmt\b[^>]*>/g)].map((m) => [Number(attr(m[0], "numFmtId")), attr(m[0], "formatCode")]));
  const xfs = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles)?.[1] ?? "";
  const dateStyle = [...xfs.matchAll(/<xf\b[^>]*\/?>/g)].map((m) => { const id = Number(attr(m[0], "numFmtId") ?? 0); return isDateFormat(id, fmtCode.get(id)); });

  const sheets = [...wb.matchAll(/<sheet\b[^>]*\/?>/g)].map((m) => ({ name: attr(m[0], "name") ?? "Sheet", rid: attr(m[0], "r:id") }));
  const out = [];
  for (const sh of sheets.slice(0, limits.maxSheets)) {
    let target = rels.get(sh.rid);
    if (!target) continue;
    target = target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`;
    const xml = zip.text(target);
    if (xml == null) continue;
    const rows = []; let cells = 0, truncated = false;
    for (const rm of xml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>|<row\b([^>]*)\/>/g)) {
      if (!rm[2]) continue;
      const r = Number(attr(rm[1], "r") ?? rows.length + 1) - 1, row = [];
      for (const cm of rm[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const a = cm[1], inner = cm[2] ?? "", ref = attr(a, "r"), c = ref ? colIndex(ref) : row.length;
        if (c >= limits.maxCols) continue;
        const t = attr(a, "t"), v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1];
        let val = "";
        if (t === "s") val = shared[Number(v)] ?? "";
        else if (t === "inlineStr") val = texts(inner);
        else if (t === "b") val = v === "1" ? "TRUE" : "FALSE";
        else if (t === "str" || t === "e") val = v != null ? unxml(v) : "";
        else if (v != null) val = dateStyle[Number(attr(a, "s") ?? 0)] && Number.isFinite(Number(v)) ? excelDate(v, date1904) : unxml(v);
        if (val === "") continue;
        row[c] = val;
        if (++cells >= limits.maxCellsPerSheet) { truncated = true; break; }
      }
      if (row.length) rows[r] = Array.from(row, (x) => x ?? "");
      if (truncated) break;
    }
    out.push({ name: sh.name, rows: rows.filter(Boolean), truncated });
  }
  return { sheets: out, totalSheets: sheets.length };
}
