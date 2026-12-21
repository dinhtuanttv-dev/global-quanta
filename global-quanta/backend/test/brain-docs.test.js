// Bộ não Obsidian T-099 (FEATURE_BRAIN_DOCS): tải tài liệu lên → thẻ 60-Tai-lieu, bản gốc trên volume, route chỉ chủ dự án ghi.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import express from "express";
import { createVault } from "../src/market/brain/vault.js";
import { createDocStore, docsDirFromEnv } from "../src/market/brain/docs/docStore.js";
import { convertDoc, parseCsv, guessDelimiter, sniffKind, decodeText, DocError } from "../src/market/brain/docs/docConvert.js";
import { buildDocNotes, chunkText, docTitle, DOC_NOTE_RULES } from "../src/market/brain/docs/docNotes.js";
import { createDocService } from "../src/market/brain/docs/docService.js";
import { createBrainDocsRouter, ownersFromEnv } from "../src/routes/brainDocs.js";
import { createBrainRouter } from "../src/routes/brain.js";
import { createBrainTool } from "../src/market/brain/brainTool.js";
import { createLibrarian } from "../src/market/brain/librarian.js";

/** PDF tối giản hợp lệ (Helvetica, chữ ASCII), mỗi phần tử mảng là một trang, "\n" = xuống dòng. */
export function makePdf(pages) {
  const objs = [];
  const add = (s) => { objs.push(s); return objs.length; };
  const font = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const pagesId = objs.length + 1 + pages.length * 2; // đặt sau các trang
  const kids = [];
  for (const text of pages) {
    const lines = text.split("\n").map((l) => `(${l.replace(/[\\()]/g, (c) => `\\${c}`)}) Tj T*`).join(" ");
    const stream = `BT /F1 12 Tf 14 TL 72 720 Td ${lines} ET`;
    const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${content} 0 R >>`));
  }
  add(`<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`);
  const catalog = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  let out = "%PDF-1.4\n";
  const offsets = [];
  objs.forEach((o, i) => { offsets.push(Buffer.byteLength(out)); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

const CSV_VN = Buffer.from("\ufeffMã;Doanh thu (tỷ);Lợi nhuận sau thuế (tỷ)\nVPL;12.345;1.234\nHPG;\"140.000\";\"11.000\"\n", "utf8");

test("Nhận dạng bằng byte đầu, không tin đuôi tệp; chặn macro, nhị phân, mã hoá lạ", () => {
  assert.equal(sniffKind(makePdf(["A"]), "bao-cao.csv"), "pdf");
  assert.equal(sniffKind(Buffer.from("a,b\n1,2"), "x.csv"), "csv");
  assert.throws(() => sniffKind(Buffer.from([0x50, 0x4b, 3, 4, 0]), "a.xlsm"), (e) => e instanceof DocError && e.code === "macro");
  assert.equal(sniffKind(Buffer.from([0x50, 0x4b, 3, 4, 0]), "a.xlsx"), "xlsx");
  assert.throws(() => sniffKind(Buffer.from([0x50, 0x4b, 3, 4, 0]), "a.docx"), (e) => e.code === "unsupported" && e.status === 415);
  assert.throws(() => sniffKind(Buffer.from([1, 0, 2]), "a.csv"), (e) => e.code === "binary");
  assert.throws(() => sniffKind(Buffer.from("x"), "a.exe"), (e) => e.code === "unsupported");
  assert.throws(() => decodeText(Buffer.from(Array(200).fill(0xe0))), (e) => e.code === "encoding");
});

test("CSV: đoán dấu phân cách, ngoặc kép, xuống dòng trong ô, trần số dòng", () => {
  assert.equal(guessDelimiter("a;b;c\n1;2;3"), ";");
  assert.equal(guessDelimiter("a\tb\n1\t2"), "\t");
  const r = parseCsv('a,b\n"x, y","dòng 1\ndòng 2"\n"có ""ngoặc""",3\n');
  assert.deepEqual(r.rows, [["a", "b"], ["x, y", "dòng 1\ndòng 2"], ['có "ngoặc"', "3"]]);
  const big = parseCsv("h\n1\n2\n3\n4\n", { maxRows: 3 });
  assert.equal(big.rows.length, 3); assert.equal(big.truncated, true);
});

test("PDF: chữ từng trang giữ xuống dòng; trần trang; PDF hỏng báo lỗi rõ", async () => {
  const r = await convertDoc(makePdf(["Doanh thu quy 3 tang 12%\nLoi nhuan 450 ty", "Trang hai: no vay giam"]), "bc.pdf");
  assert.equal(r.kind, "pdf"); assert.equal(r.stats.pages, 2);
  assert.match(r.sections[0].text, /Doanh thu quy 3 tang 12%\nLoi nhuan 450 ty/);
  assert.equal(r.sections[1].heading, "Trang 2"); assert.equal(r.needsOcr, false);
  const cut = await convertDoc(makePdf(["mot", "hai", "ba"]), "x.pdf", { limits: { maxBytes: 1e7, maxPdfPages: 2, maxCsvRows: 10, maxCsvCols: 10, convertTimeoutMs: 30000 } });
  assert.equal(cut.sections.length, 2); assert.match(cut.warnings.join(" "), /2\/3 trang/);
  const blank = await convertDoc(makePdf(["", ""]), "scan.pdf");
  assert.equal(blank.needsOcr, true); assert.match(blank.warnings.join(" "), /OCR/);
  await assert.rejects(convertDoc(Buffer.from("%PDF-1.4\nrac"), "x.pdf"), (e) => e.code === "pdf_broken");
  await assert.rejects(convertDoc(Buffer.alloc(30), "x.csv", { limits: { maxBytes: 10 } }), (e) => e.code === "too_big" && e.status === 413);
});

test("Thẻ: frontmatter, mục ## mỗi trang, khúc dài cắt, tiêu đề lạ được thoát, tách phần khi quá lớn", async () => {
  assert.equal(docTitle("", "Báo cáo: Q3/2026 (bản 2).pdf"), "Báo cáo Q3 2026 bản 2");
  assert.deepEqual(chunkText("# không phải tiêu đề\nb", 100), ["\\# không phải tiêu đề\nb"]);
  const doc = { id: "abcdef0123456789", title: "BCTC VPL Q3", fileName: "vpl.pdf", kind: "pdf", ticker: "VPL", uploadedAt: "2026-12-20T03:00:00.000Z", bytes: 1500, sha256: "f".repeat(64), storage: "memory" };
  const conv = { kind: "pdf", sections: [{ heading: "Trang 1", text: "x".repeat(3000) }, { heading: "Trang 2", text: "## giả tiêu đề" }], stats: { pages: 2 }, warnings: [] };
  const [n] = buildDocNotes(doc, conv);
  assert.equal(n.rel, "Global Quanta/60-Tai-lieu/2026/BCTC VPL Q3 (abcdef).md");
  assert.match(n.text, /^---\ntype: "tai-lieu"\ndocId: "abcdef0123456789"/);
  assert.match(n.text, /evidence: "MÔ TẢ"/); assert.match(n.text, /ticker: "VPL"/);
  assert.match(n.text, /## Trang 1\n/); assert.match(n.text, /## Trang 1 \(tiếp 2\)/); assert.match(n.text, /\\## giả tiêu đề/);
  const many = { kind: "pdf", sections: Array.from({ length: 200 }, (_, i) => ({ heading: `Trang ${i + 1}`, text: "chữ ".repeat(400) })), stats: { pages: 200 }, warnings: [] };
  const parts = buildDocNotes(doc, many);
  assert.ok(parts.length >= 2);
  for (const p of parts) assert.ok(Buffer.byteLength(p.text) <= 256 * 1024, p.rel);
  assert.match(parts[1].rel, / phần 2\.md$/); assert.match(parts[1].text, /parts: \d+/);
  const csv = await convertDoc(CSV_VN, "kq.csv");
  const [t] = buildDocNotes({ ...doc, kind: "csv" }, csv);
  assert.match(t.text, /## Bảng: tổng quan\n\n2 dòng × 3 cột/);
  assert.match(t.text, /\| Mã \| Doanh thu \(tỷ\) \| Lợi nhuận sau thuế \(tỷ\) \|/);
  assert.ok(DOC_NOTE_RULES.partBytes < 256 * 1024);
});

function setup({ dir = null } = {}) {
  const vault = createVault(), store = createDocStore({ dir });
  const changes = [];
  let t = Date.parse("2026-12-20T03:00:00Z");
  const svc = createDocService({ store, getVault: () => vault, now: () => (t += 1000), onChange: (r) => changes.push(r) });
  return { vault, store, svc, changes };
}

test("Dịch vụ: tải lên ghi bản gốc + thẻ, trùng nội dung không ghi lại, xoá gỡ cả hai, thẻ vào brain_search nhưng không vào AI Thần đèn", async () => {
  const { vault, store, svc, changes } = setup();
  const r = await svc.upload({ buf: makePdf(["Ke hoach mo rong nha may Dung Quat 2027"]), fileName: "kh.pdf", ticker: "hpg", userId: "u1" });
  assert.equal(r.duplicate, false); assert.equal(r.doc.ticker, "HPG"); assert.equal(r.doc.kind, "pdf"); assert.equal(r.doc.notes.length, 1);
  assert.ok(await vault.read(r.doc.notes[0]));
  assert.ok((await store.get(r.doc.id)).buf.length > 0);
  assert.deepEqual(changes, ["tải tài liệu"]);
  const again = await svc.upload({ buf: makePdf(["Ke hoach mo rong nha may Dung Quat 2027"]), fileName: "khac.pdf", userId: "u1" });
  assert.equal(again.duplicate, true); assert.equal(again.doc.id, r.doc.id); assert.equal(changes.length, 1);
  await assert.rejects(svc.upload({ buf: Buffer.from("a"), fileName: "x.csv", ticker: "HPG; DROP", userId: "u1" }), (e) => e.code === "ticker");

  const tool = createBrainTool({ getVault: () => vault, enabled: () => true, today: () => "2026-12-20" });
  const hit = await tool.run("brain_search", { query: "nha may Dung Quat", onlyDocs: true });
  assert.equal(hit.ok, true); assert.ok(hit.data.hits[0].path.startsWith("60-Tai-lieu/2026/"));
  assert.equal(hit.data.hits[0].heading, "Trang 1"); assert.equal(hit.data.hits[0].evidence, "MÔ TẢ");
  const genie = createLibrarian({ getVault: () => vault });
  assert.equal((await genie.search("nha may Dung Quat", { today: "2026-12-20" })).hits.length, 0);

  assert.equal(await svc.remove(r.doc.id), true);
  assert.equal(await vault.read(r.doc.notes[0]), null);
  assert.equal(await store.meta(r.doc.id), null);
  assert.equal(await svc.remove(r.doc.id), false);
  assert.equal((await svc.list()).length, 0);
});

test("Kho bản gốc trên đĩa: bố cục <id>/original + meta, đường dẫn đọc từ biến môi trường, chặn mã lạ", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "brain-files-"));
  try {
    const { svc, store } = setup({ dir });
    assert.equal(store.kind, "volume");
    const { doc } = await svc.upload({ buf: CSV_VN, fileName: "kq.csv", userId: "u1" });
    assert.deepEqual((await fs.readdir(path.join(dir, doc.id))).sort(), ["meta.json", "original.csv"]);
    assert.equal((await svc.original(doc.id)).buf.equals(CSV_VN), true);
    assert.equal((await svc.usage()).docs, 1);
    await assert.rejects(store.put("../x", Buffer.from("a"), { ext: "pdf" }));
    assert.equal(await store.meta("../../etc"), null);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
  assert.equal(docsDirFromEnv({ RAILWAY_VOLUME_MOUNT_PATH: "/data/" }), "/data/brain-files");
  assert.equal(docsDirFromEnv({ BRAIN_FILES_DIR: "/x", RAILWAY_VOLUME_MOUNT_PATH: "/data" }), "/x");
  assert.equal(docsDirFromEnv({ BRAIN_FILES_STORE: "off", RAILWAY_VOLUME_MOUNT_PATH: "/data" }), null);
  assert.equal(docsDirFromEnv({}), null);
  assert.deepEqual(ownersFromEnv({ BRAIN_DOCS_OWNERS: " u1, ,u2" }), ["u1", "u2"]);
});

test("Giới hạn: tối đa số tệp mỗi giờ và dung lượng kho", async () => {
  const vault = createVault(), store = createDocStore();
  const svc = createDocService({ store, getVault: () => vault, rules: { maxDocs: 1, maxTotalBytes: 1e9, warnRatio: 0.75, uploadsPerHour: 2 } });
  await svc.upload({ buf: Buffer.from("a,b\n1,2"), fileName: "a.csv", userId: "u" });
  await assert.rejects(svc.upload({ buf: Buffer.from("a,b\n3,4"), fileName: "b.csv", userId: "u" }), (e) => e.code === "quota" && e.status === 507);
  await assert.rejects(svc.upload({ buf: Buffer.from("a,b\n5,6"), fileName: "c.csv", userId: "u" }), (e) => e.code === "rate" && e.status === 429);
  assert.equal((await svc.usage()).warn, true);
});

async function serve(features, { owners = ["owner"] } = {}) {
  const vault = createVault(), svc = createDocService({ store: createDocStore(), getVault: () => vault });
  const app = express();
  app.use(express.json());
  const verifyUser = async (a) => (a === "Bearer owner" ? "owner" : a === "Bearer guest" ? "guest" : null);
  app.use("/api/brain/docs", createBrainDocsRouter({ getService: () => svc, verifyUser, getFeatures: () => features, owners: () => owners, maxBytes: 64 * 1024 }));
  app.use("/api/brain", createBrainRouter({ getScribe: () => ({ status: async () => ({}) }), getVault: () => vault, getFeatures: () => features, verifyUser }));
  const srv = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  const base = `http://127.0.0.1:${srv.address().port}/api/brain`;
  return { base, vault, close: () => new Promise((r) => srv.close(r)) };
}
const post = (base, body, auth, name = "kq.csv", q = "") => fetch(`${base}/docs${q}`, { method: "POST", headers: { "content-type": "application/octet-stream", "x-file-name": encodeURIComponent(name), ...(auth ? { authorization: auth } : {}) }, body });

test("Route: tắt = 404; khách đọc được danh sách nhưng không tải lên; chủ tải lên, tải bản gốc, xoá; thẻ không lộ ra /note khi chưa đăng nhập", async () => {
  const off = await serve({ brainDocs: false });
  try { assert.equal((await post(off.base, CSV_VN, "Bearer owner")).status, 404); assert.equal((await fetch(`${off.base}/docs`)).status, 404); } finally { await off.close(); }

  const s = await serve({ brainDocs: true });
  try {
    assert.equal((await fetch(`${s.base}/docs`)).status, 401);
    assert.equal((await post(s.base, CSV_VN, null)).status, 401);
    assert.equal((await post(s.base, CSV_VN, "Bearer guest")).status, 403);
    const me = await (await fetch(`${s.base}/docs/me`, { headers: { authorization: "Bearer guest" } })).json();
    assert.equal(me.canUpload, false); assert.deepEqual(me.kinds, ["pdf", "csv", "xlsx"]);
    const up = await post(s.base, CSV_VN, "Bearer owner", "Kết quả Q3.csv", "?title=KQKD%20Q3&ticker=VPL");
    assert.equal(up.status, 201);
    const { doc } = await up.json();
    assert.equal(doc.title, "KQKD Q3"); assert.equal(doc.fileName, "Kết quả Q3.csv");
    assert.equal((await post(s.base, CSV_VN, "Bearer owner")).status, 200);
    const list = await (await fetch(`${s.base}/docs`, { headers: { authorization: "Bearer guest" } })).json();
    assert.equal(list.docs.length, 1); assert.equal(list.usage.docs, 1);
    assert.equal((await fetch(`${s.base}/docs/${doc.id}/file`, { headers: { authorization: "Bearer guest" } })).status, 403);
    const f = await fetch(`${s.base}/docs/${doc.id}/file`, { headers: { authorization: "Bearer owner" } });
    assert.equal(f.status, 200); assert.equal(f.headers.get("x-content-type-options"), "nosniff");
    assert.ok(Buffer.from(await f.arrayBuffer()).equals(CSV_VN));
    const notePath = encodeURIComponent(doc.notes[0].replace(/^Global Quanta\//, ""));
    assert.equal((await fetch(`${s.base}/note?path=${notePath}`)).status, 401);
    assert.equal((await fetch(`${s.base}/note?path=${notePath}`, { headers: { authorization: "Bearer guest" } })).status, 200);
    assert.equal((await (await fetch(`${s.base}/list`)).json()).notes.length, 0);
    const bad = await post(s.base, Buffer.from([1, 0, 2, 3]), "Bearer owner", "x.csv");
    assert.equal(bad.status, 415);
    const big = await post(s.base, Buffer.alloc(70 * 1024, 65), "Bearer owner", "big.csv");
    assert.equal(big.status, 413);
    assert.equal((await fetch(`${s.base}/docs/${doc.id}`, { method: "DELETE", headers: { authorization: "Bearer owner" } })).status, 200);
    assert.equal((await fetch(`${s.base}/docs/${doc.id}`, { headers: { authorization: "Bearer owner" } })).status, 404);
  } finally { await s.close(); }

  const none = await serve({ brainDocs: true }, { owners: [] });
  try {
    const r = await post(none.base, CSV_VN, "Bearer owner");
    assert.equal(r.status, 403); assert.match((await r.json()).error, /BRAIN_DOCS_OWNERS/);
  } finally { await none.close(); }
});
