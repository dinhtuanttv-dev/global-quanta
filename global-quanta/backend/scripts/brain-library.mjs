#!/usr/bin/env node
// T-130 (phương án C PR C1): nạp hàng loạt thư viện sách PDF vào bộ não AI Thần đèn, chạy trên MÁY BẠN.
// Đọc chữ từng trang của mọi PDF trong một thư mục (không giới hạn 20 MB như tải lên), rồi báo cuốn nào được nạp, cuốn nào là bản scan,
// trùng hay ngoài chủ đề. Mặc định CHỈ ĐỌC VÀ BÁO CÁO, không gửi gì. Thêm --send mới gửi chữ lên Gateway (cần FEATURE_BRAIN_LIBRARY).
//
//   node scripts/brain-library.mjs --dir "D:/Sach chung khoan"                       # chỉ báo cáo
//   node scripts/brain-library.mjs --dir "D:/Sach" --send --gateway https://<gateway>  # gửi
//   Thêm --ocr: bản scan được đọc chữ bằng ocrmypdf nếu máy bạn đã cài (không cài thì bỏ qua). --force: nạp cả cuốn trùng / ngoài chủ đề.
//   --only "Wyckoff" chỉ các tệp có chữ này trong tên. --report <tệp.json> ghi báo cáo (mặc định brain-library-report.json).
//
// Khoá đăng nhập: đặt biến môi trường BRAIN_ACCESS_TOKEN (phiên Supabase của bạn) trước khi chạy với --send. Script không in khoá ra.
// Nội dung sách chỉ gửi tới Gateway của bạn, không đi đâu khác.
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { judgeBook, fingerprint, LIBRARY_RULES } from "../src/market/brain/library.js";

const args = process.argv.slice(2);
const flag = (k) => args.includes(`--${k}`);
const opt = (k, d = null) => { const i = args.indexOf(`--${k}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : d; };
const dir = opt("dir");
if (!dir) { console.error("Cần --dir <thư mục sách>."); process.exit(2); }
const send = flag("send"), force = flag("force"), useOcr = flag("ocr"), only = opt("only"), reportFile = opt("report", "brain-library-report.json");
const gateway = (opt("gateway") ?? process.env.GQ_GATEWAY_URL ?? "").replace(/\/+$/, "");
const token = process.env[opt("token-env", "BRAIN_ACCESS_TOKEN")] ?? "";
if (send && (!gateway || !token)) { console.error("--send cần --gateway (hoặc GQ_GATEWAY_URL) và biến BRAIN_ACCESS_TOKEN."); process.exit(2); }

async function walk(d) {
  const out = [];
  for (const e of await fs.readdir(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else if (/\.pdf$/i.test(e.name) && (!only || e.name.toLowerCase().includes(only.toLowerCase()))) out.push(p);
  }
  return out.sort();
}

async function pdfPages(buf) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await getDocument({ data: new Uint8Array(buf), disableFontFace: true, useSystemFonts: false, verbosity: 0, isEvalSupported: false, stopAtErrors: false }).promise;
  try {
    const pages = [];
    for (let i = 1; i <= Math.min(doc.numPages, LIBRARY_RULES.maxPages); i++) {
      const p = await doc.getPage(i), c = await p.getTextContent();
      let s = ""; for (const it of c.items) { s += it.str ?? ""; if (it.hasEOL) s += "\n"; }
      pages.push({ page: i, text: s.replace(/[ \t\u00a0]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim().normalize("NFC") });
      p.cleanup();
    }
    return { numPages: doc.numPages, pages };
  } finally { await doc.destroy(); }
}

const hasOcrmypdf = () => spawnSync(process.platform === "win32" ? "where" : "which", ["ocrmypdf"], { stdio: "ignore" }).status === 0;
async function ocrLocal(file) {
  const out = path.join(await fs.mkdtemp(path.join(os.tmpdir(), "gq-ocr-")), "ocr.pdf");
  const r = spawnSync("ocrmypdf", ["--skip-text", "-l", "vie+eng", "--quiet", file, out], { stdio: "inherit" });
  return r.status === 0 ? fs.readFile(out) : null;
}

async function api(p, init = {}) {
  const res = await fetch(`${gateway}${p}`, { ...init, headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(init.headers ?? {}) }, signal: AbortSignal.timeout(180_000) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error ?? `HTTP ${res.status}`);
  return body;
}

const files = await walk(dir);
console.log(`${files.length} tệp PDF trong ${dir}${send ? "" : " (chỉ báo cáo, chưa gửi; thêm --send để gửi)"}`);
const known = send ? (await api("/api/brain/library")).books : [];
const ocrOk = useOcr && hasOcrmypdf();
if (useOcr && !ocrOk) console.log("Không thấy ocrmypdf trên máy: bản scan sẽ được ghi vào báo cáo để đọc chữ sau.");
const report = [], batch = [];
for (const file of files) {
  const name = path.basename(file);
  let buf = await fs.readFile(file);
  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
  const row = { file: path.relative(dir, file), mb: Math.round((buf.length / 1048576) * 10) / 10, sha256 };
  try {
    let { numPages, pages } = await pdfPages(buf);
    let j = judgeBook({ sha256, pages, force }, [...known, ...batch], LIBRARY_RULES);
    if (j.verdict === "needs-ocr" && ocrOk) {
      const o = await ocrLocal(file);
      if (o) { ({ numPages, pages } = await pdfPages(o)); j = judgeBook({ sha256, pages, force }, [...known, ...batch], LIBRARY_RULES); row.ocr = "ocrmypdf"; }
    }
    Object.assign(row, { pages: numPages, verdict: j.verdict, reason: j.reason ?? null, topicPer1k: j.topic.per1k, scanShare: j.scan.share });
    if (j.verdict === "ok") batch.push({ id: sha256.slice(0, 16), sha256, title: name, fp: j.fp ?? fingerprint(pages) });
    if (send && j.verdict === "ok") {
      const r = await api("/api/brain/library/ingest", { method: "POST", body: JSON.stringify({ title: name.replace(/\.pdf$/i, ""), fileName: name, sha256, bytes: buf.length, totalPages: numPages, pages, force }) });
      Object.assign(row, { verdict: r.verdict, reason: r.reason ?? null, volumes: r.volumes?.length ?? 0 });
    }
  } catch (e) { Object.assign(row, { verdict: "error", reason: String(e?.message ?? e).slice(0, 160) }); }
  buf = null;
  report.push(row);
  console.log(`${row.verdict.padEnd(10)} ${row.file}${row.reason ? `  · ${row.reason}` : ""}`);
}
const count = (v) => report.filter((r) => r.verdict === v).length;
console.log(`\nNạp được ${count("ok")} · bản scan ${count("needs-ocr")} · trùng ${count("duplicate")} · ngoài chủ đề ${count("off-topic")} · lỗi ${count("error")}`);
await fs.writeFile(reportFile, JSON.stringify({ at: new Date().toISOString(), dir, sent: send, rows: report }, null, 2));
console.log(`Báo cáo: ${reportFile}`);
