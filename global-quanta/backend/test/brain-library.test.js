// Nạp hàng loạt thư viện sách (T-130, phương án C PR C1, FEATURE_BRAIN_LIBRARY): đi bằng chữ từng trang nên không vướng 20 MB;
// nhận bản scan, bỏ trùng (SHA-256 hoặc chữ giống ≥ 70%), bỏ sách ngoài chủ đề, chia tập; đọc chữ từ ảnh bằng Gemini có trần / ngày;
// script trên máy bạn chỉ báo cáo khi chưa có --send.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import express from "express";
import { createVault } from "../src/market/brain/vault.js";
import { createDocStore } from "../src/market/brain/docs/docStore.js";
import { createDocService } from "../src/market/brain/docs/docService.js";
import { docPages } from "../src/market/brain/scholar.js";
import { createLibrary, judgeBook, topicScore, scanInfo, fingerprint, similarity, volumesOf, volumeId, parseIngest, LIBRARY_RULES } from "../src/market/brain/library.js";
import { createBrainLibraryRouter } from "../src/routes/brainLibrary.js";

/** PDF tối giản hợp lệ (Helvetica, chữ ASCII), mỗi phần tử mảng là một trang, "\n" = xuống dòng. */
function makePdf(pages) {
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

const quiet = { warn() {}, info() {}, log() {} };
const ON_TOPIC = "Wyckoff accumulation phase shows volume and price on the stock market chart. Spring and upthrust test support and resistance for traders";
/** Trang giả có chữ khác nhau từng trang (từ lấy giả ngẫu nhiên theo số trang từ chính đoạn txt); salt chèn một lần mỗi trang (bản scan khác). */
const pagesOf = (txt, n, salt = "") => {
  const vocab = String(txt).split(/\s+/).filter(Boolean);
  return Array.from({ length: n }, (_, i) => {
    let x = (i + 1) * 2654435761 >>> 0;
    const w = Array.from({ length: vocab.length ? 90 : 0 }, () => { x = (Math.imul(x, 1103515245) + 12345) >>> 0; return vocab[x % vocab.length]; });
    if (salt && w.length) w.splice(45, 0, salt);
    return { page: i + 1, text: w.join(" ") };
  });
};
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");

function env({ ocrOn = false, ocr = null, daily = 2 } = {}) {
  const vault = createVault(), learned = [];
  const docs = createDocService({ store: createDocStore(), getVault: () => vault, onUpload: (d) => learned.push(d.id) });
  const L = createLibrary({ getDocs: () => docs, enabled: () => true, ocr, ocrEnabled: () => ocrOn, daily, log: quiet });
  return { vault, docs, L, learned };
}

test("Luật: mật độ chủ đề, bản scan, vân chữ MinHash, chia tập, mã tập", () => {
  assert.ok(topicScore(ON_TOPIC).per1k > 100);
  assert.equal(topicScore("Công thức nấu phở bò với hành và gừng cho bữa sáng").hits, 0);
  assert.ok(topicScore("Cổ phiếu và thị trường chứng khoán").hits >= 3, "tiếng Việt có dấu");
  assert.deepEqual(scanInfo([{ text: "" }, { text: " a " }, { text: ON_TOPIC }]), { pages: 3, scanned: 2, share: 0.67, isScan: true });
  const a = fingerprint(pagesOf(ON_TOPIC, 30)), b = fingerprint(pagesOf(ON_TOPIC, 30, "x")), c = fingerprint(pagesOf("Completely different words about cooking rice noodles soup with herbs and lime", 30));
  assert.equal(a.length, 64);
  assert.ok(similarity(a, b) >= 0.7, `bản khác của cùng sách: ${similarity(a, b)}`);
  assert.ok(similarity(a, c) < 0.2);
  assert.equal(fingerprint([{ page: 1, text: "ít chữ" }]), null);
  assert.deepEqual(volumesOf(pagesOf("x", 9), { ...LIBRARY_RULES, volumePages: 4 }).map((v) => v.length), [4, 4, 1]);
  const s = sha("a");
  assert.equal(volumeId(s, 1, 1), s.slice(0, 16)); assert.notEqual(volumeId(s, 1, 2), volumeId(s, 2, 2)); assert.match(volumeId(s, 2, 2), /^[a-f0-9]{16}$/);
});

test("judgeBook: trùng tệp, bản scan, trùng chữ, ngoài chủ đề; force bỏ qua trùng chữ và chủ đề", () => {
  const pages = pagesOf(ON_TOPIC, 30), fp = fingerprint(pages);
  assert.equal(judgeBook({ sha256: sha("x"), pages }, [{ id: "1", sha256: sha("x"), title: "A" }]).verdict, "duplicate");
  assert.equal(judgeBook({ sha256: sha("y"), pages: pagesOf("", 10) }).verdict, "needs-ocr");
  const near = judgeBook({ sha256: sha("y"), pages: pagesOf(ON_TOPIC, 30, "scan2") }, [{ id: "1", sha256: sha("x"), title: "Sách A", fp }]);
  assert.equal(near.verdict, "duplicate"); assert.match(near.reason, /Chữ giống \d+% với "Sách A"/);
  const off = pagesOf("Recipe for rice noodle soup with beef herbs lime and chili for a family breakfast", 30);
  assert.equal(judgeBook({ sha256: sha("z"), pages: off }).verdict, "off-topic");
  assert.equal(judgeBook({ sha256: sha("z"), pages: off, force: true }).verdict, "ok");
  assert.equal(judgeBook({ sha256: sha("y"), pages: pagesOf(ON_TOPIC, 30, "scan2"), force: true }, [{ id: "1", sha256: sha("x"), title: "A", fp }]).verdict, "ok");
  assert.equal(judgeBook({ sha256: sha("x"), pages, force: true }, [{ id: "1", sha256: sha("x"), title: "A" }]).verdict, "duplicate", "cùng tệp thì force cũng không nạp lại");
});

test("parseIngest: sha256, trang nguyên dương không trùng, trần trang", () => {
  const ok = { sha256: sha("a"), title: "Sách", pages: [{ page: 2, text: "b" }, { page: 1, text: "a" }] };
  assert.deepEqual(parseIngest(ok).pages.map((p) => p.page), [1, 2]);
  for (const bad of [{ ...ok, sha256: "zz" }, { ...ok, pages: [] }, { ...ok, pages: [{ page: 0, text: "" }] }, { ...ok, pages: [{ page: 1, text: "a" }, { page: 1, text: "b" }] }, { ...ok, title: "", fileName: "" },
    { ...ok, pages: pagesOf("x", 5) }].slice(0, 5)) assert.throws(() => parseIngest(bad), (e) => e.status === 400);
  assert.throws(() => parseIngest({ ...ok, pages: pagesOf("x", 5) }, { ...LIBRARY_RULES, maxPages: 4 }), /Tối đa 4 trang/);
});

test("Nạp: ghi thẻ 60-Tai-lieu theo trang, Người học được gọi, nạp lại = trùng, chia tập khi dài", async () => {
  const { vault, docs, L, learned } = env();
  const body = { sha256: sha("book1"), title: "Wyckoff VSA", fileName: "wyckoff.pdf", bytes: 30_000_000, totalPages: 30, pages: pagesOf(ON_TOPIC, 30) };
  const r = await L.ingest(body, "u1");
  assert.equal(r.verdict, "ok"); assert.equal(r.volumes.length, 1); assert.equal(r.volumes[0].id, body.sha256.slice(0, 16));
  const meta = await docs.get(r.volumes[0].id);
  assert.equal(meta.source, "library"); assert.equal(meta.pages, 30); assert.equal(meta.bytes, 30_000_000, "giữ dung lượng tệp gốc (> 20 MB)");
  const pages = await docPages(vault, meta.notes);
  assert.equal(pages.length, 30); assert.equal(pages[29].text, body.pages[29].text);
  assert.deepEqual(learned, [meta.id]);
  assert.equal((await L.ingest(body, "u1")).verdict, "duplicate");
  assert.equal((await L.ingest({ ...body, sha256: sha("book1-scan") }, "u1")).verdict, "duplicate", "chữ giống");
  assert.equal((await docs.original(meta.id)).mime, "text/plain; charset=utf-8");
  const big = createLibrary({ getDocs: () => docs, enabled: () => true, rules: { ...LIBRARY_RULES, volumePages: 12 }, log: quiet });
  const r2 = await big.ingest({ ...body, sha256: sha("book2"), title: "Elliott", pages: pagesOf(`${ON_TOPIC} elliott wave fibonacci impulse`, 30, "elliott edition with other words") , force: true }, "u1");
  assert.deepEqual(r2.volumes.map((v) => [v.title, v.pages]), [["Elliott tập 1", 12], ["Elliott tập 2", 12], ["Elliott tập 3", 6]]);
  assert.equal((await L.books()).length, 4);
});

test("Đọc chữ từ ảnh: tắt → từ chối; bản scan tải lên → Gemini (giả) đọc từng lô → thẻ có chữ, Người học học; trần mỗi ngày", async () => {
  const calls = [];
  const ocr = async ({ from, to }) => { calls.push([from, to]); return Array.from({ length: to - from + 1 }, (_, i) => ({ page: from + i, text: `${ON_TOPIC} ocr ${from + i}` })); };
  const off = env({ ocr, ocrOn: false });
  const up = await off.docs.upload({ buf: makePdf(Array(20).fill("")), fileName: "scan.pdf", userId: "u1" });
  assert.equal(up.doc.needsOcr, true);
  assert.equal((await off.L.ocrDoc(up.doc.id)).error, "off");

  const e = env({ ocr, ocrOn: true, daily: 1 });
  const d = (await e.docs.upload({ buf: makePdf(Array(20).fill("")), fileName: "scan.pdf", userId: "u1" })).doc;
  const d2 = (await e.docs.upload({ buf: makePdf(Array(3).fill("")), fileName: "scan2.pdf", userId: "u1" })).doc;
  e.learned.length = 0;
  const s = await e.L.ocrDoc(d.id);
  assert.equal(s.ok, true);
  for (let i = 0; i < 50 && e.L.ocrStatus(d.id)?.status === "running"; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(e.L.ocrStatus(d.id).status, "done");
  assert.deepEqual(calls, [[1, 15], [16, 20]]);
  const meta = await e.docs.get(d.id);
  assert.equal(meta.needsOcr, false); assert.equal(meta.source, "ocr");
  assert.match((await docPages(e.vault, meta.notes))[19].text, /ocr 20$/);
  assert.deepEqual(e.learned, [d.id]);
  assert.equal((await e.L.ocrDoc(d.id)).error, "has-text");
  assert.equal((await e.L.ocrDoc(d2.id)).error, "budget");
});

test("Route: tắt = 404, cần đăng nhập, chỉ chủ dự án; nạp sai thân = 400", async () => {
  const { L } = env();
  let on = false;
  const app = express(); app.use(express.json({ limit: "15mb" }));
  app.use("/l", createBrainLibraryRouter({ getLibrary: () => L, verifyUser: async (h) => (h === "Bearer a" ? "u1" : h === "Bearer b" ? "u9" : null), getFeatures: () => ({ brainLibrary: on, brainDocs: true }), owners: () => ["u1"] }));
  app.use((req, res) => res.status(404).json({ error: "404" }));
  const srv = app.listen(0), base = `http://127.0.0.1:${srv.address().port}/l`;
  const call = (p, { auth = "Bearer a", body } = {}) => fetch(base + p, { method: body ? "POST" : "GET", headers: { authorization: auth, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  try {
    assert.equal((await call("/")).status, 404);
    on = true;
    assert.equal((await call("/", { auth: "x" })).status, 401);
    assert.equal((await call("/", { auth: "Bearer b" })).status, 403);
    assert.deepEqual((await (await call("/")).json()).books, []);
    assert.equal((await call("/ingest", { body: { sha256: "x", pages: [] } })).status, 400);
    assert.equal((await (await call("/ingest", { body: { sha256: sha("r"), title: "Sách", pages: pagesOf(ON_TOPIC, 30) } })).json()).verdict, "ok");
    assert.equal((await call("/ocr/abcdef0123456789", { body: {} })).status, 409, "đọc chữ từ ảnh chưa bật");
  } finally { srv.close(); }
});

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "scripts", "brain-library.mjs");
const run = (args, envx = {}) => new Promise((resolve) => {
  const p = spawn(process.execPath, [SCRIPT, ...args], { env: { ...process.env, ...envx }, cwd: path.dirname(SCRIPT) });
  let out = ""; p.stdout.on("data", (b) => { out += b; }); p.stderr.on("data", (b) => { out += b; });
  p.on("close", (code) => resolve({ code, out }));
});

test("Script trên máy: mặc định chỉ báo cáo (không gửi); --send gửi sách đạt lên Gateway; không in khoá", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "gq-lib-"));
  const book = makePdf(pagesOf(ON_TOPIC, 12).map((p) => p.text));
  await fs.writeFile(path.join(dir, "wyckoff.pdf"), book);
  await fs.mkdir(path.join(dir, "ban sao"));
  await fs.writeFile(path.join(dir, "ban sao", "wyckoff (1).pdf"), book);
  await fs.writeFile(path.join(dir, "scan.pdf"), makePdf(Array(5).fill("")));
  await fs.writeFile(path.join(dir, "pho.pdf"), makePdf(pagesOf("Recipe for rice noodle soup with beef herbs lime and chili for a family breakfast", 12).map((p) => p.text)));
  const report = path.join(dir, "r.json");
  const a = await run(["--dir", dir, "--report", report]);
  assert.equal(a.code, 0, a.out);
  const rows = JSON.parse(await fs.readFile(report, "utf8")).rows;
  assert.deepEqual(Object.fromEntries(rows.map((r) => [r.file.replace(/\\/g, "/"), r.verdict])), { "ban sao/wyckoff (1).pdf": "ok", "pho.pdf": "off-topic", "scan.pdf": "needs-ocr", "wyckoff.pdf": "duplicate" });
  assert.match(a.out, /chỉ báo cáo/);

  const { L } = env();
  const app = express(); app.use(express.json({ limit: "15mb" }));
  app.use("/api/brain/library", createBrainLibraryRouter({ getLibrary: () => L, verifyUser: async (h) => (h === "Bearer bi-mat-123" ? "u1" : null), getFeatures: () => ({ brainLibrary: true, brainDocs: true }), owners: () => ["u1"] }));
  const srv = app.listen(0);
  try {
    const b = await run(["--dir", dir, "--send", "--gateway", `http://127.0.0.1:${srv.address().port}`, "--report", report], { BRAIN_ACCESS_TOKEN: "bi-mat-123" });
    assert.equal(b.code, 0, b.out);
    assert.doesNotMatch(b.out, /bi-mat-123/);
    assert.equal((await L.books()).length, 1);
    assert.match(b.out, /Nạp được 1/);
    const c = await run(["--dir", dir, "--send", "--gateway", `http://127.0.0.1:${srv.address().port}`, "--report", report], { BRAIN_ACCESS_TOKEN: "bi-mat-123" });
    assert.match(c.out, /Nạp được 0/, "lần hai: đã có trên Gateway");
  } finally { srv.close(); await fs.rm(dir, { recursive: true, force: true }); }
});
