// T-116 — ghi chú / bản chụp xuống dòng CRLF (sửa trên Windows, git autocrlf) hoặc có BOM vẫn đọc được frontmatter.
// Trước T-116: parseFrontmatter chỉ nhận \n → mất type / asOf → brain_search onlyDocs của bậc D không ra tài liệu.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { BRAIN_ROOT } from "../src/market/brain/md.js";
import { createVault } from "../src/market/brain/vault.js";
import { parseFrontmatter, passagesOf } from "../src/market/brain/librarian.js";
import { createAssistantTools } from "../src/market/brain/assistantTools.js";
import { loadVaultSnapshot } from "../src/market/brain/evalAssistant.js";

const LF = `---\ntype: "tai-lieu"\ntitle: "Sách mẫu"\nasOf: "2026-12-20"\nevidence: "MÔ TẢ"\n---\n\n# Sách mẫu\n\n## Trang 2\n\nVùng tích luỹ Wyckoff chia thành 5 pha.\n`;
const CRLF = LF.replace(/\n/g, "\r\n");

test("T-116: parseFrontmatter / passagesOf như nhau với LF, CRLF và BOM", () => {
  for (const md of [CRLF, `\uFEFF${CRLF}`, `\uFEFF${LF}`]) {
    const { fm, body } = parseFrontmatter(md);
    assert.equal(fm.type, "tai-lieu"); assert.equal(fm.asOf, "2026-12-20");
    assert.ok(!body.includes("\r"));
    assert.deepEqual(passagesOf("60-Tai-lieu/2026/Sach.md", md), passagesOf("60-Tai-lieu/2026/Sach.md", LF));
  }
});

test("T-116: brain_search onlyDocs của bậc D tìm ra tài liệu CRLF", async () => {
  const v = createVault();
  await v.write(`${BRAIN_ROOT}/60-Tai-lieu/2026/Sach mau (eval01).md`, CRLF);
  const kit = await createAssistantTools({ getVault: () => v, today: () => "2026-12-21" }).build({ privateOk: true });
  const r = await kit.exec("brain_search", { query: "Wyckoff tích luỹ mấy pha", onlyDocs: true });
  assert.ok(r.data.hits.some((h) => h.path === "60-Tai-lieu/2026/Sach mau (eval01).md" && h.heading === "Trang 2"), JSON.stringify(r.data.hits));
});

test("T-116: nạp bản chụp eval CRLF thành LF", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "crlf-"));
  const f = path.join(dir, BRAIN_ROOT, "60-Tai-lieu", "2026", "A.md");
  await fs.mkdir(path.dirname(f), { recursive: true });
  await fs.writeFile(f, `\uFEFF${CRLF}`);
  const v = await loadVaultSnapshot(dir);
  assert.equal(await v.read(`${BRAIN_ROOT}/60-Tai-lieu/2026/A.md`), LF);
  await fs.rm(dir, { recursive: true, force: true });
});
