// Bộ não Obsidian T-083: đọc Excel .xlsx không thư viện ngoài (ZIP + XML), chặn macro / bom nén / .xls đời cũ.
import test from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { readXlsx, readZip, excelDate, colIndex, isDateFormat, unxml, XLSX_LIMITS } from "../src/market/brain/docs/xlsxRead.js";
import { convertDoc, DocError } from "../src/market/brain/docs/docConvert.js";
import { buildDocNotes } from "../src/market/brain/docs/docNotes.js";

/** ZIP tối giản (deflate hoặc store) từ { tên: chuỗi | Buffer }; sizeOverride giả khai báo kích thước. */
export function makeZip(files, { store = false, sizeOverride = {} } = {}) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const raw = Buffer.isBuffer(content) ? content : Buffer.from(content, "utf8");
    const data = store ? raw : zlib.deflateRawSync(raw);
    const n = Buffer.from(name, "utf8"), crc = zlib.crc32(raw), size = sizeOverride[name] ?? raw.length;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(store ? 0 : 8, 8); lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(size, 22); lh.writeUInt16LE(n.length, 26);
    locals.push(lh, n, data);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(store ? 0 : 8, 10); ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(size, 24); ch.writeUInt16LE(n.length, 28); ch.writeUInt32LE(offset, 42);
    centrals.push(ch, n);
    offset += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(centrals), eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(Object.keys(files).length, 8); eocd.writeUInt16LE(Object.keys(files).length, 10);
  eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, eocd]);
}

const sheet = (rowsXml) => `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowsXml}</sheetData></worksheet>`;
export function makeXlsx({ extra = {}, sheets = null } = {}) {
  const list = sheets ?? [
    { name: "KQKD Q3", xml: sheet(
      '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="inlineStr"><is><t>Ghi chú &amp; nguồn</t></is></c></row>'
      + '<row r="2"><c r="A2" t="s"><v>3</v></c><c r="B2"><v>12345.5</v></c><c r="C2" s="1"><v>46001</v></c><c r="D2" t="b"><v>1</v></c></row>'
      + '<row r="4"><c r="A4" t="str"><f>A2</f><v>HPG</v></c><c r="C4" s="2"><v>46001.5</v></c><c r="AB4"><v>7</v></c></row>') },
    { name: "Trống", xml: sheet("") },
  ];
  return makeZip({
    "[Content_Types].xml": "<Types/>",
    "xl/workbook.xml": `<workbook><workbookPr/><sheets>${list.map((s, i) => `<sheet name="${s.name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<Relationships>${list.map((_, i) => `<Relationship Id="rId${i + 1}" Type="x" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}</Relationships>`,
    "xl/sharedStrings.xml": '<sst><si><t>Mã</t></si><si><r><t>Doanh </t></r><r><t>thu</t></r><rPh><t>x</t></rPh></si><si><t>Ngày</t></si><si><t>VPL</t></si></sst>',
    "xl/styles.xml": '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="dd/mm/yyyy hh:mm"/></numFmts><cellXfs count="3"><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/></cellXfs></styleSheet>',
    ...Object.fromEntries(list.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, s.xml])),
    ...extra,
  });
}

test("Tiện ích: cột, ngày Excel (1900 và 1904), định dạng ngày, thực thể XML", () => {
  assert.equal(colIndex("A1"), 0); assert.equal(colIndex("Z9"), 25); assert.equal(colIndex("AB4"), 27);
  assert.equal(excelDate(46001), "2025-12-10"); assert.equal(excelDate(46001.5), "2025-12-10 12:00"); assert.equal(excelDate(44539, true), "2025-12-10");
  assert.equal(isDateFormat(14, null), true); assert.equal(isDateFormat(164, "dd/mm/yyyy"), true);
  assert.equal(isDateFormat(165, '#,##0 "đ"'), false); assert.equal(isDateFormat(166, "[Red]0.00"), false); assert.equal(isDateFormat(0, "General"), false);
  assert.equal(unxml("a &amp; b &lt;c&gt; &#7841; &#x1EA1;"), "a & b <c> ạ ạ");
});

test("Đọc sheet: chuỗi dùng chung (gộp chữ giàu định dạng, bỏ phiên âm), chuỗi trong ô, số, ngày, bool, công thức; dòng trống bị bỏ", () => {
  const { sheets, totalSheets } = readXlsx(makeXlsx());
  assert.equal(totalSheets, 2);
  assert.deepEqual(sheets[0].rows[0], ["Mã", "Doanh thu", "Ngày", "Ghi chú & nguồn"]);
  assert.deepEqual(sheets[0].rows[1], ["VPL", "12345.5", "2025-12-10", "TRUE"]);
  assert.equal(sheets[0].rows[2][0], "HPG"); assert.equal(sheets[0].rows[2][2], "2025-12-10 12:00"); assert.equal(sheets[0].rows[2][27], "7");
  assert.equal(sheets[1].rows.length, 0);
});

test("Chặn: macro, không phải Excel, bom nén (tổng khai báo và giải nén vượt khai báo), mục lục hỏng, quá nhiều ô", () => {
  assert.throws(() => readXlsx(makeXlsx({ extra: { "xl/vbaProject.bin": "x" } })), (e) => e.code === "macro");
  assert.throws(() => readXlsx(makeZip({ "word/document.xml": "<w/>" })), (e) => e.code === "not_xlsx");
  assert.throws(() => readZip(makeZip({ a: "x" }, { sizeOverride: { a: XLSX_LIMITS.maxUncompressed + 1 } })), (e) => e.code === "zip_bomb");
  const lying = makeZip({ "xl/workbook.xml": "<workbook>" + "a".repeat(10000) + "</workbook>" }, { sizeOverride: { "xl/workbook.xml": 100 } });
  assert.throws(() => readXlsx(lying), (e) => e.code === "zip_bomb");
  assert.throws(() => readZip(Buffer.from("PK\u0003\u0004 rac")), (e) => e.code === "zip");
  const rows = Array.from({ length: 30 }, (_, i) => `<row r="${i + 1}"><c r="A${i + 1}"><v>${i}</v></c><c r="B${i + 1}"><v>${i}</v></c></row>`).join("");
  const r = readXlsx(makeXlsx({ sheets: [{ name: "S", xml: sheet(rows) }] }), { ...XLSX_LIMITS, maxCellsPerSheet: 10 });
  assert.equal(r.sheets[0].truncated, true); assert.equal(r.sheets[0].rows.length, 5);
});

test("Chuyển đổi + thẻ: mỗi sheet một bảng, sheet trống được ghi chú; lỗi Excel thành DocError; .xls đời cũ bị từ chối rõ ràng", async () => {
  const conv = await convertDoc(makeXlsx(), "kqkd.xlsx");
  assert.equal(conv.kind, "xlsx"); assert.equal(conv.sections.length, 1); assert.equal(conv.sections[0].heading, "Sheet KQKD Q3");
  assert.deepEqual(conv.stats, { rows: 2, sheets: 1 }); assert.match(conv.warnings.join(" "), /"Trống" trống/);
  const [n] = buildDocNotes({ id: "0123456789abcdef", title: "KQKD", fileName: "kqkd.xlsx", uploadedAt: "2026-12-20T03:00:00Z", bytes: 4000, sha256: "a".repeat(64), storage: "memory" }, conv);
  assert.match(n.text, /kind: "xlsx"/); assert.match(n.text, /Excel · 1 sheet · 2 dòng/);
  assert.match(n.text, /## Sheet KQKD Q3: tổng quan/); assert.match(n.text, /\| VPL \| 12345\.5 \| 2025-12-10 \| TRUE \|/);
  await assert.rejects(convertDoc(makeXlsx({ extra: { "xl/vbaProject.bin": "x" } }), "a.xlsx"), (e) => e instanceof DocError && e.code === "macro");
  await assert.rejects(convertDoc(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0]), "cu.xls"), (e) => e.code === "xls_old" && e.status === 415);
  await assert.rejects(convertDoc(makeXlsx({ sheets: [{ name: "S", xml: sheet("") }] }), "trong.xlsx"), (e) => e.code === "empty");
});
